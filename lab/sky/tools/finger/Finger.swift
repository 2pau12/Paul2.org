import UIKit
import XCTest

/// A finger on Oradaro, in the Safari of a simulated iPhone: taps, drags, types, and answers what the iPhone asks.
/// ../safari.py builds and starts it, runs its questions inside the page and prints what it says and its pictures.
final class Finger: XCTestCase {
    private let folder = ProcessInfo.processInfo.environment["FOLDER"] ?? NSTemporaryDirectory()
    private let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
    private let phone = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    private var asked = 0
    private var shots = 0
    private var zero = CGPoint.zero // where the page begins on the screen

    func testAll() {
        continueAfterFailure = true
        guard find() else { return }
        lookUp()
        map()
        planes()
        sheet()
        search()
        login()
        remind()
        no()
        say("END")
    }

    // MARK: what it can do

    private func pause(_ s: TimeInterval) { RunLoop.current.run(until: Date().addingTimeInterval(s)) }
    private func say(_ s: String) { print("FINGER " + s.replacingOccurrences(of: "\n", with: " | ")) }

    /// Runs a step in the page and gives back what it returns, as JSON. "!again" closes Safari completely and opens the page anew.
    @discardableResult private func ask(_ code: String, _ most: TimeInterval = 70) -> String {
        asked += 1
        let question = "\(folder)/finger/ask-\(asked)", answer = "\(folder)/finger/answer-\(asked)"
        try? code.write(toFile: question, atomically: true, encoding: .utf8)
        let end = Date().addingTimeInterval(most)
        while Date() < end {
            if let s = try? String(contentsOfFile: answer, encoding: .utf8) { return s }
            pause(0.15)
        }
        return "no answer"
    }

    private func check(_ what: String, _ code: String) {
        let got = ask(code)
        say(got == "true" ? "OK:  " + what : "NOT: " + what + " -> " + got)
    }

    private func take(_ name: String) {
        shots += 1
        let file = String(format: "%02d-%@.png", 50 + shots, name)
        try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: folder + "/" + file))
    }

    private func numbers(_ s: String) -> [CGFloat] {
        let list = (try? JSONSerialization.jsonObject(with: Data(s.utf8))) as? [Double]
        return (list ?? []).map { CGFloat($0) }
    }

    /// The page counts from its own corner, the finger from that of the screen. How far apart are they?
    @discardableResult private func find() -> Bool {
        safari.activate() // safari.py may have started it anew
        let b = safari.webViews.buttons["Look up"].firstMatch
        guard b.waitForExistence(timeout: 90) else {
            say("NOT: the finger finds the page -> " + String(safari.debugDescription.prefix(2500)))
            take("not-found")
            return false
        }
        let r = numbers(ask("const r = document.querySelector('#look-1').getBoundingClientRect(); return [r.left, r.top];"))
        guard r.count == 2 else { say("NOT: the page answers"); return false }
        zero = CGPoint(x: b.frame.minX - r[0], y: b.frame.minY - r[1])
        say("the page begins at \(Int(zero.x)), \(Int(zero.y)) on a screen of \(Int(safari.frame.width)) x \(Int(safari.frame.height))")
        return true
    }

    private func point(_ x: CGFloat, _ y: CGFloat) -> XCUICoordinate {
        safari.coordinate(withNormalizedOffset: CGVector(dx: 0, dy: 0)).withOffset(CGVector(dx: zero.x + x, dy: zero.y + y))
    }

    private func drag(_ a: XCUICoordinate, _ b: XCUICoordinate) {
        a.press(forDuration: 0.05, thenDragTo: b)
        pause(1.5)
    }

    @discardableResult private func tap(_ q: String) -> Bool {
        let code = "const e = [...document.querySelectorAll('\(q)')].find((b) => b.checkVisibility()); if (!e) return []; e.scrollIntoView({ block: 'center' }); await nap(800); const r = e.getBoundingClientRect(), v = visualViewport; return [r.left + r.width / 2 - v.offsetLeft, r.top + r.height / 2 - v.offsetTop];"
        let r = numbers(ask(code))
        guard r.count == 2 else { say("NOT: there is something to tap: " + q); return false }
        point(r[0], r[1]).tap()
        pause(1)
        return true
    }

    /// Answers everything the iPhone asks and writes down what it was. Gives back how many questions came.
    @discardableResult private func answer(_ yes: Bool, _ name: String, _ most: TimeInterval = 25) -> Int {
        let words = yes ? ["Allow While Using App", "Allow"] : ["Don’t Allow", "Don't Allow", "Cancel"]
        var n = 0
        var end = Date().addingTimeInterval(most)
        while Date() < end {
            for app in [phone, safari] {
                guard let b = words.map({ app.buttons[$0].firstMatch }).first(where: { $0.exists }) else { continue }
                n += 1
                let text = app.alerts.firstMatch.exists ? app.alerts.firstMatch.staticTexts.allElementsBoundByIndex.map { $0.label }.joined(separator: " / ") : "(no text found)"
                say("asked: \(text) -> \(b.label)")
                take("\(name)-asks-\(n)")
                b.tap()
                pause(1.5)
                end = Date().addingTimeInterval(8)
            }
            pause(0.3)
        }
        return n
    }

    // MARK: what it does

    private func lookUp() {
        tap("#look-1")
        say("questions after the first tap on Look up: \(answer(true, "look"))")
        pause(1)
        take("look-up")
        check("a tap opens the sky, and the screen stays on", "const q = { open: over.look.isOpen, awake: over.look.awake }; return q.open && q.awake || q;")
        check("then the exact spot is known", "try { await until(() => over.S.how === 'gps', 20000); } catch {} return over.S.how === 'gps' && over.S.acc < 200 || { how: over.S.how, acc: over.S.acc, says: words('#spot-msg') };")
        let before = ask("return words('.look .where');")
        drag(point(300, 260), point(90, 330))
        check("one finger turns the sky", "return words('.look .where') !== \(before) || words('.look .where');")
        safari.webViews.firstMatch.pinch(withScale: 1.7, velocity: 1)
        pause(1)
        check("two fingers don't zoom the page", "return visualViewport.scale === 1 && over.look.isOpen || visualViewport.scale;")
        take("look-up-turned")
        tap(".look > .pill")
        check("Close closes it, and the screen may go dark again", "return !over.look.isOpen && !over.look.awake || [over.look.isOpen, over.look.awake];")
        pause(2)
        take("my-spot")
    }

    private func map() {
        ask("const m = over.earth().map; window.was = [m.getCenter().lng, m.getZoom()]; return true;")
        drag(point(260, 150), point(110, 200))
        check("one finger moves the map", "const x = over.earth().map.getCenter().lng; return Math.abs(x - was[0]) > .2 || [was[0], x];")
        safari.webViews.firstMatch.pinch(withScale: 1.8, velocity: 1.5)
        pause(2)
        check("two fingers bring the map closer, not the page", "const z = over.earth().map.getZoom(); return z > was[1] + .3 && visualViewport.scale === 1 || [was[1], z, visualViewport.scale];")
        point(200, 200).doubleTap()
        pause(1.5)
        check("two quick taps don't zoom the page", "return visualViewport.scale === 1 || visualViewport.scale;")
        take("map-by-hand")
        ask("over.select(null); return true;")
        tap("#t-me")
        pause(3)
    }

    private func planes() {
        tap("#tabs [data-tab=planes]")
        check("a tap opens the planes", "try { await until(() => over.S.planes.state === 'live' && document.querySelector('#planes button'), 40000); } catch {} return document.documentElement.dataset.page === 'planes' && !!document.querySelector('#planes button') || [document.documentElement.dataset.page, over.S.planes.state];")
        guard tap("#planes button") else { return }
        pause(3)
        check("a tap in the list opens a plane", "return !!over.S.sel && over.S.sel.kind === 'plane' || over.S.sel;")
        take("plane")
        if ask("return document.querySelector('#card-way').checkVisibility();") == "true" {
            tap("#card-way")
            pause(3)
            take("whole-way")
        }
        tap("#card-x")
        pause(3)
        check("Back closes it", "return !over.S.sel || over.S.sel;")
        take("after-back")
    }

    private func sheet() {
        tap("#tabs [data-tab=sats]")
        pause(2)
        drag(point(200, 600), point(200, 230))
        check("a finger pulls the page up", "const y = document.querySelector('#scroll').scrollTop; return y > 120 || y;")
        take("pulled-up")
        drag(point(200, 230), point(200, 630))
        check("and down again", "const y = document.querySelector('#scroll').scrollTop; return y < 80 || y;")
    }

    private func search() {
        tap("#find")
        pause(1.5)
        safari.typeText("paris")
        pause(3)
        take("search")
        check("typing finds Paris, and the page doesn't zoom", "return /^Paris/.test(words('#hits') || '') && visualViewport.scale === 1 || { hits: (words('#hits') || '').slice(0, 80), typed: document.querySelector('#q').value, zoom: visualViewport.scale };")
        tap("#hits button")
        pause(6)
        take("paris")
        check("the sky above Paris stays, also with the location on", "return over.S.town === 'Paris' && Math.abs(over.S.spot.lat - 48.86) < .2 || [over.S.town, over.S.how, over.S.spot.lat];")
    }

    private func login() {
        tap("#tabs [data-tab=more]")
        pause(1.5)
        tap("#tab-more .acc")
        pause(1.5)
        tap("#account input")
        safari.typeText("somebody")
        pause(1)
        take("log-in")
        check("typing a name, and the page doesn't zoom", "const i = document.querySelector('#account input'); return i.value === 'somebody' && visualViewport.scale === 1 || { value: i.value, zoom: visualViewport.scale };")
        ask("document.activeElement.blur(); await nap(900); return true;")
        tap("#account button")
        check("Close closes it", "return !document.querySelector('#account').open;")
    }

    private func remind() {
        tap("#tabs [data-tab=sats]")
        pause(1)
        guard ask("const b = [...document.querySelectorAll('#next button.text')].find((q) => q.textContent === 'Remind me'); if (b) b.id = 'finger-r'; return !!b;") == "true" else { return say("no pass to be reminded of now") }
        tap("#finger-r")
        pause(5)
        take("remind-me")
        let add = safari.buttons["Add To Calendar"].firstMatch
        if add.exists { add.tap() } else { safari.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.94)).tap() }
        answer(true, "calendar", 6)
        pause(2)
        take("remind-me-saved")
    }

    /// Somebody says no to everything. Can they still look around, and are they asked again?
    private func no() {
        ask("!again forget", 260)
        guard find() else { return }
        tap("#look-1")
        say("questions, all answered with no: \(answer(false, "no"))")
        take("look-up-without")
        check("it says how to go on", "const w = words('.look .hint') || ''; return /drag/i.test(w) || w;")
        pause(8)
        take("look-up-without-later")
        tap(".look > .pill")
        tap("#look-1")
        say("questions at the second tap: \(answer(false, "no-again", 12))")
        ask("!again", 260)
        guard find() else { return }
        tap("#look-1")
        say("questions after Safari was closed completely: \(answer(true, "again", 20))")
        pause(1)
        take("look-up-again")
    }
}
