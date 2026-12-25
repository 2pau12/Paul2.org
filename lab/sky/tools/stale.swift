// What a browser shows after a new version went online. Every browser on an iPhone is a window onto Apple's engine, and their round arrow calls reload().
import AppKit
import WebKit

let site = "http://127.0.0.1:8161/"
setvbuf(stdout, nil, _IOLBF, 0)
func nap(_ s: Double) async { try? await Task.sleep(nanoseconds: UInt64(s * 1e9)) }

@MainActor final class Tab: NSObject {
  let view: WKWebView
  let window: NSWindow
  override init() {
    let c = WKWebViewConfiguration()
    c.websiteDataStore = .default()
    view = WKWebView(frame: NSRect(x: 0, y: 0, width: 390, height: 760), configuration: c)
    window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 390, height: 760), styleMask: [.titled], backing: .buffered, defer: false)
    super.init()
    window.contentView = view
    window.isReleasedWhenClosed = false
    window.orderFrontRegardless()
  }
  // When the page loads itself again in the middle of it, an older engine never answers
  func js(_ code: String) async -> String {
    await withCheckedContinuation { back in
      var open = true
      func end(_ s: String) { if open { open = false; back.resume(returning: s) } }
      view.callAsyncJavaScript(code, arguments: [:], in: nil, in: .page) { r in
        switch r {
        case .success(let v): end("\(v)")
        case .failure(let e): end("failed: \(e.localizedDescription)")
        }
      }
      DispatchQueue.main.asyncAfter(deadline: .now() + 5) { end("no answer") }
    }
  }
  func open(_ path: String = "") { view.load(URLRequest(url: URL(string: site + path)!)) }
  func ready() async -> Bool {
    var silent = 0
    for _ in 0..<240 {
      let r = await js("return !!(window.over && document.readyState === 'complete')")
      if r == "1" { return true }
      if r == "no answer" { silent += 1; if silent == 4 { return false } }
      await nap(0.25)
    }
    return false
  }
  // The number of the version whose share.js runs on the page (the first one has none), taken from where the page itself has it
  func version() async -> String {
    var got = ""
    for _ in 0..<3 {
      guard await ready() else { return "never ready: " + (await js("return document.readyState + ' ' + document.body.innerText.slice(0, 200)")) }
      got = await js("""
        const m = await import(document.querySelector('script[src*="start.js"]').src.replace(/start\\.js.*/, 'share.js'));
        return String(m.VERSION || ('ownSky' in m ? 'one without a number' : 1))
        """)
      if Int(got) != nil { break }
    }
    return got
  }
  // Somebody looks at something else for ten minutes and comes back
  func leaveAndComeBack() async {
    _ = await js("""
      let away = true; Object.defineProperty(document, 'hidden', { get: () => away, configurable: true }); document.dispatchEvent(new Event('visibilitychange'));
      const time = Date.now; Date.now = () => time() + 6e5; away = false; document.dispatchEvent(new Event('visibilitychange')); return 1
      """)
    await nap(4)
  }
  func share() async { _ = await js("document.querySelector('#share-sky').click(); await new Promise((r) => setTimeout(r, 1200)); return 1") }
}

func ask(_ what: String) async -> String {
  guard let (data, _) = try? await URLSession.shared.data(from: URL(string: site + "test/" + what)!) else { return "no answer" }
  return String(decoding: data, as: UTF8.self)
}
func online(_ n: Int) async { _ = await ask("asked"); _ = await ask("swap?\(n)") }

var bad = 0
@MainActor func check(_ what: String, _ tab: Tab, _ want: Int) async {
  await nap(1.5)
  let got = await tab.version(), asked = await ask("asked"), right = got == "\(want)" && !asked.contains("missing")
  if !right { bad += 1 }
  print(right ? "OK " : "NOT", what, "| version", got, right ? "" : "instead of \(want)", "|", asked)
}

@MainActor func go() async {
  print("macOS", ProcessInfo.processInfo.operatingSystemVersionString, "WebKit", Bundle(for: WKWebView.self).infoDictionary?["CFBundleVersion"] ?? "?")
  let a = Tab()
  a.open(); await check("opened", a, 1)
  await a.share(); await online(2); a.view.reload(); await check("new version, one reload, share window open", a, 2)
  await a.share(); await online(3); a.view.reload(); await check("the next version, one reload", a, 3)
  a.view.reload(); await check("reload, nothing new", a, 3)
  await online(4); await a.leaveAndComeBack(); await check("new version, somebody comes back to the tab", a, 4)
  await a.share(); await online(5); await a.leaveAndComeBack(); await check("the same with the share window open", a, 5)
  await online(1); a.open(); await check("the first one again", a, 1)
  await online(6); a.open(); await check("new version, address typed again", a, 6)
  await online(1); a.open("privacy.html"); await nap(2); a.open(); await check("the first one again", a, 1)
  a.open("privacy.html"); await nap(2); await online(7); a.open(); await check("new version, back from another page of ours", a, 7)
  a.open("privacy.html"); await nap(2); await online(8); a.view.goBack(); await nap(4); await check("new version, back with the arrow", a, 8)
  // The phone closes the app; later the app brings its tabs back, as they were. Several times: loaded again too early, Apple's engine froze in one of five tries
  for n in [2, 4, 6, 8, 2, 4] {
    await online(n); let c = Tab(); c.open(); await check("opened in another tab", c, n)
    let kept = c.view.interactionState
    await online(n + 1)
    let d = Tab(); d.view.interactionState = kept; await nap(4); await check("new version, the app was closed and brings its tab back", d, n + 1)
    c.window.close(); d.window.close()
  }
  a.view.reload(); await check("the first tab again, one reload", a, 5)
  print(bad, "wrong")
  exit(bad == 0 ? 0 : 1)
}

let app = NSApplication.shared
app.setActivationPolicy(.accessory)
Task { @MainActor in await go() }
DispatchQueue.main.asyncAfter(deadline: .now() + 400) { print("too slow"); exit(1) }
app.run()
