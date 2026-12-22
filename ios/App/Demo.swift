#if DEBUG
import UIKit

/// Puts the app in a certain state without a server, for pictures and tests on the simulator (ios/Pictures).
/// NEFIMA_DEMO    incoming, incomingvideo, outgoing, voice, video, group, groupvideo; "+small" makes the call small
/// NEFIMA_GO      a place in the page, like #/u/u_mila
/// NEFIMA_LOGIN   a file with the keys of an invented person (ios/Tests/messages.json), to try real notifications,
///                or with a login on a test server (CI/callserver.py)
/// NEFIMA_STATS   a file to write down how the call is doing (ios/CallTest)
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
        if let f = e["NEFIMA_STATS"] { watch(URL(fileURLWithPath: f)) }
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

    private static func watch(_ file: URL) {
        Task {
            while true {
                let now = await CallCenter.shared.current?.counts() ?? ["phase": "none"]
                try? JSONSerialization.data(withJSONObject: now).write(to: file, options: .atomic)
                try? await Task.sleep(nanoseconds: 400_000_000)
            }
        }
    }
}
#endif
