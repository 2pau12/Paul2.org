import CryptoKit
import Foundation
import Security

/// What the app and its notification helper both need.
/// The login and the chat keys are in the Keychain: shared by the two, readable once the phone has been unlocked after
/// a restart (a call or a message can come in while it is locked), and never copied to a backup or another device.
/// Small settings are in the app group.
enum Store {
    static let group = "group.com.nefima.app"
    static let defaults = UserDefaults(suiteName: group) ?? .standard

    // MARK: Keychain

    private static func query(_ name: String, shared: Bool) -> [CFString: Any] {
        var q: [CFString: Any] = [kSecClass: kSecClassGenericPassword, kSecAttrService: "nefima", kSecAttrAccount: name]
        if shared { q[kSecAttrAccessGroup] = group }
        return q
    }

    static func secret(_ name: String) -> Data? {
        for shared in [true, false] {
            var q = query(name, shared: shared)
            q[kSecReturnData] = true
            var out: CFTypeRef?
            let code = SecItemCopyMatching(q as CFDictionary, &out)
            if code == errSecSuccess { return out as? Data }
            // a test build without the shared group falls back to the app's own Keychain
            if code != errSecMissingEntitlement { return nil }
        }
        return nil
    }

    /// After a restart nothing here can be read until somebody types the code of the phone. A call can come in before that.
    static var closed: Bool {
        var q = query("push", shared: true)
        q[kSecReturnData] = true
        return SecItemCopyMatching(q as CFDictionary, nil) == errSecInteractionNotAllowed
    }

    static func setSecret(_ name: String, _ value: Data?) {
        for shared in [true, false] {
            let q = query(name, shared: shared)
            guard let value else {
                if SecItemDelete(q as CFDictionary) != errSecMissingEntitlement { return }
                continue
            }
            let change: [CFString: Any] = [kSecValueData: value, kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]
            var code = SecItemUpdate(q as CFDictionary, change as CFDictionary)
            if code == errSecItemNotFound {
                code = SecItemAdd(q.merging(change) { $1 } as CFDictionary, nil)
            }
            if code != errSecMissingEntitlement { return }
        }
    }

    static func wipeSecrets() {
        for shared in [true, false] {
            var q: [CFString: Any] = [kSecClass: kSecClassGenericPassword, kSecAttrService: "nefima"]
            if shared { q[kSecAttrAccessGroup] = group }
            SecItemDelete(q as CFDictionary)
        }
    }

    // MARK: the login

    /// The login exactly as the web part keeps it: {"token": …, "record": {…}}
    static var login: [String: Any]? {
        get { secret("login").flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] } }
        set { setSecret("login", newValue.flatMap { try? JSONSerialization.data(withJSONObject: $0) }) }
    }

    static var token: String? { login?["token"] as? String }
    static var me: [String: Any]? { login?["record"] as? [String: Any] }
    static var myID: String? { me?["id"] as? String }

    // MARK: chat keys

    struct Pair {
        let pub: String
        let key: P256.KeyAgreement.PrivateKey
    }

    /// This device's chat key first, then the ones it used before (older messages still need them).
    /// Kept as the web part keeps them: {"priv": JWK, "pub": base64, "old": [{"priv", "pub"}]}
    static func pairs(_ uid: String) -> [Pair] { secret("keys-" + uid).map(pairs(from:)) ?? [] }

    static func pairs(from raw: Data) -> [Pair] {
        guard let top = try? JSONSerialization.jsonObject(with: raw) as? [String: Any] else { return [] }
        return ([top] + (top["old"] as? [[String: Any]] ?? [])).compactMap { item in
            guard let pub = item["pub"] as? String, let jwk = item["priv"] as? [String: Any], let d = jwk["d"] as? String,
                  let scalar = Data(base64url: d), let key = try? P256.KeyAgreement.PrivateKey(rawRepresentation: scalar) else { return nil }
            return Pair(pub: pub, key: key)
        }
    }

    /// The secret that opens a group's name and picture.
    static func groupKey(_ id: String) -> Data? {
        (secret("groups").flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: String] })?[id].flatMap { Data(base64Encoded: $0) }
    }

    static func setGroupKey(_ id: String, _ value: String) {
        var all = secret("groups").flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: String] } ?? [:]
        guard all[id] != value else { return }
        all[id] = value
        setSecret("groups", try? JSONSerialization.data(withJSONObject: all))
    }

    // MARK: settings

    static var language: String {
        get { defaults.string(forKey: "lang") ?? String((Locale.preferredLanguages.first ?? "en").prefix(2)) }
        set { defaults.set(newValue, forKey: "lang") }
    }

    /// "Send read receipts" in Settings > Privacy
    static var receipts: Bool {
        get { defaults.object(forKey: "receipts") as? Bool ?? true }
        set { defaults.set(newValue, forKey: "receipts") }
    }

    /// Chats with something new, for the number on the app icon. The app writes the real list each time it is open,
    /// the notification helper adds the chats that got a message since.
    static var unread: Set<String> {
        get { Set(defaults.stringArray(forKey: "unread") ?? []) }
        set { defaults.set(Array(newValue), forKey: "unread") }
    }
}

extension Data {
    init?(base64url s: String) {
        var t = s.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        while t.count % 4 != 0 { t += "=" }
        self.init(base64Encoded: t)
    }

    var hex: String { map { String(format: "%02x", $0) }.joined() }
}
