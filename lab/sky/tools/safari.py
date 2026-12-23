#!/usr/bin/env python3
"""Oradaro in the real Safari of an iPhone: in the simulator of a Mac, GitHub has some (.github/workflows/sky.yml).
It goes through the pages, says what is wrong and prints small pictures as text (base64 -d makes a picture of a block again).
The page comes from this folder; satellites, planes and rockets come from the live server. python3 safari.py "iPhone 18 Pro" [27] """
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
steps, waiting, answers, number, began, opened = {}, queue.Queue(), {}, itertools.count(1), time.time(), itertools.count(1)
newest = 0  # the page that was opened last. Only this one is given steps, not one in a tab behind it
loads, given, seen = [], [], set()  # when the page was loaded; files that were asked for; crash reports that were printed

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
(async () => { for (;;) { try { const r = await fetch('/test/next?page=PAGE', { cache: 'no-store' }), n = r.status === 200 && await r.text(); if (n) await new Promise((ok) => { const s = document.createElement('script'); s.src = '/test/step/' + n + '.js'; s.onload = s.onerror = () => { s.remove(); ok(); }; document.head.append(s); }); } catch { await nap(500); } } })();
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
        global newest
        path = self.path.split("?")[0]
        if path.startswith(("/live/", "/now/", "/api/")):
            return self.pass_on()
        if path == "/test/probe.js":
            newest = next(opened)
            return self.give(PROBE.replace("PAGE", str(newest)).encode(), KIND[".js"])
        if path == "/test/reminder.html":
            return self.give(b'<!doctype html><title>Reminder</title><meta name="viewport" content="width=device-width"><script src="/test/probe.js"></script><body style="background:#0b0c0e;color:#fff;font:20px sans-serif;padding:70px 20px">The page behind', KIND[".html"])
        if path == "/test/reminder.ics":
            return self.give(REMINDER.encode(), "text/calendar; charset=utf-8", **({"Content_Disposition": 'attachment; filename="reminder.ics"'} if "file" in self.path else {}))
        if path == "/test/next":
            for _ in range(60):
                if not self.path.endswith(f"={newest}"):
                    time.sleep(.3)
                    continue
                try:
                    return self.give(str(waiting.get(timeout=.3)).encode())
                except queue.Empty:
                    pass
            return self.give(b"", status=204)
        if path.startswith("/test/step/"):
            n = int(re.search(r"\d+", path)[0])
            return self.give(f"(async () => {{ {steps[n]} }})().then((x) => said({n}, x), (e) => said({n}, {{ failed: String(e && e.message || e) }}));".encode(), KIND[".js"])
        file = (PAGE / (path.strip("/") or "index.html")).resolve()
        if PAGE not in file.parents or not file.is_file():
            return self.give(b"not here", status=404)
        body = file.read_bytes()
        given.append(file.name)
        if file.name == "index.html":
            loads.append(time.time())
            body = body.replace(b"<head>", b'<head><script src="/test/probe.js"></script>', 1)
        self.give(body, KIND.get(file.suffix, "application/octet-stream"))

    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        if self.path.startswith("/test/done/"):
            answers[int(self.path.rsplit("/", 1)[1])].put(json.loads(body))
        self.give(b"")


class Server(ThreadingHTTPServer):
    def handle_error(self, *_):  # Safari hangs up when it has changed its mind
        pass


def say(*what):
    print(f"{time.time() - began:5.0f} s ", *what, flush=True)


def ctl(*what, most=300, must=True):
    r = subprocess.run(["xcrun", "simctl", *what], capture_output=True, text=True, timeout=most)
    if r.returncode and must:
        raise SystemExit("simctl " + " ".join(what) + ": " + (r.stderr or r.stdout).strip())
    return r.stdout


def find(name="iPhone 18 Pro", version=""):
    """This iPhone with the newest system (or the newest one of a version, like 18), or else the newest iPhone."""
    systems = json.loads(ctl("list", "devices", "available", "-j"))["devices"]
    say("systems here:", *sorted(s.split(".")[-1] for s in systems if systems[s]))
    order = sorted((s for s in systems if f".iOS-{version}" in s), key=lambda s: [int(n) for n in re.findall(r"\d+", s.split(".iOS-")[1])], reverse=True)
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
    memory(name)
    return got


def memory(name="", parts=0):
    """What Safari's programs for the page and for its drawing take, counted as an iPhone counts it."""
    for line in subprocess.run(["ps", "-axo", "pid,rss,command"], capture_output=True, text=True).stdout.splitlines():
        m = re.search(r"^\s*(\d+)\s+(\d+)\s.*com\.apple\.WebKit\.(WebContent|GPU)", line)
        if m and "CoreSimulator" in line:
            r = subprocess.run(["sudo", "-n", "footprint", m[1]], capture_output=True, text=True).stdout
            size = re.search(r"Footprint: ([\d.]+) (\w+)", r)
            if size and size[2] != "KB":  # the small one is a page that waits for its turn
                say("     ", name, m[3], size[1], size[2])
                for line in r.splitlines()[-60:] if parts else []:
                    if re.match(r"\s*\d+(\.\d+)? MB", line):
                        print("              ", line.rstrip()[:130])


def crashes():
    """What the Mac wrote down about programs that fell over. If SimMetalHost is among them and AppleParavirtGPU in its list,
    it was the graphics driver of the rented Mac and not the page: with iOS 26 on macOS 26 it can't draw our kind of map at all."""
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


def strip():
    """How bright the strip behind the clock is, 0 to 255. Safari colours it, not the page."""
    box = WORK / "strip"
    box.mkdir(parents=True, exist_ok=True)
    ctl("io", ID, "screenshot", str(box / "a.png"), must=False)
    subprocess.run(["sips", "-s", "format", "bmp", "-Z", "400", str(box / "a.png"), "--out", str(box / "a.bmp")], capture_output=True, timeout=60)
    d = (box / "a.bmp").read_bytes()
    n = lambda at, size, **more: int.from_bytes(d[at:at + size], "little", **more)
    wide, high, deep = n(18, 4), n(22, 4, signed=True), n(28, 2) // 8
    at = n(10, 4) + (3 if high < 0 else high - 4) * ((wide * deep + 3) // 4 * 4) + 3 * deep  # the fourth point of the fourth line
    return round(sum(sorted(d[at:at + deep])[:3]) / 3)


def try_strip():
    """Which trick makes Safari colour the strip behind the clock again, after the look was switched by hand?"""
    tricks = {
        "nothing": "await nap(6000);",
        "a new theme-color": "const m = document.querySelector('meta[name=theme-color]'), n = m.cloneNode(); m.remove(); await nap(80); document.head.append(n);",
        "the map leaves its place": "const m = document.querySelector('#map'); m.style.position = 'absolute'; await nap(80); m.style.position = '';",
        "a bar at the top for a moment": "const d = document.createElement('div'); d.style.cssText = 'position:fixed;z-index:99;top:0;left:0;right:0;height:14px;background:' + (theme.now === 'light' ? '#ffffff' : '#0b0c0e'); document.body.append(d); await nap(400); d.remove();",
        "a bar at the top that stays": "const d = document.createElement('div'); d.id = 'bar-test'; d.style.cssText = 'position:fixed;z-index:99;top:0;left:0;right:0;height:14px;background:' + (theme.now === 'light' ? '#ffffff' : '#0b0c0e'); document.body.append(d);",
        "everything away for a moment": "document.querySelector('#bar-test')?.remove(); const e = document.documentElement; e.style.display = 'none'; await nap(60); e.style.display = '';",
        "another address": "history.replaceState(null, '', location.pathname + '#a'); await nap(100); history.replaceState(null, '', location.pathname);",
        "scrolled by a point": "document.body.style.cssText = 'height:101%;overflow:visible'; document.documentElement.style.overflow = 'visible'; await nap(60); window.scrollTo(0, 2); await nap(200); window.scrollTo(0, 0); document.body.style.cssText = document.documentElement.style.cssText = '';",
        "both backgrounds written down": "const c = getComputedStyle(document.querySelector('#map')).backgroundColor; for (const e of [document.documentElement, document.body, document.querySelector('#map')]) e.style.background = c; await nap(300); for (const e of [document.documentElement, document.body, document.querySelector('#map')]) e.style.background = '';",
    }
    if (strip() > 128) != (run("return theme.now;", 20) == "light"):  # begin with a look that fits the strip
        run("theme.set(theme.now === 'light' ? 'dark' : 'light'); await nap(1500);", 20)
    for name, code in tricks.items():
        was, before = run("return theme.now;", 20), strip()
        to = "light" if was == "dark" else "dark"
        run(f"theme.set('{to}'); await nap(1500);", 20)
        switched = strip()
        got, after = run(code + " await nap(1500);", 30), strip()
        if got:
            say("STRIP", name, got)
        works = after > 200 if to == "light" else after < 60
        say("STRIP", "WORKS" if works else "no   ", name, f"| {was}: {before}, switched to {to}: {switched}, then: {after}")
        if works and switched != after:
            picture(f"{len(list(WORK.glob('*.png'))) + 1:02d}-strip-{re.sub(r'[^a-z]+', '-', name)}")
        if not works:  # back to the look that the strip still has
            run(f"theme.set('{was}'); await nap(800);", 20)


REMINDER = "\r\n".join(["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//over//EN", "BEGIN:VEVENT", "UID:20270104T161100Z-test", "DTSTAMP:20261223T080000Z", "DTSTART:20270104T161100Z", "DTEND:20270104T161600Z", "SUMMARY:Space station",
                         "DESCRIPTION:West to east\\, 5 min\\, 71° up at most", "BEGIN:VALARM", "TRIGGER:-PT10M", "ACTION:DISPLAY", "DESCRIPTION:Space station", "END:VALARM", "END:VEVENT", "END:VCALENDAR"])


def try_reminder():
    """Which way does a pass get into the calendar of an iPhone with the fewest taps? The pictures say it."""
    blob = f"const u = URL.createObjectURL(new Blob([{json.dumps(REMINDER)}], {{ type: 'text/calendar' }})), a = document.createElement('a'); a.href = u; document.body.append(a); "
    ways = {"as it is now": blob + "a.download = 'reminder.ics'; a.click();", "not called a download": blob + "a.click();", "the page goes there": blob + "location.href = u;", "a new window": blob + "a.target = '_blank'; a.click();",
            "from the server": "location.href = '/test/reminder.ics';", "from the server as a file": "location.href = '/test/reminder.ics?file';"}
    for name, code in ways.items():
        ctl("terminate", ID, "com.apple.mobilesafari", must=False)
        time.sleep(3)
        was = newest
        show(f"http://localhost:{PORT}/test/reminder.html?{next(number)}")
        for _ in range(60):
            if newest > was:
                break
            time.sleep(1)
        time.sleep(3)
        say("REMINDER", name, "|", run(f"setTimeout(() => {{ {code} }}, 300); return document.title;", 40))
        time.sleep(6)
        picture(f"{len(list(WORK.glob('*.png'))) + 1:02d}-reminder-{re.sub(r'[^a-z]+', '-', name)}")


def show(url):
    for _ in range(5):
        if subprocess.run(["xcrun", "simctl", "openurl", ID, url], capture_output=True, timeout=200).returncode == 0:
            return
        time.sleep(8)


def pages():
    step("The page starts", "await until(() => window.over && over.S.on, 200000); over.S.touched = true; await nap(5000); return { head: words('#head'), spot: words('#spot-t'), size: [innerWidth, innerHeight, devicePixelRatio], map: !!over.earth(), agent: navigator.userAgent };", lambda x: x["map"] and "over your head" in (x["head"] or ""), 230)
    if bad:
        say("Without that the rest makes no sense.", run("return wrong;", 20))
        return crashes()
    first = len(loads)
    step("Planes", "over.tab('planes'); await until(() => over.S.planes.state === 'live', 30000); await nap(4000); return { head: words('#planes-h'), list: words('#planes'), n: over.S.planes.list.length };", lambda x: x["n"] > 0)
    step("A plane with its route", "const p = over.S.planes.list.find((q) => q.from && q.to && q.ft > 20000) || over.S.planes.list.find((q) => q.from && q.to); if (!p) return 'no plane with a route here now'; window.one = p; over.select({ kind: 'plane', hex: p.hex }, true); await nap(5000); return { title: words('#card-t'), trip: words('#card-trip'), facts: words('#card-f') };", lambda x: isinstance(x, str) or " left" in (x["trip"] or "") or "landing" in x["trip"])
    step("Its whole way", "if (!window.one) return 'no plane'; document.querySelector('#card-way').click(); await nap(5000); return [...document.querySelectorAll('.tag.pad')].map((e) => e.innerText.replace(/\\n/g, ' '));", lambda x: isinstance(x, str) or len(x) == 2)
    step("Following a flight by its number", "if (!window.one) return 'no plane'; document.querySelector('#card-x').click(); await nap(900); const f = document.querySelector('#fly-q'); f.value = one.flight; document.querySelector('#fly-f').requestSubmit(); await until(() => words('#card-follow') === 'Stop following', 20000); await nap(3500); document.querySelector('#card-x').click(); await nap(1500); return words('#fly-l');", lambda x: bool(x))
    step("Rockets", "over.tab('rockets'); await nap(2500); return words('#tab-rockets');", lambda x: "lifts off" in x or "|" in x)
    step("A rocket", "const l = over.S.launches.filter((q) => q.t > Date.now()).sort((a, b) => a.t - b.t)[0], b = document.querySelector('#tab-rockets li button'); b.click(); await nap(4500); return { title: words('#card-t'), text: (words('#card') || '').slice(0, 300) };", lambda x: x["title"])
    step("A video of a launch", "const l = over.S.launches.find((q) => (q.vid || []).some((v) => v.yt)); if (!l) return 'no video now'; over.select({ kind: 'rocket', id: l.uid }, true); await nap(2500); const b = document.querySelector('.screen button'); if (!b) return 'no player: ' + l.n; b.scrollIntoView({ block: 'center' }); b.click(); await nap(12000); const f = document.querySelector('.screen iframe'); return { of: l.n, player: f.src, size: [f.clientWidth, f.clientHeight] };", lambda x: isinstance(x, str) or x["size"][0] > 200)
    step("The space station", "over.tab('sats'); await nap(600); over.select({ kind: 'sat', i: over.S.stations[0] }, true); await nap(5000); return { title: words('#card-t'), facts: words('#card-f') };", lambda x: "station" in x["title"])
    step("Scroll up", "over.select(null); await nap(500); document.querySelector('#up-go').click(); await nap(1500); [...document.querySelectorAll('#up-f button')].find((q) => q.textContent === 'Station').click(); await nap(5000); return { km: Math.round(over.up.km), what: words('#up-z') };", lambda x: 380 < x["km"] < 450)
    step("Look up", "document.querySelector('#up-x').click(); await nap(700); await over.look.open(null); await nap(4000); over.look.aimAt(180, 40, 62); await nap(2500); return { open: over.look.isOpen, awake: over.look.awake, can: !!navigator.wakeLock };", lambda x: x["open"])
    step("Search", "over.look.close(); await nap(700); document.querySelector('#find').click(); const q = document.querySelector('#q'); q.value = 'paris'; q.dispatchEvent(new Event('input', { bubbles: true })); await nap(2500); return words('#hits');", lambda x: (x or "").startswith("Paris"))
    step("Places", "document.querySelector('#search').close(); await nap(300); over.tab('places'); await nap(2000); return words('#tab-places');", lambda x: "marker" in x)
    step("The window for the account", "over.account.login(); await nap(2500); return words('#account');", lambda x: bool(x))
    step("More, in light", "document.querySelector('#account').close(); await nap(400); over.tab('more'); await nap(900); [...document.querySelectorAll('#themes button')].find((b) => b.dataset.theme === 'light').click(); await nap(1500); return words('#tab-more');", lambda x: bool(x))
    step("Start page in light", "over.tab('sats'); await nap(3500); return { head: words('#head'), wide: document.documentElement.scrollWidth - innerWidth };", lambda x: x["wide"] <= 0)
    speed = run("let n = 0, t = performance.now(); await new Promise((r) => { const f = () => { n++; performance.now() - t > 3000 ? r() : requestAnimationFrame(f); }; f(); }); return Math.round(n / 3);")
    say("pictures a second on this Mac:", speed)
    wrong = run("return wrong;")
    check("nothing went wrong in the scripts", wrong == [], wrong)
    for n in (20, 40, 60, 80):
        time.sleep(20)
        memory(f"start page after {n} s", n == 80)
    check("Safari never loaded the page again", len(loads) == first, [round(t - began) for t in loads])
    for name in ("rules", "privacy", "credits"):
        was = given.count("page.js")  # the last file of such a page
        run(f"setTimeout(() => {{ location.href = '{name}.html'; }}, 100);", 5) if name == "rules" else show(f"http://localhost:{PORT}/{name}.html")
        for _ in range(60):
            if given.count("page.js") > was:
                break
            time.sleep(1)
        check(f"the page {name}", given.count("page.js") > was, given[-5:])
        time.sleep(4)
        picture(f"{len(list(WORK.glob('*.png'))) + 1:02d}-{name}")
    crashes()


if __name__ == "__main__":
    LIVE = live()
    threading.Thread(target=Server(("127.0.0.1", PORT), Page).serve_forever, daemon=True).start()
    system, phone = find(*sys.argv[1:3])
    ID = phone["udid"]
    say(phone["name"], system)
    ctl("bootstatus", ID, "-b", most=600)
    ctl("ui", ID, "appearance", "dark", must=False)
    show(f"http://localhost:{PORT}/")
    if os.environ.get("PART") == "tries":
        step("The page starts", "await until(() => window.over && over.S.on, 200000); over.S.touched = true; await nap(4000); return words('#head');", bool, 230)
        try_strip()
        try_reminder()
    else:
        pages()
    for f in sorted(WORK.glob("*.png")):
        small = WORK / "small.jpg"
        subprocess.run(["sips", "-s", "format", "jpeg", "-s", "formatOptions", "58", "-Z", "1000", str(f), "--out", str(small)], capture_output=True, timeout=60)
        print("PICTURE", f.stem)
        print(subprocess.run(["base64", "-i", str(small)], capture_output=True, text=True).stdout.strip())
        print("END", flush=True)
    say(len(bad), "wrong")
    ctl("shutdown", ID, must=False)  # a phone that still runs can keep GitHub's machine from ending
    sys.exit(1 if bad else 0)
