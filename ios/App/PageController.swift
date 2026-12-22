import AuthenticationServices
import Intents
import SafariServices
import UIKit
@preconcurrency import UserNotifications
import WebKit

/// Shows Nefima's page over the whole screen, and does for it what a page can't do itself. The other half of the
/// conversation is messenger-src/src/native.js: the page asks with {t: "…"} and gets an answer, the app tells with {t: "…"}.
final class PageController: UIViewController {
    private let web: WKWebView
    private let cover = UIImageView(image: UIImage(named: "LaunchMark"))
    private var began = false           // the page is running and listens
    private var going = false           // a load the app itself started
    private var route = ""              // "#/u/…", where to go as soon as the page runs
    private var page: PageStore.Page?
    private var watch: Task<Void, Never>?
    private var crashes = 0
    private var login: ASWebAuthenticationSession?
    private var saving: [ObjectIdentifier: URL] = [:]

    /// Without the bar with arrows that Safari puts above the keyboard
    private final class Web: WKWebView {
        override var inputAccessoryView: UIView? { nil }
    }

    init() {
        let c = WKWebViewConfiguration()
        c.allowsInlineMediaPlayback = true
        c.mediaTypesRequiringUserActionForPlayback = []
        c.allowsPictureInPictureMediaPlayback = true
        c.applicationNameForUserAgent = "Nefima/" + Self.version
        c.preferences.isElementFullscreenEnabled = true
        c.preferences.isTextInteractionEnabled = true
        web = Web(frame: .zero, configuration: c)
        super.init(nibName: nil, bundle: nil)
        let about: [String: Any] = ["bridge": PageStore.bridge, "version": Self.version, "os": UIDevice.current.systemVersion,
                                    "pad": UIDevice.current.userInterfaceIdiom == .pad]
        let json = (try? JSONSerialization.data(withJSONObject: about)).map { String(decoding: $0, as: UTF8.self) } ?? "{}"
        c.userContentController.addUserScript(WKUserScript(source: "window.NEFIMA_APP=" + json, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        c.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "nefima")
    }

    @available(*, unavailable) required init?(coder: NSCoder) { fatalError() }

    static let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "1"

    override func loadView() {
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = true
        web.allowsLinkPreview = false
        web.scrollView.contentInsetAdjustmentBehavior = .never      // the page itself keeps clear of the notch
        web.scrollView.bounces = false
        web.isOpaque = false
        web.backgroundColor = Look.back
        web.scrollView.backgroundColor = Look.back
        web.underPageBackgroundColor = Look.back
        #if DEBUG
        if #available(iOS 16.4, *) { web.isInspectable = true }
        #endif
        view = web
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        // looks the same as the launch screen, until the page has drawn itself
        cover.backgroundColor = Look.back
        cover.contentMode = .center
        cover.frame = web.bounds
        cover.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.addSubview(cover)
        load(PageStore.site)
        let n = NotificationCenter.default
        n.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in
            MainActor.assumeIsolated { self?.woke() }
        }
        CallCenter.shared.onState = { [weak self] c in self?.tell(["t": "call", "c": orNull(Self.describe(c))]) }
    }

    private func woke() {
        Task {
            tell(["t": "alerts", "v": await Alerts.shared.state()])
            await look()
        }
    }

    /// A newer page on nefima.com? The page shows its "new version" bar then, or starts over when nobody is looking.
    private func look() async {
        if await PageStore.refresh() { tell(["t": "newer"]) }
    }

    // MARK: loading

    private func load(_ url: URL, newest: Bool = false) {
        watch?.cancel()
        watch = Task {
            if newest { await PageStore.refresh(after: 60) }
            let p = PageStore.best()
            guard !Task.isCancelled else { return }
            page = p
            began = false
            going = true
            web.loadSimulatedRequest(URLRequest(url: url), responseHTML: p.html)
            try? await Task.sleep(nanoseconds: 15_000_000_000)
            guard !Task.isCancelled, !began else { return }
            NSLog("Nefima: the page didn't start (%@)", p.build)
            uncover()
            if !p.packed {
                PageStore.reject()
                load(url)
            }
        }
    }

    private func uncover() {
        guard cover.superview != nil else { return }
        UIView.animate(withDuration: 0.18, animations: { self.cover.alpha = 0 }) { _ in self.cover.removeFromSuperview() }
    }

    /// Goes to a place in Nefima, also when the page is still starting.
    func open(_ place: String) {
        guard place.hasPrefix("#/") else { return }
        RootController.shared.minimize()     // a call goes on above the page
        if began { tell(["t": "go", "h": place]) } else { route = place }
    }

    /// chat: "u:<person>" or "g:<group>"
    func open(chat: String) {
        let p = chat.split(separator: ":")
        if p.count == 2 { open("#/" + p[0] + "/" + p[1]) }
    }

    func tell(_ m: [String: Any]) {
        guard began else { return }
        web.callAsyncJavaScript("window.NEFIMA_TELL&&NEFIMA_TELL(m)", arguments: ["m": m], in: nil, in: .page) { r in
            if case .failure(let e) = r { NSLog("Nefima: the page didn't take %@: %@", "\(m["t"] ?? "")", "\(e)") }
        }
    }

    // MARK: what the page asks

    private func answer(_ t: String, _ m: [String: Any]) async -> Any? {
        switch t {
        case "hello":
            began = true
            crashes = 0
            uncover()
            Task { await look() }
            defer { route = "" }
            return ["alerts": await Alerts.shared.state(), "go": route, "call": orNull(Self.describe(CallCenter.shared.current))] as [String: Any]
        case "login":
            let was = Store.myID
            Store.login = m["v"] as? [String: Any]
            if Store.myID != was { was == nil ? Devices.shared.sync() : left() }
        case "keys":
            if let id = m["id"] as? String { Store.setSecret("keys-" + id, (m["v"] as? [String: Any]).flatMap { try? JSONSerialization.data(withJSONObject: $0) }) }
        case "group":
            if let id = m["id"] as? String, let k = m["k"] as? String { Store.setGroupKey(id, k) }
        case "restore":
            guard let l = Store.login, let id = Store.myID else { return nil }
            return ["login": l, "keys": orNull(Store.secret("keys-" + id).flatMap { try? JSONSerialization.jsonObject(with: $0) })] as [String: Any]
        case "prefs":
            if let r = m["receipts"] as? Bool { Store.receipts = r }
            if let l = m["lang"] as? String, l != Store.language {
                Store.language = l
                Alerts.shared.categories()
                Devices.shared.sync()
            }
            view.window?.overrideUserInterfaceStyle = ["dark": .dark, "light": .light][m["theme"] as? String ?? ""] ?? .unspecified
        case "unread":
            Store.unread = Set(m["chats"] as? [String] ?? [])
            try? await UNUserNotificationCenter.current().setBadgeCount(Store.unread.count)
        case "read":
            if let c = m["chat"] as? String { Alerts.shared.clear(c) }
        case "alerts":
            switch m["v"] as? String {
            case "on": return await Alerts.shared.turnOn()
            case "off": return await Alerts.shared.turnOff()
            case "ask": return await Alerts.shared.ask()
            default: return await Alerts.shared.state()
            }
        case "call":
            guard let to = m["to"] as? String, to.hasPrefix("u:") || to.hasPrefix("g:") else { return nil }
            view.endEditing(true)
            CallCenter.shared.call(to, title: m["title"] as? String ?? "", people: (m["people"] as? [[String: Any]] ?? []).compactMap(Person.init), video: m["video"] as? Bool ?? false)
        case "ring":
            guard let c = (m["c"] as? [String: Any]).flatMap(CallRecord.init), let who = (m["who"] as? [String: Any]).flatMap(Person.init) else { return nil }
            CallCenter.shared.ring(c, title: m["title"] as? String ?? who.shown, caller: who)
        case "hangup": CallCenter.shared.stopAll()
        case "callscreen": RootController.shared.expand()
        case "weblogin":
            guard let u = (m["url"] as? String).flatMap(URL.init(string:)), u.scheme == "https" else { return nil }
            return await signIn(u)
        case "apple": return await AppleLogin.ask()
        case "haptic": Haptics.play(m["k"] as? String ?? "")
        case "small": RootController.shared.minimize()
        case "ask": return await ask(m)
        case "blocked": CallCenter.shared.explain(m["k"] as? String == "camera" ? Words.needCamera : Words.needMic)
        case "settings":
            if let u = URL(string: UIApplication.openNotificationSettingsURLString) { await UIApplication.shared.open(u) }
        default: return nil
        }
        return true
    }

    /// A question over everything, also over the call screen. true = yes
    private func ask(_ m: [String: Any]) async -> Bool {
        await withCheckedContinuation { done in
            let a = UIAlertController(title: m["title"] as? String, message: m["text"] as? String, preferredStyle: .alert)
            a.addAction(UIAlertAction(title: m["no"] as? String ?? Words.cancel, style: .cancel) { _ in done.resume(returning: false) })
            let yes = UIAlertAction(title: m["yes"] as? String ?? Words.ok, style: .default) { _ in done.resume(returning: true) }
            a.addAction(yes)
            a.preferredAction = yes
            RootController.shared.front.present(a, animated: true)
        }
    }

    /// Logged out, or somebody else logged in
    private func left() {
        CallCenter.shared.stopAll()
        Alerts.shared.clearAll()
        Pictures.wipe()
        INInteraction.deleteAll()       // the people iOS suggests when you share something
        Store.unread = []
        if Store.myID != nil { Devices.shared.sync() } else { Devices.shared.forget() }
    }

    /// The call as the page knows calls (CALL in messenger-src/src/call.js)
    private static func describe(_ s: CallSession?) -> [String: Any]? {
        guard let s, !s.isOver, s.phase != .incoming else { return nil }
        let other = String(s.target.dropFirst(2)), me = Store.myID ?? ""
        var c = s.record?.json ?? ["id": "", "from": me, "group": s.group ? other : "", "members": s.group ? [me] : [me, other], "joined": [me], "video": s.video, "answered": false, "ended": false]
        // a call that came by push: the server's full answer follows a moment later
        if (c["members"] as? [String] ?? []).isEmpty { c["members"] = s.group ? [me] : [me, other] }
        c["out"] = s.outgoing
        c["since"] = s.since.map { $0.timeIntervalSince1970 * 1000 } ?? 0
        return c
    }

    // MARK: logging in with Google, in a real browser window (Google doesn't allow it inside an app)

    private func signIn(_ url: URL) async -> [String: Any] {
        await withCheckedContinuation { done in
            let s = ASWebAuthenticationSession(url: url, callbackURLScheme: "nefima") { [weak self] back, problem in
                self?.login = nil
                if let back { return done.resume(returning: ["url": back.absoluteString]) }
                let gaveUp = (problem as? ASWebAuthenticationSessionError)?.code == .canceledLogin
                done.resume(returning: ["error": gaveUp ? "" : problem?.localizedDescription ?? ""])
            }
            s.presentationContextProvider = self
            login = s
            if !s.start() {
                login = nil
                done.resume(returning: ["error": ""])
            }
        }
    }
}

extension PageController: WKScriptMessageHandlerWithReply {
    func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) async -> (Any?, String?) {
        let from = message.frameInfo
        guard from.isMainFrame, from.securityOrigin.protocol == "https", from.securityOrigin.host == PageStore.site.host,
              let m = message.body as? [String: Any], let t = m["t"] as? String else { return (nil, "not for you") }
        return (await answer(t, m), nil)
    }
}

extension PageController: WKNavigationDelegate {
    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, preferences: WKWebpagePreferences) async -> (WKNavigationActionPolicy, WKWebpagePreferences) {
        preferences.preferredContentMode = .mobile
        return (decide(a), preferences)
    }

    private func decide(_ a: WKNavigationAction) -> WKNavigationActionPolicy {
        guard let url = a.request.url else { return .cancel }
        if a.shouldPerformDownload { return .download }
        guard let frame = a.targetFrame else {
            outside(url)
            return .cancel
        }
        guard frame.isMainFrame else { return .allow }          // a video player inside the page
        guard url.scheme == "https", url.host == PageStore.site.host else {
            if url.scheme == "about" { return .allow }
            outside(url)
            return .cancel
        }
        if going {
            going = false
            return .allow
        }
        // another place on the same page
        if a.navigationType != .reload, url.fragment != nil, bare(url) == w(bare: web.url) { return .allow }
        // The page wants to start over (a new version, or back from logging in): from this phone, not from the internet.
        load(url.path == "/" || url.path.isEmpty ? url : PageStore.site, newest: a.navigationType == .reload)
        return .cancel
    }

    private func bare(_ u: URL) -> String { u.absoluteString.components(separatedBy: "#")[0] }
    private func w(bare u: URL?) -> String { u.map(bare) ?? "" }

    /// Links to other sites open in a browser sheet on top of Nefima; mail and phone links in their own app.
    private func outside(_ url: URL) {
        if url.host == PageStore.site.host, let f = url.fragment { return open("#" + f) }
        guard url.scheme == "https" || url.scheme == "http" else {
            if ["mailto", "tel", "sms", "facetime", "maps"].contains(url.scheme ?? "") { UIApplication.shared.open(url) }
            return
        }
        let s = SFSafariViewController(url: url)
        s.preferredControlTintColor = UIColor(rgb: 0x1d9bf0)
        RootController.shared.front.present(s, animated: true)
    }

    func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError error: Error) {
        NSLog("Nefima: load failed: %@", "\(error)")
    }

    /// iOS threw the page out of memory (or it crashed): bring it back where it was.
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) {
        crashes += 1
        began = false
        let place = crashes < 3 ? w.url : nil
        DispatchQueue.main.asyncAfter(deadline: .now() + (crashes < 3 ? 0 : 3)) { self.load(place ?? PageStore.site) }
    }

    func webView(_ w: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
}

/// "Save" on a photo, and "Download my data"
extension PageController: WKDownloadDelegate {
    func download(_ d: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename name: String) async -> URL? {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let file = folder.appendingPathComponent(name)
        saving[ObjectIdentifier(d)] = file
        return file
    }

    func downloadDidFinish(_ d: WKDownload) {
        guard let file = saving.removeValue(forKey: ObjectIdentifier(d)) else { return }
        let s = UIActivityViewController(activityItems: [file], applicationActivities: nil)
        s.popoverPresentationController?.sourceView = view
        s.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
        s.popoverPresentationController?.permittedArrowDirections = []
        s.completionWithItemsHandler = { _, _, _, _ in try? FileManager.default.removeItem(at: file.deletingLastPathComponent()) }
        RootController.shared.front.present(s, animated: true)
    }

    func download(_ d: WKDownload, didFailWithError error: Error, resumeData: Data?) { saving[ObjectIdentifier(d)] = nil }
}

extension PageController: WKUIDelegate {
    /// Dictating a message, scanning the code of another device. iOS has asked for the app already, so not once more for the page.
    func webView(_ w: WKWebView, decideMediaCapturePermissionsFor origin: WKSecurityOrigin, initiatedBy frame: WKFrameInfo, type: WKMediaCaptureType) async -> WKPermissionDecision {
        frame.isMainFrame && origin.host == PageStore.site.host ? .grant : .deny
    }

    func webView(_ w: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo) async {
        await withCheckedContinuation { (done: CheckedContinuation<Void, Never>) in
            let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            a.addAction(UIAlertAction(title: Words.ok, style: .default) { _ in done.resume() })
            RootController.shared.front.present(a, animated: true)
        }
    }

    func webView(_ w: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo) async -> Bool {
        await withCheckedContinuation { done in
            let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            a.addAction(UIAlertAction(title: Words.cancel, style: .cancel) { _ in done.resume(returning: false) })
            a.addAction(UIAlertAction(title: Words.ok, style: .default) { _ in done.resume(returning: true) })
            RootController.shared.front.present(a, animated: true)
        }
    }
}

extension PageController: ASWebAuthenticationPresentationContextProviding {
    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor { view.window ?? ASPresentationAnchor() }
}

/// nil the way the page gets to see it: null
private func orNull(_ value: Any?) -> Any { value ?? NSNull() }
