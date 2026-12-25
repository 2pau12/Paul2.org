"""Asks the live site what a visitor's page asks, from outside, and says what came back: code, time, size. Also the map with few and with many pieces.

    python3 lab/sky/tools/live.py [https://oradaro.com]

By hand on one of GitHub's computers: Actions > Oradaro on an iPhone > Run workflow > part: live."""
import sys, urllib.request, urllib.error
SITE = "https://oradaro.com"
def ask(path, **h):
    q = urllib.request.Request(SITE + path, headers={"User-Agent": "Mozilla/5.0 (check)", "Accept-Encoding": "gzip, deflate, br", **{k.replace("_", "-"): v for k, v in h.items()}})
    try:
        with urllib.request.urlopen(q, timeout=30) as r:
            return r.status, dict(r.headers), len(r.read())
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), len(e.read())
for p in ("/", "/index.html", "/app.js", "/share.js", "/theme.js", "/start.js", "/app.css", "/tongues/de.js", "/lib/icons.js", "/art/share/1/kit.json", "/now/iss"):
    c, h, n = ask(p); l = {k.lower(): v for k, v in h.items()}
    e, m = l.get("etag"), l.get("last-modified")
    a = ask(p, If_None_Match=e or '"x"')[0]
    b = ask(p, If_None_Match='"dabcdefgh12"', If_Modified_Since="Fri, 25 Dec 2026 08:21:00 GMT")
    d = ask(p, If_Modified_Since="Fri, 25 Dec 2026 08:21:00 GMT")[0]
    print(p, c, n, "| keep:", l.get("cache-control"), "| etag:", e, "| changed:", m, "| vary:", l.get("vary"), "| age:", l.get("age"), "| via:", l.get("via"), l.get("alt-svc"), "| same etag:", a, "| old etag:", b[0], b[2], "| only an old date:", d, flush=True)

sys.exit()
import gzip
import json
import math
import os
import random
import re
import struct
import sys
import time
import urllib.error
import urllib.request

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "server"))
from p2sky import ROWS, columns  # noqa: E402 - the pieces of the map, as the server counts them

SITE = sys.argv[1] if len(sys.argv) > 1 else "https://oradaro.com"
wrong = 0


def ask(path, name="", fits=lambda code, body: code == 200, data=None):
    """One question. Prints one line and gives back the text."""
    global wrong
    t = time.time()
    try:
        with urllib.request.urlopen(urllib.request.Request(SITE + path, data=data, headers={"User-Agent": "Mozilla/5.0 (check)"}), timeout=30) as r:
            code, body, kind = r.status, r.read(), r.headers.get("Content-Type", "")
    except urllib.error.HTTPError as e:
        code, body, kind = e.code, e.read(), e.headers.get("Content-Type", "")
    except OSError as e:
        code, body, kind = 0, str(e).encode(), ""
    ok = fits(code, body)
    wrong += not ok
    print(f"{'ok   ' if ok else 'WRONG'} {code} {time.time() - t:5.2f} s {len(body):8} bytes  {name or path}  {kind if ok else body[:200]}", flush=True)
    return body if code == 200 else b""


def view(lat, lon, up, side):
    """The pieces of the map between lat - up and lat + up and so on, the middle first."""
    out = {}
    for y in range(-20, 21):
        for x in range(-20, 21):
            a, b = lat + up * y / 20, lon + side * x / 20
            i = min(ROWS - 1, max(0, int((a + 90) * ROWS / 180)))
            k = i, int((b + 180) / 360 * columns(i)) % columns(i)
            out[k] = min(math.hypot(x, y), out.get(k, 99))
    return sorted(out, key=out.get)[:80]


def wide(name, *place, seconds=8):
    """The planes on a part of the map, asked for again and again like the page does it."""
    want, have, t = view(*place), {}, time.time()
    while True:
        b = ask("/now/wide?c=" + ",".join(f"{i}.{j}.{have.get((i, j), 0)}" for i, j in want), f"{name}: {len(want)} pieces")
        if not b:
            return
        j = json.loads(b)
        have.update({(c[0], c[1]): c[2] for c in j["cells"]})
        print(f"      {len(have)} of {len(want)} there, {j['miss']} % of the planes still missing, ask again in {j['wait'] / 1000} s, {sum(len(c[3]['planes']) for c in j['cells'])} planes in this answer")
        if time.time() - t + j["wait"] / 1000 > seconds:
            return
        time.sleep(j["wait"] / 1000)


def satellites(code, body):
    """The list of all satellites: young, long enough, and it knows which GPS satellites are in use. Their names end with a sign when they aren't."""
    b = gzip.decompress(body) if code == 200 else b""
    if b[:4] != b"SKY1":
        return False
    n, made = struct.unpack("<II", b[4:12])
    gps = [x for x in b[16 + 37 * n:].decode().split("\n") if x.startswith("NAVSTAR")]
    use = [x for x in gps if not re.search(r" \[[-BPS]\]\t", x)]
    print(f"      {n} satellites, {(time.time() - made) / 3600:.1f} hours old, {len(use)} of {len(gps)} GPS satellites in use")
    return n > 8000 and time.time() - made < 8 * 3600 and 24 <= len(use) <= 40


for p in ("/", "/app.js", "/app.css", "/theme.js", "/art/earth-day-small.webp", "/board/", "/ceiling", "/wall.js", "/ceiling.js", "/sats-worker.js", "/data/stars.json", "/art/milkyway.webp", "/ceiling/share.jpg", "/tv.html", "/projector.html", "/ro/projector.html", "/plane.html", "/de/helicopter.html", "/station.html", "/fr/starlink.html", "/light.html", "/rocket.html", "/nl/eclipse.html", "/astronauts.html", "/near.js", "/above.js", "/tonight.js", "/liftoff.js", "/eclipse.js", "/shadow.js", "/crew.js", "/data/below.json", "/sitemap.xml", "/live/sats.gz", "/live/launches.json", "/live/about.json", "/now/soon?lat=44.43&lon=26.10", "/now/planes?lat=44.43&lon=26.10", "/now/clouds?lat=44.43&lon=26.10"):
    ask(p)
ask("/live/sats.gz", "the satellites", satellites)
ask("/live/crew.json", "who is in space, asked in the last twelve hours", lambda code, body: code == 200 and time.time() - json.loads(body)["made"] / 1000 < 43200)
ask("/now/wide?c=99.1.0", "a piece that doesn't exist is refused", lambda code, body: code == 400)
ask("/now/oops", "a fault is taken (tools/oops.py shows it ten minutes later)", data=b'{"what":"test of the live check","at":"","page":"/"}')
n, me = int(time.time() / 60) % 36 ** 4, "".join(random.choice("abcdefghijkmnpqrstuvwxyz") for _ in range(6))  # a number as share.js makes them
for _ in range(4):
    n, me = n // 36, "0123456789abcdefghijklmnopqrstuvwxyz"[n % 36] + me
ask("/now/iss?iss.de", "a shared link, with words and a picture for the messenger", lambda code, body: code == 200 and b'data-to="?see=iss"' in body and b'content="Raumstation (ISS)"' in body and b"/iss.jpg" in body)
ask("/art/share/1/iss.jpg", "its picture")
ask("/now/share", "somebody shares what is over them", data=json.dumps({"id": me, "l": "en", "at": "11:34", "day": [2026, 12, 25], "s": {"starlink": [0, 0, 45, 220, -500, 300, -90, 220], "iss": [600, -600, 10, 400]}}).encode())
ask(f"/now/sky-{me}", "the words for the messenger", lambda code, body: b'content="3 satellites are over my head"' in body)
ask(f"/now/sky-{me}.png", "the picture for the messenger", lambda code, body: code == 200 and struct.unpack(">II", body[16:24]) == (1200, 630))
print(f"      {SITE}/now/sky-{me}")
wide("a phone over Germany", 51.1, 10.2, 4, 5.5)
wide("a computer over Germany", 51.1, 10.2, 5, 11)
wide("a computer with all of Europe", 50, 10, 12, 25)
wide("a computer with the USA", 39, -96, 14, 28)
s = json.loads(ask("/now/status", "how the server is") or b"{}")
print({k: s.get(k) for k in ("page", "up", "asked_today", "areas_watched", "wide", "refused", "trouble")})
print(wrong, "wrong")
sys.exit(wrong > 0)
