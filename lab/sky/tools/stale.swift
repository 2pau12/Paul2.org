// What a browser shows after a new version went online. Most browsers on an iPhone are a window onto Apple's engine, and their round arrow calls reload().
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
  func ready() async -> Bool {
    for _ in 0..<240 {
      if await js("return !!(window.over && document.readyState === 'complete')") == "1" { return true }
      await nap(0.25)
    }
    return false
  }
  // Which version of each part runs: the newest share.js can make a number for somebody's sky, the first one couldn't
  func seen() async -> String {
    guard await ready() else { return "never ready: " + (await js("return document.readyState + ' ' + document.body.innerText.slice(0, 200)")) }
    return await js("""
      const m = await import('/share.js'), w = await import('/words.js'); document.querySelector('#share-sky').click(); await new Promise((r) => setTimeout(r, 1500));
      return ['share.js ' + ('ownSky' in m ? 'NEW' : 'old'), 'words.js ' + ('far' in w ? 'NEW' : 'old'), 'page of ' + document.lastModified, 'link ' + (document.querySelector('#share .lead b') || {}).textContent,
        'steps ' + history.length + ' ' + JSON.stringify(history.state), 'came by ' + performance.getEntriesByType('navigation')[0].type].join(', ')
      """)
  }
  func close() async { _ = await js("document.querySelector('#share .close').click(); await new Promise((r) => setTimeout(r, 600)); return 1") }
}

func ask(_ what: String) async -> String {
  guard let (data, _) = try? await URLSession.shared.data(from: URL(string: site + "test/" + what)!) else { return "no answer" }
  return String(decoding: data, as: UTF8.self)
}
func swap(_ n: Int) async { _ = await ask("asked"); _ = await ask("swap?\(n)") }

@MainActor func go() async {
  print("macOS", ProcessInfo.processInfo.operatingSystemVersionString, "WebKit", Bundle(for: WKWebView.self).infoDictionary?["CFBundleVersion"] ?? "?")
  let a = Tab()
  a.view.load(URLRequest(url: URL(string: site)!))
  print("1. opened:                            ", await a.seen()); print("     ", await ask("asked"))
  await swap(2); a.view.reload(); await nap(2)
  print("2. new version, reload, window open:  ", await a.seen()); print("     ", await ask("asked"))
  await swap(1); a.view.reload(); await nap(2)
  print("3. back to the old one, reload:       ", await a.seen()); print("     ", await ask("asked"))
  await a.close(); await swap(2); a.view.reload(); await nap(2)
  print("4. new version, reload, window closed:", await a.seen()); print("     ", await ask("asked"))
  await swap(1); a.view.reload(); await nap(2)
  print("5. back to the old one, reload:       ", await a.seen()); print("     ", await ask("asked"))
  // The phone closes the app; later the app brings its tabs back
  let kept = a.view.interactionState
  await swap(2)
  let b = Tab()
  b.view.interactionState = kept; await nap(2)
  print("6. new version, the tab comes back:   ", await b.seen()); print("     ", await ask("asked"))
  b.view.reload(); await nap(2)
  print("7. and now reload:                    ", await b.seen()); print("     ", await ask("asked"))
  b.view.reload(); await nap(2)
  print("8. once more:                         ", await b.seen()); print("     ", await ask("asked"))
  await swap(2); b.view.reload(); await nap(2)
  print("9. a newer one again, reload:         ", await b.seen()); print("     ", await ask("asked"))
  await swap(2); b.view.load(URLRequest(url: URL(string: site)!)); await nap(2)
  print("10. a newer one, address typed again: ", await b.seen()); print("     ", await ask("asked"))
  _ = await b.js("location.href = '/privacy.html'; return 1"); await nap(2); await swap(2); _ = await b.js("location.href = '/'; return 1"); await nap(2)
  print("11. from another page back to the map:", await b.seen()); print("     ", await ask("asked"))
  exit(0)
}

let app = NSApplication.shared
app.setActivationPolicy(.accessory)
Task { @MainActor in await go() }
DispatchQueue.main.asyncAfter(deadline: .now() + 400) { print("too slow"); exit(1) }
app.run()
