#if DEBUG
import UIKit

/// Puts the app in a certain state without a server, for screenshots and tests on the simulator (ios/CI/shots.sh).
/// NEFIMA_DEMO is one of incoming, incomingvideo, outgoing, voice, video, group, groupvideo, with "+small" to make the call small.
@MainActor
enum Demo {
    static func start() {
        let e = ProcessInfo.processInfo.environment
        if let l = e["NEFIMA_LANG"] { Store.language = l }
        guard let kind = e["NEFIMA_DEMO"], !kind.isEmpty else { return }
        let names = (e["NEFIMA_PEOPLE"] ?? "Mila Jansen,Noor El Amrani,Lucas Peeters").split(separator: ",").map(String.init)
        // file names of pictures, so calls look like they do with real accounts
        let faces = (e["NEFIMA_FACES"] ?? "").split(separator: ",", omittingEmptySubsequences: false).map(String.init)
        let people = names.enumerated().map { i, n in
            Person(id: "u_" + n.lowercased().filter(\.isLetter).prefix(4), name: n, avatar: i < faces.count ? faces[i] : "")
        }
        for p in people where !p.avatar.isEmpty { Pictures.put(UIImage(contentsOfFile: p.avatar), for: p.picture(small: false)) }
        let parts = kind.split(separator: "+").map(String.init)
        DispatchQueue.main.asyncAfter(deadline: .now() + (parts.count > 1 ? 4 : 0.5)) {
            CallCenter.shared.show(.demo(parts[0], people: people, group: e["NEFIMA_GROUP"] ?? "Weekend trip"))
            if parts.contains("small") { DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) { RootController.shared.minimize() } }
        }
    }
}
#endif
