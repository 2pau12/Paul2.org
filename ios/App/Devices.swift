import CryptoKit
import UIKit

/// Tells the server where this iPhone or iPad can be reached: one address for calls, one for notifications.
@MainActor
final class Devices {
    static let shared = Devices()

    var alertToken: String? = Store.defaults.string(forKey: "token.alert") {
        didSet { keep("token.alert", alertToken, oldValue) }
    }
    var callToken: String? = Store.defaults.string(forKey: "token.call") {
        didSet { keep("token.call", callToken, oldValue) }
    }

    /// This installation. Only the server and this app know it.
    private let id: String = {
        if let s = Store.defaults.string(forKey: "device") { return s }
        let s = UUID().uuidString.lowercased().replacingOccurrences(of: "-", with: "")
        Store.defaults.set(s, forKey: "device")
        return s
    }()

    /// The key our server locks every call and notification for this device with
    private func lock() -> String {
        if let s = Store.secret("push").flatMap({ String(data: $0, encoding: .utf8) }), s.count == 32 { return s }
        let letters = Array("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789")
        let s = String((0..<32).map { _ in letters.randomElement()! })     // Swift's own random numbers are safe for keys
        Store.setSecret("push", Data(s.utf8))
        return s
    }

    private var work: Task<Void, Never>?

    private func keep(_ name: String, _ new: String?, _ old: String?) {
        guard new != old else { return }
        Store.defaults.set(new, forKey: name)
        sync()
    }

    /// Sends the addresses when something changed, and once a day so the server knows this device is still in use.
    func sync() {
        work?.cancel()
        work = Task {
            try? await Task.sleep(nanoseconds: 700_000_000)
            guard !Task.isCancelled, let me = Store.myID, alertToken != nil || callToken != nil else { return }
            #if DEBUG
            let place = "sandbox"
            #else
            let place = "production"
            #endif
            let alerts = await Alerts.shared.state() == "on"
            let body: [String: Any] = ["device": id, "alert": alerts ? alertToken ?? "" : "", "call": callToken ?? "", "seal": lock(), "place": place, "lang": Store.language,
                                       "app": PageController.version, "model": UIDevice.current.userInterfaceIdiom == .pad ? "iPad" : "iPhone"]
            let all = me + "|" + String(Int(Date().timeIntervalSince1970 / 86400)) + "|" + body.sorted { $0.key < $1.key }.map { "\($0.value)" }.joined(separator: "|")
            let now = Data(SHA256.hash(data: Data(all.utf8))).hex
            guard now != Store.defaults.string(forKey: "device.told") else { return }
            if (try? await API.send("/api/p2/push/ios", "POST", body, retry: 6)) != nil { Store.defaults.set(now, forKey: "device.told") }
        }
    }

    /// Logged out: no calls and messages on this device any more. Works without a login, the device number is enough.
    func forget() {
        work?.cancel()
        Store.defaults.removeObject(forKey: "device.told")
        Background.run { [id] in _ = try? await API.send("/api/p2/push/ios/off", "POST", ["device": id], retry: 4, token: nil) }
    }
}
