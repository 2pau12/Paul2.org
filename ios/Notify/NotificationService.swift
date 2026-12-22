import ImageIO
import Intents
import UIKit
import UserNotifications

/// Runs for a moment when a notification comes in, also when Nefima is closed. The server can't read messages, so it only
/// says who wrote; this opens the message on the phone and shows the text, with the picture of the person.
final class NotificationService: UNNotificationServiceExtension {
    private var show: ((UNNotificationContent) -> Void)?
    private var draft: UNMutableNotificationContent?
    private var work: Task<Void, Never>?

    override func didReceive(_ request: UNNotificationRequest, withContentHandler handler: @escaping (UNNotificationContent) -> Void) {
        guard let c = request.content.mutableCopy() as? UNMutableNotificationContent else { return handler(request.content) }
        show = handler
        draft = c
        work = Task { @MainActor in finish(await Self.fill(c)) }
    }

    /// iOS is out of patience: show what there is.
    override func serviceExtensionTimeWillExpire() {
        work?.cancel()
        if let draft { finish(draft) }
    }

    private func finish(_ c: UNNotificationContent) {
        show?(c)
        show = nil
    }

    // MARK: filling in

    @MainActor
    static func fill(_ c: UNMutableNotificationContent) async -> UNNotificationContent {
        let info = Crypt.note(c.userInfo)
        c.userInfo = info
        if let t = info["title"] as? String { c.title = t }
        if let b = info["body"] as? String { c.body = b }
        let kind = info["k"] as? String, chat = info["chat"] as? String ?? ""
        if !chat.isEmpty { c.threadIdentifier = chat }
        switch kind {
        case "msg": c.categoryIdentifier = "MSG"
        case "missed": c.categoryIdentifier = "MISSED"
        default: break
        }
        let group = chat.hasPrefix("g:") ? String(chat.dropFirst(2)) : ""

        // a group's name is locked too
        var name = ""
        if !group.isEmpty {
            name = (info["gm"] as? String).flatMap { meta in Store.groupKey(group).flatMap { Crypt.groupName(meta, key: $0) } } ?? info["gn"] as? String ?? ""
            if kind == "rem", !name.isEmpty { c.body = name }
            if name.isEmpty { name = Words.group }
        }
        guard let from = Person(info["from"] as? [String: Any] ?? [:]) else {
            if let picture = await story(info["img"] as? String) { c.attachments = [picture] }
            return c
        }
        async let face = Pictures.load(from.picture(small: true), timeout: 6)

        let ticks = Ticks()
        if kind == "msg" {
            Task {
                await arrived(chat, info["at"] as? String ?? "")
                ticks.sent = true
            }
            var unread = Store.unread
            unread.insert(chat)
            Store.unread = unread
            c.badge = NSNumber(value: unread.count)
            if let line = await text(info), !line.isEmpty {
                // very long messages: the first part is plenty here
                c.body = line.count > 600 ? String(line.prefix(600)) + "…" : line
            } else {
                c.body = Words.newMessage
            }
            c.title = from.shown
            if !name.isEmpty { c.subtitle = name }
        } else if kind == "missed" {
            c.title = name.isEmpty ? from.shown : name
            c.userInfo["title"] = c.title     // for the Call back button
            c.body = Words.missedCall + (name.isEmpty ? "" : " · " + from.shown)
        } else {
            return c
        }
        let done = await dress(c, kind: kind, from: from, face: await face, chat: chat, group: name)
        // this helper stops as soon as the notification is there, so the ticks get a moment to go out first
        for _ in 0..<12 where kind == "msg" && !ticks.sent { try? await Task.sleep(nanoseconds: 100_000_000) }
        return done
    }

    @MainActor
    private final class Ticks { var sent = false }

    /// The message as readable text: it came along when it was short, otherwise it is fetched.
    @MainActor
    private static func text(_ info: [AnyHashable: Any]) async -> String? {
        guard let me = Store.myID else { return nil }
        var sealed = info["x"] as? String
        if sealed == nil, let id = info["id"] as? String {
            sealed = (try? await API.send("/api/collections/messages/records/" + id, retry: 3))?["text"] as? String
        }
        guard let sealed, let plain = Crypt.open(message: sealed, as: me, pairs: Store.pairs(me)) else { return nil }
        return MessageContent(plain).line
    }

    /// A big story comes with its picture, straight from the publisher like everywhere in News.
    @MainActor
    private static func story(_ address: String?) async -> UNNotificationAttachment? {
        guard let url = address.flatMap(URL.init(string:)), url.scheme == "https",
              let (file, r) = try? await URLSession.shared.download(for: URLRequest(url: url, timeoutInterval: 10)) else { return nil }
        defer { try? FileManager.default.removeItem(at: file) }
        // made small while it is read: iOS gives a helper like this one very little memory
        let small: [CFString: Any] = [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceCreateThumbnailWithTransform: true, kCGImageSourceThumbnailMaxPixelSize: 1000]
        guard (r as? HTTPURLResponse)?.statusCode == 200, let source = CGImageSourceCreateWithURL(file as CFURL, nil),
              let image = CGImageSourceCreateThumbnailAtIndex(source, 0, small as CFDictionary), let jpeg = UIImage(cgImage: image).jpegData(compressionQuality: 0.85) else { return nil }
        let out = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".jpg")
        guard (try? jpeg.write(to: out)) != nil else { return nil }
        return try? UNNotificationAttachment(identifier: "", url: out)
    }

    /// The two grey ticks for the sender: the message is on this phone.
    @MainActor
    private static func arrived(_ chat: String, _ at: String) async {
        guard !at.isEmpty, Store.token != nil else { return }
        _ = try? await API.send("/api/p2/receipts", "POST", ["items": [["chat": chat, "d": at, "r": ""]]])
    }

    /// Makes it a message from a person: iOS shows their picture, and lets it through a Focus that allows them.
    @MainActor
    private static func dress(_ c: UNMutableNotificationContent, kind: String?, from: Person, face: UIImage?, chat: String, group: String) async -> UNNotificationContent {
        let picture = (face ?? Pictures.initials(from)).pngData().map { INImage(imageData: $0) }
        let who = INPerson(personHandle: INPersonHandle(value: "u:" + from.id, type: .unknown), nameComponents: nil, displayName: from.shown, image: picture,
                           contactIdentifier: nil, customIdentifier: from.id)
        let intent: INIntent
        if kind == "missed" {
            let i = INStartCallIntent(callRecordFilter: nil, callRecordToCallBack: nil, audioRoute: .unknown, destinationType: .normal, contacts: [who],
                                      callCapability: c.userInfo["video"] as? Bool ?? false ? .videoCall : .audioCall)
            guard group.isEmpty else { return c }
            intent = i
        } else {
            let me = INPerson(personHandle: INPersonHandle(value: "u:" + (Store.myID ?? ""), type: .unknown), nameComponents: nil, displayName: nil, image: nil,
                              contactIdentifier: nil, customIdentifier: Store.myID, isMe: true, suggestionType: .none)
            let i = INSendMessageIntent(recipients: group.isEmpty ? [me] : [me, who], outgoingMessageType: .outgoingMessageText, content: c.body,
                                        speakableGroupName: group.isEmpty ? nil : INSpeakableString(spokenPhrase: group), conversationIdentifier: chat,
                                        serviceName: nil, sender: who, attachments: nil)
            if !group.isEmpty, let picture { i.setImage(picture, forParameterNamed: \.speakableGroupName) }
            intent = i
        }
        let story = INInteraction(intent: intent, response: nil)
        story.direction = .incoming
        try? await story.donate()
        guard let provider = intent as? UNNotificationContentProviding, let done = try? c.updating(from: provider) else { return c }
        return done
    }
}
