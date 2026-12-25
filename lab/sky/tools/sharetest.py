#!/usr/bin/env python3
"""Shared links (/now/iss, /now/sky-<id>): do they open the map, does the messenger get the right words and the right picture,
and can nobody put words or pictures of their own under our address?   python3 tools/sharetest.py"""
import http.client
import json
import os
import re
import shutil
import struct
import sys
import tempfile
import threading
import time
import zlib

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = tempfile.mkdtemp()
os.environ.update(P2SKY_DIR=D, P2SKY_SITE="0")
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(HERE, "server"))
import p2sky as P  # noqa: E402

os.makedirs(P.LIVE)
shutil.copytree(HERE, os.path.join(D, "site"), ignore=lambda d, n: [x for x in n if d == HERE and x not in ("index.html", "hosts.txt", "tongues", "art") or x in ("world", "things")])
with open(os.path.join(P.LIVE, "launches.json"), "w") as f:
    json.dump({"list": [{"uid": "3cdb9dee-1111", "name": "Falcon 9 | Starlink <b>10-5</b>"}]}, f)
P.make_db()
P.sky.rows = [("STARLINK-30107", 58214, 1), ("NOAA 20 [+]", 43013, 3), ("NAVSTAR 78 (USA 293)", 44506, 2)]
srv = P.ThreadingHTTPServer(("127.0.0.1", 0), P.Handler)
threading.Thread(target=srv.serve_forever, daemon=True).start()
bad = 0


def ok(name, x, got=""):
    global bad
    bad += not x
    print("ok   " if x else "WRONG", name, "" if x else str(got)[:300])


def ask(path, body=None, method=None, ip="1.1.1.1"):
    c = http.client.HTTPConnection("127.0.0.1", srv.server_port, timeout=30)
    c.request(method or ("POST" if body is not None else "GET"), path, body, {"X-Forwarded-For": ip})
    r = c.getresponse()
    return r.status, r.getheader("Content-Type"), r.read()


def page(path):
    code, kind, b = ask(path)
    t = b.decode()
    g = lambda k: (re.search(rf'<meta property="og:{k}" content="([^"]*)"', t) or [0, ""])[1]  # noqa: E731
    return {"code": code, "to": (re.search(r'<html data-to="([^"]*)"', t) or [0, ""])[1], "title": g("title"), "about": g("description"), "image": g("image"), "url": g("url"), "html": t}


def number(rest, ago=0):
    """As share.js makes them: the minute in four letters, and six by chance."""
    n, r = int(time.time() / 60 - ago) % 36 ** 4, ""
    for _ in range(4):
        n, r = n // 36, "0123456789abcdefghijklmnopqrstuvwxyz"[n % 36] + r
    return r + rest


ME, OLD = number("ghijkm"), number("oldone", 31 * 1440)
SKY = {"id": ME, "l": "en", "at": "11:34", "day": [2026, 12, 25], "s": {"starlink": [0, 0, 45, 220, -500, 300, -90, 220], "iss": [600, -600, 10, 400]}}
sky = lambda **k: json.dumps({**SKY, **k})  # noqa: E731

a = page("/now/iss")
ok("the station", a["code"] == 200 and a["to"] == "?see=iss" and a["title"] == "Space station (ISS)" and a["image"] == "https://oradaro.com/art/share/1/iss.jpg" and a["url"] == "https://oradaro.com/now/iss", a | {"html": ""})
ok("nothing is asked for one floor too deep", not re.search(r'\b(?:href|src)="(?![a-z]+:|/|#)', a["html"]) and '"/theme.js"' in a["html"] and "canonical" not in a["html"] and "noindex" in a["html"])
ok("in German", (b := page("/now/hubble?hubble.de"))["title"] == "Hubble-Teleskop" and b["about"].startswith("Sieh, was"), b | {"html": ""})
ok("a satellite by its name", (b := page("/now/starlink-30107?starlink"))["title"] == "Starlink 30107" and b["image"].endswith("/starlink.jpg"), b | {"html": ""})
ok("another one by its number", (b := page("/now/43013?jpss"))["title"] == "NOAA 20" and b["to"] == "?see=43013" and b["image"].endswith("/jpss.jpg"), b | {"html": ""})
ok("a name with brackets", page("/now/navstar-78-usa-293?gps3")["title"] == "Navstar 78")
ok("a flight", (b := page("/now/flight-ek220?b777.fr"))["title"] == "Vol EK220" and b["to"] == "?flight=EK220" and b["image"].endswith("/b777.jpg"), b | {"html": ""})
ok("a registration", page("/now/flight-YR-BGA")["title"] == "Flight YR-BGA")
ok("a rocket, and its name can't bring a program", (b := page("/now/launch-3cdb9dee?falcon"))["to"] == "?launch=3cdb9dee" and b["title"].startswith("Falcon 9: Starlink") and "<b>10" not in b["html"], b | {"html": ""})
for name in ("buy-cheap-pills", "flight-YOUAREDUMB", "launch-xyz", "iss?<script>", 'iss?"onload=', "sky-abc"):
    b = page("/now/" + name.replace("<", "%3C").replace(">", "%3E").replace('"', "%22"))
    ok(f"{name}: nothing of it in the words", b["code"] in (200, 404) and not re.search(r"pills|dumb|xyz|script&gt;|<script>|onload", b["title"] + b["url"] + b["image"], re.I) and '"onload' not in b["html"], b | {"html": ""})
ok("an address that can't be one", ask("/now/..%2f..%2fmarks.sqlite")[0] == 404 and ask("/now/" + "a" * 61)[0] == 404 and ask("/now/a_b")[0] == 404)
ok("only the first lines are asked for", (h := ask("/now/iss", method="HEAD"))[0] == 200 and h[2] == b"", h)

ok("nobody's sky: the words of the map", (b := page("/now/sky"))["title"] == "See what's flying over you" and b["to"] == "?see=sky" and b["image"].endswith("/share.jpg"), b | {"html": ""})
threading.Timer(1, lambda: ask("/now/share", sky())).start()
t = time.time()
b = page("/now/sky-" + ME)
ok("the messenger is faster than the page", b["title"] == "3 satellites are over my head" and b["image"] == f"https://oradaro.com/now/sky-{ME}.png" and .9 < time.time() - t < 3, b | {"html": ""})
code, kind, im = ask(f"/now/sky-{ME}.png")
size = struct.unpack(">II", im[16:24])
raw = zlib.decompress(im[im.index(b"IDAT") + 4:im.rindex(b"IEND") - 8])
ok("its picture", code == 200 and kind == "image/png" and size == (1200, 630) and len(raw) == 630 * 3601 and len(im) < 300_000, (code, kind, size, len(raw), len(im)))
ask("/now/share", sky(s={"iss": [0, 0, 0, 400]}))
ok("a second list for the same number changes nothing", page("/now/sky-" + ME)["title"].startswith("3 "))
wrong = {"a name of their own": sky(id="aaaaaaaaaa", s={"<b>me</b>": [0, 0, 0, 100]}), "a plane": sky(id="aaaaaaaaaa", s={"a320": [0, 0, 0, 100]}), "words instead of numbers": sky(id="aaaaaaaaaa", s={"iss": [0, 0, 0, "x"]}), "yes and no": sky(id="aaaaaaaaaa", s={"iss": [0, 0, True, 100]}),
         "outside the picture": sky(id="aaaaaaaaaa", s={"iss": [900, 900, 0, 100]}), "as large as the picture": sky(id="aaaaaaaaaa", s={"iss": [0, 0, 0, 5000]}), "half a satellite": sky(id="aaaaaaaaaa", s={"iss": [0, 0, 0]}), "no satellite": sky(id="aaaaaaaaaa", s={}),
         "another time": sky(id="aaaaaaaaaa", at="late :-)"), "another day": sky(id="aaaaaaaaaa", day=[2026, 13, 45]), "another language": sky(id="aaaaaaaaaa", l="xx"), "another number": sky(id="../../../ab"), "no list": "[]", "nothing": ""}
for i, (k, v) in enumerate(wrong.items()):
    ok(f"refused: {k}", (r := ask("/now/share", v, ip=f"2.2.2.{i}"))[0] == 400, r)
ok("refused: far too long", ask("/now/share", sky(id="aaaaaaaaaa", s={"iss": [0, 0, 0, 100] * 2000}), ip="2.2.3.1")[0] == 413)
ok("none of these is kept", P.some_sky("aaaaaaaaaa") is None)
ok("a small phone can't send hundreds", [ask("/now/share", sky(id=f"abcdefgh{i:02d}"), ip="3.3.3.3")[0] for i in range(12)] == [200] * 8 + [400] * 4)
for lang, n, want in (("en", 1, "1 satellite is over my head"), ("ro", 1, "1 satelit este deasupra capului meu"), ("ro", 7, "7 sateliți sunt"), ("ro", 20, "20 de sateliți sunt"), ("ro", 101, "101 sateliți sunt"), ("ro", 121, "121 de sateliți sunt"), ("fr", 58, "58 satellites sont au-dessus de ma tête")):
    i = number(f"{lang}{n:04d}")
    ask("/now/share", sky(id=i, l=lang, at="7:05 PM", s={"cube": [0, 0, 0, 100] * n}), ip=f"4.{n}.{len(lang)}.{ord(lang[0])}")
    ok(f"{lang} {n}", (b := page("/now/sky-" + i))["title"].startswith(want) and ask(f"/now/sky-{i}.png")[0] == 200, b | {"html": ""})
t = time.time()
ok("a link whose list never came opens the map after four seconds", (b := page("/now/sky-" + number("nobody")))["to"] == "?see=sky" and b["title"] == "See what's flying over you" and 3.9 < time.time() - t < 5, b | {"html": ""})
ask("/now/share", sky(id=OLD), ip="5.5.5.5")
with P.db() as c:
    c.execute("update skies set made = ? where id = ?", (int(time.time()) - 31 * 86400, OLD))
P.ask_pb = lambda *a: {"gone": []}
P.tidy()
t = time.time()
ok("after 30 days it is forgotten, and the link opens the map at once", P.some_sky(OLD) is None and (b := page("/now/sky-" + OLD))["to"] == "?see=sky" and b["title"] == "See what's flying over you" and time.time() - t < 1, b | {"html": ""})
ok("newer ones stay", P.some_sky(ME) is not None)
ok("the status", P.status()["shared"][0] >= 10, P.status().get("shared"))
shutil.rmtree(D, ignore_errors=True)
print(bad, "wrong")
os._exit(1 if bad else 0)
