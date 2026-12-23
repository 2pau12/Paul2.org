#!/usr/bin/env python3
"""Oradaro in the real Safari of an iPhone: in the simulator of a Mac, GitHub has some (.github/workflows/sky.yml).
It goes through the pages, says what is wrong and prints small pictures as text (base64 -d makes a picture of a block again).
The page comes from this folder; satellites, planes and rockets come from the live server. python3 safari.py "iPhone 17 Pro" """
import glob
import http.client
import itertools
import json
import os
import pathlib
import queue
import re
import subprocess
import sys
import threading
import time
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PAGE = pathlib.Path(__file__).resolve().parents[1]
WORK = pathlib.Path(os.environ.get("RUNNER_TEMP", "/tmp")) / "oradaro"
KIND = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".txt": "text/plain; charset=utf-8", ".svg": "image/svg+xml",
        ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json"}
PORT = 8141
steps, waiting, answers, number, began = {}, queue.Queue(), {}, itertools.count(1), time.time()
loads, changes = [], []  # when the page was loaded; what is changed in its files for a test

# In the page: notes what goes wrong, and runs the steps it is given. As files, because the page allows no other scripts.
PROBE = """
window.wrong = [];
addEventListener('error', (e) => wrong.push('error: ' + (e.message || (e.target && (e.target.src || e.target.href)) || '?') + ' ' + String(e.filename || '').split('/').pop() + ':' + (e.lineno || '')), true);
addEventListener('unhandledrejection', (e) => wrong.push('promise: ' + (e.reason && (e.reason.stack || e.reason.message) || e.reason)));
addEventListener('securitypolicyviolation', (e) => wrong.push('refused: ' + e.violatedDirective + ' ' + e.blockedURI));
window.nap = (n) => new Promise((r) => setTimeout(r, n));
window.until = async (f, ms) => { const t = Date.now(); for (;;) { const x = f(); if (x) return x; if (Date.now() - t > (ms || 20000)) throw new Error('waited in vain for ' + f); await nap(150); } };
window.said = (n, x) => fetch('/test/done/' + n, { method: 'POST', body: JSON.stringify(x === undefined ? null : x) });
window.words = (q) => { const e = document.querySelector(q); return e && e.checkVisibility() ? e.innerText.replace(/\\s*\\n\\s*/g, ' | ') : null; };
(async () => { for (;;) { try { const r = await fetch('/test/next', { cache: 'no-store' }), n = r.status === 200 && await r.text(); if (n) await new Promise((ok) => { const s = document.createElement('script'); s.src = '/test/step/' + n + '.js'; s.onload = s.onerror = () => { s.remove(); ok(); }; document.head.append(s); }); } catch { await nap(500); } } })();
"""


def live():
    """The address of the live server, as its status page says it."""
    text = urllib.request.urlopen("https://api.paul2.org/p2diag/sky.txt", timeout=30).read().decode()
    return re.search(r"^address: (\S+)", text, re.M)[1]


class Page(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *_):
        pass

    def give(self, body, kind="text/plain", status=200, **more):
        self.send_response(status)
        for k, v in {"Content-Type": kind, "Content-Length": len(body), "Cache-Control": "no-store", **more}.items():
            self.send_header(k.replace("_", "-"), str(v))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def pass_on(self):
        c = http.client.HTTPSConnection(LIVE, timeout=40)
        c.request("GET", self.path, headers={"Accept-Encoding": self.headers.get("Accept-Encoding", ""), "User-Agent": "test"})
        r = c.getresponse()
        self.give(r.read(), r.getheader("Content-Type", ""), r.status, **{k: r.getheader(k.replace("_", "-")) for k in ("Content_Encoding", "Last_Modified") if r.getheader(k.replace("_", "-"))})
        c.close()

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        path = self.path.split("?")[0]
        if path.startswith(("/live/", "/now/", "/api/")):
            return self.pass_on()
        if path == "/test/probe.js":
            return self.give(PROBE.encode(), KIND[".js"])
        if path == "/test/next":
            try:
                return self.give(str(waiting.get(timeout=20)).encode())
            except queue.Empty:
                return self.give(b"", status=204)
        if path.startswith("/test/step/"):
            n = int(re.search(r"\d+", path)[0])
            return self.give(f"(async () => {{ {steps[n]} }})().then((x) => said({n}, x), (e) => said({n}, {{ failed: String(e && e.message || e) }}));".encode(), KIND[".js"])
        file = (PAGE / (path.strip("/") or "index.html")).resolve()
        if PAGE not in file.parents or not file.is_file():
            return self.give(b"not here", status=404)
        body = file.read_bytes()
        if file.name == "index.html":
            loads.append(time.time())
            body = body.replace(b"<head>", b'<head><script src="/test/probe.js"></script>', 1)
        for name, old, new in changes:
            if file.name == name:
                body = body.replace(old.encode(), new.encode())
        self.give(body, KIND.get(file.suffix, "application/octet-stream"))

    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        if self.path.startswith("/test/done/"):
            answers[int(self.path.rsplit("/", 1)[1])].put(json.loads(body))
        self.give(b"")


def say(*what):
    print(f"{time.time() - began:5.0f} s ", *what, flush=True)


def ctl(*what, most=300, must=True):
    r = subprocess.run(["xcrun", "simctl", *what], capture_output=True, text=True, timeout=most)
    if r.returncode and must:
        raise SystemExit("simctl " + " ".join(what) + ": " + (r.stderr or r.stdout).strip())
    return r.stdout


def find(name):
    """This iPhone with the newest system, or else the newest iPhone."""
    systems = json.loads(ctl("list", "devices", "available", "-j"))["devices"]
    order = sorted((s for s in systems if ".iOS-" in s), key=lambda s: [int(n) for n in re.findall(r"\d+", s.split(".iOS-")[1])], reverse=True)
    all_ = [(s.split(".")[-1], d) for s in order for d in systems[s] if d["name"].startswith("iPhone")]
    return ([x for x in all_ if x[1]["name"] == name] or [x for x in all_ if "Duo" not in x[1]["name"]] or all_)[0]


bad = []


def check(what, ok, got=""):
    say("OK: " if ok else "NOT:", what, "" if ok else f"-> {str(got)[:700]}")
    if not ok:
        bad.append(what)


def run(code, most=60):
    """One step in the page. What it returns comes back."""
    n = next(number)
    steps[n], answers[n] = code, queue.Queue()
    waiting.put(n)
    try:
        return answers[n].get(timeout=most)
    except queue.Empty:
        while not waiting.empty():  # the next page must not find it
            waiting.get_nowait()
        return {"failed": "no answer"}


def picture(name):
    WORK.mkdir(exist_ok=True)
    ctl("io", ID, "screenshot", str(WORK / f"{name}.png"), must=False)


def step(name, code, good=lambda x: True, most=60):
    got = run(code, most)
    check(name, not (isinstance(got, dict) and "failed" in got) and good(got), got)
    picture(f"{len(list(WORK.glob('*.png'))) + 1:02d}-{re.sub(r'[^a-z]+', '-', name.lower())}")
    say("     ", str(got)[:420])
    return got


def memory(name=""):
    """What Safari's programs for the page and for its drawing take, counted as an iPhone counts it."""
    for line in subprocess.run(["ps", "-axo", "pid,rss,command"], capture_output=True, text=True).stdout.splitlines():
        m = re.search(r"^\s*(\d+)\s+(\d+)\s.*com\.apple\.WebKit\.(WebContent|GPU)", line)
        if m and "CoreSimulator" in line:
            r = subprocess.run(["sudo", "-n", "footprint", m[1]], capture_output=True, text=True).stdout
            say("     ", name, m[3], f"{int(m[2]) // 1024} MB", *re.findall(r"Footprint: ([\d.]+ \w+)", r)[:1])


def crashes():
    """What the Mac wrote down about programs that fell over."""
    time.sleep(6)
    for f in sorted(glob.glob(os.path.expanduser("~/Library/Logs/DiagnosticReports/**/*.ips"), recursive=True) + glob.glob("/Library/Logs/DiagnosticReports/*.ips")):
        if f in seen or os.path.getmtime(f) < began:
            continue
        seen.add(f)
        try:
            d = json.loads(open(f).read().split("\n", 1)[1])
        except (ValueError, IndexError, OSError) as e:
            say("report", f, e)
            continue
        say("FELL OVER:", d.get("procName"), json.dumps(d.get("exception")), json.dumps(d.get("termination"))[:600], json.dumps(d.get("asi"))[:900])
        for th in d.get("threads", []):
            if th.get("triggered"):
                for q in th["frames"][:28]:
                    print("        ", d["usedImages"][q["imageIndex"]].get("name"), q.get("symbol"), q.get("imageOffset"))


def said(words, last="4m", most=40):
    """Lines of the simulator's own log."""
    r = subprocess.run(["xcrun", "simctl", "spawn", ID, "log", "show", "--last", last, "--style", "compact", "--predicate", f'(process CONTAINS "WebKit" OR process == "MobileSafari") AND ({" OR ".join(f"eventMessage CONTAINS[c] {json.dumps(w)}" for w in words)})'], capture_output=True, text=True, timeout=120).stdout.splitlines()
    for line in r[-most:]:
        print("        ", line[:330])


def show(url):
    for _ in range(5):
        if subprocess.run(["xcrun", "simctl", "openurl", ID, url], capture_output=True, timeout=200).returncode == 0:
            return
        time.sleep(8)


seen = set()
TRY = {  # the page without one of its parts: which one brings Safari down?
    "no drawing at all": [("theme.js", "(() => {\n  const el", "HTMLCanvasElement.prototype.getContext = ((g) => function (k, ...r) { return /webgl/.test(k) ? null : g.call(this, k, ...r); })(HTMLCanvasElement.prototype.getContext);\n(() => {\n  const el")],
    "without both own layers": [("earth.js", "m.addLayer(custom.face, 'border'); m.addLayer(custom.things);", "")],
    "without the Earth's face": [("earth.js", "m.addLayer(custom.face, 'border');", "")],
    "without the things": [("earth.js", "m.addLayer(custom.things);", "")],
    "without pictures": [("earth.js", "if (E.o.icons && !E.sheet)", "if (false)")],
    "without dots": [("earth.js", "gl.bindVertexArray(sv); gl.drawArrays(gl.POINTS, 0, E.n);", "")],
    "without trails": [("earth.js", "if (E.trail > 0)", "if (false)")],
    "without smooth edges": [("earth.js", "antialias: true", "antialias: false")],
}


def why():
    crashes()
    said(["crash", "terminat", "exceeded", "jetsam", "killed", "context lost"], "6m", 60)
    for name, change in TRY.items():
        changes[:] = change
        ctl("terminate", ID, "com.apple.mobilesafari", must=False)
        time.sleep(2)
        n = len(loads)
        show(f"http://localhost:{PORT}/?{abs(hash(name)) % 1000}")
        time.sleep(4)
        t, got = time.time(), None
        while time.time() - t < 40 and not (isinstance(got, dict) and got.get("on")):
            got = run("return { on: !!(window.over && over.S.on), map: !!(window.over && over.earth && over.earth()), wrong };", 12)
            time.sleep(2)
        time.sleep(8)
        say("TRY", name, "-> loaded", len(loads) - n, "times,", json.dumps(got)[:300], "| later:", json.dumps(run("return over.S.sats ? over.S.sats.n : 'none';", 12))[:200])
        memory(name)
        picture("try-" + re.sub(r"[^a-z]+", "-", name.lower()))
        crashes()
    changes.clear()


def pages():
    step("The page starts", "await until(() => window.over && over.S.on, 200000); over.S.touched = true; await nap(5000); return { head: words('#head'), spot: words('#spot-t'), size: [innerWidth, innerHeight, devicePixelRatio], map: !!over.earth(), agent: navigator.userAgent };", lambda x: x["map"] and "over your head" in (x["head"] or ""), 230)
    memory()
    if bad:
        say("Without that the rest makes no sense.", run("return wrong;", 20))
        return why()
    step("Planes", "over.tab('planes'); await until(() => over.S.planes.state === 'live', 30000); await nap(4000); return { head: words('#planes-h'), list: words('#planes'), n: over.S.planes.list.length };", lambda x: x["n"] > 0)
    step("A plane with its route", "const p = over.S.planes.list.find((q) => q.from && q.to && q.ft > 20000) || over.S.planes.list.find((q) => q.from && q.to); if (!p) return 'no plane with a route here now'; window.one = p; over.select({ kind: 'plane', hex: p.hex }, true); await nap(5000); return { title: words('#card-t'), trip: words('#card-trip'), facts: words('#card-f') };", lambda x: isinstance(x, str) or " left" in (x["trip"] or "") or "landing" in x["trip"])
    step("Its whole way", "if (!window.one) return 'no plane'; document.querySelector('#card-way').click(); await nap(5000); return [...document.querySelectorAll('.tag.pad')].map((e) => e.innerText.replace(/\\n/g, ' '));", lambda x: isinstance(x, str) or len(x) == 2)
    step("Following a flight by its number", "if (!window.one) return 'no plane'; document.querySelector('#card-x').click(); await nap(900); const f = document.querySelector('#fly-q'); f.value = one.flight; document.querySelector('#fly-f').requestSubmit(); await until(() => words('#card-follow') === 'Stop following', 20000); await nap(3500); document.querySelector('#card-x').click(); await nap(1500); return words('#fly-l');", lambda x: bool(x))
    step("Rockets", "over.tab('rockets'); await nap(2500); return words('#tab-rockets');", lambda x: "lifts off" in x or "|" in x)
    step("A rocket", "const l = over.S.launches.filter((q) => q.t > Date.now()).sort((a, b) => a.t - b.t)[0], b = document.querySelector('#tab-rockets li button'); b.click(); await nap(4500); return { title: words('#card-t'), text: (words('#card') || '').slice(0, 300) };", lambda x: x["title"])
    step("The space station", "over.tab('sats'); await nap(600); over.select({ kind: 'sat', i: over.S.stations[0] }, true); await nap(5000); return { title: words('#card-t'), facts: words('#card-f') };", lambda x: "station" in x["title"])
    step("Scroll up", "over.select(null); await nap(500); document.querySelector('#up-go').click(); await nap(1500); [...document.querySelectorAll('#up-f button')].find((q) => q.textContent === 'Station').click(); await nap(5000); return { km: Math.round(over.up.km), what: words('#up-z') };", lambda x: 380 < x["km"] < 450)
    step("Look up", "document.querySelector('#up-x').click(); await nap(700); await over.look.open(null); await nap(4000); over.look.aimAt(180, 40, 62); await nap(2500); return { open: over.look.isOpen };", lambda x: x["open"])
    step("Search", "over.look.close(); await nap(700); document.querySelector('#find').click(); const q = document.querySelector('#q'); q.value = 'paris'; q.dispatchEvent(new Event('input', { bubbles: true })); await nap(2500); return words('#hits');", lambda x: (x or "").startswith("Paris"))
    step("Places", "document.querySelector('#search').close(); await nap(300); over.tab('places'); await nap(2000); return words('#tab-places');", lambda x: "marker" in x)
    step("More, in light", "over.tab('more'); await nap(900); [...document.querySelectorAll('#themes button')].find((b) => b.dataset.theme === 'light').click(); await nap(1500); return words('#tab-more');", lambda x: bool(x))
    step("Start page in light", "over.tab('sats'); await nap(3500); return { head: words('#head'), wide: document.documentElement.scrollWidth - innerWidth };", lambda x: x["wide"] <= 0)
    speed = run("let n = 0, t = performance.now(); await new Promise((r) => { const f = () => { n++; performance.now() - t > 3000 ? r() : requestAnimationFrame(f); }; f(); }); return Math.round(n / 3);")
    say("pictures a second on this Mac:", speed)
    wrong = run("return wrong;")
    check("nothing went wrong in the scripts", wrong == [], wrong)
    memory("at the end")
    check("the page was loaded once", len(loads) == 1, len(loads))


if __name__ == "__main__":
    LIVE = live()
    threading.Thread(target=ThreadingHTTPServer(("127.0.0.1", PORT), Page).serve_forever, daemon=True).start()
    system, phone = find(sys.argv[1] if len(sys.argv) > 1 else "iPhone 17 Pro")
    ID = phone["udid"]
    say(phone["name"], system)
    ctl("bootstatus", ID, "-b", most=600)
    show(f"http://localhost:{PORT}/")
    pages()
    for f in sorted(WORK.glob("*.png")):
        small = WORK / "small.jpg"
        subprocess.run(["sips", "-s", "format", "jpeg", "-s", "formatOptions", "58", "-Z", "1000", str(f), "--out", str(small)], capture_output=True, timeout=60)
        print("PICTURE", f.stem)
        print(subprocess.run(["base64", "-i", str(small)], capture_output=True, text=True).stdout.strip())
        print("END", flush=True)
    say(len(bad), "wrong")
    sys.exit(1 if bad else 0)
