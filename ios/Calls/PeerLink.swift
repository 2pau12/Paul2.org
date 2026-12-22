import Foundation
@preconcurrency import WebRTC

/// The connection to one other person in a call. Behaves exactly like peer() in messenger-src/src/call.js, so iPhones,
/// iPads and computers can be in the same call.
@MainActor
final class PeerLink: NSObject {
    let id: String
    var onNote: ((String, [String: Any]) -> Void)?      // connection notes for the other side (kind, data)
    var onChange: (() -> Void)?

    private(set) var state: RTCPeerConnectionState = .new
    private(set) var video: RTCVideoTrack?
    private(set) var sharing = false                    // they share their screen
    private(set) var camera: Bool?                      // what they said about their camera, nil = nothing yet

    private let pc: RTCPeerConnection
    private let polite: Bool
    private var channel: RTCDataChannel?
    private var making = false
    private var answering: Bool
    private var early: [RTCIceCandidate] = []           // routes that came before the offer they belong to
    private var queue: Task<Void, Never>?               // their notes are handled one at a time, in order
    private var retry: Task<Void, Never>?
    private var closed = false
    private var told = (sharing: false, camera: false)

    /// answering: they are the newcomer and their offer is on its way, so this side doesn't make one of its own.
    init?(id: String, me: String, servers: [RTCIceServer], audio: RTCAudioTrack, camera: RTCVideoTrack?, answering: Bool) {
        let c = RTCConfiguration()
        c.iceServers = servers
        c.sdpSemantics = .unifiedPlan
        c.continualGatheringPolicy = .gatherContinually
        c.enableImplicitRollback = true
        let none = RTCMediaConstraints(mandatoryConstraints: nil, optionalConstraints: nil)
        guard let pc = CallMedia.factory.peerConnection(with: c, constraints: none, delegate: nil) else { return nil }
        self.pc = pc
        self.id = id
        self.answering = answering
        polite = me < id
        super.init()
        pc.delegate = self
        pc.add(audio, streamIds: ["nefima"])
        if let camera {
            pc.add(camera, streamIds: ["nefima"])
        } else {
            let i = RTCRtpTransceiverInit()
            i.direction = .recvOnly
            pc.addTransceiver(of: .video, init: i)
        }
        // both sides make the same channel, so it needs no note of its own
        let d = RTCDataChannelConfiguration()
        d.isNegotiated = true
        d.channelId = 0
        channel = pc.dataChannel(forLabel: "p2", configuration: d)
        channel?.delegate = self
    }

    func close() {
        guard !closed else { return }
        closed = true
        retry?.cancel()
        queue?.cancel()
        channel?.close()
        pc.close()
        video = nil
    }

    // MARK: notes from the other side

    func take(_ kind: String, _ data: [String: Any]) {
        let before = queue
        queue = Task { [weak self] in
            await before?.value
            await self?.handle(kind, data)
        }
    }

    private func handle(_ kind: String, _ data: [String: Any]) async {
        guard !closed else { return }
        if kind == "ice" {
            guard let sdp = data["candidate"] as? String, !sdp.isEmpty else { return }
            let route = RTCIceCandidate(sdp: sdp, sdpMLineIndex: Int32(data["sdpMLineIndex"] as? Int ?? 0), sdpMid: data["sdpMid"] as? String)
            if pc.remoteDescription == nil { early.append(route) } else { try? await pc.add(route) }
            return
        }
        guard let type = data["type"] as? String, let sdp = data["sdp"] as? String else { return }
        let offer = type == "offer"
        // both made an offer at the same moment: one side lets the other go first
        if offer, !polite, making || pc.signalingState != .stable { return }
        do {
            try await pc.setRemoteDescription(RTCSessionDescription(type: RTCSessionDescription.type(for: type), sdp: sdp))
            let routes = early
            early = []
            for r in routes { try? await pc.add(r) }
            if offer {
                try await pc.setLocalDescription()
                tell()
            }
        } catch {
            NSLog("Nefima call: a note from the other side didn't fit: %@", "\(error)")
        }
        answering = false
    }

    private func tell() {
        guard !closed, let d = pc.localDescription else { return }
        onNote?("offer", ["type": RTCSessionDescription.string(for: d.type), "sdp": d.sdp])
    }

    private func negotiate() async {
        guard !closed, !answering else { return }
        making = true
        defer { making = false }
        do {
            try await pc.setLocalDescription()
            tell()
        } catch {
            NSLog("Nefima call: no offer: %@", "\(error)")
        }
    }

    // MARK: my camera

    /// Turns the camera on or off, or replaces it, during the call.
    func send(_ track: RTCVideoTrack?) {
        guard !closed else { return }
        let all = pc.transceivers
        guard let t = all.first(where: { $0.sender.track?.kind == kRTCMediaStreamTrackKindVideo }) ?? all.first(where: { $0.mediaType == .video }) else {
            if let track { pc.add(track, streamIds: ["nefima"]) }
            return
        }
        if track != nil, t.direction == .recvOnly || t.direction == .inactive {
            var problem: NSError?
            t.setDirection(.sendRecv, error: &problem)
        }
        t.sender.track = track
    }

    /// Tells the other side whether to show my picture (a camera that is off only sends black).
    func tell(sharing: Bool, camera: Bool) {
        told = (sharing, camera)
        guard let channel, channel.readyState == .open,
              let data = try? JSONSerialization.data(withJSONObject: ["scr": sharing, "v": sharing || camera]) else { return }
        channel.sendData(RTCDataBuffer(data: data, isBinary: false))
    }

    // MARK: how the connection is doing

    private func changed(_ s: RTCPeerConnectionState) {
        guard !closed else { return }
        state = s
        retry?.cancel()
        if s == .failed { pc.restartIce() }
        if s == .disconnected {
            retry = Task { [weak self] in
                try? await Task.sleep(nanoseconds: 4_000_000_000)
                guard let self, !Task.isCancelled, !self.closed, self.state == .disconnected else { return }
                self.pc.restartIce()
            }
        }
        onChange?()
    }

    private func got(_ track: RTCMediaStreamTrack?) {
        guard !closed, let v = track as? RTCVideoTrack, video !== v else { return }
        video = v
        onChange?()
    }

    private func said(_ data: Data) {
        guard let o = try? JSONSerialization.jsonObject(with: data) as? [String: Any], let scr = o["scr"] as? Bool else { return }
        sharing = scr
        camera = o["v"] as? Bool
        onChange?()
    }
}

// The library calls these on a thread of its own.
extension PeerLink: RTCPeerConnectionDelegate {
    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didChange stateChanged: RTCSignalingState) {}
    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didAdd stream: RTCMediaStream) {}
    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didRemove stream: RTCMediaStream) {}
    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didChange newState: RTCIceConnectionState) {}
    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didChange newState: RTCIceGatheringState) {}
    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didRemove candidates: [RTCIceCandidate]) {}
    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didOpen dataChannel: RTCDataChannel) {}

    nonisolated func peerConnectionShouldNegotiate(_ peerConnection: RTCPeerConnection) {
        DispatchQueue.main.async { Task { await self.negotiate() } }
    }

    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didGenerate candidate: RTCIceCandidate) {
        let note: [String: Any] = ["candidate": candidate.sdp, "sdpMid": candidate.sdpMid ?? "0", "sdpMLineIndex": Int(candidate.sdpMLineIndex)]
        DispatchQueue.main.async { if !self.closed { self.onNote?("ice", note) } }
    }

    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didChange newState: RTCPeerConnectionState) {
        DispatchQueue.main.async { self.changed(newState) }
    }

    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didAdd rtpReceiver: RTCRtpReceiver, streams mediaStreams: [RTCMediaStream]) {
        nonisolated(unsafe) let track = rtpReceiver.track
        DispatchQueue.main.async { self.got(track) }
    }

    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didStartReceivingOn transceiver: RTCRtpTransceiver) {
        nonisolated(unsafe) let track = transceiver.receiver.track
        DispatchQueue.main.async { self.got(track) }
    }
}

extension PeerLink: RTCDataChannelDelegate {
    nonisolated func dataChannelDidChangeState(_ dataChannel: RTCDataChannel) {
        DispatchQueue.main.async { self.tell(sharing: self.told.sharing, camera: self.told.camera) }
    }

    nonisolated func dataChannel(_ dataChannel: RTCDataChannel, didReceiveMessageWith buffer: RTCDataBuffer) {
        let data = buffer.data
        DispatchQueue.main.async { self.said(data) }
    }
}

#if DEBUG
extension PeerLink {
    func counts() async -> [String: Int] {
        var all: [String: Int] = [:]
        for s in await pc.statistics().statistics.values {
            func add(_ name: String, _ value: String) { all[name, default: 0] += (s.values[value] as? NSNumber)?.intValue ?? 0 }
            let kind = s.values["kind"] as? String ?? ""
            if s.type == "inbound-rtp" {
                add(kind + " in", "bytesReceived")
                if kind == "video" { add("frames", "framesDecoded") }
            }
            if s.type == "outbound-rtp" { add(kind + " out", "bytesSent") }
        }
        return all
    }
}
#endif
