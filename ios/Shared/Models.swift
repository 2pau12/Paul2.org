import Foundation

/// Somebody in a call or behind a notification: only what is needed to show them.
struct Person: Equatable, Identifiable {
    let id: String
    var name: String
    var username: String
    var avatar: String
    var collection: String

    init(id: String, name: String = "", username: String = "", avatar: String = "", collection: String = "users") {
        self.id = id
        self.name = name
        self.username = username
        self.avatar = avatar
        self.collection = collection.isEmpty ? "users" : collection
    }

    init?(_ json: [String: Any]) {
        guard let id = json["id"] as? String else { return nil }
        self.init(id: id, name: json["name"] as? String ?? "", username: json["username"] as? String ?? "",
                  avatar: json["avatar"] as? String ?? "", collection: json["collectionId"] as? String ?? json["collectionName"] as? String ?? "")
    }

    /// Like uname() in the web app
    var shown: String { !name.isEmpty ? name : !username.isEmpty ? "@" + username : Words.someone }

    /// The server keeps a small copy (100x100); without it you get the full picture (up to 512x512).
    func picture(small: Bool) -> URL? { API.fileURL(collection: collection, record: id, name: avatar, thumb: small ? "100x100" : nil) }

    /// "Mila Peters" -> "MP", the same rule as in the web app
    var initials: String {
        let s = (name.isEmpty ? username : name).trimmingCharacters(in: .whitespaces)
        let words = s.split(whereSeparator: { $0.isWhitespace })
        guard let first = words.first?.first else { return "?" }
        if words.count > 1, let last = words.last?.first { return (String(first) + String(last)).uppercased() }
        return String(s.prefix(2)).uppercased()
    }

    /// The colour behind the initials: picked from the id, the same one as everywhere else in Nefima.
    var tint: UInt32 {
        let colors: [UInt32] = [0xe5484d, 0xf07c1e, 0xd9a400, 0x1fa855, 0x0f9d8a, 0x0ea5e9, 0x2b5cff, 0x7c4dff, 0xc2368f, 0x64748b]
        var h: UInt32 = 0
        for c in id.utf16 { h = h &* 31 &+ UInt32(c) }
        return colors[Int(h % UInt32(colors.count))]
    }
}

/// A call as the server describes it (callJSON in p2_utils.js)
struct CallRecord: Equatable {
    let id: String
    var from: String
    var group: String
    var members: [String]
    var joined: [String]
    var video: Bool
    var answered: Bool
    var ended: Bool
    var created: String

    init?(_ json: [String: Any]) {
        guard let id = json["id"] as? String, !id.isEmpty else { return nil }
        self.id = id
        from = json["from"] as? String ?? ""
        group = json["group"] as? String ?? ""
        members = json["members"] as? [String] ?? []
        joined = json["joined"] as? [String] ?? []
        video = json["video"] as? Bool ?? false
        answered = json["answered"] as? Bool ?? false
        ended = json["ended"] as? Bool ?? false
        created = json["created"] as? String ?? ""
    }

    var json: [String: Any] {
        ["id": id, "from": from, "group": group, "members": members, "joined": joined, "video": video,
         "answered": answered, "ended": ended, "created": created]
    }
}

/// What is inside a message once it is unlocked: plain text, or {"v":2, …} when there is more than text
/// (openMsg in messenger-src/src/data.js).
struct MessageContent {
    struct File {
        let kind: String, key: String, iv: String, mime: String
        let preview: Data?
    }

    var text = ""
    var file: File?
    var news = false

    init(_ plain: String) {
        text = plain
        guard plain.hasPrefix("{\"v\":2"), let o = try? JSONSerialization.jsonObject(with: Data(plain.utf8)) as? [String: Any] else { return }
        text = o["t"] as? String ?? ""
        if let f = o["f"] as? [String: Any], let k = f["k"] as? String, let i = f["i"] as? String {
            file = File(kind: f["t"] as? String ?? "image", key: k, iv: i, mime: f["m"] as? String ?? "image/jpeg",
                        preview: (f["th"] as? String).flatMap { Data(base64Encoded: $0) })
        }
        if let n = o["nw"] as? [String: Any] {
            news = true
            if text.isEmpty { text = n["m"] as? String ?? "" }
            if text.isEmpty { text = n["t"] as? String ?? "" }
        }
    }

    /// One line for a notification
    var line: String {
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
        switch file?.kind {
        case "video": return t.isEmpty ? "🎬 " + Words.video : "🎬 " + t
        case .some: return t.isEmpty ? (file?.mime == "image/gif" ? "GIF" : "📷 " + Words.photo) : "📷 " + t
        case nil: return t
        }
    }
}
