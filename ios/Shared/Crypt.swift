import CryptoKit
import Foundation

/// Opens and locks chat messages, in the same format as the web app (messenger-src/src/data.js), so every device can
/// read what another one sent.
///   one person:  e1.<sender's key>.<receiver's key>.<iv>.<text>
///   a group:     g1.<sender's key>.<iv>.<text>.<base64 of {"user id": "iv:wrapped key"}>
///   group name:  gm1.<iv>.<{"n": name, …}>
/// Everything is AES-256-GCM. The key between two people is the shared secret of their P-256 keys.
enum Crypt {
    enum Problem: Error { case format, noKey }

    static func shared(_ mine: P256.KeyAgreement.PrivateKey, _ theirs: String) throws -> SymmetricKey {
        guard let raw = Data(base64Encoded: theirs) else { throw Problem.format }
        let secret = try mine.sharedSecretFromKeyAgreement(with: P256.KeyAgreement.PublicKey(x963Representation: raw))
        return secret.withUnsafeBytes { SymmetricKey(data: Data($0)) }
    }

    /// The browser puts the 16-byte check at the end of the locked text.
    static func open(_ key: SymmetricKey, iv: Data, locked: Data) throws -> Data {
        guard locked.count >= 16 else { throw Problem.format }
        let box = try AES.GCM.SealedBox(nonce: AES.GCM.Nonce(data: iv), ciphertext: locked.dropLast(16), tag: locked.suffix(16))
        return try AES.GCM.open(box, using: key)
    }

    static func open(_ key: SymmetricKey, _ iv: String, _ locked: String) throws -> Data {
        guard let iv = Data(base64Encoded: iv), let locked = Data(base64Encoded: locked) else { throw Problem.format }
        return try open(key, iv: iv, locked: locked)
    }

    static func seal(_ key: SymmetricKey, _ plain: Data) throws -> (iv: String, locked: String) {
        let box = try AES.GCM.seal(plain, using: key)
        return (Data(box.nonce).base64EncodedString(), (box.ciphertext + box.tag).base64EncodedString())
    }

    /// The readable text of a message, or nil when this device has no key for it.
    static func open(message: String, as uid: String, pairs: [Store.Pair]) -> String? {
        let p = message.components(separatedBy: ".")
        guard p.count == 5 else { return nil }
        if p[0] == "e1" {
            for pair in pairs {
                guard let other = p[1] == pair.pub ? p[2] : p[2] == pair.pub ? p[1] : nil else { continue }
                if let key = try? shared(pair.key, other), let plain = try? open(key, p[3], p[4]) { return String(data: plain, encoding: .utf8) }
            }
        } else if p[0] == "g1" {
            guard let raw = Data(base64Encoded: p[4]), let keys = try? JSONSerialization.jsonObject(with: raw) as? [String: String],
                  let mine = keys[uid]?.components(separatedBy: ":"), mine.count == 2 else { return nil }
            for pair in pairs {
                if let wrap = try? shared(pair.key, p[1]), let key = try? open(wrap, mine[0], mine[1]),
                   let plain = try? open(SymmetricKey(data: key), p[2], p[3]) { return String(data: plain, encoding: .utf8) }
            }
        }
        return nil
    }

    static func seal(_ text: String, to theirs: String, from pair: Store.Pair) throws -> String {
        let s = try seal(shared(pair.key, theirs), Data(text.utf8))
        return ["e1", pair.pub, theirs, s.iv, s.locked].joined(separator: ".")
    }

    /// people: user id -> their public key (the sender's own is added)
    static func seal(_ text: String, group people: [String: String], me: String, from pair: Store.Pair) throws -> String {
        let key = SymmetricKey(size: .bits256)
        let s = try seal(key, Data(text.utf8))
        var keys: [String: String] = [:]
        for (id, pub) in people.merging([me: pair.pub], uniquingKeysWith: { $1 }) {
            let w = try seal(shared(pair.key, pub), key.withUnsafeBytes { Data($0) })
            keys[id] = w.iv + ":" + w.locked
        }
        return ["g1", pair.pub, s.iv, s.locked, try JSONSerialization.data(withJSONObject: keys).base64EncodedString()].joined(separator: ".")
    }

    /// Calls and notifications come through Apple locked with a key this device made (Devices.swift), so Apple can't see
    /// who wrote or called. p2_ios_util.js on our server locks them. Not locked, or not for this device: as it came.
    static func note(_ info: [AnyHashable: Any]) -> [AnyHashable: Any] {
        guard let s = info["s"] as? String, let raw = Data(base64Encoded: s), let key = Store.secret("push"), let box = try? AES.GCM.SealedBox(combined: raw),
              let plain = try? AES.GCM.open(box, using: SymmetricKey(data: key)), let o = try? JSONSerialization.jsonObject(with: plain) as? [String: Any] else { return info }
        var all = info
        all["s"] = nil
        return all.merging(o) { $1 }
    }

    static func groupName(_ meta: String, key: Data) -> String? {
        let p = meta.components(separatedBy: ".")
        guard p.count == 3, p[0] == "gm1", let plain = try? open(SymmetricKey(data: key), p[1], p[2]),
              let o = try? JSONSerialization.jsonObject(with: plain) as? [String: Any], let n = o["n"] as? String, !n.isEmpty else { return nil }
        return String(n.prefix(40))
    }
}
