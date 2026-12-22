import XCTest

/// Takes pictures of the app on a simulator: its pages (with the invented people of messenger-src/mock.js), the call
/// screens and real notifications. Not part of the normal tests: ios/CI/pictures.sh runs this and prepares the files.
final class PicturesTests: XCTestCase {
    private let folder = ProcessInfo.processInfo.environment["PICTURES"] ?? NSTemporaryDirectory()
    private let device = ProcessInfo.processInfo.environment["SIMULATOR_DEVICE_NAME"] ?? "device"
    private let home = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    private var pad: Bool { UIDevice.current.userInterfaceIdiom == .pad }

    override func setUp() {
        continueAfterFailure = true
        XCUIDevice.shared.orientation = .portrait
    }

    private func start(_ more: [String: String], wait: TimeInterval = 3) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchEnvironment = ["NEFIMA_LANG": "en", "NEFIMA_API": "http://127.0.0.1:9"].merging(more) { $1 }     // never the real server
        app.launch()
        pause(wait)
        return app
    }

    private func pause(_ s: TimeInterval) { RunLoop.current.run(until: Date().addingTimeInterval(s)) }

    private func take(_ name: String) {
        let file = device.replacingOccurrences(of: " ", with: "") + "-" + name + ".png"
        try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: folder + "/" + file))
    }

    /// "Nefima would like to send you notifications"
    private func allow(_ picture: String? = nil) {
        let yes = home.buttons["Allow"]
        guard yes.waitForExistence(timeout: 6) else { return }
        if let picture { take(picture) }
        yes.tap()
        pause(1)
    }

    /// The script sends the notification: a test can't.
    private func push(_ name: String) {
        let udid = ProcessInfo.processInfo.environment["SIMULATOR_UDID"] ?? "booted"
        try? "\(udid) \(name)\n".write(toFile: folder + "/\(udid)-\(name).want", atomically: true, encoding: .utf8)
    }

    // MARK: -

    func test1Pages() {
        let app = start(["NEFIMA_PAGE": folder + "/page.html", "NEFIMA_GO": "#/chats"], wait: 5)
        allow("asks")
        take("chats")
        for (name, place) in [("chat", "u/u_mila"), ("news", "news"), ("settings", "settings/notifications"), ("thaleon", "a/ai"), ("contacts", "contacts")] {
            app.open(URL(string: "nefima://" + place)!)
            pause(2.5)
            take(name)
        }
        if pad {
            app.open(URL(string: "nefima://u/u_mila")!)
            XCUIDevice.shared.orientation = .landscapeLeft
            pause(3)
            take("chat-side")
        }
    }

    func test0Login() {
        _ = start(["NEFIMA_PAGE": folder + "/login.html"], wait: 5)
        take("login")
    }

    func test2Typing() {
        let app = start(["NEFIMA_PAGE": folder + "/page.html", "NEFIMA_GO": "#/u/u_mila"], wait: 5)
        app.webViews.textViews.firstMatch.tap()
        pause(2)
        take("typing")
    }

    func test3Calls() {
        let faces = ["NEFIMA_FACES": folder + "/face0.jpg," + folder + "/face1.jpg", "NEFIMA_CAMERAS": folder + "/camera0.jpg," + folder + "/camera1.jpg"]
        for kind in ["incoming", "incomingvideo", "outgoing", "voice", "video", "group", "groupvideo", "voice+small", "video+small"] {
            let small = kind.contains("+")
            let app = start(["NEFIMA_DEMO": kind, "NEFIMA_PAGE": folder + (small ? "/page.html" : "/empty.html"), "NEFIMA_GO": "#/u/u_mila"].merging(faces) { $1 }, wait: small ? 8 : 3)
            take("call-" + kind.replacingOccurrences(of: "+", with: "-"))
            if pad, kind == "video" {
                XCUIDevice.shared.orientation = .landscapeLeft
                pause(3)
                take("call-video-side")
                XCUIDevice.shared.orientation = .portrait
            }
            app.terminate()
        }
    }

    func test4Notifications() {
        let app = start(["NEFIMA_LOGIN": folder + "/messages.json", "NEFIMA_PAGE": folder + "/empty.html", "NEFIMA_PEOPLE": "Mila Jansen", "NEFIMA_FACES": folder + "/face0.jpg"])
        allow()
        XCUIDevice.shared.press(.home)
        app.terminate()                         // Nefima is closed from here on
        pause(1)
        push("message")
        pause(2.5)
        take("alert-banner")
        pause(6)
        XCUIDevice.shared.perform(NSSelectorFromString("pressLockButton"))
        pause(2)
        for n in ["group", "message2", "missed", "news"] {
            push(n)
            pause(2.5)
        }
        pause(2)                                // the story's picture still has to come in
        take("alert-lockscreen")
        for (who, name) in [("BBC News", "alert-news"), ("Mila", "alert-open")] {
            let one = home.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS[c] %@", who)).firstMatch
            guard one.exists else { continue }
            one.press(forDuration: 1.2)
            pause(1.5)
            take(name)
            home.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.97)).tap()        // closes it again
            pause(1)
        }
    }
}
