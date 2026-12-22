import Intents
import UIKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        // The Keychain outlives a deleted app, and a fresh install starts empty. The mark for it is a file that can always
        // be read. The settings can't be, right after the phone restarted: a call would make Nefima forget its keys then.
        let mark = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("installed")
        if !FileManager.default.fileExists(atPath: mark.path) {
            try? FileManager.default.createDirectory(at: mark.deletingLastPathComponent(), withIntermediateDirectories: true)
            if FileManager.default.createFile(atPath: mark.path, contents: nil, attributes: [.protectionKey: FileProtectionType.none]) { Store.wipeSecrets() }
        }
        // Calls come first: iOS may have started the app only because somebody is calling, and wants to see the call at once.
        CallCenter.shared.start()
        Alerts.shared.start()
        return true
    }

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken token: Data) {
        if !Store.closed { Devices.shared.alertToken = token.hex }
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        NSLog("Nefima: no notification address: %@", "\(error)")
    }

    /// A chat was read on another device: its notifications here are old news.
    func application(_ application: UIApplication, didReceiveRemoteNotification info: [AnyHashable: Any], fetchCompletionHandler done: @escaping (UIBackgroundFetchResult) -> Void) {
        let info = Crypt.note(info)
        guard info["k"] as? String == "read", let chat = info["chat"] as? String else { return done(.noData) }
        Task {
            await Alerts.shared.tidy(chat)
            done(.newData)
        }
    }

    /// Phones stay upright, except for a video that fills the screen (iOS shows that in a window of its own).
    func application(_ application: UIApplication, supportedInterfaceOrientationsFor window: UIWindow?) -> UIInterfaceOrientationMask {
        if UIDevice.current.userInterfaceIdiom == .pad { return .all }
        return window == nil || window is MainWindow ? .portrait : .allButUpsideDown
    }
}

/// Only to tell Nefima's own window from the ones iOS makes
final class MainWindow: UIWindow {}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let w = MainWindow(windowScene: scene)
        w.rootViewController = RootController.shared
        w.tintColor = UIColor(rgb: 0x1d9bf0)
        w.makeKeyAndVisible()
        window = w
        options.urlContexts.first.map { open($0.url) }
        options.userActivities.first.map { go($0) }
        #if DEBUG
        Demo.start()
        #endif
    }

    func scene(_ scene: UIScene, openURLContexts contexts: Set<UIOpenURLContext>) { contexts.first.map { open($0.url) } }
    func scene(_ scene: UIScene, continue activity: NSUserActivity) { go(activity) }

    /// nefima://u/abc or https://nefima.com/#/u/abc
    private func open(_ url: URL) {
        if url.scheme == "nefima" {
            RootController.shared.page.open("#/" + (url.host ?? "") + url.path)
        } else if url.host == "nefima.com" || url.host == "www.nefima.com", let f = url.fragment {
            RootController.shared.page.open("#" + f)
        }
    }

    private func go(_ activity: NSUserActivity) {
        // a tap on Nefima in the Phone app's list of recent calls, or "call Mila with Nefima"
        if let i = activity.interaction?.intent as? INStartCallIntent {
            if let target = i.contacts?.first?.personHandle?.value { callBack(target, video: i.callCapability == .videoCall) }
            return
        }
        // the suggestions iOS makes from messages
        if let i = activity.interaction?.intent as? INSendMessageIntent, let chat = i.conversationIdentifier { return RootController.shared.page.open(chat: chat) }
        if let u = activity.webpageURL { open(u) }
    }

    private func callBack(_ target: String, video: Bool) {
        guard target.hasPrefix("u:") || target.hasPrefix("g:"), Store.token != nil else { return }
        Task {
            var people: [Person] = [], title = ""
            if target.hasPrefix("u:") {
                if let p = (try? await API.send("/api/collections/users/records/" + target.dropFirst(2), retry: 3)).flatMap(Person.init) {
                    people = [p]
                    title = p.shown
                }
            } else {
                title = Words.group
            }
            CallCenter.shared.call(target, title: title, people: people, video: video)
        }
    }
}

/// Small taps you can feel
@MainActor
enum Haptics {
    private static let light = UIImpactFeedbackGenerator(style: .light)
    private static let soft = UIImpactFeedbackGenerator(style: .soft)
    private static let pick = UISelectionFeedbackGenerator()
    private static let news = UINotificationFeedbackGenerator()

    static func tap() { light.impactOccurred() }
    static func play(_ kind: String) {
        switch kind {
        case "pick": pick.selectionChanged()
        case "soft": soft.impactOccurred()
        case "done": news.notificationOccurred(.success)
        case "oops": news.notificationOccurred(.error)
        default: light.impactOccurred()
        }
    }
}
