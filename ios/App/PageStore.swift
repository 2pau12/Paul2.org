import Foundation

/// Nefima's page. One comes with the app, so the app opens at once, also without internet. A newer one is fetched from
/// nefima.com now and then, so a fix doesn't have to wait for a new version of the app.
@MainActor
enum PageStore {
    struct Page {
        let html: String
        let build: String       // what <meta name="p2-build"> says
        let packed: Bool        // came with the app
    }

    static let site = URL(string: "https://nefima.com/")!

    /// What the app can do for the page. A page that asks for more needs a newer app, so it isn't used.
    static let bridge = 1

    private static var lastLook = Date.distantPast

    private static let file: URL = {
        let f = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: f, withIntermediateDirectories: true)
        return f.appendingPathComponent("page.html")
    }()

    /// When the page in the app was made (ios/CI/web.sh writes it down)
    private static let packedAt: Double = {
        guard let u = Bundle.main.url(forResource: "made", withExtension: "txt", subdirectory: "Web"), let s = try? String(contentsOf: u, encoding: .utf8) else { return 0 }
        return Double(s.trimmingCharacters(in: .whitespacesAndNewlines)) ?? 0
    }()

    static func best() -> Page {
        #if DEBUG
        if let p = ProcessInfo.processInfo.environment["NEFIMA_PAGE"], let s = try? String(contentsOfFile: p, encoding: .utf8) {
            return Page(html: s, build: "test", packed: true)
        }
        #endif
        if UserDefaults.standard.double(forKey: "page.made") > packedAt, let s = try? String(contentsOf: file, encoding: .utf8), let b = check(s) {
            return Page(html: s, build: b, packed: false)
        }
        let s = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "Web").flatMap { try? String(contentsOf: $0, encoding: .utf8) } ?? ""
        return Page(html: s, build: check(s) ?? "", packed: true)
    }

    /// Looks for a newer page, unless that was done less than so many seconds ago. true = there is one now.
    @discardableResult
    static func refresh(after seconds: TimeInterval = 1800) async -> Bool {
        #if DEBUG
        if ProcessInfo.processInfo.environment["NEFIMA_PAGE"] != nil { return false }
        #endif
        guard Date().timeIntervalSince(lastLook) > seconds else { return false }
        lastLook = Date()
        var r = URLRequest(url: site, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: seconds < 100 ? 8 : 20)
        r.setValue("text/html", forHTTPHeaderField: "Accept")
        guard let (data, response) = try? await URLSession.shared.data(for: r), let h = response as? HTTPURLResponse, h.statusCode == 200, h.url?.host == site.host,
              let made = h.value(forHTTPHeaderField: "Last-Modified").flatMap(clock.date(from:))?.timeIntervalSince1970, made > packedAt,
              let html = String(data: data, encoding: .utf8), let build = check(html), build != best().build else { return false }
        do {
            try data.write(to: file, options: .atomic)
            UserDefaults.standard.set(made, forKey: "page.made")
            return true
        } catch {
            NSLog("Nefima: the new page couldn't be kept: %@", "\(error)")
            return false
        }
    }

    /// The fetched page didn't start: back to the one in the app until there is a newer one.
    static func reject() {
        UserDefaults.standard.removeObject(forKey: "page.made")
        try? FileManager.default.removeItem(at: file)
        lastLook = Date()
    }

    /// The page's build number, or nil if it isn't a whole Nefima page this app can work with.
    static func check(_ html: String) -> String? {
        guard html.contains("</html>"), let needs = meta("p2-native", html).flatMap({ Int($0) }), needs <= bridge else { return nil }
        return meta("p2-build", html)
    }

    private static func meta(_ name: String, _ html: String) -> String? {
        guard let a = html.range(of: "<meta name=\"" + name + "\" content=\""), let b = html.range(of: "\"", range: a.upperBound..<html.endIndex) else { return nil }
        return String(html[a.upperBound..<b.lowerBound])
    }

    private static let clock: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.timeZone = TimeZone(identifier: "GMT")
        f.dateFormat = "EEE, dd MMM yyyy HH:mm:ss 'GMT'"
        return f
    }()
}
