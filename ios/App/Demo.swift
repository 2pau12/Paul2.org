#if DEBUG
import UIKit
import UserNotifications
import WebKit

/// Puts the app in a certain state without a server, for pictures and tests on the simulator (CI/simulator.py).
/// NEFIMA_DEMO    incoming, incomingvideo, outgoing, voice, video, group, groupvideo; "+small" makes the call small
/// NEFIMA_GO      a place in the page, like #/u/u_mila
/// NEFIMA_LOGIN   a file with the keys of an invented person (ios/Tests/messages.json), to try real notifications,
///                or with a login on a test server (CI/callserver.py)
/// NEFIMA_DO      a file to look for things to do in, see act()
/// NEFIMA_STATE   a file to write down how the page and the call are doing
@MainActor
enum Demo {
    static func start() {
        let e = ProcessInfo.processInfo.environment
        if let l = e["NEFIMA_LANG"] { Store.language = l }
        if let p = e["NEFIMA_GO"] { RootController.shared.page.open(p) }
        let names = (e["NEFIMA_PEOPLE"] ?? "Mila Jansen,Noor El Amrani,Lucas Peeters").split(separator: ",").map(String.init)
        // files with pictures, so it looks like it does with real accounts
        let faces = (e["NEFIMA_FACES"] ?? "").split(separator: ",", omittingEmptySubsequences: false).map(String.init)
        let people = names.enumerated().map { i, n in
            Person(id: "u_" + n.lowercased().filter(\.isLetter).prefix(4), name: n, avatar: i < faces.count && !faces[i].isEmpty ? "face\(i).jpg" : "")
        }
        for (i, p) in people.enumerated() where !p.avatar.isEmpty {
            for small in [true, false] { Pictures.put(UIImage(contentsOfFile: faces[i]), for: p.picture(small: small)) }
        }
        if let f = e["NEFIMA_LOGIN"] { login(f) }
        if let f = e["NEFIMA_STATE"] { report(URL(fileURLWithPath: f)) }
        if let f = e["NEFIMA_DO"] { obey(URL(fileURLWithPath: f)) }
        guard let kind = e["NEFIMA_DEMO"], !kind.isEmpty else { return }
        let parts = kind.split(separator: "+").map(String.init)
        DispatchQueue.main.asyncAfter(deadline: .now() + (parts.count > 1 ? 4 : 0.5)) {
            CallCenter.shared.show(.demo(parts[0], people: people, group: e["NEFIMA_GROUP"] ?? "Weekend trip"))
            if parts.contains("small") { DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) { RootController.shared.minimize() } }
        }
    }

    private static func login(_ file: String) {
        let id = "bbbbbbbbbbbbbbb"
        guard let d = FileManager.default.contents(atPath: file), let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else { return }
        if o["token"] != nil { return Store.login = o }
        guard let keys = (o["people"] as? [String: Any])?[id] as? [String: Any] else { return }
        Store.login = ["token": "", "record": ["id": id, "pubkey": keys["pub"] ?? ""]]
        Store.setSecret("keys-" + id, try? JSONSerialization.data(withJSONObject: keys))
        for (i, n) in (o["names"] as? [[String: String]] ?? []).enumerated() { Store.setGroupKey("group\(i)", n["key"] ?? "") }
        Task { _ = await Alerts.shared.ask() }
    }

    private static var web: WKWebView? { RootController.shared.page.view as? WKWebView }

    private static func report(_ file: URL) {
        Task {
            while true {
                var now = await CallCenter.shared.current?.counts() ?? ["phase": "none"]
                now["page"] = (try? await web?.evaluateJavaScript("document.querySelector('#app,#auth')?location.hash||'#':''")) as? String ?? ""
                try? JSONSerialization.data(withJSONObject: now).write(to: file, options: .atomic)
                try? await Task.sleep(nanoseconds: 300_000_000)
            }
        }
    }

    private static func obey(_ file: URL) {
        Task {
            while true {
                try? await Task.sleep(nanoseconds: 200_000_000)
                guard let line = try? String(contentsOf: file, encoding: .utf8) else { continue }
                await act(line)
                try? FileManager.default.removeItem(at: file)       // done
            }
        }
    }

    private static func act(_ line: String) async {
        let what = String(line.prefix { $0 != " " }), rest = String(line.dropFirst(what.count + 1))
        let root = RootController.shared, calls = CallCenter.shared
        switch what {
        case "go": root.page.open(rest)
        case "js": web?.evaluateJavaScript(rest, completionHandler: nil)
        case "answer": calls.current.map(calls.answer)
        case "hangup": calls.current.map(calls.hangUp)
        case "camera": if let c = calls.current { Task { await c.turnCamera(!c.cameraOn) } }
        case "alert": await alert(rest)
        case "alerts": await sendAlerts()
        case "reply":       // as if typed under a notification: "reply u:<person> <text>"
            let chat = String(rest.prefix { $0 != " " })
            do { try await Outbox.send(String(rest.dropFirst(chat.count + 1)), to: chat) } catch { NSLog("Nefima demo: reply not sent: %@", "\(error)") }
        case "up", "side": root.view.window?.windowScene?.requestGeometryUpdate(.iOS(interfaceOrientations: what == "up" ? .portrait : .landscapeRight))
        default: NSLog("Nefima demo: I don't know %@", line)
        }
    }

    private static var alerts: [(content: UNNotificationContent, seconds: Double)] = []

    /// "alert <file> <seconds>": a notification (CI/pushes.py), filled in by the helper in Notify/. iOS doesn't start that
    /// helper on a simulator, so its work is done here. After "alerts" iOS shows them, each after its own number of seconds.
    private static func alert(_ line: String) async {
        let p = line.split(separator: " ").map(String.init)
        guard p.count == 2, let seconds = Double(p[1]), let d = FileManager.default.contents(atPath: p[0]),
              let push = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
              let text = (push["aps"] as? [String: Any])?["alert"] as? [String: String] else { return NSLog("Nefima demo: no notification in %@", line) }
        let c = UNMutableNotificationContent()
        c.title = text["title"] ?? ""
        c.body = text["body"] ?? ""
        c.sound = .default
        c.userInfo = push
        alerts.append((await NotificationService.fill(c), seconds))
    }

    private static func sendAlerts() async {
        for a in alerts {
            let later = UNTimeIntervalNotificationTrigger(timeInterval: a.seconds, repeats: false)
            try? await UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: UUID().uuidString, content: a.content, trigger: later))
        }
        alerts = []
    }
}
#endif
