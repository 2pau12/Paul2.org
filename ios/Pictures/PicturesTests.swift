import XCTest

/// Takes the pictures that need a finger: the keyboard, and notifications while Nefima is closed. The others come from
/// ios/CI/pictures.py. Not part of the normal tests: ios/CI/alerts.sh runs this and prepares the files.
final class PicturesTests: XCTestCase {
    private let folder = ProcessInfo.processInfo.environment["PICTURES"] ?? NSTemporaryDirectory()
    private let device = ProcessInfo.processInfo.environment["SIMULATOR_DEVICE_NAME"] ?? "device"
    private let home = XCUIApplication(bundleIdentifier: "com.apple.springboard")

    override func setUp() {
        continueAfterFailure = true
        XCUIDevice.shared.orientation = .portrait
    }

    private func start(_ more: [String: String], wait: TimeInterval = 3) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchEnvironment = ["NEFIMA_LANG": "en", "NEFIMA_API": "http://127.0.0.1:9", "NEFIMA_DO": folder + "/todo", "NEFIMA_STATE": folder + "/state.json"]
            .merging(more) { $1 }     // never the real server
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
    private func allow() {
        let yes = home.buttons["Allow"]
        guard yes.waitForExistence(timeout: 20) else { return }
        take("asks")
        yes.tap()
        pause(1)
    }

    /// Something for the app to do, see act() in ios/App/Demo.swift. A busy Mac can take a while.
    private func tell(_ line: String) {
        try? line.write(toFile: folder + "/todo", atomically: true, encoding: .utf8)
        for _ in 0..<600 where FileManager.default.fileExists(atPath: folder + "/todo") { pause(0.2) }
        XCTAssertFalse(FileManager.default.fileExists(atPath: folder + "/todo"), "the app didn't do: " + line)
    }

    /// Notifications from CI/pushes.py, each after so many seconds
    private func push(_ list: [(name: String, seconds: Int)]) {
        for p in list { tell("alert \(folder)/push-\(p.name).json \(p.seconds)") }
        tell("alerts")
    }

    private func alert(_ words: String) -> XCUIElement {
        home.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS[c] %@", words)).firstMatch
    }

    private func lock() { XCUIDevice.shared.perform(NSSelectorFromString("pressLockButton")) }

    // MARK: -

    func test1Typing() {
        let app = start(["NEFIMA_PAGE": folder + "/page.html", "NEFIMA_GO": "#/u/u_mila"], wait: 5)
        let newest = app.webViews.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", "video call tonight")).firstMatch
        XCTAssertTrue(newest.waitForExistence(timeout: 60), "the chat didn't open")
        let field = app.webViews.textViews.firstMatch
        field.tap()
        let tip = app.buttons["Continue"]       // Apple's "Speed up your typing", once on every new iPhone
        if tip.waitForExistence(timeout: 3) { tip.tap() }
        pause(2)
        take("typing")
        XCTAssertLessThanOrEqual(newest.frame.maxY, field.frame.minY, "the newest message is behind the keyboard")
    }

    func test2Notifications() {
        let app = start(["NEFIMA_LOGIN": folder + "/messages.json", "NEFIMA_PAGE": folder + "/empty.html", "NEFIMA_PEOPLE": "Mila Jansen", "NEFIMA_FACES": folder + "/face0.jpg"])
        allow()
        push([("message", 10), ("group", 50), ("message2", 51), ("missed", 52), ("news", 53)])
        XCUIDevice.shared.press(.home)
        app.terminate()                         // Nefima is closed from here on
        XCTAssertTrue(alert("Mila Jansen").waitForExistence(timeout: 30), "no banner")
        pause(1.5)
        take("alert-banner")
        pause(6)
        lock()
        XCTAssertTrue(alert("BBC News").waitForExistence(timeout: 90), "nothing on the lock screen")
        pause(2)
        home.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.33)).tap()        // wakes the screen
        pause(1.5)
        take("alert-lockscreen")
        // A finger that stays on a notification opens it. They lie on top of each other, so the first time only spreads them out.
        for (who, name) in [("BBC News", "alert-list"), ("BBC News", "alert-news"), ("Noor", "alert-open")] where alert(who).exists {
            alert(who).press(forDuration: 1.2)
            pause(2)
            take(name)
            if name == "alert-list" {
                for other in ["Noor", "Missed"] { XCTAssertTrue(alert(other).exists, "not on the lock screen: " + other) }
                continue
            }
            home.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.97)).tap()        // closes it again
            pause(1.5)
        }
    }

    /// A tap on a notification opens the chat.
    func test3Tapping() throws {
        for _ in 0..<2 {                        // the last test ended on the lock screen
            XCUIDevice.shared.press(.home)
            pause(1)
        }
        _ = start(["NEFIMA_PAGE": folder + "/page.html", "NEFIMA_GO": "#/news"], wait: 5)
        push([("message", 10)])
        XCUIDevice.shared.press(.home)
        XCTAssertTrue(alert("Mila Jansen").waitForExistence(timeout: 30), "no banner")
        alert("Mila Jansen").tap()
        pause(3)
        take("alert-tapped")
        let state = try JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: folder + "/state.json"))) as? [String: Any]
        XCTAssertEqual(state?["page"] as? String, "#/u/u_mila")
    }
}
