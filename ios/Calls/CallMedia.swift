import AVFoundation
import WebRTC

/// Sound and camera for calls.
@MainActor
enum CallMedia {
    static let factory: RTCPeerConnectionFactory = {
        RTCInitializeSSL()
        return RTCPeerConnectionFactory(encoderFactory: RTCDefaultVideoEncoderFactory(), decoderFactory: RTCDefaultVideoDecoderFactory())
    }()

    // MARK: sound

    /// iOS decides when a call may use the microphone and the speaker (CallKit), so the call library has to wait for it.
    static func start() {
        let s = RTCAudioSession.sharedInstance()
        s.useManualAudio = true
        s.isAudioEnabled = false
    }

    /// Sets the sound up for a call. Only the settings: iOS turns it on itself.
    static func prepare(video: Bool) {
        let c = RTCAudioSessionConfiguration.webRTC()
        c.category = AVAudioSession.Category.playAndRecord.rawValue
        // the hands-free profile of headsets and cars (0x4: this option got another name in iOS 26)
        c.categoryOptions = [AVAudioSession.CategoryOptions(rawValue: 0x4), .allowBluetoothA2DP]
        // video calls play through the speaker, voice calls through the earpiece
        c.mode = (video ? AVAudioSession.Mode.videoChat : .voiceChat).rawValue
        RTCAudioSessionConfiguration.setWebRTC(c)
        change { try $0.setConfiguration(c) }
    }

    static func activated(_ session: AVAudioSession) {
        let s = RTCAudioSession.sharedInstance()
        s.audioSessionDidActivate(session)
        s.isAudioEnabled = true
    }

    static func deactivated(_ session: AVAudioSession) {
        let s = RTCAudioSession.sharedInstance()
        s.isAudioEnabled = false
        s.audioSessionDidDeactivate(session)
    }

    /// For the simulator, which has no CallKit to turn the sound on.
    static func activateMyself(_ on: Bool) {
        change { try $0.setActive(on) }
        RTCAudioSession.sharedInstance().isAudioEnabled = on
    }

    static func speaker(_ on: Bool) {
        change { try $0.overrideOutputAudioPort(on ? .speaker : .none) }
    }

    static var onSpeaker: Bool {
        AVAudioSession.sharedInstance().currentRoute.outputs.contains { $0.portType == .builtInSpeaker }
    }

    /// Headphones, a car or another speaker is connected: then the button offers a choice instead of on/off.
    static var hasOtherOutputs: Bool {
        let own: Set<AVAudioSession.Port> = [.builtInSpeaker, .builtInReceiver, .builtInMic]
        let s = AVAudioSession.sharedInstance()
        return s.currentRoute.outputs.contains { !own.contains($0.portType) } || (s.availableInputs ?? []).contains { !own.contains($0.portType) }
    }

    private static func change(_ work: (RTCAudioSession) throws -> Void) {
        let s = RTCAudioSession.sharedInstance()
        s.lockForConfiguration()
        defer { s.unlockForConfiguration() }
        do { try work(s) } catch { NSLog("Nefima call: sound: %@", "\(error)") }
    }

    static func microphoneAllowed() async -> Bool {
        if #available(iOS 17.0, *) { return await AVAudioApplication.requestRecordPermission() }
        return await withCheckedContinuation { c in AVAudioSession.sharedInstance().requestRecordPermission { c.resume(returning: $0) } }
    }

    static func cameraAllowed() async -> Bool { await AVCaptureDevice.requestAccess(for: .video) }
}

/// My camera in a call.
@MainActor
final class CallCamera {
    let track: RTCVideoTrack
    private(set) var front = true
    private let source: RTCVideoSource
    private let capturer: RTCCameraVideoCapturer
    private(set) var running = false
    #if targetEnvironment(simulator)
    private var fake: TestPicture?
    #endif

    init() {
        source = CallMedia.factory.videoSource()
        track = CallMedia.factory.videoTrack(with: source, trackId: "camera")
        capturer = RTCCameraVideoCapturer(delegate: source)
    }

    @discardableResult
    func start(front: Bool? = nil) async -> Bool {
        if let front { self.front = front }
        #if targetEnvironment(simulator)
        fake = fake ?? TestPicture(delegate: source)
        fake?.start()
        running = true
        return true
        #else
        let place: AVCaptureDevice.Position = self.front ? .front : .back
        let cameras = RTCCameraVideoCapturer.captureDevices()
        guard let device = cameras.first(where: { $0.position == place }) ?? cameras.first else { return false }
        // 1280 x 720 is what the other apps send too; the nearest one this camera has
        let formats = RTCCameraVideoCapturer.supportedFormats(for: device)
        let format = formats.min { size($0) < size($1) }
        guard let format else { return false }
        // iPad: keep the camera on when Nefima shares the screen with another app
        if capturer.captureSession.isMultitaskingCameraAccessSupported { capturer.captureSession.isMultitaskingCameraAccessEnabled = true }
        do {
            try await capturer.startCapture(with: device, format: format, fps: 30)
            running = true
            return true
        } catch {
            NSLog("Nefima call: camera: %@", "\(error)")
            return false
        }
        #endif
    }

    private func size(_ f: AVCaptureDevice.Format) -> Int {
        let d = CMVideoFormatDescriptionGetDimensions(f.formatDescription)
        let slow = f.videoSupportedFrameRateRanges.contains { $0.maxFrameRate >= 30 } ? 0 : 100_000
        return abs(Int(d.width) - 1280) + abs(Int(d.height) - 720) + slow
    }

    func stop() {
        guard running else { return }
        running = false
        #if targetEnvironment(simulator)
        fake?.stop()
        #else
        capturer.stopCapture()
        #endif
    }
}

#if targetEnvironment(simulator)
import UIKit

/// The simulator has no camera: a moving test picture, so video calls can be tried there.
private final class TestPicture: RTCVideoCapturer {
    private static var next = 0
    private var timer: Timer?
    private var n = 0

    /// Photos to use instead, separated by commas: each new camera takes the next one.
    private let photo: CGImage? = {
        let all = (ProcessInfo.processInfo.environment["NEFIMA_CAMERAS"] ?? "").split(separator: ",").map(String.init)
        guard !all.isEmpty else { return nil }
        next += 1
        return UIImage(contentsOfFile: all[(next - 1) % all.count])?.cgImage
    }()

    @MainActor func start() {
        timer?.invalidate()
        timer = Timer.scheduledTimer(timeInterval: 1.0 / 15, target: self, selector: #selector(frame), userInfo: nil, repeats: true)
    }

    @MainActor func stop() {
        timer?.invalidate()
        timer = nil
    }

    @objc private func frame() {
        n += 1
        let w = photo == nil ? 360 : 720, h = w * 16 / 9       // small without a photo: GitHub's Macs are slow
        var buffer: CVPixelBuffer?
        CVPixelBufferCreate(nil, w, h, kCVPixelFormatType_32BGRA, [kCVPixelBufferIOSurfacePropertiesKey: [:]] as CFDictionary, &buffer)
        guard let buffer else { return }
        CVPixelBufferLockBaseAddress(buffer, [])
        if let c = CGContext(data: CVPixelBufferGetBaseAddress(buffer), width: w, height: h, bitsPerComponent: 8,
                             bytesPerRow: CVPixelBufferGetBytesPerRow(buffer), space: CGColorSpaceCreateDeviceRGB(),
                             bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue) {
            c.setFillColor(UIColor(white: 0.36, alpha: 1).cgColor)
            c.fill(CGRect(x: 0, y: 0, width: w, height: h))
            if let photo {
                let k = max(CGFloat(w) / CGFloat(photo.width), CGFloat(h) / CGFloat(photo.height))
                let size = CGSize(width: CGFloat(photo.width) * k, height: CGFloat(photo.height) * k)
                c.draw(photo, in: CGRect(x: (CGFloat(w) - size.width) / 2, y: (CGFloat(h) - size.height) / 2, width: size.width, height: size.height))
            }
            if photo == nil {
                c.setFillColor(UIColor(white: 0.62, alpha: 1).cgColor)
                c.fill(CGRect(x: 0, y: CGFloat(n % 90) / 90 * CGFloat(h), width: CGFloat(w), height: 60))
            }
        }
        CVPixelBufferUnlockBaseAddress(buffer, [])
        let now = Int64(CACurrentMediaTime() * 1_000_000_000)
        delegate?.capturer(self, didCapture: RTCVideoFrame(buffer: RTCCVPixelBuffer(pixelBuffer: buffer), rotation: ._0, timeStampNs: now))
    }
}
#endif

/// The sound you hear while it rings at the other side: the ordinary telephone tone, made here so there is no file for it.
@MainActor
final class RingbackTone {
    private var player: AVAudioPlayer?

    func start() {
        guard player == nil else { return }
        player = try? AVAudioPlayer(data: Self.wave)
        player?.numberOfLoops = -1
        player?.volume = 0.5
        player?.play()
    }

    func stop() {
        player?.stop()
        player = nil
    }

    /// One second of 425 Hz and three seconds of silence, like European telephones, as a small WAV file in memory.
    private static let wave: Data = {
        let rate = 16_000, total = rate * 4
        var pcm = Data(capacity: total * 2)
        for i in 0..<total {
            let t = Double(i) / Double(rate)
            let edge = min(1, min(t, max(0, 1 - t)) / 0.02)      // no click at the start and the end
            let v = Int16(t < 1 ? sin(2 * .pi * 425 * t) * edge * 9000 : 0)
            withUnsafeBytes(of: v.littleEndian) { pcm.append(contentsOf: $0) }
        }
        var d = Data()
        func text(_ s: String) { d.append(contentsOf: s.utf8) }
        func num<T: FixedWidthInteger>(_ n: T) { withUnsafeBytes(of: n.littleEndian) { d.append(contentsOf: $0) } }
        text("RIFF"); num(UInt32(36 + pcm.count)); text("WAVEfmt "); num(UInt32(16)); num(UInt16(1)); num(UInt16(1))
        num(UInt32(rate)); num(UInt32(rate * 2)); num(UInt16(2)); num(UInt16(16)); text("data"); num(UInt32(pcm.count))
        d.append(pcm)
        return d
    }()
}
