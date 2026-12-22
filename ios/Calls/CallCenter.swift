import AVFoundation
import CallKit
import Combine
import CryptoKit
import PushKit
import UIKit
import WebRTC

/// Everything iOS has to know about calls. It wakes the app when somebody calls (PushKit), shows Apple's call screen on a
/// locked phone or over another app (CallKit), puts calls in the Phone app's list, and handles the buttons of headsets,
/// cars and watches. The call itself is a CallSession, our own screens are in CallScreen.
@MainActor
final class CallCenter: NSObject, ObservableObject {
    static let shared = CallCenter()

    /// The call on our own screen
    @Published private(set) var current: CallSession?

    /// The web part shows calls too (chess during a call, "already in a call")
    var onState: ((CallSession?) -> Void)?

    private var sessions: [UUID: CallSession] = [:]
    private var provider: CXProvider?
    private let controller = CXCallController()
    private var registry: PKPushRegistry?
    private let ringback = RingbackTone()
    private var soundOn = false
    private var shownConnected: Set<UUID> = []

    /// The simulator has no call screen of its own
    #if targetEnvironment(simulator)
    static let usesCallKit = false
    #else
    static let usesCallKit = true
    #endif

    /// Has to run while the app starts: iOS may have started it only for a call.
    func start() {
        CallMedia.start()
        let c = CXProviderConfiguration()
        c.supportsVideo = true
        c.maximumCallGroups = 1             // a second caller can be picked up instead of the first
        c.maximumCallsPerCallGroup = 1
        c.supportedHandleTypes = [.generic]
        c.includesCallsInRecents = true
        c.iconTemplateImageData = UIImage(named: "CallMark")?.pngData()
        // no ringtone of our own: the phone rings with the one its owner chose
        let p = CXProvider(configuration: c)
        p.setDelegate(self, queue: .main)
        provider = p
        let r = PKPushRegistry(queue: .main)
        r.delegate = self
        r.desiredPushTypes = [.voIP]
        registry = r
        let n = NotificationCenter.default
        n.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { _ in
            MainActor.assumeIsolated { CallCenter.shared.sessions.values.forEach { $0.onScreen(true) } }
        }
        n.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { _ in
            MainActor.assumeIsolated { CallCenter.shared.sessions.values.forEach { $0.onScreen(false) } }
        }
        n.addObserver(forName: AVAudioSession.routeChangeNotification, object: nil, queue: .main) { _ in
            MainActor.assumeIsolated { CallCenter.shared.routeChanged() }
        }
    }

    // MARK: somebody calls

    /// The same call always gets the same number, whether it came by push, by the live line or twice.
    static func number(_ call: String) -> UUID {
        var b = Array(SHA256.hash(data: Data(("nefima-call:" + call).utf8)).prefix(16))
        b[6] = b[6] & 0x0f | 0x50
        b[8] = b[8] & 0x3f | 0x80
        return UUID(uuid: (b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], b[8], b[9], b[10], b[11], b[12], b[13], b[14], b[15]))
    }

    /// A push about a call. Unless the app is open anyway, iOS expects every one of them on its call screen at once, or it
    /// stops waking the app.
    private func pushed(_ locked: [AnyHashable: Any], must: Bool = true, _ done: @escaping () -> Void) {
        let d = Crypt.note(locked)
        let id = d["call"] as? String ?? ""
        let from = Person(id: d["from"] as? String ?? "", name: d["name"] as? String ?? "", avatar: d["av"] as? String ?? "", collection: d["avc"] as? String ?? "")
        let group = d["group"] as? String ?? ""
        let sealed = (d["gm"] as? String).flatMap { meta in Store.groupKey(group).flatMap { Crypt.groupName(meta, key: $0) } }
        let title = group.isEmpty ? from.shown : sealed ?? d["gn"] as? String ?? Words.group
        let record = CallRecord(["id": id, "from": from.id, "group": group, "video": d["video"] as? Bool ?? false, "members": [], "joined": []])
        // a push that was stuck somewhere: this call is long over
        let late = (d["at"] as? Double).map { Date().timeIntervalSince1970 - $0 / 1000 > 90 } ?? false
        guard let record, let me = Store.myID, !late else {
            guard must else { return done() }
            let shown = update(title: title, group: group, from: from.id, video: false)
            let uuid = UUID()
            provider?.reportNewIncomingCall(with: uuid, update: shown) { [weak self] _ in
                MainActor.assumeIsolated {
                    self?.provider?.reportCall(with: uuid, endedAt: nil, reason: .unanswered)
                    done()
                }
            }
            return
        }
        incoming(record, title: title, caller: from, me: me, done)
    }

    /// The web part heard about a call before (or without) a push.
    func ring(_ record: CallRecord, title: String, caller: Person) {
        guard let me = Store.myID, sessions[Self.number(record.id)] == nil else { return }
        incoming(record, title: title, caller: caller, me: me) {}
    }

    private func incoming(_ record: CallRecord, title: String, caller: Person, me: String, _ done: @escaping () -> Void) {
        let uuid = Self.number(record.id)
        if let known = sessions[uuid] {
            known.know([caller], title: title)
        } else {
            let s = CallSession(id: uuid, incoming: record, title: title, caller: caller, me: me)
            add(s)
            s.ring()
        }
        guard Self.usesCallKit else { return done() }
        let shown = update(title: title, group: record.group, from: record.from, video: record.video)
        provider?.reportNewIncomingCall(with: uuid, update: shown) { [weak self] problem in
            MainActor.assumeIsolated {
                // already on the screen: fine. Anything else (a Focus, a blocked number): stay quiet here.
                if let code = (problem as? CXErrorCodeIncomingCallError)?.code, code != .callUUIDAlreadyExists { self?.drop(uuid) }
                // the push came when the call was over already: without this the phone would ring on with nobody there
                if problem == nil, self?.sessions[uuid]?.isOver ?? true { self?.provider?.reportCall(with: uuid, endedAt: nil, reason: .remoteEnded) }
                done()
            }
        }
    }

    private func update(title: String, group: String, from: String, video: Bool) -> CXCallUpdate {
        let u = CXCallUpdate()
        u.remoteHandle = CXHandle(type: .generic, value: group.isEmpty ? "u:" + from : "g:" + group)
        u.localizedCallerName = title
        u.hasVideo = video
        u.supportsDTMF = false
        u.supportsGrouping = false
        u.supportsUngrouping = false
        u.supportsHolding = true
        return u
    }

    // MARK: I call somebody

    /// target: "u:<person>" or "g:<group>"
    func call(_ target: String, title: String, people: [Person], video: Bool) {
        guard let me = Store.myID, current == nil || current!.isOver else { return }
        let s = CallSession(id: UUID(), to: target, title: title.isEmpty ? Words.someone : title, people: people, video: video, me: me)
        add(s)
        guard Self.usesCallKit else {
            sound(video: video, on: true)
            s.call()
            return
        }
        let a = CXStartCallAction(call: s.id, handle: CXHandle(type: .generic, value: target))
        a.isVideo = video
        controller.request(CXTransaction(action: a)) { [weak self] problem in
            guard let problem else { return }
            DispatchQueue.main.async {
                NSLog("Nefima call: iOS refused: %@", "\(problem)")
                s.finish(.failed(Words.cantConnect))
                self?.drop(s.id)
            }
        }
    }

    // MARK: buttons on our own screens. They go through iOS, so its own call screen, headsets and cars stay in step.

    func answer(_ s: CallSession) {
        guard Self.usesCallKit else {
            sound(video: s.video, on: true)
            return s.answer()
        }
        request(CXAnswerCallAction(call: s.id))
    }

    func hangUp(_ s: CallSession) {
        guard Self.usesCallKit else { return s.hangUp() }
        request(CXEndCallAction(call: s.id)) { s.hangUp() }
    }

    func mute(_ s: CallSession, _ on: Bool) {
        guard Self.usesCallKit else { return s.mute(on) }
        request(CXSetMutedCallAction(call: s.id, muted: on)) { s.mute(on) }
    }

    func speaker(_ s: CallSession, _ on: Bool) {
        CallMedia.speaker(on)
        s.speaker = on
    }

    func camera(_ s: CallSession, _ on: Bool) {
        // whoever shows themselves holds the phone in front of them, not at the ear
        if on, soundOn, !CallMedia.hasOtherOutputs { speaker(s, true) }
        Task { await s.turnCamera(on) }
    }

    private func request(_ a: CXAction, otherwise: (@MainActor () -> Void)? = nil) {
        controller.request(CXTransaction(action: a)) { problem in
            if problem != nil { DispatchQueue.main.async { otherwise?() } }
        }
    }

    /// Hangs up everything (logging out).
    func stopAll() { sessions.values.forEach { hangUp($0) } }

    // MARK: keeping the list

    private func add(_ s: CallSession) {
        sessions[s.id] = s
        if current == nil || current!.isOver { current = s }
        s.onFinish = { [weak self, weak s] how in if let s { self?.finished(s, how) } }
        s.onConnected = { [weak self, weak s] in if let s { self?.connected(s) } }
        s.onChange = { [weak self, weak s] in
            guard let self, let s, s === self.current else { return }
            self.watchScreen()
            self.onState?(s)
        }
        s.onName = { [weak self, weak s] in
            guard let self, let s else { return }
            let u = CXCallUpdate()
            u.localizedCallerName = s.title
            self.provider?.reportCall(with: s.id, updated: u)
        }
        watchScreen()
        onState?(current)
    }

    private func connected(_ s: CallSession) {
        ringback.stop()
        guard s.outgoing, shownConnected.insert(s.id).inserted else { return }
        provider?.reportOutgoingCall(with: s.id, connectedAt: Date())
    }

    private func finished(_ s: CallSession, _ how: CallSession.Finish) {
        ringback.stop()
        if Self.usesCallKit {
            // when I hang up, iOS already knows
            switch how {
            case .mine: break
            case .theirs: provider?.reportCall(with: s.id, endedAt: nil, reason: .remoteEnded)
            case .noAnswer: provider?.reportCall(with: s.id, endedAt: nil, reason: .unanswered)
            case .elsewhere: provider?.reportCall(with: s.id, endedAt: nil, reason: .answeredElsewhere)
            case .failed: provider?.reportCall(with: s.id, endedAt: nil, reason: .failed)
            }
        } else {
            sound(video: false, on: false)
        }
        // "Call ended" stays readable for a moment
        let shown = s === current
        DispatchQueue.main.asyncAfter(deadline: .now() + (shown && how != .elsewhere ? 1.4 : 0)) { [weak self] in self?.drop(s.id) }
        onState?(sessions.values.first { !$0.isOver })
    }

    private func drop(_ id: UUID) {
        guard let s = sessions.removeValue(forKey: id) else { return }
        if !s.isOver { s.finish(.elsewhere) }
        shownConnected.remove(id)
        if current === s { current = sessions.values.first { !$0.isOver } }
        watchScreen()
        onState?(current)
    }

    // MARK: sound

    private func sound(video: Bool, on: Bool) {
        if on { CallMedia.prepare(video: video) }
        CallMedia.activateMyself(on)
        soundOn = on
        if on { soundReady() }
    }

    private func soundReady() {
        guard let s = current, !s.isOver else { return }
        if s.outgoing, s.since == nil { ringback.start() }
        s.speaker = CallMedia.onSpeaker
        watchScreen()
    }

    private func routeChanged() {
        guard let s = current, !s.isOver, soundOn else { return }
        s.speaker = CallMedia.onSpeaker
        watchScreen()
    }

    /// The screen stays on while it rings and while you see each other. In a voice call it goes dark at the ear.
    private func watchScreen() {
        let s = current.flatMap { $0.isOver ? nil : $0 }, rings = s?.phase == .incoming, sees = s?.showsVideo ?? false
        UIApplication.shared.isIdleTimerDisabled = rings || sees
        UIDevice.current.isProximityMonitoringEnabled = s != nil && soundOn && !rings && !sees && !s!.speaker && !CallMedia.hasOtherOutputs
    }

    // MARK: a short explanation, with a way to Settings

    func explain(_ text: String) {
        let front = RootController.shared.front
        let a = UIAlertController(title: nil, message: text, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: Words.cancel, style: .cancel))
        a.addAction(UIAlertAction(title: Words.openSettings, style: .default) { _ in
            if let u = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(u) }
        })
        front.present(a, animated: true)
    }

    #if DEBUG
    /// Puts a call on the screen without a server, for screenshots.
    func show(_ s: CallSession) { add(s) }
    #endif
}

extension CallCenter: @preconcurrency CXProviderDelegate {
    func providerDidReset(_ provider: CXProvider) {
        for s in sessions.values { s.finish(.theirs) }
    }

    func provider(_ provider: CXProvider, perform action: CXStartCallAction) {
        guard let s = sessions[action.callUUID] else { return action.fail() }
        CallMedia.prepare(video: s.video)
        s.call()
        action.fulfill()
        provider.reportOutgoingCall(with: s.id, startedConnectingAt: nil)
        let u = update(title: s.title, group: s.group ? String(s.target.dropFirst(2)) : "", from: String(s.target.dropFirst(2)), video: s.video)
        provider.reportCall(with: s.id, updated: u)
    }

    func provider(_ provider: CXProvider, perform action: CXAnswerCallAction) {
        guard let s = sessions[action.callUUID], !s.isOver else { return action.fail() }
        current = s
        CallMedia.prepare(video: s.video)
        s.answer()
        // Apple's screen says "connecting" until this is fulfilled: when our server knows that I picked up, or after 5 seconds
        Task {
            for _ in 0..<50 where !s.joined && !s.isOver { try? await Task.sleep(nanoseconds: 100_000_000) }
            if s.isOver { action.fail() } else { action.fulfill() }
        }
    }

    func provider(_ provider: CXProvider, perform action: CXEndCallAction) {
        sessions[action.callUUID]?.hangUp()
        action.fulfill()
    }

    func provider(_ provider: CXProvider, perform action: CXSetMutedCallAction) {
        sessions[action.callUUID]?.mute(action.isMuted)
        action.fulfill()
    }

    func provider(_ provider: CXProvider, perform action: CXSetHeldCallAction) {
        sessions[action.callUUID]?.hold(action.isOnHold)
        action.fulfill()
    }

    func provider(_ provider: CXProvider, didActivate audioSession: AVAudioSession) {
        CallMedia.activated(audioSession)
        soundOn = true
        soundReady()
    }

    func provider(_ provider: CXProvider, didDeactivate audioSession: AVAudioSession) {
        ringback.stop()
        soundOn = false
        CallMedia.deactivated(audioSession)
        watchScreen()
    }
}

extension CallCenter: @preconcurrency PKPushRegistryDelegate {
    func pushRegistry(_ registry: PKPushRegistry, didUpdate credentials: PKPushCredentials, for type: PKPushType) {
        if !Store.closed { Devices.shared.callToken = credentials.token.hex }
    }

    func pushRegistry(_ registry: PKPushRegistry, didInvalidatePushTokenFor type: PKPushType) {
        Devices.shared.callToken = nil
    }

    func pushRegistry(_ registry: PKPushRegistry, didReceiveIncomingPushWith payload: PKPushPayload, for type: PKPushType, completion: @escaping () -> Void) {
        pushed(payload.dictionaryPayload, completion)
    }

    #if compiler(>=6.3)     // Xcode 26.4, the first one that knows this
    @available(iOS 26.4, *)
    func pushRegistry(_ registry: PKPushRegistry, didReceiveIncomingVoIPPushWith payload: PKPushPayload, metadata: PKVoIPPushMetadata, withCompletionHandler completion: @escaping () -> Void) {
        pushed(payload.dictionaryPayload, must: metadata.mustReport, completion)
    }
    #endif
}
