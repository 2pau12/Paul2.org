import XCTest

/// Real calls between the app and the website, both ways. ios/CI/calltest.sh starts a server, opens the website in Chrome
/// (CI/browser.cjs: Mila) and runs this (the app: Paul). Both keep writing down how their call is doing.
final class CallTests: XCTestCase {
    private let folder = ProcessInfo.processInfo.environment["CALLTEST"] ?? NSTemporaryDirectory()
    private let pictures = ProcessInfo.processInfo.environment["PICTURES"] ?? NSTemporaryDirectory()

    private func read(_ name: String) -> [String: Any] {
        FileManager.default.contents(atPath: folder + "/" + name).flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] } ?? [:]
    }

    private var browser: [String: Any] { read("seen.json") }
    private var phone: [String: Any] { read("phone.json") }
    private func number(_ from: [String: Any], _ name: String) -> Int { (from[name] as? NSNumber)?.intValue ?? 0 }
    private func browser(does what: String) { try? what.write(toFile: folder + "/do", atomically: true, encoding: .utf8) }
    private func pause(_ s: TimeInterval) { RunLoop.current.run(until: Date().addingTimeInterval(s)) }

    private func take(_ name: String) {
        let device = (ProcessInfo.processInfo.environment["SIMULATOR_DEVICE_NAME"] ?? "device").replacingOccurrences(of: " ", with: "")
        try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: pictures + "/" + device + "-real-" + name + ".png"))
    }

    private func expect(_ what: String, within seconds: TimeInterval = 25, _ happened: () -> Bool) {
        let end = Date().addingTimeInterval(seconds)
        while !happened() {
            if Date() > end {
                take("lost")
                return XCTFail("CALL didn't happen: \(what). Browser: \(browser). App: \(phone)")
            }
            pause(0.3)
        }
        print("CALL \(what). Browser: \(browser). App: \(phone)")
    }

    func testCalls() {
        continueAfterFailure = false
        let mila = (read("mila.json")["record"] as? [String: Any])?["id"] as? String ?? ""
        let app = XCUIApplication()
        app.launchEnvironment = ["NEFIMA_LANG": "en", "NEFIMA_API": "https://localhost:8443", "NEFIMA_PAGE": folder + "/live.html", "NEFIMA_LOGIN": folder + "/paul.json",
                                 "NEFIMA_STATS": folder + "/phone.json", "NEFIMA_GO": "#/u/" + mila]
        app.launch()
        let allow = XCUIApplication(bundleIdentifier: "com.apple.springboard").buttons["Allow"]
        if allow.waitForExistence(timeout: 10) { allow.tap() }
        let page = app.webViews.firstMatch
        expect("the chat with Mila is open") { page.buttons["Voice call"].exists }

        // the website calls, the app rings and picks up
        browser(does: "call")
        expect("the app rings") { app.buttons["Accept"].exists }
        take("1-rings")
        app.buttons["Accept"].tap()
        expect("connected") { browser["state"] as? String == "connected" && phone["phase"] as? String == "talking" }
        expect("the app hears the browser") { number(phone, "audio in") > 4000 }
        expect("the browser hears the app") { number(browser, "audio") > 4000 }
        take("2-talking")
        app.buttons["Camera"].tap()
        expect("the browser sees the app's camera") { number(browser, "frames") > 10 }
        pause(1)
        take("3-camera")
        browser(does: "hangup")
        expect("over in the app, because the browser hung up") { phone["phase"] as? String == "none" }

        // the app calls with video, the website picks up
        expect("the chat is back") { page.buttons["Video call"].isHittable }
        page.buttons["Video call"].tap()
        expect("the browser rings") { browser["rings"] as? Bool == true }
        take("4-calling")
        browser(does: "answer")
        expect("they see each other") { number(browser, "frames") > 10 && number(phone, "frames") > 10 }
        pause(1)
        take("5-video")
        if !app.buttons["Hang up"].exists { app.tap() }      // the buttons hide after a few seconds
        app.buttons["Hang up"].tap()
        expect("over in the browser, because the app hung up") { browser["incall"] as? Bool == false && phone["phase"] as? String == "none" }
    }
}
