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
        for name in ["D made in the page", "A inline", "K small page", "L small page over to Safari", "F webcal", "G over to Safari", "C attachment", "E https", "H new tab", "B download word", "I no name", "J https with download word"] {
            let short = name.replacingOccurrences(of: " ", with: "-")
            calendar.terminate()
            safari.terminate()
            pause(1)
            XCUIDevice.shared.system.open(URL(string: "http://localhost:8141/test/ways.html")!)
            let link = safari.webViews.links[name].firstMatch
            guard link.waitForExistence(timeout: 60) else { say("NOT: the page is there for \(name): " + labels().joined(separator: ", ")); take("nothing"); continue }
            pause(1)
            link.tap()
            for round in 1...3 {
                let began = Date()
                var hit = ""
                while hit.isEmpty && Date().timeIntervalSince(began) < 30 {
                    pause(1)
                    hit = labels().first(where: { l in ["View", "Download", "Open", "Allow", "Continue"].contains(l) || l.hasPrefix("Add") || l.hasPrefix("Subscribe") }) ?? ""
                }
                let time = Int(Date().timeIntervalSince(began))
                let result: String = hit.isEmpty ? "NOTHING in 30 s" : "\(hit) after \(time) s"
                let all: String = labels().joined(separator: ", ")
                say("\(name) | \(round) | \(result) | \(all)")
                take(short + (round == 1 ? "" : "-\(round)"))
                guard !hit.isEmpty, let b = [safari, calendar, phone].filter({ $0.state == .runningForeground }).map({ $0.buttons[hit].firstMatch }).first(where: { $0.exists }) else { break }
                b.tap()
                pause(3)
                if hit.hasPrefix("Add") { say("\(name) | after \(hit) | " + labels().joined(separator: ", ")); take(short + "-added"); break }
            }
        }
        safari.terminate()
        calendar.activate()
        pause(6)
        for _ in 0..<3 { if let b = ["Continue", "Allow", "Not Now", "Don’t Allow", "OK"].flatMap({ [calendar.buttons[$0].firstMatch, phone.buttons[$0].firstMatch] }).first(where: { $0.exists }) { b.tap(); pause(3) } }
        take("calendar")
        say("in the calendar: " + words(calendar).filter { $0.contains("Way ") }.joined(separator: " | "))
        say("END")
    }

    private let calendar = XCUIApplication(bundleIdentifier: "com.apple.mobilecal")

    /// Everything that can be read in an app right now, from one picture of it, so that nothing can vanish in between.
    private func words(_ app: XCUIApplication, _ kinds: Set<XCUIElement.ElementType>? = nil) -> [String] {
        guard app.state == .runningForeground, let top = try? app.snapshot() else { return [] }
        var out: [String] = []
        var todo: [XCUIElementSnapshot] = [top]
        while let e = todo.popLast() {
            if !e.label.isEmpty && (kinds == nil || kinds!.contains(e.elementType)) { out.append(e.label) }
            todo.append(contentsOf: e.children)
        }
        return out
    }

    private func labels() -> [String] {
        let kinds = Set<XCUIElement.ElementType>([.button, .alert])
        return words(safari, kinds) + words(calendar, kinds) + Array(words(phone, kinds).prefix(12))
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

    /// Types as soon as something takes the keys. Without that the whole run would end here.
    private func type(_ s: String) {
        let ready = safari.descendants(matching: .any).matching(NSPredicate(format: "hasKeyboardFocus == true")).firstMatch
        if ready.waitForExistence(timeout: 8) { return safari.typeText(s) }
        say("NOT: the keyboard is there for \"\(s)\" -> " + ask("return [document.activeElement.tagName, document.activeElement.id, document.querySelector('#search').open, over.up.isOpen];"))
        take("no-keyboard")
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
        tap(".look .bar > .pill")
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
        ask("over.select(null); over.goLive(); return true;")
        tap("#t-me")
        pause(3)
        let here = numbers(ask("const e = over.earth(), S = over.S, low = document.querySelector('#sheet').getBoundingClientRect().top - 40; for (const o of S.over) { const v = e.satAt(o.i), p = v && e.at(e.flat(v)); if (p && !p.hidden && p.x > 40 && p.x < innerWidth - 80 && p.y > 90 && p.y < low) return [p.x, p.y]; } return [];"))
        if here.count == 2 {
            point(here[0], here[1]).tap()
            pause(2)
            check("a tap on a satellite opens it", "return !!over.S.sel && over.S.sel.kind === 'sat' || over.S.sel;")
            take("satellite")
            ask("over.select(null); await nap(1500); return true;")
        }
        point(110, 170).press(forDuration: 0.9)
        pause(1.5)
        check("a long press opens the place there", "return !!over.S.sel && over.S.sel.kind === 'place' || over.S.sel;")
        take("place")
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

    /// Takes something on the card with the finger, pulls it that far, and gives back how far up the card is then.
    private func pull(_ q: String, _ by: CGFloat) -> Double {
        let r = numbers(ask("const e = [...document.querySelectorAll('\(q)')].find((b) => b.checkVisibility()); if (!e) return []; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, Math.max(r.top, 0) + Math.min(r.height / 2, 24)];"))
        guard r.count == 2 else { return -1 }
        drag(point(r[0], r[1]), point(r[0], r[1] + by))
        return Double(ask("return document.querySelector('#scroll').scrollTop;")) ?? -1
    }

    private func rest() { ask("const s = document.querySelector('#scroll'); s.scrollTop = 0; await nap(500); return s.scrollTop;") }

    /// The card over the map: it comes up with a finger, wherever that takes it, and goes down again.
    private func sheet() {
        tap("#tabs [data-tab=sats]")
        pause(2)
        for q in ["#head", "#up-go", "#see"] {
            rest()
            let y = pull(q, -330)
            say((y > 200 ? "OK:  " : "NOT: ") + "a finger on \(q) pulls the card up -> \(y)")
        }
        take("pulled-up")
        let y = pull("#head", 420)
        say((y >= 0 && y < 80 ? "OK:  " : "NOT: ") + "and down again -> \(y)")
        rest()
        safari.webViews.firstMatch.swipeUp(velocity: .fast)
        pause(2)
        say("after a quick swipe: " + ask("const s = document.querySelector('#scroll'); return [s.scrollTop, document.querySelector('#space').offsetHeight, s.scrollHeight - s.clientHeight];"))
        rest()
        ask("const s = document.querySelector('#sheet'); window.far = [0, 0]; const f = () => { far = [Math.max(far[0], s.scrollLeft), Math.min(far[1], s.scrollLeft)]; requestAnimationFrame(f); }; f(); return true;")
        drag(point(330, 500), point(60, 505))
        drag(point(60, 500), point(330, 505))
        check("sideways it stays where it is", "return far[0] <= 1 && far[1] >= 0 && document.querySelector('#scroll').scrollTop < 40 || [far, document.querySelector('#scroll').scrollTop];")
        rest()
    }

    /// The same with other rules, to know why it works, and what else would.
    private func ways() {
        let all = [
            ("without the pixel", "sheet.style.overflow = 'visible';"),
            ("the pixel, open up and down too", "sheet.style.overflowY = 'auto';"),
            ("no touch goes through to the map", "sheet.style.overflow = 'visible'; sc.style.pointerEvents = 'auto';"),
            ("cut off above the card", "sheet.style.overflow = 'visible'; sc.style.pointerEvents = 'auto'; sc.style.clipPath = 'inset(' + (document.querySelector('#space').offsetHeight - 14) + 'px 0 0 0)';"),
        ]
        for (name, css) in all {
            ask("const sc = document.querySelector('#scroll'), sheet = document.querySelector('#sheet'); sc.removeAttribute('style'); sheet.removeAttribute('style'); \(css) sc.scrollTop = 0; await nap(600); window.was = over.earth().map.getCenter().lng; return true;")
            say("\(name): by the headline \(pull("#head", -330))")
            rest()
            say("\(name): by the button \(pull("#up-go", -330))")
            rest()
            drag(point(260, 150), point(110, 200))
            say("\(name): a finger on the map moves it by " + ask("return [over.earth().map.getCenter().lng - was, document.querySelector('#scroll').scrollTop];"))
        }
        ask("for (const q of ['#scroll', '#sheet']) document.querySelector(q).removeAttribute('style'); over.select(null); return true;")
        rest()
        tap("#t-me")
        pause(3)
    }

    /// The other things that move under a finger: the way up to space, and the list of the search.
    private func space() {
        tap("#up-go")
        pause(2)
        let was = ask("return words('#up-n');")
        drag(point(200, 250), point(200, 600))
        check("a finger pulls the way up to space", "return over.up.isOpen && words('#up-n') !== \(was) || words('#up-n');")
        take("space")
        tap("#up-x")
        pause(1)
        tap("#find")
        pause(1.5)
        type("a")
        pause(2)
        drag(point(180, 330), point(180, 140))
        check("a finger moves the list of the search", "const s = [document.querySelector('#search'), document.querySelector('#hits')].map((e) => e.scrollTop); return Math.max(...s) > 60 || s;")
        ask("document.querySelector('#search').close(); return true;")
        pause(1)
    }

    private func search() {
        tap("#find")
        pause(1.5)
        type("paris")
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
        type("somebody")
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
        take("remind-me")
        check("it asks which calendar", "const w = words('#remind') || ''; return w.includes('Apple Calendar') || w;")
        let calendar = XCUIApplication(bundleIdentifier: "com.apple.mobilecal")
        let add = NSPredicate(format: "label BEGINSWITH[c] 'add' OR label BEGINSWITH[c] 'subscribe'")
        for name in ["file", "app"] { // first the file from our server, then the way through the Calendar app
            tap("#remind .softs a")
            pause(6)
            take("remind-me-\(name)")
            let found = [safari, calendar, phone].filter { $0.state == .runningForeground }.flatMap { $0.buttons.matching(add).allElementsBoundByIndex }
            say((found.isEmpty ? "NOT: " : "OK:  ") + "the \(name) opens a calendar, buttons: " + found.map { $0.label }.joined(separator: ", ") + ", the Calendar app is in front: \(calendar.state == .runningForeground)")
            found.first?.tap()
            answer(true, "calendar-\(name)", 6)
            pause(2)
            take("remind-me-\(name)-saved")
            safari.activate()
            pause(2)
        }
        tap("#remind .main")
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
        tap(".look .bar > .pill")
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
