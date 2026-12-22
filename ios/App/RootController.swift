import Combine
import SwiftUI
import UIKit
import WebRTC

/// The one screen of the app: the Nefima page, and during a call the call screen on top of it. When the call is made
/// small, a green bar sits above the page and a video keeps floating over it.
final class RootController: UIViewController {
    static let shared = RootController()

    let page = PageController()
    private var full: UIHostingController<CallScreen>?
    private var bar: UIHostingController<CallBar>?
    private var tile: FloatingVideo?
    private var pageTop: NSLayoutConstraint!
    private var shown: CallSession?
    private var small = false
    private var watch: Set<AnyCancellable> = []

    /// A call lies over the page
    var covered: Bool { full != nil }

    /// The screen on top, for alerts and share sheets
    var front: UIViewController {
        var v: UIViewController = self
        while let p = v.presentedViewController, !p.isBeingDismissed { v = p }
        return v
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = Look.back
        addChild(page)
        page.view.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(page.view)
        pageTop = page.view.topAnchor.constraint(equalTo: view.topAnchor)
        // an iPhone Duo has its clock and camera at the side: the page stays next to them
        let sides = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([pageTop, page.view.leadingAnchor.constraint(equalTo: sides.leadingAnchor),
                                     page.view.trailingAnchor.constraint(equalTo: sides.trailingAnchor), page.view.bottomAnchor.constraint(equalTo: view.bottomAnchor)])
        page.didMove(toParent: self)
        CallCenter.shared.$current.receive(on: DispatchQueue.main).sink { [weak self] in self?.show($0) }.store(in: &watch)
    }

    override var preferredStatusBarStyle: UIStatusBarStyle { shown != nil ? .lightContent : .default }
    override var prefersHomeIndicatorAutoHidden: Bool { false }

    override func viewSafeAreaInsetsDidChange() {
        super.viewSafeAreaInsetsDidChange()
        place()
    }

    /// On an iPad with windows, the round window buttons lie in the top left corner: the page starts below them.
    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        tile?.stay()
        guard #available(iOS 26.0, *), UIDevice.current.userInterfaceIdiom == .pad else { return }
        let buttons = max(0, view.edgeInsets(for: .safeArea(cornerAdaptation: .vertical)).top - view.safeAreaInsets.top)
        if page.additionalSafeAreaInsets.top != buttons { page.additionalSafeAreaInsets.top = buttons }
    }

    // MARK: calls

    private func show(_ call: CallSession?) {
        guard call !== shown else { return }
        clear()
        shown = call
        small = false
        if let call { openFull(call) }
        place()
    }

    private func openFull(_ call: CallSession) {
        view.endEditing(true)
        let h = UIHostingController(rootView: CallScreen(call: call, minimize: { [weak self] in self?.minimize() }, chess: { [weak self] in
            self?.minimize()
            self?.page.tell(["t": "chess"])
        }))
        h.view.backgroundColor = .clear
        add(h)
        h.view.frame = view.bounds
        h.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        h.view.alpha = 0
        UIView.animate(withDuration: 0.22) { h.view.alpha = 1 }
        full = h
    }

    func minimize() {
        guard let call = shown, !small else { return }
        small = true
        let old = full
        full = nil
        UIView.animate(withDuration: 0.22, animations: { old?.view.alpha = 0 }) { _ in self.remove(old) }
        let b = UIHostingController(rootView: CallBar(call: call) { [weak self] in self?.expand() })
        b.view.backgroundColor = .clear
        b.view.translatesAutoresizingMaskIntoConstraints = false
        add(b)
        NSLayoutConstraint.activate([b.view.topAnchor.constraint(equalTo: view.topAnchor), b.view.leadingAnchor.constraint(equalTo: view.leadingAnchor),
                                     b.view.trailingAnchor.constraint(equalTo: view.trailingAnchor), b.view.bottomAnchor.constraint(equalTo: page.view.topAnchor)])
        bar = b
        let t = FloatingVideo(call: call) { [weak self] in self?.expand() }
        view.addSubview(t)
        tile = t
        place()
        UIView.animate(withDuration: 0.22) { self.view.layoutIfNeeded() }
    }

    func expand() {
        guard let call = shown, small else { return }
        clear()
        small = false
        openFull(call)
        place()
        UIView.animate(withDuration: 0.22) { self.view.layoutIfNeeded() }
    }

    private func clear() {
        [full, bar].compactMap { $0 as UIViewController? }.forEach(remove)
        full = nil
        bar = nil
        tile?.removeFromSuperview()
        tile = nil
    }

    private func place() {
        guard isViewLoaded else { return }
        pageTop.constant = small ? view.safeAreaInsets.top + 34 : 0
        setNeedsStatusBarAppearanceUpdate()
    }

    private func add(_ c: UIViewController) {
        addChild(c)
        view.addSubview(c.view)
        c.didMove(toParent: self)
    }

    private func remove(_ c: UIViewController?) {
        guard let c else { return }
        c.willMove(toParent: nil)
        c.view.removeFromSuperview()
        c.removeFromParent()
    }
}

/// The other person's video while you read a chat during the call: drag it anywhere, tap it to go back.
private final class FloatingVideo: UIView {
    private let call: CallSession
    private let open: () -> Void
    private let box = VideoBox()
    private var watch: AnyCancellable?
    private var left = false, down: CGFloat = 0.92      // where it sits: the side, and how far down (0 to 1)
    private var area = CGRect.zero                      // where its middle may be

    init(call: CallSession, open: @escaping () -> Void) {
        self.call = call
        self.open = open
        let pad = UIDevice.current.userInterfaceIdiom == .pad
        super.init(frame: CGRect(x: 0, y: 0, width: pad ? 160 : 116, height: pad ? 232 : 168))
        layer.shadowColor = UIColor.black.cgColor
        layer.shadowOpacity = 0.3
        layer.shadowRadius = 14
        layer.shadowOffset = CGSize(width: 0, height: 6)
        box.frame = bounds
        box.backgroundColor = .black
        box.layer.cornerRadius = 20
        box.layer.cornerCurve = .continuous
        addSubview(box)
        addGestureRecognizer(UIPanGestureRecognizer(target: self, action: #selector(drag)))
        addGestureRecognizer(UITapGestureRecognizer(target: self, action: #selector(tap)))
        isAccessibilityElement = true
        accessibilityTraits = .button
        accessibilityLabel = Words.backToCall
        accessibilityIdentifier = "small video"
        watch = call.objectWillChange.receive(on: DispatchQueue.main).sink { [weak self] in self?.draw() }
        draw()
    }

    @available(*, unavailable) required init?(coder: NSCoder) { fatalError() }

    private func draw() {
        let v = call.seats.first { $0.video != nil }
        box.show(v?.video, fill: !(v?.sharing ?? false), mirror: false)
        isHidden = v == nil
    }

    override func didMoveToSuperview() {
        super.didMoveToSuperview()
        if superview == nil { box.show(nil, fill: true, mirror: false) } else { stay() }
    }

    @objc private func tap() { open() }

    @objc private func drag(_ g: UIPanGestureRecognizer) {
        guard let s = superview else { return }
        let m = g.translation(in: s)
        g.setTranslation(.zero, in: s)
        center = CGPoint(x: center.x + m.x, y: center.y + m.y)
        if g.state == .ended || g.state == .cancelled { settle(g.velocity(in: s)) }
    }

    /// Slides to the nearest side, inside the safe part of the screen.
    private func settle(_ v: CGPoint) {
        left = center.x + v.x * 0.15 < area.midX
        down = min(max((center.y + v.y * 0.15 - area.minY) / max(area.height, 1), 0), 1)
        UIView.animate(withDuration: 0.35, delay: 0, usingSpringWithDamping: 0.82, initialSpringVelocity: 0, options: [.allowUserInteraction]) { self.place() }
    }

    private func place() { center = CGPoint(x: left ? area.minX : area.maxX, y: area.minY + area.height * down) }

    /// Keeps its place when an iPad is turned or its window gets another size.
    func stay() {
        guard let s = superview else { return }
        let safe = s.bounds.inset(by: s.safeAreaInsets)
        let now = safe.insetBy(dx: min(14 + bounds.width / 2, safe.width / 2), dy: min(60 + bounds.height / 2, safe.height / 2))
        guard now != area else { return }
        area = now
        place()
    }
}

/// The colours behind the page (--panel in messenger-src/src/style.css)
enum Look {
    static let back = UIColor { $0.userInterfaceStyle == .dark ? .black : .white }
}
