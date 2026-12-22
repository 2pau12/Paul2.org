import AVKit
import SwiftUI
import WebRTC

/// Nefima's own call screens: somebody calls, it rings, you talk, you see each other.
/// (On a locked phone and over other apps iOS only allows its own call screen; see CallCenter.)
struct CallScreen: View {
    @ObservedObject var call: CallSession
    let minimize: () -> Void
    let chess: () -> Void

    var body: some View {
        GeometryReader { g in
            ZStack {
                Backdrop(person: call.group ? nil : call.seats.first?.person ?? call.caller)
                if call.phase == .incoming {
                    Incoming(call: call, big: g.size.width >= 700)
                } else if call.showsVideo {
                    VideoCall(call: call, big: g.size.width >= 700, minimize: minimize, chess: chess)
                } else {
                    VoiceCall(call: call, big: g.size.width >= 700, minimize: minimize, chess: chess)
                }
            }
            .frame(width: g.size.width, height: g.size.height)
        }
        .foregroundStyle(.white)
        .environment(\.colorScheme, .dark)
    }
}

// MARK: - somebody calls

private struct Incoming: View {
    @ObservedObject var call: CallSession
    let big: Bool

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 7) {
                Image(systemName: call.video ? "video.fill" : "phone.fill").font(.system(size: 14, weight: .semibold))
                Text(call.video ? Words.incomingVideo : Words.incomingVoice).font(.system(size: 17, weight: .medium))
            }
            .foregroundStyle(.white.opacity(0.8))
            .padding(.top, 84)      // iOS puts its own small call banner above this
            Spacer(minLength: 20)
            ZStack {
                Pulse(size: big ? 196 : 164)
                Face(person: call.group ? nil : call.caller, size: big ? 196 : 164)
            }
            Text(call.title)
                .font(.system(size: 36, weight: .bold))
                .multilineTextAlignment(.center)
                .lineLimit(2)
                .minimumScaleFactor(0.6)
                .padding(.top, 30)
                .padding(.horizontal, 24)
            if call.group, let who = call.caller?.shown {
                Text(who).font(.system(size: 18)).foregroundStyle(.white.opacity(0.75)).padding(.top, 6)
            }
            Spacer(minLength: 20)
            HStack {
                CallButton(icon: "phone.down.fill", label: Words.decline, size: 76, fill: .callRed) { CallCenter.shared.hangUp(call) }
                Spacer()
                CallButton(icon: call.video ? "video.fill" : "phone.fill", label: Words.accept, size: 76, fill: .callGreen) { CallCenter.shared.answer(call) }
            }
            .frame(maxWidth: big ? 360 : 290)
            .padding(.bottom, big ? 80 : 46)
        }
    }
}

/// Two soft outlines that grow out of the picture while it rings. With "Reduce Motion" they stand still.
private struct Pulse: View {
    let size: CGFloat
    @State private var on = false
    @Environment(\.accessibilityReduceMotion) private var still

    var body: some View {
        ForEach(0..<2, id: \.self) { i in
            RoundedRectangle(cornerRadius: size * 0.26, style: .continuous)
                .stroke(.white.opacity(still ? 0.22 - Double(i) * 0.12 : on ? 0 : 0.35), lineWidth: 1.5)
                .frame(width: size, height: size)
                .scaleEffect(still ? 1.16 + CGFloat(i) * 0.17 : on ? 1.5 : 1)
                .animation(still ? nil : .easeOut(duration: 2.2).repeatForever(autoreverses: false).delay(Double(i) * 1.1), value: on)
        }
        .onAppear { on = true }
    }
}

// MARK: - talking

private struct VoiceCall: View {
    @ObservedObject var call: CallSession
    let big: Bool
    let minimize: () -> Void
    let chess: () -> Void

    var body: some View {
        VStack(spacing: 0) {
            TopBar(call: call, minimize: minimize, plain: true)
            Spacer(minLength: 16)
            if call.group, !call.seats.isEmpty {
                VStack(spacing: 26) {       // two next to each other, a third one below them in the middle
                    ForEach(Array(stride(from: 0, to: call.seats.count, by: 2)), id: \.self) { first in
                        HStack(alignment: .top, spacing: 20) {
                            ForEach(call.seats.dropFirst(first).prefix(2)) { s in
                                VStack(spacing: 10) {
                                    Face(person: s.person, size: big ? 140 : 108).opacity(s.joining ? 0.5 : 1)
                                    Text(s.person.shown).font(.system(size: 16, weight: .semibold)).lineLimit(1)
                                }
                                .frame(maxWidth: big ? 250 : 155)
                            }
                        }
                    }
                }
            } else {
                Face(person: call.group ? nil : call.seats.first?.person, size: big ? 196 : 164)
            }
            Text(call.title)
                .font(.system(size: 34, weight: .bold))
                .multilineTextAlignment(.center)
                .lineLimit(2)
                .minimumScaleFactor(0.6)
                .padding(.top, 28)
                .padding(.horizontal, 24)
            Status(call: call).font(.system(size: 18)).foregroundStyle(.white.opacity(0.78)).padding(.top, 8)
            Spacer(minLength: 16)
            Buttons(call: call, video: false, chess: chess)
                .padding(.bottom, big ? 64 : 34)
        }
    }
}

private struct VideoCall: View {
    @ObservedObject var call: CallSession
    let big: Bool
    let minimize: () -> Void
    let chess: () -> Void
    @State private var bars = true
    @State private var hide: Task<Void, Never>?

    var body: some View {
        ZStack {
            Tiles(call: call, big: big)
                .ignoresSafeArea()
                .contentShape(Rectangle())
                .onTapGesture { show(!bars) }
            if bars {
                ZStack {
                    Shade(up: true)
                    Shade(up: false)
                    VStack(spacing: 0) {
                        TopBar(call: call, minimize: minimize, plain: false)
                        Spacer()
                        Buttons(call: call, video: true, chess: chess)
                            .padding(.bottom, big ? 40 : 22)
                    }
                }
                .transition(.opacity)
            }
            if let mine = call.myVideo {
                Corner(top: bars ? 74 : 12, bottom: bars ? 132 : 16) {
                    VideoView(track: mine, fill: true, mirror: call.front)
                        .frame(width: big ? 168 : 108, height: big ? 224 : 162)
                        .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                        .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).strokeBorder(.white.opacity(0.18), lineWidth: 1))
                        .shadow(color: .black.opacity(0.35), radius: 14, y: 6)
                }
            }
        }
        .onAppear { show(true) }
        .onChange(of: call.phase) { _ in show(true) }
        .onDisappear { hide?.cancel() }
    }

    /// The buttons get out of the way after a few seconds, once you see each other.
    private func show(_ on: Bool) {
        hide?.cancel()
        withAnimation(.easeInOut(duration: 0.22)) { bars = on }
        guard on else { return }
        hide = Task {
            try? await Task.sleep(nanoseconds: 5_000_000_000)
            guard !Task.isCancelled, call.phase == .talking, call.seats.contains(where: { $0.video != nil }) else { return }
            withAnimation(.easeInOut(duration: 0.3)) { bars = false }
        }
    }
}

/// A soft dark edge, so white text stays readable on a bright picture. It starts at the very edge of the screen.
private struct Shade: View {
    let up: Bool
    var body: some View {
        LinearGradient(colors: [.black.opacity(0.5), .clear], startPoint: up ? .top : .bottom, endPoint: up ? .bottom : .top)
            .frame(height: up ? 200 : 250)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: up ? .top : .bottom)
            .ignoresSafeArea()
            .allowsHitTesting(false)
    }
}

private struct Tiles: View {
    @ObservedObject var call: CallSession
    let big: Bool

    var body: some View {
        GeometryReader { g in
            let n = call.seats.count
            if n <= 1 {
                tile(call.seats.first, alone: true).frame(width: g.size.width, height: g.size.height)
            } else {
                let sideways = g.size.width > g.size.height
                let columns = n == 2 ? (sideways ? 2 : 1) : 2
                let rows = Int((Double(n) / Double(columns)).rounded(.up))
                let w = (g.size.width - CGFloat(columns - 1) * 3) / CGFloat(columns), h = (g.size.height - CGFloat(rows - 1) * 3) / CGFloat(rows)
                VStack(spacing: 3) {
                    ForEach(0..<rows, id: \.self) { r in
                        HStack(spacing: 3) {
                            ForEach(call.seats.dropFirst(r * columns).prefix(columns)) { s in
                                let last = r == rows - 1 && n % columns != 0
                                tile(s, alone: false).frame(width: last ? g.size.width : w, height: h)
                            }
                        }
                    }
                }
            }
        }
    }

    @ViewBuilder
    private func tile(_ s: CallSession.Seat?, alone: Bool) -> some View {
        ZStack {
            if let v = s?.video {
                Color.black
                VideoView(track: v, fill: !(s?.sharing ?? false), mirror: false)
            } else {
                if !alone { Color.white.opacity(0.06) }
                VStack(spacing: 14) {
                    Face(person: call.group && s == nil ? nil : s?.person, size: alone ? (big ? 196 : 150) : 96)
                    if alone { Text(call.title).font(.system(size: 28, weight: .bold)).lineLimit(1) }
                }
                .opacity(s?.joining == true && !alone ? 0.55 : 1)
            }
            if !alone, let s {
                Text(s.person.shown)
                    .font(.system(size: 14, weight: .semibold))
                    .lineLimit(1)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 5)
                    .background(.black.opacity(0.45), in: Capsule())
                    .padding(10)
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
            }
        }
        .clipped()
    }
}

private struct TopBar: View {
    @ObservedObject var call: CallSession
    let minimize: () -> Void
    let plain: Bool

    var body: some View {
        HStack(alignment: .center, spacing: 12) {
            CallButton(icon: "chevron.down", label: Words.minimize, size: 44, words: false, action: minimize)
            VStack(spacing: 2) {
                if plain {
                    Label(Words.encrypted, systemImage: "lock.fill").font(.system(size: 13, weight: .medium)).foregroundStyle(.white.opacity(0.7))
                } else {
                    Text(call.title).font(.system(size: 17, weight: .semibold)).lineLimit(1)
                    Status(call: call).font(.system(size: 14)).foregroundStyle(.white.opacity(0.85))
                }
            }
            .frame(maxWidth: .infinity)
            if !plain, call.cameraOn {
                CallButton(icon: "arrow.triangle.2.circlepath.camera.fill", label: Words.flip, size: 44, words: false) { Task { await call.flip() } }
            } else {
                Color.clear.frame(width: 44, height: 44)
            }
        }
        .padding(.horizontal, 14)
        .padding(.top, 8)
    }
}

/// "Ringing…", "Connecting…", then how long you have been talking
private struct Status: View {
    @ObservedObject var call: CallSession

    var body: some View {
        if call.isOver { Text(call.ending) }
        else if call.held { Text(Words.onHold) }
        else if let s = call.seats.first(where: { $0.sharing }), call.phase == .talking, call.group { Text(s.person.shown + " · " + Words.sharingScreen) }
        else if call.phase == .talking, let since = call.since {
            TimelineView(.periodic(from: since, by: 1)) { t in Text(Self.length(t.date.timeIntervalSince(since))).monospacedDigit() }
        }
        else if call.phase == .outgoing { Text(Words.ringing) }
        else { Text(call.wasConnected ? Words.reconnecting : Words.connecting) }
    }

    static func length(_ s: TimeInterval) -> String {
        let n = max(0, Int(s.rounded()))
        return n >= 3600 ? String(format: "%d:%02d:%02d", n / 3600, n / 60 % 60, n % 60) : String(format: "%d:%02d", n / 60, n % 60)
    }
}

private struct Buttons: View {
    @ObservedObject var call: CallSession
    let video: Bool
    let chess: () -> Void
    @State private var routes = AVRoutePickerView()

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            CallButton(icon: call.speaker ? "speaker.wave.3.fill" : "speaker.wave.2.fill", label: Words.speaker, on: call.speaker, words: !video) {
                if CallMedia.hasOtherOutputs { routes.open() } else { CallCenter.shared.speaker(call, !call.speaker) }
            }
            .background(RoutePicker(view: routes).frame(width: 1, height: 1).opacity(0.02))
            CallButton(icon: call.cameraOn ? "video.fill" : "video.slash.fill", label: Words.camera, on: call.cameraOn, words: !video) {
                Task { await call.turnCamera(!call.cameraOn) }
            }
            CallButton(icon: call.muted ? "mic.slash.fill" : "mic.fill", label: call.muted ? Words.unmute : Words.mute, on: call.muted, words: !video) {
                CallCenter.shared.mute(call, !call.muted)
            }
            if !call.group {
                CallButton(image: "Chess", label: Words.chess, words: !video, action: chess)
            }
            CallButton(icon: "phone.down.fill", label: Words.hangUp, fill: .callRed, words: !video) { CallCenter.shared.hangUp(call) }
        }
        .padding(.horizontal, 12)
        .disabled(call.isOver)
        .opacity(call.isOver ? 0.4 : 1)
    }
}

// MARK: - pieces

/// A round button, glass where iOS has it
struct CallButton: View {
    var icon = ""
    var image: String?
    let label: String
    var size: CGFloat = 60
    var on = false
    var fill: Color?
    var words = true
    let action: () -> Void

    var body: some View {
        VStack(spacing: 7) {
            Button {
                Haptics.tap()
                action()
            } label: {
                Group {
                    if let image { Image(image).renderingMode(.template).resizable().scaledToFit().frame(width: size * 0.44, height: size * 0.44) }
                    else { Image(systemName: icon).font(.system(size: size * 0.36, weight: .semibold)) }
                }
                .foregroundStyle(on ? .black : .white)
                .frame(width: size, height: size)
                .contentShape(Circle())
            }
            .buttonStyle(Press())
            .modifier(Round(on: on, fill: fill))
            .accessibilityLabel(label)
            .accessibilityAddTraits(on ? .isSelected : [])
            if words {
                Text(label)
                    .font(.system(size: 12, weight: .medium))
                    .foregroundStyle(.white.opacity(0.85))
                    .multilineTextAlignment(.center)
                    .lineLimit(2)
                    .minimumScaleFactor(0.8)
                    .frame(width: size + 8)
                    .accessibilityHidden(true)
            }
        }
    }

    private struct Press: ButtonStyle {
        func makeBody(configuration: Configuration) -> some View {
            configuration.label.scaleEffect(configuration.isPressed ? 0.92 : 1).animation(.easeOut(duration: 0.12), value: configuration.isPressed)
        }
    }

    private struct Round: ViewModifier {
        let on: Bool
        let fill: Color?
        func body(content: Content) -> some View {
            if let fill { content.background(fill, in: Circle()) }
            else if on { content.background(.white, in: Circle()) }
            else if #available(iOS 26.0, *) { content.glassEffect(.regular.interactive(), in: .circle) }
            else { content.background(.white.opacity(0.16), in: Circle()).background(.ultraThinMaterial, in: Circle()) }
        }
    }
}

/// Profile picture in Nefima's rounded square
struct Face: View {
    let person: Person?         // nil = a group
    let size: CGFloat
    @State private var picture: UIImage?

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: size * 0.26, style: .continuous)
        ZStack {
            shape.fill(tint.opacity(0.32))
            shape.fill(.white.opacity(0.06))
            if let picture { Image(uiImage: picture).resizable().scaledToFill() }
            else if let person { Text(person.initials).font(.system(size: size * 0.36, weight: .bold)).foregroundStyle(Color(uiColor: UIColor(rgb: person.tint).mixed(with: .white, 0.55))) }
            else { Image(systemName: "person.2.fill").font(.system(size: size * 0.34)).foregroundStyle(.white.opacity(0.85)) }
        }
        .frame(width: size, height: size)
        .clipShape(shape)
        .task(id: person?.avatar) { picture = await Pictures.load(person?.picture(small: false)) }
        .accessibilityHidden(true)
    }

    private var tint: Color { person.map { Color(uiColor: UIColor(rgb: $0.tint)) } ?? .white }
}

/// The caller's picture, very blurred, behind everything. Without a picture: their colour, very dark.
private struct Backdrop: View {
    let person: Person?
    @State private var picture: UIImage?

    var body: some View {
        ZStack {
            Color(uiColor: UIColor(rgb: person?.tint ?? 0x64748b).mixed(with: UIColor(rgb: 0x0b0e13), 0.8))
            if let picture {
                GeometryReader { g in
                    Image(uiImage: picture).resizable().interpolation(.high).scaledToFill()
                        .frame(width: g.size.width, height: g.size.height)
                        .clipped()
                }
                .blur(radius: 24, opaque: true)
                Color.black.opacity(0.45)
            }
        }
        .ignoresSafeArea()
        .task(id: person?.avatar) {
            guard let full = await Pictures.load(person?.picture(small: false)) else { return picture = nil }
            // a few pixels stretched over the screen are already blurred, and cost the phone almost nothing
            let tiny = CGSize(width: 18, height: 18)
            picture = UIGraphicsImageRenderer(size: tiny).image { _ in full.draw(in: CGRect(origin: .zero, size: tiny)) }
        }
    }
}

/// My own picture: drag it to any corner
private struct Corner<Content: View>: View {
    let top: CGFloat
    let bottom: CGFloat
    @ViewBuilder let content: Content
    @State private var right = true
    @State private var up = true
    @GestureState private var move = CGSize.zero
    @State private var size = CGSize.zero

    var body: some View {
        GeometryReader { g in
            content
                .background(GeometryReader { s in Color.clear.onAppear { size = s.size }.onChange(of: s.size) { size = $0 } })
                .offset(x: (right ? g.size.width - size.width - 14 : 14) + move.width, y: (up ? top : g.size.height - size.height - bottom) + move.height)
                .gesture(DragGesture()
                    .updating($move) { v, s, _ in s = v.translation }
                    .onEnded { v in
                        let x = (right ? g.size.width - size.width - 14 : 14) + v.predictedEndTranslation.width + size.width / 2
                        let y = (up ? top : g.size.height - size.height - bottom) + v.predictedEndTranslation.height + size.height / 2
                        right = x > g.size.width / 2
                        up = y < g.size.height / 2
                    })
                .animation(.spring(response: 0.36, dampingFraction: 0.82), value: right)
                .animation(.spring(response: 0.36, dampingFraction: 0.82), value: up)
                .animation(.spring(response: 0.36, dampingFraction: 0.82), value: move == .zero)
                .animation(.easeInOut(duration: 0.22), value: top)
        }
    }
}

struct VideoView: UIViewRepresentable {
    let track: RTCVideoTrack
    let fill: Bool
    let mirror: Bool

    func makeUIView(context: Context) -> VideoBox { VideoBox() }
    func updateUIView(_ v: VideoBox, context: Context) { v.show(track, fill: fill, mirror: mirror) }
    static func dismantleUIView(_ v: VideoBox, coordinator: ()) { v.show(nil, fill: true, mirror: false) }
}

final class VideoBox: UIView {
    private let screen = RTCMTLVideoView()
    private var track: RTCVideoTrack?

    override init(frame: CGRect) {
        super.init(frame: frame)
        clipsToBounds = true
        screen.frame = bounds
        screen.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        addSubview(screen)
    }

    @available(*, unavailable) required init?(coder: NSCoder) { fatalError() }

    func show(_ t: RTCVideoTrack?, fill: Bool, mirror: Bool) {
        screen.videoContentMode = fill ? .scaleAspectFill : .scaleAspectFit
        screen.transform = mirror ? CGAffineTransform(scaleX: -1, y: 1) : .identity
        guard t !== track else { return }
        track?.remove(screen)
        track = t
        t?.add(screen)
    }
}

private struct RoutePicker: UIViewRepresentable {
    let view: AVRoutePickerView
    func makeUIView(context: Context) -> AVRoutePickerView { view }
    func updateUIView(_ v: AVRoutePickerView, context: Context) {}
}

private extension AVRoutePickerView {
    /// Opens Apple's list of speakers, headphones and cars.
    func open() { subviews.compactMap { $0 as? UIButton }.first?.sendActions(for: .touchUpInside) }
}

extension Color {
    static let callRed = Color(uiColor: UIColor(rgb: 0xeb4034))
    static let callGreen = Color(uiColor: UIColor(rgb: 0x2fb457))
}

/// While you do something else during a call: a green bar at the top, tap it to go back.
struct CallBar: View {
    @ObservedObject var call: CallSession
    let open: () -> Void

    var body: some View {
        Button(action: open) {
            HStack(spacing: 8) {
                Image(systemName: call.video ? "video.fill" : "phone.fill").font(.system(size: 13, weight: .bold))
                Text(call.title).lineLimit(1)
                Status(call: call).foregroundStyle(.white.opacity(0.9))
            }
            .font(.system(size: 15, weight: .semibold))
            .foregroundStyle(.white)
            .padding(.horizontal, 16)
            .frame(maxWidth: .infinity)
            .frame(height: 34)
            .contentShape(Rectangle())
        }
        .frame(maxHeight: .infinity, alignment: .bottom)
        .background(Color.callGreen.ignoresSafeArea())
        .accessibilityLabel(Words.backToCall)
    }
}
