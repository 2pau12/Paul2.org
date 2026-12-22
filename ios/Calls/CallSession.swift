import Combine
import UIKit
import WebRTC

/// One call: who is in it, the connections to them, my microphone and camera.
/// CallCenter tells iOS about it, CallScreen draws it. Follows Call.* in messenger-src/src/call.js.
@MainActor
final class CallSession: ObservableObject, Identifiable {
    enum Phase: Equatable { case incoming, outgoing, connecting, talking, ended }
    enum Finish: Equatable { case mine, theirs, noAnswer, elsewhere, failed(String) }

    /// Somebody on the call screen
    struct Seat: Identifiable, Equatable {
        let person: Person
        var video: RTCVideoTrack?
        var sharing = false
        var joining = false         // not connected (yet, or any more)
        var id: String { person.id }
        static func == (a: Seat, b: Seat) -> Bool {
            a.person == b.person && a.video === b.video && a.sharing == b.sharing && a.joining == b.joining
        }
    }

    let id: UUID
    let outgoing: Bool
    let target: String              // "u:<person>" or "g:<group>", what iOS keeps in its list of recent calls
    @Published private(set) var phase: Phase
    @Published private(set) var record: CallRecord?
    @Published private(set) var title: String
    @Published private(set) var caller: Person?
    @Published private(set) var seats: [Seat] = []
    @Published private(set) var video: Bool
    @Published private(set) var since: Date?
    @Published private(set) var muted = false
    @Published private(set) var cameraOn = false
    @Published private(set) var front = true
    @Published private(set) var held = false
    @Published private(set) var ending = ""     // why it stopped, shown for a moment
    @Published var speaker = false
    private(set) var wasConnected = false

    var group: Bool { target.hasPrefix("g:") }
    var myVideo: RTCVideoTrack? { cameraOn ? camera?.track : nil }
    var showsVideo: Bool { cameraOn || seats.contains { $0.video != nil } }
    var isOver: Bool { phase == .ended }

    /// CallCenter listens to these
    var onFinish: ((Finish) -> Void)?
    var onConnected: (() -> Void)?
    var onChange: (() -> Void)?
    var onName: (() -> Void)?

    private let me: String
    private var people: [String: Person] = [:]
    private var links: [String: PeerLink] = [:]
    private var servers: [RTCIceServer]?
    private var camera: CallCamera?
    private lazy var microphone: RTCAudioTrack = {
        let source = CallMedia.factory.audioSource(with: RTCMediaConstraints(mandatoryConstraints: nil, optionalConstraints: nil))
        return CallMedia.factory.audioTrack(with: source, trackId: "microphone")
    }()
    private var feed: LiveFeed?
    private var awake: Awake?
    private var beat: Task<Void, Never>?
    private var limit: Task<Void, Never>?
    private var seen: Set<String> = []
    private var waiting: [[String: Any]] = []   // notes that came before I was ready for them
    private(set) var joined = false             // the server knows that I am in the call
    private var asked = Date().addingTimeInterval(-5)
    #if DEBUG
    private var extras: [CallCamera] = []
    #endif

    /// Somebody calls me
    init(id: UUID, incoming record: CallRecord, title: String, caller: Person, me: String) {
        self.id = id
        self.me = me
        self.record = record
        self.title = title
        self.caller = caller
        outgoing = false
        video = record.video
        phase = .incoming
        target = record.group.isEmpty ? "u:" + record.from : "g:" + record.group
        people[caller.id] = caller
        arrange()
    }

    /// I call somebody
    init(id: UUID, to target: String, title: String, people: [Person], video: Bool, me: String) {
        self.id = id
        self.me = me
        self.target = target
        self.title = title
        self.video = video
        outgoing = true
        phase = .outgoing
        for p in people { self.people[p.id] = p }
        arrange()
    }

    // MARK: ringing

    /// Watches the call while it rings here: the caller may give up, or I answer on another device.
    func ring() {
        listen()
        // iOS lets a closed app run for about half a minute. After that it sleeps and doesn't hear any more that the caller
        // gave up, so the phone would ring on and on. Better to stop then; the alert about a missed call still comes.
        awake = Awake { [weak self] in
            if let self, self.phase == .incoming { self.finish(.noAnswer) }
        }
        Task { await ask(record: true) }        // maybe they hung up while the push was on its way
        limit = after(80) { [weak self] in
            guard let self, self.phase == .incoming else { return }
            self.finish(.noAnswer)
        }
    }

    /// Calls the other side.
    func call() {
        listen()
        begin()
        Task { [self] in
            do {
                let to: [String: Any] = group ? ["group": String(target.dropFirst(2))] : ["to": String(target.dropFirst(2))]
                let json = try await API.send("/api/p2/call/start", "POST", to.merging(["video": video]) { $1 }, retry: 2)
                guard let r = CallRecord(json) else { throw API.Problem(status: 0, message: Words.cantConnect) }
                guard !isOver else { leave(r.id); return }       // I hung up before it even started
                record = r
                // the group was already talking: join in
                if !r.joined.isEmpty, !r.joined.contains(me) { return await join() }
                joined = true
                update(r)
                limit = after(75) { [weak self] in
                    guard let self, self.since == nil else { return }
                    self.finish(.noAnswer, tell: true)
                }
            } catch {
                finish(.failed((error as? API.Problem)?.message ?? Words.cantConnect))
            }
        }
    }

    /// Picks up.
    func answer() {
        guard phase == .incoming else { return }
        phase = .connecting
        begin()
        onChange?()
        Task { await join() }
    }

    private func begin() {
        Task {
            if await !CallMedia.microphoneAllowed() { note(Words.needMic) }
        }
        if video { Task { await turnCamera(true) } }
        Task { servers = await Self.relays() }
    }

    private func join() async {
        guard let id = record?.id else { return }
        do {
            let json = try await API.send("/api/p2/call/join", "POST", ["call": id], retry: 8)
            guard let r = CallRecord(json) else { throw API.Problem(status: 0, message: Words.cantConnect) }
            guard !isOver else { leave(id); return }
            joined = true
            limit?.cancel()
            record = r
            if phase == .outgoing { phase = .connecting }
            since = since ?? Date()
            // the newcomer calls everyone who is already in
            for p in r.joined where p != me { await link(p, answering: false) }
            let early = waiting
            waiting = []
            for s in early { take(s) }
            update(r)
        } catch let p as API.Problem {
            finish(.failed(p.status == 0 ? Words.cantConnect : p.message))
        } catch {}
    }

    // MARK: news about the call

    private func listen() {
        guard feed == nil else { return }
        let f = LiveFeed(["calls", "signals", "p2"]) { [weak self] topic, d in self?.news(topic, d) }
        feed = f
        f.start()
        // and ask now and then, for anything the live line missed (same rhythm as the web app)
        beat = Task { [weak self] in
            var n = 0
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 2_500_000_000)
                guard let self, !Task.isCancelled, !self.isOver else { return }
                n += 1
                await self.ask(record: n % 2 == 0 || self.since == nil)
            }
        }
    }

    private func news(_ topic: String, _ d: [String: Any]) {
        switch topic {
        case "_open":
            Task { await ask(record: true) }
        case "calls":
            if let r = (d["record"] as? [String: Any]).flatMap(CallRecord.init) { update(r) }
        case "signals":
            if d["action"] as? String == "create", let s = d["record"] as? [String: Any] { take(s) }
        case "p2":
            guard let r = d["record"] as? [String: Any] else { return }
            if d["t"] as? String == "call" { CallRecord(r).map(update) }
            if d["t"] as? String == "sig" { take(r) }
        default: break
        }
    }

    private func ask(record both: Bool) async {
        guard let id = record?.id, !isOver else { return }
        if joined {
            let filter = "call=\"\(id)\"&&to=\"\(me)\"&&created>=\"\(API.stamp(asked))\""
            let now = Date()
            if let r = try? await API.send(API.query("/api/collections/signals/records", ["filter": filter, "sort": "created", "perPage": "200", "skipTotal": "1"])) {
                asked = now.addingTimeInterval(-8)       // a little overlap: clocks differ, and doubles are ignored anyway
                for s in r["items"] as? [[String: Any]] ?? [] { take(s) }
            }
        }
        if both, let r = try? await API.send("/api/collections/calls/records/" + id), let c = CallRecord(r) { update(c) }
    }

    private func update(_ r: CallRecord) {
        guard r.id == record?.id, !isOver else { return }
        record = r
        if phase == .incoming {
            if r.joined.contains(me) { return finish(.elsewhere) }
            if r.ended || (!group && r.answered) { return finish(r.answered ? .theirs : .noAnswer) }
            return arrange()
        }
        guard joined else { return }
        if r.ended || (!group && r.joined.count < 2 && r.answered && since != nil) { return finish(.theirs) }
        if r.joined.count > 1, since == nil {
            since = Date()
            limit?.cancel()
            if phase == .outgoing { phase = .connecting }
        }
        for (id, l) in links where !r.joined.contains(id) {
            l.close()
            links[id] = nil
        }
        arrange()
        onChange?()
    }

    private func take(_ s: [String: Any]) {
        guard let id = s["id"] as? String, !seen.contains(id), s["to"] as? String == me,
              let from = s["from"] as? String, let kind = s["kind"] as? String else { return }
        guard s["call"] as? String == record?.id else { return }
        guard joined else {
            if kind != "bye" { waiting.append(s) }
            return
        }
        seen.insert(id)
        if kind == "bye" {
            links[from]?.close()
            links[from] = nil
            if !group, links.isEmpty, since != nil { return finish(.theirs) }
            return arrange()
        }
        guard let text = s["data"] as? String, let data = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any] else { return }
        Task { await link(from, answering: kind != "ice" && data["type"] as? String == "offer")?.take(kind, data) }
    }

    // MARK: connections

    @discardableResult
    private func link(_ who: String, answering: Bool) async -> PeerLink? {
        if let l = links[who] { return l }
        if servers == nil { servers = await Self.relays() }
        if let l = links[who] { return l }
        guard !isOver, let l = PeerLink(id: who, me: me, servers: servers ?? [], audio: microphone, camera: myVideo, answering: answering) else { return nil }
        links[who] = l
        l.onNote = { [weak self] kind, data in self?.send(who, kind, data) }
        l.onChange = { [weak self] in self?.changed() }
        l.tell(sharing: false, camera: cameraOn && camera?.running == true)
        return l
    }

    private func changed() {
        if links.values.contains(where: { $0.state == .connected }) {
            if since == nil { since = Date() }
            limit?.cancel()
            if phase == .connecting || phase == .outgoing {
                wasConnected = true
                phase = .talking
                awake?.end()        // from here on the sound keeps the app awake
                onConnected?()
            }
        } else if phase == .talking {
            phase = .connecting
        }
        arrange()
        onChange?()
    }

    /// Who is shown on the screen, and how.
    private func arrange() {
        guard !isOver else { return }
        var ids = (record?.joined ?? []).filter { $0 != me }
        if phase == .incoming { ids = [] }
        // nobody there yet: the person who calls, or who is being called
        if ids.isEmpty { ids = !group ? [String(target.dropFirst(2))] : outgoing ? [] : [record?.from ?? ""] }
        ids = ids.filter { !$0.isEmpty }
        for i in ids where people[i] == nil {
            people[i] = Person(id: i)
            meet(i)
        }
        let next = ids.map { i -> Seat in
            let l = links[i]
            let shows = l?.video != nil && l?.camera != false && (l?.camera == true || video)
            return Seat(person: people[i]!, video: shows ? l?.video : nil, sharing: l?.sharing ?? false, joining: l?.state != .connected)
        }
        if next != seats { seats = next }
    }

    private func meet(_ id: String) {
        Task {
            guard let json = try? await API.send("/api/collections/users/records/" + id, retry: 3), let p = Person(json) else { return }
            people[id] = p
            if caller?.id == id { caller = p }
            if !group, target == "u:" + id, title != p.shown {
                title = p.shown
                onName?()
            }
            arrange()
        }
    }

    /// Fills in names and pictures the web part already knows.
    func know(_ list: [Person], title: String?) {
        for p in list { people[p.id] = p }
        if let c = caller, let p = people[c.id] { caller = p }
        if let title, !title.isEmpty, title != self.title {
            self.title = title
            onName?()
        }
        arrange()
    }

    private func send(_ to: String, _ kind: String, _ data: [String: Any]?) {
        guard let id = record?.id else { return }
        let text = data.flatMap { try? JSONSerialization.data(withJSONObject: $0) }.map { String(decoding: $0, as: UTF8.self) } ?? ""
        Task { _ = try? await API.send("/api/p2/call/signal", "POST", ["call": id, "to": to, "kind": kind, "data": text], retry: 3) }
    }

    private func leave(_ id: String) {
        Background.run { _ = try? await API.send("/api/p2/call/leave", "POST", ["call": id], retry: 4) }
    }

    /// Addresses that help two devices find each other (our own relay on the server).
    private static func relays() async -> [RTCIceServer] {
        if let json = try? await API.send("/api/p2/call/ice", retry: 4), let list = json["iceServers"] as? [[String: Any]] {
            let found = list.compactMap { s -> RTCIceServer? in
                let urls = s["urls"] as? [String] ?? (s["urls"] as? String).map { [$0] } ?? []
                return urls.isEmpty ? nil : RTCIceServer(urlStrings: urls, username: s["username"] as? String, credential: s["credential"] as? String)
            }
            if !found.isEmpty { return found }
        }
        return [RTCIceServer(urlStrings: ["stun:stun.l.google.com:19302"])]
    }

    // MARK: my buttons

    func mute(_ on: Bool) {
        muted = on
        microphone.isEnabled = !on && !held
    }

    func hold(_ on: Bool) {
        held = on
        microphone.isEnabled = !on && !muted
        camera?.track.isEnabled = !on
        tellCamera()
    }

    /// Tells the others whether there is a picture from me right now.
    private func tellCamera() {
        for l in links.values { l.tell(sharing: false, camera: cameraOn && !held && camera?.running == true) }
    }

    func turnCamera(_ on: Bool) async {
        if on {
            guard await CallMedia.cameraAllowed() else { return note(Words.needCamera) }
            guard !isOver else { return }
            let c = camera ?? CallCamera()
            camera = c
            // iOS gives the camera only to an app that is on screen; it starts as soon as the phone is unlocked
            if UIApplication.shared.applicationState != .background { await c.start(front: front) }
            guard !isOver else { return c.stop() }
            cameraOn = true
            for l in links.values { l.send(c.track) }
        } else {
            cameraOn = false
            camera?.stop()
            for l in links.values { l.send(nil) }
        }
        tellCamera()
        onChange?()
    }

    func flip() async {
        guard let camera, cameraOn else { return }
        front.toggle()
        await camera.start(front: front)
    }

    /// The app went to the background or came back. iOS takes the camera away in the background.
    func onScreen(_ on: Bool) {
        guard cameraOn, let camera else { return }
        Task {
            if on { await camera.start(front: front) } else { camera.stop() }
            tellCamera()
        }
    }

    private func note(_ text: String) { CallCenter.shared.explain(text) }

    // MARK: the end

    func hangUp() { finish(.mine, tell: true) }

    /// The whole call is over for me. tell: the others and the server still have to hear it.
    func finish(_ how: Finish, tell: Bool = false) {
        guard !isOver else { return }
        let wasRinging = phase == .incoming
        phase = .ended
        switch how {
        case .mine: ending = Words.ended
        case .theirs: ending = Words.ended
        case .noAnswer: ending = outgoing ? Words.noAnswer : Words.missedCall
        case .elsewhere: ending = Words.elsewhere
        case .failed(let why): ending = why
        }
        limit?.cancel()
        beat?.cancel()
        feed?.stop()
        if tell || !wasRinging, let id = record?.id {
            for who in links.keys { send(who, "bye", nil) }
            leave(id)
        }
        for l in links.values { l.close() }
        links = [:]
        camera?.stop()
        cameraOn = false
        onChange?()
        onFinish?(how)
        awake?.end()
    }

    private func after(_ seconds: Double, _ work: @escaping @MainActor () -> Void) -> Task<Void, Never> {
        Task {
            try? await Task.sleep(nanoseconds: UInt64(seconds * 1_000_000_000))
            if !Task.isCancelled { work() }
        }
    }
}

#if DEBUG
extension CallSession {
    /// A call that isn't one, for screenshots: "incoming", "outgoing", "voice", "video" or "group", as it looks on the screen.
    static func demo(_ kind: String, people: [Person], group: String) -> CallSession {
        let many = kind.hasPrefix("group"), video = kind.hasSuffix("video"), who = people[0]
        let ids = ["me"] + people.map(\.id)
        let record = CallRecord(["id": "demo", "from": who.id, "group": many ? "g" : "", "members": ids, "joined": ids, "video": video, "answered": true])!
        let s = kind.hasPrefix("outgoing")
            ? CallSession(id: UUID(), to: "u:" + who.id, title: who.shown, people: people, video: video, me: "me")
            : CallSession(id: UUID(), incoming: record, title: many ? group : who.shown, caller: who, me: "me")
        guard !kind.hasPrefix("incoming"), !kind.hasPrefix("outgoing") else { return s }
        s.record = record
        s.since = Date().addingTimeInterval(-754)
        s.wasConnected = true
        s.phase = .talking
        s.seats = (many ? people : [who]).map { p in
            guard video else { return Seat(person: p) }
            let c = CallCamera()
            Task { await c.start() }
            s.extras.append(c)
            return Seat(person: p, video: c.track)
        }
        if video { Task { await s.turnCamera(true) } }
        return s
    }

    /// What came in and went out so far, for the call test
    func counts() async -> [String: Any] {
        var all: [String: Any] = ["phase": "\(phase)"]
        for l in links.values { for (k, n) in await l.counts() { all[k] = (all[k] as? Int ?? 0) + n } }
        return all
    }
}
#endif

/// Keeps the app awake in the background, for as long as iOS allows. over: that time is up.
@MainActor
final class Awake {
    private var id = UIBackgroundTaskIdentifier.invalid

    init(_ over: @escaping @MainActor @Sendable () -> Void) {
        id = UIApplication.shared.beginBackgroundTask(withName: "call") { [weak self] in
            over()
            self?.end()
        }
    }

    func end() {
        guard id != .invalid else { return }
        UIApplication.shared.endBackgroundTask(id)
        id = .invalid
    }
}

/// Lets something short finish when the app is about to be paused.
@MainActor
enum Background {
    static func run(_ work: @escaping @MainActor () async -> Void) {
        var id = UIBackgroundTaskIdentifier.invalid
        let done: @MainActor @Sendable () -> Void = {
            guard id != .invalid else { return }
            UIApplication.shared.endBackgroundTask(id)
            id = .invalid
        }
        id = UIApplication.shared.beginBackgroundTask(expirationHandler: done)
        Task {
            await work()
            done()
        }
    }
}
