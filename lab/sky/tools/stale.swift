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
    window.orderFrontRegardless()
  }
  func js(_ code: String) async -> String {
    do { return "\(try await view.callAsyncJavaScript(code, arguments: [:], in: nil, contentWorld: .page) ?? "nothing")" } catch { return "failed: \(error.localizedDescription)" }
  }
  func open(_ path: String = "") { view.load(URLRequest(url: URL(string: site + path)!)) }
  func ready() async -> Bool {
    for _ in 0..<240 {
      if await js("return !!(window.over && document.readyState === 'complete')") == "1" { return true }
      await nap(0.25)
    }
    return false
  }
  // The number of the version whose share.js runs on the page (the first one has none), taken from where the page itself has it
  func version() async -> String {
    guard await ready() else { return "never ready: " + (await js("return document.readyState + ' ' + document.body.innerText.slice(0, 200)")) }
    return await js("""
      const m = await import(document.querySelector('script[src*="start.js"]').src.replace(/start\\.js.*/, 'share.js'));
      return String(m.VERSION || ('ownSky' in m ? 'one without a number' : 1))
      """)
  }
  func share() async { _ = await js("document.querySelector('#share-sky').click(); await new Promise((r) => setTimeout(r, 1200)); return 1") }
}

func ask(_ what: String) async -> String {
  guard let (data, _) = try? await URLSession.shared.data(from: URL(string: site + "test/" + what)!) else { return "no answer" }
  return String(decoding: data, as: UTF8.self)
}
func online(_ n: Int) async { _ = await ask("asked"); _ = await ask("swap?\(n)") }

var bad = 0
@MainActor func check(_ what: String, _ tab: Tab, _ want: [String]) async {
  await nap(1.5)
  let got = await tab.version(), asked = await ask("asked"), right = want.contains(got) && !asked.contains("missing")
  if !right { bad += 1 }
  print(right ? "OK " : "NOT", what, "| version", got, want.contains(got) ? "" : "instead of " + want.joined(separator: " or "), "|", asked)
}

@MainActor func go() async {
  print("macOS", ProcessInfo.processInfo.operatingSystemVersionString, "WebKit", Bundle(for: WKWebView.self).infoDictionary?["CFBundleVersion"] ?? "?")
  let a = Tab()
  a.open(); await check("opened", a, ["1"])
  await a.share(); await online(2); a.view.reload(); await check("new version, one reload, share window open", a, ["2"])
  await a.share(); await online(3); a.view.reload(); await check("the next version, one reload", a, ["3"])
  a.view.reload(); await check("reload, nothing new", a, ["3"])
  await online(1); a.open(); await check("back to the first one", a, ["1", "3"]) // the page of before is asked for, its programs aren't: that was the fault
  await online(1); a.open(); await check("and again", a, ["1"])
  await online(3); a.open(); await check("new version, address typed again", a, ["3"])
  await online(1); a.open("privacy.html"); await nap(2); a.open(); await check("back to the first one", a, ["1"])
  a.open("privacy.html"); await nap(2); await online(2); a.open(); await check("new version, back from another page of ours", a, ["2"])
  await online(3); a.open("privacy.html"); await nap(2); a.view.goBack(); await check("new version, back with the arrow", a, ["2", "3"]) // what was open before may come back as it was
  a.view.reload(); await check("and one reload", a, ["3"])
  // The phone closes the app; later the app brings its tabs back
  await online(2); a.open(); await check("an older one again", a, ["2"])
  let kept = a.view.interactionState
  await online(3)
  let b = Tab()
  b.view.interactionState = kept; await check("new version, the app was closed and brings its tab back", b, ["2", "3"])
  b.view.reload(); await check("and one reload", b, ["3"])
  print(bad, "wrong")
  exit(bad == 0 ? 0 : 1)
}

let app = NSApplication.shared
app.setActivationPolicy(.accessory)
Task { @MainActor in await go() }
DispatchQueue.main.asyncAfter(deadline: .now() + 400) { print("too slow"); exit(1) }
app.run()
