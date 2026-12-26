#!/usr/bin/env python3
"""Oradaro in the real Safari of an iPhone: in the simulator of a Mac, GitHub has some (.github/workflows/sky.yml).
It goes through the pages, says what is wrong and prints small pictures as text (base64 -d makes a picture of a block again).
The page comes from this folder; satellites, planes and rockets come from the live server. python3 safari.py "iPhone 18 Pro" [27] """
import collections
import glob
import hashlib
import http.client
import itertools
import json
import os
import pathlib
import queue
import re
import shutil
import subprocess
import sys
import threading
import time
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PAGE = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PAGE / "server"))
import p2sky  # noqa: E402
WORK = pathlib.Path(os.environ.get("RUNNER_TEMP", "/tmp")).resolve() / "oradaro"
SITE = WORK / "page"  # the page as our server puts it online
KIND = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".txt": "text/plain; charset=utf-8", ".svg": "image/svg+xml",
        ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json"}
PORT = 8141
QUESTIONS = {"plane": "en", "helicopter": "de", "station": "nl", "starlink": "fr", "light": "ro", "rocket": "de", "eclipse": "fr", "astronauts": "ro", "moon": "nl", "beluga": "en"}  # the pages that answer one question, each in another language
steps, waiting, begun, answers, number, began, opened = {}, queue.Queue(), {}, {}, itertools.count(1), time.time(), itertools.count(1)  # begun: which page has taken which step
newest = 0  # the page that was opened last. Only this one is given steps, not one in a tab behind it
loads, given, seen = [], [], set()  # when the page was loaded; files that were asked for; crash reports that were printed
asked = collections.deque(maxlen=400)  # the last requests: when, what, and for which page
slow = 0  # so many seconds every new page takes to come, as with a bad connection. What a page asks for itself comes at once

# In the page: notes what goes wrong, and runs the steps it is given. As files, because the page allows no other scripts.
PROBE = """
window.wrong = [];
addEventListener('error', (e) => wrong.push('error: ' + (e.message || (e.target && (e.target.src || e.target.href)) || '?') + ' ' + String(e.filename || '').split('/').pop() + ':' + (e.lineno || '')), true);
addEventListener('unhandledrejection', (e) => wrong.push('promise: ' + (e.reason && (e.reason.stack || e.reason.message) || e.reason)));
window.own = 0; // Safari writes styles into its own menus and refuses them itself. That does no harm, so it is only counted
addEventListener('securitypolicyviolation', (e) => { const t = e.target && e.target.nodeName; if (t === 'SELECT' && e.blockedURI === 'inline') own++; else wrong.push('refused: ' + e.violatedDirective + ' ' + e.blockedURI + ' at ' + t); });
if ('LOGIN') localStorage.setItem('sky-login', JSON.stringify({ token: 'pretended', id: 'pretended', email: 'somebody@example.com', name: 'somebody', verified: true, at: Date.now() })); // following a flight needs an account
window.nap = (n) => new Promise((r) => setTimeout(r, n));
window.until = async (f, ms) => { const t = Date.now(); for (;;) { let x = null, why = ''; try { x = f(); } catch (e) { why = ', ' + e.message; } if (x) return x; if (Date.now() - t > (ms || 20000)) throw new Error('waited in vain for ' + f + why); await nap(150); } }; // on a busy Mac a step can begin before the page has come whole
window.said = (n, x) => { const body = JSON.stringify(x === undefined ? null : x); return fetch('/test/done/' + n, { method: 'POST', keepalive: body.length < 20000, body }).catch(() => {}); }; // the page may be left at once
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
        for again in (True, False):  # once in a while GitHub's Mac doesn't get through. Then the page rightly said that nothing loads, and the test was lost
            c = http.client.HTTPSConnection(LIVE, timeout=20)
            try:
                c.request("GET", self.path, headers={"Accept-Encoding": self.headers.get("Accept-Encoding", ""), "User-Agent": "test"})
                r = c.getresponse()
                body = r.read()
                break
            except (OSError, http.client.HTTPException) as e:
                say("the live server didn't answer:", self.path.split("?")[0], repr(e)[:160])
                if not again:
                    return self.give(b"", status=502)
            finally:
                c.close()
        self.give(body, r.getheader("Content-Type", ""), r.status, **{k: r.getheader(k.replace("_", "-")) for k in ("Content_Encoding", "Last_Modified", *(("Content_Security_Policy", "X_Frame_Options") if self.path.startswith("/now/map/") else ())) if r.getheader(k.replace("_", "-"))})

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        global newest
        path = self.path.split("?")[0]
        asked.append((time.time(), self.path, (self.headers.get("Referer") or "").split(f":{PORT}")[-1]))
        if path == "/now/marks" and part != "finger":  # for the pretended account
            return self.give(b'{"marks": [], "most": 5, "days": 14}', KIND[".json"])
        if path == "/now/remind.ics":  # as the server in this folder makes it, not the live one
            q = {k: v[0] for k, v in urllib.parse.parse_qs(self.path.partition("?")[2]).items()}
            return self.give(p2sky.reminder(q), "text/calendar; charset=utf-8", Content_Disposition='inline; filename="oradaro.ics"')
        if path.startswith(("/live/", "/now/", "/api/")):
            return self.pass_on()
        if path == "/test/probe.js":
            newest = next(opened)
            return self.give(PROBE.replace("PAGE", str(newest)).replace("LOGIN", "" if part == "finger" else "yes").encode(), KIND[".js"])
        if path == "/test/next":
            for _ in range(60):
                if not self.path.endswith(f"={newest}"):
                    time.sleep(.3)
                    continue
                try:
                    n = waiting.get(timeout=.3)
                except queue.Empty:
                    continue
                if n in begun:
                    continue
                if self.path.endswith(f"={newest}"):
                    return self.give(str(n).encode())
                waiting.put(n)  # another page was opened meanwhile, and the step is for that one
            return self.give(b"", status=204)
        if path.startswith("/test/step/"):
            n = int(re.search(r"\d+", path)[0])
            begun[n] = newest
            return self.give(f"(async () => {{ {steps[n]} }})().then((x) => said({n}, x), (e) => said({n}, {{ failed: String(e && e.message || e) }}));".encode(), KIND[".js"])
        file = (SITE / (path.strip("/") or "index.html")).resolve()
        if path.startswith("/art/p/") and not file.is_file():  # the small map comes from the live server and names the programs of its version. Here there is only this one
            file = (SITE / path.split("/", 4)[-1]).resolve()
        if path.endswith("/") and file.is_dir():
            file = file / "index.html"
        if SITE not in file.parents or not file.is_file():
            return self.give(b"not here", status=404)
        body = file.read_bytes()
        given.append(file.name)
        if slow and self.headers.get("Sec-Fetch-Dest") == "document":
            time.sleep(slow)
        if file.suffix == ".html" and part in ("questions", "leaving"):
            say("      opened", self.path)
        if file.name == "index.html":
            loads.append(time.time())
        if file.name == "index.html" or file.stem in QUESTIONS or file.stem == "embed":
            body = body.replace(b"<head>", b'<head><script src="/test/probe.js"></script>', 1)
        self.give(body, KIND.get(file.suffix, "application/octet-stream"))

    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        if self.path.startswith("/test/done/"):
            answers[int(self.path.rsplit("/", 1)[1])].put(json.loads(body))
        elif self.path == "/now/oops":  # what went wrong there, in the page's own words
            say("      the page says:", body.decode("utf-8", "replace")[:400])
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
    """This iPhone or iPad with the newest system (or the newest one of a version, like 18), or else the newest iPhone or iPad."""
    systems = json.loads(ctl("list", "devices", "available", "-j"))["devices"]
    say("systems here:", *sorted(s.split(".")[-1] for s in systems if systems[s]))
    order = sorted((s for s in systems if f".iOS-{version}" in s), key=lambda s: [int(n) for n in re.findall(r"\d+", s.split(".iOS-")[1])], reverse=True)
    all_ = [(s.split(".")[-1], d) for s in order for d in systems[s] if d["name"].startswith(name.split()[0])]
    return ([x for x in all_ if x[1]["name"] == name] or [x for x in all_ if "Duo" not in x[1]["name"]] or all_)[0]


bad = []


def check(what, ok, got=""):
    say("OK: " if ok else "NOT:", what, "" if ok else f"-> {str(got)[:700]}")
    if not ok:
        bad.append(what)


def run(code, most=60, again=False):
    """One step in the page. What it returns comes back. again: the step only looks at the page, so it is asked once more when Safari has loaded the page anew before it could answer. The phone does that by itself some minutes after its start ("Reloading non-hibernated tabs due to web content filter change", Dec 26, 2026)."""
    n, end = next(number), time.time() + most
    steps[n], answers[n] = code, queue.Queue()
    waiting.put(n)
    while time.time() < end:
        try:
            return answers[n].get(timeout=min(5, max(.1, end - time.time())))
        except queue.Empty:
            if n not in begun and waiting.empty():  # a page that was just being left has taken it along
                waiting.put(n)
            elif again and begun.get(n, newest) < newest:
                say("      the page was loaded anew before it answered, so it is asked once more")
                del begun[n]
                waiting.put(n)
    while not waiting.empty():  # the next page must not find it
        waiting.get_nowait()
    return {"failed": "no answer"}


def picture(name):
    WORK.mkdir(exist_ok=True)
    ctl("io", ID, "screenshot", str(WORK / f"{name}.png"), must=False)


def step(name, code, good=lambda x: True, most=60, again=False):
    since, before, got = time.time(), len(loads), run(code, most, again)
    fine = not (isinstance(got, dict) and "failed" in got) and good(got)
    check(name, fine, got)
    if not fine:
        why(since - 5)
    picture(f"{len(list(WORK.glob('*.png'))) + 1:02d}-{re.sub(r'[^a-z]+', '-', name.lower())}")
    say("     ", str(got)[:420])
    memory(name)
    if len(loads) > before and part in ("pages", "first"):  # nobody asked for that. Once, on Dec 25, 2026, Safari did it at 440 MB on a Mac with a load of 367
        say("the page was loaded again after", round(loads[-1] - began), "s")
        why(loads[-1] - 5)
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


def why(since):
    """A page gave no answer, or another one is there: how busy the Mac is, what was asked for since then, and what Safari wrote down about its own programs."""
    say("the Mac:", *(round(n, 1) for n in os.getloadavg()), "of", os.cpu_count())
    for at, what, page in list(asked):
        if at > since:
            print(f"        {at - began:7.1f} s  {what[:80]}  for {page[:40]}")
    clock, words = lambda t: time.strftime("%Y-%m-%d %H:%M:%S", time.localtime(t)), 'subsystem == "com.apple.WebKit" OR process == "MobileSafari"'
    for name, start in (("the phone", ["xcrun", "simctl", "spawn", ID]), ("the Mac", [])):
        try:
            r = subprocess.run([*start, "log", "show", "--style", "compact", "--start", clock(since - 1), "--end", clock(min(time.time(), since + 100)), "--predicate", words], capture_output=True, text=True, timeout=200)
        except subprocess.TimeoutExpired:
            say("no log from", name)
            continue
        lines = r.stdout.splitlines()
        some = [x for x in lines if "SuddenTerminationDisabler" not in x and re.search(r"terminat|crash|unrespons|reload|exceed|invalid message|kill|jetsam|didExit|did exit|suspend|hang|close[ds]? connection|didFail|cancel", x, re.I)]
        say(len(lines), "lines in the log of", name, "and so many about programs that end:", len(some), r.stderr.strip()[:200])
        for x in some[:110]:
            print("        ", x[11:330])
        if len(lines) > 5:
            return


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


def show(url):
    for _ in range(5):
        if subprocess.run(["xcrun", "simctl", "openurl", ID, url], capture_output=True, timeout=200).returncode == 0:
            return
        time.sleep(8)


def fresh(path, most=60):
    """Opens the start page again and waits for it. Otherwise the page before gets the next step, and is gone before it can answer."""
    was = newest
    show(f"http://localhost:{PORT}{path}")
    for _ in range(most):
        if newest > was:
            break
        time.sleep(1)


def awake(path):
    """Opens the first page and waits until it answers. A phone that has just started keeps GitHub's Mac busy for up to twenty minutes, and Safari that was opened in the middle of that never answered again (Dec 25 and 26, 2026). Then it is closed and opened once more."""
    end = time.time() + 300
    while os.getloadavg()[0] > 25 and time.time() < end:
        time.sleep(5)
    for _ in range(5):
        say("the Mac:", *(round(n, 1) for n in os.getloadavg()), "of", os.cpu_count())
        fresh(path, 200)
        if run("return true;", 60, True) is True:
            return True
        ctl("terminate", ID, "com.apple.mobilesafari", must=False)
        time.sleep(5)
    check("Safari answers", False, "not once in five tries")
    return False


def there(path):
    """The same tab goes to another page."""
    was = newest
    run(f"setTimeout(() => {{ location.href = '{path}'; }}, 100);", 10)
    for _ in range(300):
        if newest > was:
            break
        time.sleep(.2)


POINT = "window.point = (az, alt, wave = 0) => { clearInterval(window.hand); let k = 0; const f = () => { k += .02; const h = (az + Math.sin(k) * wave + 720) % 360; over.look.feel({ type: 'deviceorientation', alpha: (360 - h) % 360, beta: 90 + alt, gamma: 0, webkitCompassHeading: h, webkitCompassAccuracy: 10 }); }; f(); window.hand = setInterval(f, 16); }; "  # a simulated iPhone can't be held up, so it is told where it points


def speed():
    """How smooth Look up is while one turns around, and what costs most: every line switches one part off."""
    step("The page starts", "await until(() => window.over && over.S.on && !over.earth().back, 200000); over.S.touched = true; await nap(4000); return words('#tab-' + document.documentElement.dataset.page);", bool, 230)
    run("""window.work = { n: 0, ms: 0 }; const r = requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => r((t) => { const a = performance.now(); f(t); work.ms += performance.now() - a; });
        window.pace = async (s = 3) => { await nap(1200); let n = 0; const m = over.earth().map, t = performance.now(), c = () => pace.maps++; pace.maps = 0; m.on('render', c); work.ms = 0; await new Promise((done) => { const f = () => { n++; performance.now() - t > s * 1000 ? done() : r(f); }; r(f); }); m.off('render', c); return `${(n / s).toFixed(1)} pictures a second, ${(pace.maps / s).toFixed(1)} of the map, ${(work.ms / n).toFixed(1)} ms of work for each`; };
        window.shown = (ids, on) => { for (const id of ids) over.earth().map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none'); }; window.flat = () => over.earth().map.getStyle().layers.filter((l) => l.type !== 'custom' && l.type !== 'background').map((l) => l.id);""")
    say("the globe, painted all the time:", run("const m = over.earth().map, i = setInterval(() => m.triggerRepaint(), 4); const v = await pace(); clearInterval(i); return v;"))
    say("Look up opens:", run(POINT + "over.look.open(null); point(150, 12, 40); await nap(6000); return [over.look.isOpen, over.earth().map.getPixelRatio(), innerWidth, innerHeight, devicePixelRatio];"))
    for name, off, on in (
        ("as it is", "", ""),
        ("nothing is drawn over the map", "window.C = CanvasRenderingContext2D.prototype; window.old = {}; for (const k of ['drawImage', 'fillText', 'strokeText', 'stroke', 'fill', 'fillRect']) { old[k] = C[k]; C[k] = () => {}; }", "Object.assign(C, old);"),
        ("the drawing over the map is hidden", "document.querySelector('.look canvas').style.display = 'none';", "document.querySelector('.look canvas').style.display = '';"),
        ("the map stands still", "window.g = over.earth().gaze; over.earth().gaze = () => {};", "delete over.earth().gaze;"),
        ("the map with 1.5 points", "over.earth().map.setPixelRatio(1.5);", ""),
        ("the map with 1 point", "over.earth().map.setPixelRatio(1);", "over.earth().map.setPixelRatio(2.5);"),
        ("without small streets", "shown(['street'], false);", ""),
        ("only the sky, no land", "window.f = flat(); shown(f, false);", "shown(f, true);"),
        ("as it is, once more", "await nap(3000);", ""),
        ("no sky", "over.earth().map.removeLayer('face');", ""),
    ):
        say(f"{name}:", run(f"{off} const v = await pace(); {on} return v;"))
    picture("90-look-up")
    say("wrong in the scripts:", run("return wrong;"))


def first():
    """Only how the map page opens, in a quarter of the time of all pages: for changes of what is loaded when. The first time nothing is kept yet, then everything, then in another language."""
    if not awake("/"):
        return
    for how, path in (("the first time", ""), ("once more", "/"), ("in German", "/?lang=de")):
        if path:
            fresh(path, 200)
        step(f"The map page {how}", "await until(() => window.over && over.S.on && over.earth().styled, 200000); over.S.touched = true; const m = over.earth().map; await until(() => m.areTilesLoaded() && over.S.planes.state !== 'wait', 60000); await nap(3000); return { head: words('#planes-h'), planes: over.S.planes.list.length, land: m.queryRenderedFeatures().length, zoom: +m.getZoom().toFixed(1), lang: document.documentElement.lang, letters: [...document.fonts].filter((f) => f.status === 'loaded').length, again: sessionStorage.getItem('sky-again'), wrong };",
             lambda x: x["head"] and x["planes"] > 0 and x["land"] > 20 and x["letters"] and x["lang"] == ("de" if "German" in how else "en") and x["again"] is None and x["wrong"] == [], 270, True)
    step("Five cards without an account", "over.account.out(); await nap(500); const seen = [], card = async (o) => { over.select(o, true); await nap(2500); seen.push(words('#card-t')); }; for (const p of over.S.planes.list.slice(0, 4)) await card({ kind: 'plane', hex: p.hex }); const facts = words('#card-f'), q = over.S.launches[0]; if (q) await card({ kind: 'rocket', id: q.uid || q.id }); return { seen, facts, asked: !!over.account.open, wrong };", lambda x: len(x["seen"]) > 3 and all(x["seen"]) and x["facts"] and not x["asked"] and x["wrong"] == [])
    crashes()


def pages():
    step("The page starts", "await until(() => window.over && over.S.on, 200000); over.S.touched = true; await nap(5000); return { head: words('#tab-' + document.documentElement.dataset.page), spot: words('#spot-t'), size: [innerWidth, innerHeight, devicePixelRatio], map: !!over.earth(), agent: navigator.userAgent };", lambda x: x["map"] and re.search("over your head|around you|near you", x["head"] or ""), 230)
    if bad:
        say("Without that the rest makes no sense.", run("return wrong;", 20))
        return crashes()
    first = len(loads)
    step("Planes", "over.tab('planes'); await until(() => over.S.planes.state === 'live', 30000); await nap(4000); return { head: words('#planes-h'), list: words('#planes'), n: over.S.planes.list.length };", lambda x: x["n"] > 0)
    step("A plane with its route", "const high = (p) => p.ft > 20000, l = over.S.planes.list.filter((q) => q.from && q.to).sort((a, b) => high(b) - high(a)).slice(0, 3); if (!l.length) return 'no plane with a route here now'; for (const p of l) { window.one = p; over.select({ kind: 'plane', hex: p.hex }, true); try { await until(() => words('#card-trip'), 15000); break; } catch { /* its own track says that it flies another way: then the card leaves the route out. The next one */ } } await nap(3000); return { title: words('#card-t'), trip: words('#card-trip'), facts: words('#card-f') };", lambda x: isinstance(x, str) or bool(x["trip"]), 70)
    step("Its whole way", "if (!window.one) return 'no plane'; document.querySelector('#card-way').click(); await nap(5000); return [...document.querySelectorAll('.tag.pad')].map((e) => e.innerText.replace(/\\n/g, ' '));", lambda x: isinstance(x, str) or len(x) == 2)
    step("Following a flight by its number", "if (!window.one) return 'no plane'; document.querySelector('#card-x').click(); await nap(900); const f = document.querySelector('#fly-q'); f.value = one.flight; document.querySelector('#fly-f').requestSubmit(); await until(() => words('#card-follow') === 'Stop following', 20000); await nap(3500); document.querySelector('#card-x').click(); await nap(1500); return words('#fly-l');", lambda x: bool(x))
    step("Planes on the whole map", "over.tab('planes'); const m = over.earth().map, c = m.getCenter(), z = m.getZoom(); window.home = () => m.jumpTo({ center: c, zoom: z }); m.easeTo({ center: [10.2, 51.1], zoom: 4.7, duration: 900 }, { originalEvent: {} }); try { await until(() => over.wide().count() > 60 || over.wide().off, 15000); } catch { /* it says so below */ } const { cellOf } = await import('/wide.js'), low = document.querySelector('#sheet').getBoundingClientRect().top, look = () => { const all = new Set(), full = new Set([...over.wide().all.values()].map((q) => cellOf(q.lat, q.lon))); for (let x = 8; x < innerWidth; x += 24) for (let y = 20; y < low; y += 24) { const q = m.unproject([x, y]); all.add(cellOf(q.lat, q.lng)); } return [all, [...all].filter((k) => !full.has(k))]; }; let waited = 0, all, empty, quiet = []; do { await nap(1000); [all, empty] = look(); } while (++waited < 4 || (empty.length && waited < 12)); if (empty.length) { const j = await (await fetch('/now/wide?c=' + empty.map((k) => k + '.0').join(','))).json(); quiet = j.cells.filter((q) => !q[3].planes.length).map((q) => q[0] + '.' + q[1]); empty = empty.filter((k) => !quiet.includes(k)); } let n = 0; const t = performance.now(); m.panBy([120, 60], { duration: 3000 }); await new Promise((r) => { const f = () => { n++; performance.now() - t > 3000 ? r() : requestAnimationFrame(f); }; f(); }); return { far: over.wide().count(), near: over.S.planes.list.length, off: over.wide().off, pieces: all.size, empty, quiet, waited, size: Math.round(over.earth().plane), pictures: Math.round(n / 3) };", lambda x: x["far"] + x["near"] > 60 and not x["empty"])  # no part of the map may stay without planes: that looked like nobody flies there. quiet: our server says that really nobody does, as over northern Germany on Christmas night. waited: so many seconds until every piece was there (our server asks for one after the other)
    step("Rockets", "home(); over.tab('rockets'); await nap(2500); return words('#tab-rockets');", lambda x: "lifts off" in x or "|" in x)
    step("A rocket", "const l = over.S.launches.filter((q) => q.t > Date.now()).sort((a, b) => a.t - b.t)[0], b = document.querySelector('#tab-rockets li button'); b.click(); await nap(4500); return { title: words('#card-t'), text: (words('#card') || '').slice(0, 300) };", lambda x: x["title"])
    step("A video of a launch", "const l = over.S.launches.find((q) => (q.vid || []).some((v) => v.yt)); if (!l) return 'no video now'; over.select({ kind: 'rocket', id: l.uid }, true); await nap(2500); const b = document.querySelector('.screen button'); if (!b) return 'no player: ' + l.n; b.scrollIntoView({ block: 'center' }); b.click(); await nap(12000); const f = document.querySelector('.screen iframe'); return { of: l.n, player: f.src, size: [f.clientWidth, f.clientHeight] };", lambda x: isinstance(x, str) or x["size"][0] > 200)
    step("The space station", "over.tab('sats'); await nap(600); over.select({ kind: 'sat', i: over.S.stations[0] }, true); await nap(5000); return { title: words('#card-t'), facts: words('#card-f') };", lambda x: "station" in x["title"])
    step("Scroll up", "over.select(null); await nap(500); document.querySelector('#up-go').click(); await nap(1500); [...document.querySelectorAll('#up-f button')].find((q) => q.textContent === 'Station').click(); await nap(5000); return { km: Math.round(over.up.km), what: words('#up-z') };", lambda x: 380 < x["km"] < 450)
    step("Look up", "document.querySelector('#up-x').click(); await nap(700); " + POINT + "over.look.open(null); point(200, 6); await nap(5000); return { open: over.look.isOpen, awake: over.look.awake, can: !!navigator.wakeLock, says: words('.look .low'), seen: over.look.state().seen.length };", lambda x: x["open"] and x["seen"] > 10)
    step("Look up, the ground", "point(200, -24); await nap(3000); return words('.look .where');", lambda x: bool(x))
    step("Look up, high", "point(120, 48); await nap(3000); return words('.look .low');", lambda x: bool(x))
    fast = run("point(150, 12, 40); await nap(1500); let n = 0, t = performance.now(); await new Promise((r) => { const f = () => { n++; performance.now() - t > 4000 ? r() : requestAnimationFrame(f); }; f(); }); clearInterval(window.hand); return Math.round(n / 4);")
    say("pictures a second while one turns around in Look up:", fast)
    step("Search", "over.look.close(); await nap(700); document.querySelector('#find').click(); const q = document.querySelector('#q'); q.value = 'paris'; q.dispatchEvent(new Event('input', { bubbles: true })); await nap(2500); return words('#hits');", lambda x: (x or "").startswith("Paris"))
    step("Search: all GPS satellites", "window.type = async (t) => { const d = document.querySelector('#search'), q = document.querySelector('#q'); if (!d.open) document.querySelector('#find').click(); await nap(900); q.value = t; q.dispatchEvent(new Event('input', { bubbles: true })); await nap(1800); }; await type('gps'); return words('#hits');", lambda x: "above your horizon" in (x or "") and "GPS satellite " in x)
    step("Search: an airport", "await type('heathrow'); const all = words('#hits'); [...document.querySelectorAll('#hits button')].find((b) => /Heathrow/.test(b.innerText)).click(); await nap(1500); await until(() => over.S.planes.state === 'live', 30000); await nap(6000); return { all, head: words('#planes-h'), zoom: +over.earth().map.getZoom().toFixed(1), at: over.earth().map.getCenter().toArray().map((n) => +n.toFixed(1)) };", lambda x: "LHR" in x["all"] and x["zoom"] > 7 and abs(x["at"][1] - 51.4) < .6, 80)
    step("Search: a country", "await type('germany'); const all = words('#hits'); document.querySelector('#hits button').click(); await nap(9000); const m = over.earth().map; return { all, zoom: +m.getZoom().toFixed(1), at: m.getCenter().toArray().map((n) => +n.toFixed(1)), planes: over.wide().count(), off: over.wide().off };", lambda x: x["all"].startswith("Germany") and 8 < x["at"][0] < 13 and 48 < x["at"][1] < 53, 60)
    step("Places", "document.querySelector('#search').close(); await nap(300); over.tab('places'); await nap(2000); return words('#tab-places');", lambda x: "marker" in x and "light in the sky" in x and "On a TV" in x)
    step("Sharing what is over you", "over.tab('sats'); await nap(1500); window.shown = async () => { const im = document.querySelector('#share img'); await until(() => im.naturalWidth, 20000); await nap(1200); return { text: words('#share .lead'), picture: [im.naturalWidth, im.naturalHeight], buttons: [...document.querySelectorAll('#share button')].map((b) => b.innerText), menu: !!navigator.share }; }; document.querySelector('#share-sky').click(); await nap(300); return shown();", lambda x: x["picture"] == [1080, 1350] and "/now/sky" in x["text"] and x["buttons"][1:] == ["Send picture and link", "Send only the picture"])
    step("Sharing the space station", "document.querySelector('#share .close').click(); await nap(500); over.select({ kind: 'sat', i: over.S.stations[0] }, true); await nap(4000); document.querySelector('#card-share').click(); await nap(300); return shown();", lambda x: x["picture"] == [1080, 1350] and "/now/iss?iss" in x["text"])
    step("The window for the account", "document.querySelector('#share .close').click(); await nap(400); over.select(null); over.account.out(); await nap(500); over.account.login(); await nap(2500); return words('#account');", lambda x: bool(x))
    step("Everything opens without an account", "document.querySelector('#account').close(); await nap(400); const l = over.S.sats.names.map((n, i) => (/^STARLINK/.test(n) ? i : -1)).filter((i) => i >= 0), seen = []; for (const i of [over.S.stations[0], l[50], l[900], l[1800], l[2700]]) { over.select({ kind: 'sat', i }, true); await nap(1800); seen.push(words('#card-t')); } const asked = !!over.account.open; over.select(null); await nap(600); return { seen, asked, kept: localStorage.getItem('sky-opened') };", lambda x: len(x["seen"]) == 5 and all(x["seen"]) and not x["asked"] and x["kept"] is None)
    step("The settings, in light", "document.querySelector('#account').close(); await nap(400); document.querySelector('#me').click(); await nap(900); [...document.querySelectorAll('#themes button')].find((b) => b.dataset.theme === 'light').click(); await nap(2500); return { top: Math.round(document.querySelector('#sheet').getBoundingClientRect().top), text: words('#tab-settings') };", lambda x: abs(x["top"]) < 5 and "Settings" in x["text"] and "Rules" in x["text"])
    check("the strip behind the clock is light too", strip() > 200, strip())
    step("Start page in light", "document.querySelector('#set-x').click(); await nap(600); over.tab('planes'); await nap(3500); return { head: words('#planes-h'), wide: document.documentElement.scrollWidth - innerWidth };", lambda x: x["wide"] <= 0 and bool(x["head"]))
    speed = run("let n = 0, t = performance.now(); await new Promise((r) => { const f = () => { n++; performance.now() - t > 3000 ? r() : requestAnimationFrame(f); }; f(); }); return Math.round(n / 3);")
    say("pictures a second on this Mac:", speed)
    wrong, own = run("return [wrong, own];")
    check("nothing went wrong in the scripts", wrong == [], wrong)
    say("styles in Safari's own menus that it refused:", own)
    for n in (20, 40, 60, 80):
        time.sleep(20)
        memory(f"start page after {n} s", n == 80)
    for name, code, look in (("dark again, like the phone", "theme.set('auto');", ""), ("light, because the phone is", "", "light")):
        if look:
            ctl("ui", ID, "appearance", look, must=False)
            run(f"await until(() => matchMedia('(prefers-color-scheme: {look})').matches, 45000);")  # on a busy Mac the phone itself needs a while
        now = run(code + " await nap(2500); return theme.now;")
        bright = strip()
        check(f"the page and the strip behind the clock are {name}", (now, bright > 200) == (("light", True) if look else ("dark", False)), (now, bright))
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
    fresh("/?see=iss")
    step("A link that a friend sent", "await until(() => window.over && over.S.on && !over.earth().back, 100000); await nap(5000); return { title: words('#card-t'), back: words('#card-x'), wrong };", lambda x: "station" in (x["title"] or "") and x["back"] == "What's over you?" and x["wrong"] == [])
    fresh("/?lang=ro")
    step("In Romanian", "await until(() => window.over && over.S.on && !over.earth().back, 100000); await nap(4000); return { lang: document.documentElement.lang, head: words('#tab-' + document.documentElement.dataset.page), bar: words('#tabs'), wide: document.documentElement.scrollWidth - innerWidth, wrong };", lambda x: x["lang"] == "ro" and "Avioane" in x["bar"] and x["wide"] <= 0 and x["wrong"] == [])
    remind()
    crashes()


def remind():
    """The calendar opens over the page and nobody here can close it again, so this comes last. The finger looks if it is really saved."""
    fresh("/?remind&lang=en")
    step("Remind me", "await until(() => window.over && over.S.on && !over.earth().back, 100000); await nap(2000); const q = over.S.launches.filter((q) => q.t > Date.now()).sort((a, b) => a.t - b.t)[0]; over.select({ kind: 'rocket', id: q.uid }, true); await nap(3000); document.querySelector('#card-follow').click(); await nap(900); return words('#remind');",
         lambda x: "Which calendar" in (x or ""), 130)
    run("setTimeout(() => document.querySelector('#remind .softs > *').click(), 100);", 5)
    time.sleep(16)
    picture(f"{len(list(WORK.glob('*.png'))) + 1:02d}-remind-me")
    t = int(time.time()) + 7200  # what another browser hands over to Safari. Only https can do that, so it is the page on the server
    r = subprocess.run(["xcrun", "simctl", "openurl", ID, f"x-safari-https://{LIVE}/calendar.html?t={t}&e={t + 300}&a=From%20another%20browser&lang=ro"], capture_output=True, text=True, timeout=100)
    check("another browser can hand a reminder over to Safari", r.returncode == 0, r.stderr)
    time.sleep(16)
    picture(f"{len(list(WORK.glob('*.png'))) + 1:02d}-remind-me-from-another-browser")


def board():
    """The board (oradaro.com/board) on an iPhone and on an iPad: what one sees first, a town, and what stands there afterwards. Then its other look, the sky (oradaro.com/ceiling), and the button between the two."""
    global ID
    for name in ("iPhone", "iPad"):
        if name == "iPad":
            ctl("shutdown", ID, must=False)
            system, pad = find("iPad mini")
            ID = pad["udid"]
            say(pad["name"], system)
            ctl("bootstatus", ID, "-b", most=600)
        fresh("/board/?lang=en", 300)  # the first page of this phone, so there is no other one in front of it that hides it
        step(f"{name}: the first view", "await until(() => words('#way') || (words('#calm-t') && words('#calm-t') !== 'Listening for planes'), 90000); await nap(6000); return { say: words('#say'), way: words('#way'), calm: words('#calm'), set: words('#set'), bar: words('#bar'), size: [innerWidth, innerHeight], wide: document.documentElement.scrollWidth - innerWidth, font: getComputedStyle(document.body).fontFamily };",
             lambda x: "right now" in (x["say"] or x["calm"]) and "Which planes fly over your home?" in x["set"] and x["wide"] <= 0, 120)
        step(f"{name}: a town", "const q = document.querySelector('#town-q'); q.focus(); q.value = 'Gent'; q.dispatchEvent(new Event('input')); const b = await until(() => document.querySelector('#town-l button')); const list = words('#town-l'); b.click(); await nap(9000); return { list, say: words('#say'), way: words('#way'), calm: words('#calm'), next: words('#next'), set: words('#set'), kept: localStorage.getItem('sky-board'), wide: document.documentElement.scrollWidth - innerWidth };",
             lambda x: x["list"].startswith("Gent") and "51.05" in x["kept"] and not x["set"] and (x["way"] or x["calm"]) and x["wide"] <= 0)
        step(f"{name}: afterwards", "dispatchEvent(new Event('pointermove')); await nap(7000); return { bar: words('#bar'), told: localStorage.getItem('sky-board-told'), station: !!document.querySelector('#next .sky'), next: words('#next'), full: !document.querySelector('#full').hidden, lit: !document.querySelector('#lit').hidden, wrong };",
             lambda x: '"place":1' in x["told"] and x["wrong"] == [])
        # The sky is one picture. So what is on it is counted: which part of its points is not black. Over the middle of the Pacific there are only stars and satellites, and it says so.
        sky = "const c = document.querySelector('#sky'), g = c.getContext('2d'), light = () => { const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 90) n++; return +(n / d.length * 400).toFixed(2); }, pace = async () => { let n = 0; const t = performance.now(); while (performance.now() - t < 3000) { await new Promise(requestAnimationFrame); n++; } return Math.round(n / 3); }; "
        there("/ceiling/?lang=en&at=10,-140")
        step(f"{name}: the sky over the sea", sky + "await until(() => (words('#quiet') || '').includes('satellites'), 60000); await nap(3000); return { quiet: words('#quiet'), light: light(), pace: await pace(), size: [c.width, c.height, innerWidth, innerHeight], wide: document.documentElement.scrollWidth - innerWidth, wrong };",
             lambda x: x["quiet"].startswith("No plane over you") and x["light"] > .3 and x["wide"] <= 0 and x["wrong"] == [], 100)
        there(f"/ceiling/?lang=en&at={'50.03,8.57' if 5 <= time.gmtime().tm_hour < 20 else '40.66,-73.85'}")
        step(f"{name}: the sky over a large airport", sky + "await nap(45000); return { hint: words('#hint'), quiet: words('#quiet'), light: light(), pace: await pace(), wrong };", lambda x: not x["quiet"] and x["light"] > .3 and x["wrong"] == [], 100)
        step(f"{name}: the sky is turned", "document.querySelector('#turn').click(); await nap(1500); return { hint: words('#hint'), kept: localStorage.getItem('sky-ceiling-turn'), bar: words('#bar'), wrong };", lambda x: "N points north" in x["hint"] and "Show the board" in x["bar"] and x["kept"] == "15" and x["wrong"] == [])
        # One button changes the look, and the place stays.
        step(f"{name}: from the sky to the board", "document.querySelector('#swap').click(); await until(() => document.documentElement.dataset.page === 'board' && (words('#way') || words('#calm')), 20000); dispatchEvent(new Event('pointermove')); await nap(1500); return { at: location.pathname + location.search, title: document.title, say: words('#say'), way: words('#way'), calm: words('#calm'), bar: words('#bar'), wide: document.documentElement.scrollWidth - innerWidth, wrong };",
             lambda x: x["at"].startswith("/board/?lang=en&at=") and "board" in x["title"] and (x["way"] or x["calm"]) and "Show the sky" in x["bar"] and x["wide"] <= 0 and x["wrong"] == [])
        step(f"{name}: and back to the sky", sky + "document.querySelector('#swap').click(); await until(() => document.documentElement.dataset.page === 'ceiling', 20000); await nap(6000); return { at: location.pathname, bar: words('#bar'), light: light(), pace: await pace(), wrong };", lambda x: x["at"] == "/ceiling/" and x["light"] > .3 and x["wrong"] == [])
    crashes()


def address(name, lang):
    return f"/{name}.html" if lang == "en" else f"/{lang}/{name}.html"


def questions():
    """The pages that answer one question with a live list on top (oradaro.com/plane.html and so on), each in another language. Then a town, and the reminder for the calendar."""
    look = "await until(() => document.querySelector('#live').classList.contains('on'), 60000); await nap(3000); return { head: words('#live-h'), say: words('#live-s'), place: words('#near-t'), rows: document.querySelectorAll('#live-l li').length, page: document.documentElement.dataset.page, lang: document.documentElement.lang, font: getComputedStyle(document.body).fontFamily, wide: document.documentElement.scrollWidth - innerWidth, wrong };"
    if not awake("/plane.html"):
        return
    stuck = False
    for name, lang in QUESTIONS.items():
        if stuck:
            fresh(address(name, lang), 200)
        elif name != "plane":
            there(address(name, lang))
        got = step(f"The page {name}", look, lambda x: x["head"] and x["place"] and x["page"] == name and x["lang"] == lang and x["wide"] <= 0 and x["wrong"] == [], 100, True)
        stuck = got == {"failed": "no answer"}  # then it can't lead to the next one either
    tour("like somebody who only looks around")
    there("/station.html")
    step("A town on the page station", "await until(() => document.querySelector('#live').classList.contains('on'), 60000); const was = words('#live-l'), q = document.querySelector('#town-q'); q.focus(); q.value = 'Quito'; q.dispatchEvent(new Event('input')); const b = await until(() => document.querySelector('#town-l button')); b.click(); await nap(9000); return { place: words('#near-t'), head: words('#live-h'), other: words('#live-l') !== was, kept: localStorage.getItem('sky-spot'), wrong };",
         lambda x: x["place"].startswith("Quito") and x["other"] and "-0.2" in x["kept"] and x["wrong"] == [])
    step("The reminder", "const b = document.querySelector('#remind-b'); if (b.hidden) return 'nothing to see for days'; b.scrollIntoView({ block: 'center' }); b.click(); await nap(1500); return words('#remind');", lambda x: "Which calendar" in x or "for days" in x)
    there("/rocket.html")
    step("The countdown to the next rocket", "await until(() => document.querySelector('#live').classList.contains('on'), 60000); const was = words('#count'); await nap(2500); return { head: words('#live-h'), was, now: words('#count'), hidden: document.querySelector('#count').hidden, facts: words('#lift-f'), seconds: document.querySelectorAll('#count > :not([hidden])').length, wrong };",
         lambda x: x["head"] and x["facts"] and (x["hidden"] or "seconds" not in x["was"] or x["was"] != x["now"]) and x["wrong"] == [])
    run("localStorage.setItem('sky-spot', JSON.stringify({ lat: 41.9, lon: 12.5, h: 0, how: 'town', town: 'Rome' }));")  # one doesn't see it from Quito
    there("/eclipse.html")
    step("The eclipse with the slider", "await until(() => document.querySelector('#live').classList.contains('on'), 60000); await nap(4000); const r = document.querySelector('#run'), c = document.querySelector('#disc'), ink = () => c.toDataURL().length, top = [words('#run-t'), words('#run-p'), ink()]; r.value = 200; r.dispatchEvent(new Event('input')); await nap(300); return { head: words('#live-h'), top, then: [words('#run-t'), words('#run-p'), ink()], stops: words('#stops'), size: [c.clientWidth, c.width], wrong };",
         lambda x: "%" in x["head"] and x["top"][1] != x["then"][1] and x["top"][2] != x["then"][2] and x["wrong"] == [])
    there("/astronauts.html")
    step("The people in space and the small world", "await until(() => document.querySelector('.crew dl:not([hidden])'), 90000); const c = document.querySelector('#world'), was = words('#flown'), ink = c.toDataURL().length; await nap(4000); return { head: words('#live-h'), people: document.querySelectorAll('.crew li').length, facts: words('.crew dl'), was, now: words('#flown'), ink, size: [c.clientWidth, c.clientHeight, c.width, c.height], see: words('#see-s'), wrong };",
         lambda x: x["people"] > 1 and str(x["people"]) in x["head"] and x["was"] != x["now"] and x["ink"] > 90000 and x["see"] and x["wrong"] == [], 150)
    there("/beluga.html")
    step("The last flights of the Belugas once more", "await until(() => document.querySelector('#live').classList.contains('on'), 60000); await nap(2500); const a = document.querySelector('#again'), at = () => ['#again', '#ways', '#flown'].map((q) => Math.round(document.querySelector(q).getBoundingClientRect().top + scrollY)).join(); if (a.hidden) return { flies: true, head: words('#live-h'), wrong }; const was = [words('#live-h'), at()], button = Math.round(a.getBoundingClientRect().bottom), seen = new Set(), places = new Set(); a.click(); let n = 0, on = true; const t = performance.now(); requestAnimationFrame(function f() { n++; if (on) requestAnimationFrame(f); }); while (performance.now() - t < 8000) { seen.add(words('#live-h')); places.add(at()); await nap(120); } on = false; const m = document.querySelector('#ways').getBoundingClientRect(), v = visualViewport; return { was, button, pace: Math.round(n / 8), seen: [...seen], say: words('#live-s'), places: [...places], map: [Math.round(document.querySelector('#live-h').getBoundingClientRect().top), Math.round(m.top), Math.round(m.bottom)], high: [innerHeight, Math.round(v.height), document.documentElement.clientHeight], word: words('#again'), wrong };",
         lambda x: x.get("flies") or len(x["seen"]) > 1 and x["seen"][0] != x["was"][0] and x["places"] == [x["was"][1]] and x["word"] == "Stop" and x["wrong"] == [], 90)
    there("/de/embed.html")  # every answer of the live server says that nobody may frame it, only the one of the small map says otherwise: does Safari go by that?
    step("The small map for other websites", "const f = await until(() => document.querySelector('#show iframe'), 30000), q = (s) => f.contentDocument && f.contentDocument.querySelector(s), say = (s) => (q(s) ? q(s).innerText : ''); f.scrollIntoView({ block: 'center' }); await until(() => /Flugzeug/.test(say('#head')), 60000); await nap(6000); return { head: say('#head'), card: say('#card'), station: say('#iss'), ink: q('#map') ? q('#map').toDataURL().length : 0, code: document.querySelector('#code').value.length, wide: document.documentElement.scrollWidth - innerWidth, menus: document.querySelectorAll('select').length, wrong };",
         lambda x: "Flugzeug" in x["head"] and x["ink"] > 20000 and x["code"] > 150 and x["wide"] <= 0 and x["wrong"] == ["refused: style-src-attr inline at #document"] * min(x["menus"], len(x["wrong"])), 120)  # what Safari refuses its own menus, once for each
    crashes()


def tour(how, rounds=1, wait=True, measured=False):
    """From one page that answers a question to the next, there and back: does the next one always open, and does it tell nobody of faults that are none?"""
    lost, way = 0, [*QUESTIONS.items(), *list(QUESTIONS.items())[::-1]] * rounds
    for name, lang in way:
        since = time.time()
        there(address(name, lang))
        there_now = "document.querySelector('#live') && document.querySelector('#live').classList.contains('on')" if wait else "document.documentElement.dataset.page"
        got = run(f"await until(() => {there_now}, 60000); return [document.documentElement.dataset.page, sessionStorage.getItem('sky-again'), wrong];", 65)
        if got != [name, None, []]:
            lost += 1
            say(f"      LOST on the way to {name}:", got)
            if lost < 4:
                why(since)
            fresh("/plane.html")
        if measured:
            picture("99-measured")
            memory(name)
    check(f"from page to page, {how}: {len(way)} times", not lost, f"{lost} lost")


def leaving():
    """Two of 60 page changes seemed to go wrong on Dec 25, 2026. It was this test: the page that was just being left took the step for the next one along."""
    global slow
    fresh("/plane.html", 300)
    tour("when all is there", 2)
    tour("at once", 2, wait=False)
    slow = 4
    tour("at once, and the next one takes four seconds", wait=False)
    slow = 0
    tour("after it was measured", measured=True)
    crashes()


def listen(box, stop):
    """What the finger wants to know from the page. Its questions and the answers are files."""
    n = 1
    while not stop.is_set():
        if not (box / f"ask-{n}").exists():
            time.sleep(.1)
            continue
        code = (box / f"ask-{n}").read_text()
        if code.startswith("!again"):
            ctl("terminate", ID, "com.apple.mobilesafari", must=False)
            time.sleep(2)
            if "forget" in code:
                ctl("privacy", ID, "reset", "location", "com.apple.mobilesafari", must=False)
            was = newest
            show(f"http://localhost:{PORT}/?{next(number)}")
            for _ in range(120):
                if newest > was:
                    break
                time.sleep(1)
            code = "await until(() => window.over && over.S.on && !over.earth().back, 100000); await nap(3000); return true;"
        got = run(code, 110)
        (box / "answer").write_text(json.dumps(got, ensure_ascii=False))
        os.rename(box / "answer", box / f"answer-{n}")
        n += 1


def xcode(what, where):
    box = WORK / "finger"
    return ["xcodebuild", what, "-project", str(box / "Finger.xcodeproj"), "-scheme", "Finger", "-destination", where, "-derivedDataPath", str(box / "build"),
            "CODE_SIGN_IDENTITY=-", "CODE_SIGNING_REQUIRED=NO", "DEVELOPMENT_TEAM="]


def build():
    """Makes the finger from finger/Finger.swift. That comes first: a mistake in it shows after a minute, not after ten."""
    box, made = WORK / "finger", "85a9fc411a8d0c1679093b9cd56f6cc4d6b360758eb8a0819cc730e10730f63b"
    box.mkdir(parents=True, exist_ok=True)
    subprocess.run(["curl", "-fsSL", "--retry", "3", "-o", str(box / "x.zip"), "https://github.com/yonaskolb/XcodeGen/releases/download/2.49.1/xcodegen.zip"], check=True)
    if hashlib.sha256((box / "x.zip").read_bytes()).hexdigest() != made:
        raise SystemExit("this is not the xcodegen that was checked")
    subprocess.run(["unzip", "-q", "-o", str(box / "x.zip"), "-d", str(box)], check=True)
    for f in ("project.yml", "Finger.swift"):
        shutil.copy(PAGE / "tools/finger" / f, box)
    subprocess.run([str(box / "xcodegen/bin/xcodegen"), "--spec", str(box / "project.yml")], check=True)
    r = subprocess.run(xcode("build-for-testing", "generic/platform=iOS Simulator"), capture_output=True, text=True)
    if r.returncode:
        raise SystemExit("the finger can't be built: " + ("\n".join(dict.fromkeys(q for q in r.stdout.splitlines() if "error:" in q))[:4000] or (r.stdout + r.stderr)[-3000:]))
    say("the finger is built")


def finger():
    """The same page with a finger instead of scripts, see finger/Finger.swift. Only then does the iPhone ask for the location and the motion."""
    box, stop = WORK / "finger", threading.Event()
    ctl("location", ID, "set", "44.42680,26.10250", must=False)
    threading.Thread(target=listen, args=(box, stop), daemon=True).start()
    p = subprocess.Popen([*xcode("test-without-building", f"id={ID}"), "-collect-test-diagnostics", "never", "-parallel-testing-enabled", "NO"], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, env={**os.environ, "TEST_RUNNER_FOLDER": str(WORK)})
    for line in p.stdout:
        text = line.split("FINGER ", 1)[1].rstrip() if "FINGER " in line else line.strip() if re.search(r"error: |Test Case.*(passed|failed)|TEST .*(SUCCEEDED|FAILED)", line) else ""
        if text:
            say(text[:3000])
        if text.startswith("NOT:"):
            bad.append(text)
    stop.set()
    check("the finger came to its end", p.wait() == 0, p.returncode)


if __name__ == "__main__":
    part = os.environ.get("PART") or "all"
    if part == "finger":
        build()
    LIVE = live()
    shutil.rmtree(SITE, ignore_errors=True)
    shutil.copytree(PAGE, SITE, ignore=shutil.ignore_patterns("tools", "server"))
    p2sky.own_address(str(SITE))  # its programs have an address of their own
    threading.Thread(target=Server(("127.0.0.1", PORT), Page).serve_forever, daemon=True).start()
    system, phone = find(*sys.argv[1:3])
    ID = phone["udid"]
    say(phone["name"], system)
    ctl("bootstatus", ID, "-b", most=600)
    ctl("ui", ID, "appearance", "dark", must=False)
    if part not in ("board", "questions", "leaving", "first"):
        show(f"http://localhost:{PORT}/")
    if part == "finger":
        step("The page starts", "await until(() => window.over && over.S.on && !over.earth().back, 200000); await nap(3000); return words('#tab-' + document.documentElement.dataset.page);", bool, 230)
        finger()
    elif part == "speed":
        speed()
    elif part == "board":
        board()
    elif part == "questions":
        questions()
    elif part == "leaving":
        leaving()
    elif part == "first":
        first()
    else:
        pages()
    for f in sorted(WORK.glob("*.png")):
        small = WORK / "small.jpg"
        try:
            subprocess.run(["sips", "-s", "format", "jpeg", "-s", "formatOptions", "58", "-Z", "1000", str(f), "--out", str(small)], capture_output=True, timeout=60)
        except subprocess.TimeoutExpired:  # once in a while GitHub's Mac hangs here, and then the result of the whole test was gone
            say("no small picture of", f.stem)
            continue
        print("PICTURE", f.stem)
        print(subprocess.run(["base64", "-i", str(small)], capture_output=True, text=True).stdout.strip())
        print("END", flush=True)
    say(len(bad), "wrong")
    ctl("shutdown", ID, must=False)  # a phone that still runs can keep GitHub's machine from ending
    sys.exit(1 if bad else 0)
