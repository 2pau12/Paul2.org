import UIKit
@preconcurrency import UserNotifications

/// Notifications: may the app show them, what their buttons do, and which ones are old news.
/// What they say is filled in by the helper in Notify/, which can open the encrypted message.
@MainActor
final class Alerts: NSObject {
    static let shared = Alerts()
    private let center = UNUserNotificationCenter.current()

    func start() {
        center.delegate = self
        categories()
        UIApplication.shared.registerForRemoteNotifications()
    }

    /// The buttons under a notification, in the language of the app
    func categories() {
        let reply = UNTextInputNotificationAction(identifier: "REPLY", title: Words.reply, options: [], icon: UNNotificationActionIcon(systemImageName: "arrowshape.turn.up.left"),
                                                  textInputButtonTitle: Words.send, textInputPlaceholder: Words.message)
        let read = UNNotificationAction(identifier: "READ", title: Words.markRead, options: [], icon: UNNotificationActionIcon(systemImageName: "checkmark"))
        let call = UNNotificationAction(identifier: "CALL", title: Words.callBack, options: [.foreground], icon: UNNotificationActionIcon(systemImageName: "phone"))
        let write = UNNotificationAction(identifier: "OPEN", title: Words.message, options: [.foreground], icon: UNNotificationActionIcon(systemImageName: "message"))
        center.setNotificationCategories([
            UNNotificationCategory(identifier: "MSG", actions: [reply, read], intentIdentifiers: ["INSendMessageIntent"], hiddenPreviewsBodyPlaceholder: Words.newMessage, options: []),
            UNNotificationCategory(identifier: "MISSED", actions: [call, write], intentIdentifiers: ["INStartCallIntent"], hiddenPreviewsBodyPlaceholder: Words.missedCall, options: [])
        ])
    }

    // MARK: on or off

    /// "on", "off" or "blocked" (iOS doesn't let us, only Settings can change that)
    func state() async -> String {
        switch await center.notificationSettings().authorizationStatus {
        case .denied: return "blocked"
        case .notDetermined: return "off"
        default: return Store.defaults.object(forKey: "alerts") as? Bool ?? true ? "on" : "off"
        }
    }

    /// Asks once, right after logging in. Whoever says yes is asked for the microphone too: iOS can't do that on a locked
    /// phone, so the first call there would be silent.
    func ask() async -> String {
        if await center.notificationSettings().authorizationStatus == .notDetermined {
            let yes = (try? await center.requestAuthorization(options: [.alert, .sound, .badge])) ?? false
            Devices.shared.sync()
            if yes { _ = await CallMedia.microphoneAllowed() }
        }
        return await state()
    }

    func turnOn() async -> String {
        Store.defaults.set(true, forKey: "alerts")
        if await ask() == "blocked", let u = URL(string: UIApplication.openNotificationSettingsURLString) { await UIApplication.shared.open(u) }
        Devices.shared.sync()
        return await state()
    }

    func turnOff() async -> String {
        Store.defaults.set(false, forKey: "alerts")
        Devices.shared.sync()
        return await state()
    }

    // MARK: old news

    /// The chat was read, here or on another device. chat: "u:<person>" or "g:<group>"
    func clear(_ chat: String) { Task { await tidy(chat) } }

    func tidy(_ chat: String) async {
        let old = await center.deliveredNotifications().filter { Crypt.note($0.request.content.userInfo)["chat"] as? String == chat }.map(\.request.identifier)
        if !old.isEmpty { center.removeDeliveredNotifications(withIdentifiers: old) }
        if Store.unread.remove(chat) != nil { try? await center.setBadgeCount(Store.unread.count) }
    }

    func clearAll() {
        center.removeAllDeliveredNotifications()
        center.setBadgeCount(0)
    }
}

extension Alerts: @preconcurrency UNUserNotificationCenterDelegate {
    func userNotificationCenter(_ c: UNUserNotificationCenter, willPresent n: UNNotification) async -> UNNotificationPresentationOptions {
        guard Crypt.note(n.request.content.userInfo)["k"] as? String == "msg" else { return [.banner, .list, .sound] }
        // With Nefima open, the page shows new messages itself (and not the ones in the chat you are looking at).
        return RootController.shared.covered ? [.banner, .list] : []
    }

    func userNotificationCenter(_ c: UNUserNotificationCenter, didReceive r: UNNotificationResponse) async {
        let info = Crypt.note(r.notification.request.content.userInfo)
        let chat = info["chat"] as? String ?? ""
        switch r.actionIdentifier {
        case "REPLY":
            let text = (r as? UNTextInputNotificationResponse)?.userText.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            guard !text.isEmpty else { return }
            do {
                try await Outbox.send(text, to: chat)
                await Outbox.read(chat, upTo: info["at"] as? String ?? "")
            } catch {
                NSLog("Nefima: reply not sent: %@", "\(error)")
                lost(text, chat)
            }
        case "READ":
            await Outbox.read(chat, upTo: info["at"] as? String ?? "")
        case "CALL":
            guard let p = Person(info["from"] as? [String: Any] ?? [:]) else { return }
            CallCenter.shared.call(chat.isEmpty ? "u:" + p.id : chat, title: info["title"] as? String ?? p.shown, people: chat.hasPrefix("g:") ? [] : [p], video: info["video"] as? Bool ?? false)
        case UNNotificationDefaultActionIdentifier, "OPEN":
            if !chat.isEmpty { return RootController.shared.page.open(chat: chat) }
            if let u = info["url"] as? String, let i = u.firstIndex(of: "#") { RootController.shared.page.open(String(u[i...])) }
        default: break
        }
    }

    /// The reply didn't get out. Say so, with the text, so it isn't lost.
    private func lost(_ text: String, _ chat: String) {
        let n = UNMutableNotificationContent()
        n.title = Words.notSent
        n.body = text
        n.sound = .default
        n.userInfo = ["chat": chat]
        center.add(UNNotificationRequest(identifier: "lost-" + chat, content: n, trigger: nil))
    }
}

/// Answering and marking as read from a notification, without opening the app.
enum Outbox {
    enum Problem: Error { case noKey, nobody }

    static func send(_ text: String, to chat: String) async throws {
        guard let me = Store.myID, let mine = Store.pairs(me).first else { throw Problem.noKey }
        // this device's key was replaced on another device: the app has to be linked again first
        guard Store.me?["pubkey"] as? String == mine.pub else { throw Problem.noKey }
        let other = String(chat.dropFirst(2))
        // the id is made here, so trying again can't store the message twice
        var body: [String: Any] = ["id": API.newID(), "from": me]
        if chat.hasPrefix("g:") {
            let g = try await API.send("/api/collections/groups/records/" + other, retry: 4)
            var keys: [String: String] = [:]
            for id in g["members"] as? [String] ?? [] where id != me { keys[id] = try? await key(id) }
            guard !keys.isEmpty else { throw Problem.nobody }
            body["group"] = other
            body["text"] = try Crypt.seal(text, group: keys, me: me, from: mine)
        } else {
            guard let theirs = try await key(other) else { throw Problem.nobody }
            body["to"] = other
            body["text"] = try Crypt.seal(text, to: theirs, from: mine)
        }
        do {
            try await API.send("/api/collections/messages/records", "POST", body, retry: 5)
        } catch let p as API.Problem where p.status == 400 {
            // an earlier try got through after all
            guard try await API.send("/api/collections/messages/records/" + (body["id"] as! String))["from"] as? String == me else { throw p }
        }
    }

    /// Always the newest key: somebody who got a new phone can't read messages locked for the old one.
    private static func key(_ id: String) async throws -> String? {
        let u = try await API.send("/api/collections/users/records/" + id, retry: 4)
        return (u["pubkey"] as? String).flatMap { $0.isEmpty ? nil : $0 }
    }

    static func read(_ chat: String, upTo at: String) async {
        await Alerts.shared.clear(chat)
        guard !at.isEmpty, Store.token != nil else { return }
        _ = try? await API.send("/api/p2/read-position", "POST", ["chat": chat, "seen": at], retry: 4)
        _ = try? await API.send("/api/p2/receipts", "POST", ["items": [["chat": chat, "d": at, "r": Store.receipts ? at : ""]]], retry: 4)
    }
}
