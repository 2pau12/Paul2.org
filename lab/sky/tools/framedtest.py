#!/usr/bin/env python3
"""The small map for other people's websites (/now/map/, /now/over/, /now/ground/): is it the right place, may it be framed and nothing else,
do many of them share one look at the sky, and is the ground drawn right?   python3 tools/framedtest.py      about 5 seconds, nothing online is asked"""
import base64
import gzip
import hashlib
import http.client
import json
import math
import os
import re
import shutil
import sys
import tempfile
import threading
import time

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = tempfile.mkdtemp()
os.environ.update(P2SKY_DIR=D, P2SKY_SITE="0", P2SKY_FI_KEY="pretended")
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(HERE, "server"))
import p2sky as P  # noqa: E402

os.makedirs(P.LIVE)
shutil.copytree(HERE, os.path.join(D, "site"), ignore=lambda d, n: [x for x in n if (d == HERE and x in ("art", "tools", "vendor", "server", "fonts", "board", "ceiling")) or x in ("live", "world", "things")])
P.make_db()
P.say = lambda *_: None
srv = P.ThreadingHTTPServer(("127.0.0.1", 0), P.Handler)
threading.Thread(target=srv.serve_forever, daemon=True).start()
bad = 0


def ok(name, x, got=""):
    global bad
    bad += not x
    print("ok   " if x else "WRONG", name, "" if x else str(got)[:400])


def ask(path, ip="1.1.1.1", method="GET", **headers):
    c = http.client.HTTPConnection("127.0.0.1", srv.server_port, timeout=40)
    c.request(method, path, headers={"X-Forwarded-For": ip, **headers})
    r = c.getresponse()
    return r.status, {k.lower(): v for k, v in r.getheaders()}, r.read()


# ---------- a pretended sky and a pretended map ----------
asked, pieces = [], []


def plane(hex_, lat, lon, **more):
    return {"hex": hex_, "flight": "KLM12", "r": "PH-ABC", "t": "B738", "category": "A3", "lat": lat, "lon": lon, "alt_baro": 9000, "gs": 300, "track": 90, "seen_pos": 1, **more}


SKY = [plane("4840d1", 51.95, 4.60), plane("4840d2", 52.90, 4.48), plane("4840d3", 53.20, 4.48), plane("4840d4", 51.90, 4.40, roll=20), plane("4840d5", 51.93, 4.49, alt_baro="ground"), plane("4840d6", 51.91, 4.5)]  # d2 is 109 km from Rotterdam, d3 142 km


def number(n):
    out = b""
    while True:
        out, n = out + bytes([n & 127 | (128 if n > 127 else 0)]), n >> 7
        if not n:
            return out


def field(n, x):
    return number(n << 3) + number(x) if isinstance(x, int) else number(n << 3 | 2) + number(len(x)) + x


def layer(name, kind, tags, lines, close=False, fine=4096):
    """One layer with one thing in it, as OpenFreeMap sends it."""
    zz, x, y, g = lambda v: (v << 1) ^ (v >> 63), 0, 0, b""
    for p in lines:
        for i, (a, b) in enumerate(p):
            g += (number(1 | 1 << 3) if not i else number(2 | len(p) - 1 << 3) if i == 1 else b"") + number(zz(a - x)) + number(zz(b - y))
            x, y = a, b
        g += number(7 | 1 << 3) if close else b""
    t = b"".join(number(i) for i in range(len(tags)) for _ in (0, 1))
    return field(3, field(1, name.encode()) + field(2, field(2, t) + field(3, kind) + field(4, g)) + b"".join(field(3, k.encode()) for k in tags) + b"".join(field(4, field(1, v.encode()) if isinstance(v, str) else field(4, v)) for v in tags.values()) + field(5, fine) + field(15, 2))


def net(url, headers=None, timeout=25, limit=0):
    if "flyitalyadsb.com" in url:
        asked.append(url)
        return 200, json.dumps({"ac": SKY, "now": time.time()}).encode(), {}
    if url == P.PIECE:
        return 200, b'{"tiles": ["https://tiles.openfreemap.org/planet/20261216_001001_pt/{z}/{x}/{y}.pbf"]}', {}
    m = re.fullmatch(r"https://tiles\.openfreemap\.org/planet/20261216_001001_pt/(\d+)/(\d+)/(\d+)\.pbf", url)
    if m:
        pieces.append(tuple(map(int, m.groups())))
        return (200, TILE.get(pieces[-1], b""), {}) if net.works else (500, b"", {})
    raise OSError("nobody is there")


net.works, TILE, P.get = True, {}, net

CITIES = [x.split("|") for x in open(os.path.join(D, "site", "data", "cities.txt"), encoding="utf-8").read().splitlines()]


def town(name):
    """Its place as our list has it: 51.92/4.48"""
    return next(f"{float(x[2]):.2f}/{float(x[3]):.2f}" for x in CITIES if x[0] == name)


# ---------- the page ----------
s, h, b = ask("/now/map/rotterdam/51.92/4.48")
t = b.decode()
ok("a town: the page", s == 200 and h["content-type"].startswith("text/html") and 'data-name="Rotterdam" data-land="NL" data-lat="51.92" data-lon="4.48" data-port=""' in t and '<html lang="en" data-look="auto">' in t, t[:300])
ok("nothing was forgotten in it", not re.search(r"\{(lang|look|style|at|name|land|lat|lon|port|ground|words)\}", t))
rule = dict(x.strip().split(" ", 1) for x in h["content-security-policy"].split(";"))
ok("everybody may frame it", rule.get("frame-ancestors", "").startswith("* ") and h.get("cache-control") == "public, max-age=600", h)
ok("it may only ask us, and store or send nothing", rule["default-src"] == "'none'" and rule["connect-src"] == rule["script-src"] == "'self'" and rule["form-action"] == rule["base-uri"] == "'none'" and "unsafe" not in h["content-security-policy"], rule)
ok("its style is the one that is allowed", rule["style-src"].strip("'") == "sha256-" + base64.b64encode(hashlib.sha256(re.search(r"<style>(.*?)</style>", t, re.S)[1].encode()).digest()).decode(), rule["style-src"])
ok("English needs no sentences", json.loads(re.search(r'id="book">(.*?)</script>', t, re.S)[1]) == {})
s, h, b = ask("/now/map/rotterdam/51.92/4.48?lang=de&look=light")
t, book = b.decode(), json.loads(re.search(r'id="book">(.*?)</script>', b.decode(), re.S)[1])
ok("in German and light", '<html lang="de" data-look="light">' in t and "Raumstation" in json.dumps(book, ensure_ascii=False) and len(b) < 40000, (len(book), len(b)))
ok("only what it can say", all(k[0] == "@" or k in "".join(open(os.path.join(HERE, n + ".js"), encoding="utf-8").read() for n in P.SAYS) for k in book))
for q in ("lang=xx&look=pink", "lang=%22%3E%3Cscript%3E&look=%22%3E%3Cb%3E", "lang=../../secret"):
    s, h, b = ask("/now/map/rotterdam/51.92/4.48?" + q)
    ok(f"a strange wish: {q}", s == 200 and b'<html lang="en" data-look="auto">' in b, b[:120])
s, h, b = ask("/now/map/buy-my-shoes/51.92/4.48")
ok("nobody can put words of their own on it", s == 200 and b'data-name="Rotterdam"' in b and b"shoes" not in b)
s, h, b = ask("/now/map/AMS")
ok("an airport", s == 200 and 'data-name="Amsterdam|Schiphol" data-land="NL"' in b.decode() and 'data-port="AMS"' in b.decode(), b[:900])
for a, name in (("sao-paulo/-23.55/-46.64", "São Paulo"), ("lodz/51.77/19.47", "Łódź"), ("new-york/40.71/-74.01", "New York")):
    s, h, b = ask("/now/map/" + a)
    ok(name, s == 200 and f'data-name="{name}' in b.decode(), re.findall(r'data-name="[^"]*"', b.decode()) or b[:200])
s, h, b = ask("/now/map/rotterdam/51.97/4.41")
ok("our list has changed since: still Rotterdam", s == 200 and b'data-name="Rotterdam"' in b and b'data-lat="51.92"' in b, b[:200])
for a, code in (("nowhere/0.00/0.00", 404), ("ZZZ", 404), ("x/89.00/4.00", 400), ("x/51.92/200.00", 400), ("../../etc/passwd", 404), ("rotterdam", 404), ("Rotterdam/51.92/4.48", 404), ("a" * 80 + "/51.92/4.48", 404), ("rotterdam/51.923/4.48", 404)):
    s, h, b = ask("/now/map/" + a)
    ok(f"/now/map/{a[:40]} is no place", s == code and "content-security-policy" not in h, (s, b[:80]))
s, h, b = ask("/now/map/rotterdam/51.92/4.48", method="HEAD")
ok("only the head of it", s == 200 and b == b"" and int(h["content-length"]) > 3000)

# ---------- the planes ----------
s, h, b = ask("/now/over/51.92/4.48")
j = json.loads(b)
ok("the planes around it", s == 200 and j["ok"] and sorted(p[0] for p in j["planes"]) == ["4840d1", "4840d2", "4840d4", "4840d6"] and h["cache-control"] == "no-store", j)
ok("how one of them turns", list(j["turns"]) == ["4840d4"] and 12000 <= j["wait"] <= 62000 and abs(j["now"] / 1000 - time.time()) < 5, j)
ok("no other website can read them", not [k for k in h if k.startswith("access-control")] and "content-security-policy" not in h, h)
next_ = [town(x) for x in ("Rotterdam", "The Hague", "Delft")]
for i in range(30):
    ask(f"/now/over/{next_[i % 3]}", ip=f"2.0.0.{i}")
ok("thirty people and three towns next to each other: one question", len(asked) == 1, len(asked))
ask("/now/over/" + town("Paris"))
ok("Paris is in the next area, but the first one holds everything around it", len(asked) == 1, len(asked))
ask("/now/over/" + town("Lyon"))
ok("not so Lyon", len(asked) == 2, len(asked))
asked.pop()
P.regions.pop(next(k for k, x in P.regions.items() if x is P.region_of(*map(float, town("Lyon").split("/")))))
r = P.region_of(51.92, 4.48)
r.t = r.tried = time.time() - 59
ask("/now/over/51.92/4.48", ip="3.0.0.1")
ok("the next one after a minute", len(asked) == 1)
r.t = r.tried = time.time() - 61
many = [threading.Thread(target=ask, args=("/now/over/51.92/4.48", f"3.0.1.{i}")) for i in range(20)]
[x.start() for x in many]
[x.join() for x in many]
ok("twenty at the same moment: one question", len(asked) == 2, len(asked))
P.hidden.add("4840d1")
r.t = r.tried = time.time() - 61
ok("a plane whose owner doesn't want it", "4840d1" not in [p[0] for p in json.loads(ask("/now/over/51.92/4.48", ip="3.0.0.2")[2])["planes"]])
ok("a place that isn't in our lists", ask("/now/over/10.00/-30.00")[0] == 404 and ask("/now/over/AMS")[0] == 404 and len(asked) == 3, len(asked))
ok("the place of an airport", ask("/now/over/" + "/".join(re.search(r'data-lat="([^"]*)" data-lon="([^"]*)"', ask("/now/map/AMS")[2].decode()).groups()))[0] == 200)
n, out = len(asked), []
for a in ("Istanbul", "Mumbai", "São Paulo", "New York City", "Tokyo", "Cairo", "Moscow", "Beijing", "Łódź"):
    out.append((ask("/now/over/" + town(a), ip="4.4.4.4")[0], len(asked) - n))
ok("somebody who looks at nine towns at once gets six of them", out[-1] == (200, 6) and all(x[0] == 200 for x in out), out)
P.framed_asked.clear()
share, now = P.FRAMED_SHARE * P.SOURCES[0].boards, time.time()
for part, gap in ((.3, 60), (.6, 120), (.9, 240), (1, 0)):
    P.framed_asked.clear()
    P.framed_asked.extend([now] * math.ceil(part * share))
    ok(f"{part:.0%} of today's share: every {gap} seconds", P.framed_gap() == gap, P.framed_gap())
n = len(asked)
r.t = r.tried = now - 200
j = json.loads(ask("/now/over/51.92/4.48", ip="5.0.0.1")[2])
ok("the share is used up: what is still good is shown", j["ok"] and j["planes"] and len(asked) == n, j)
r.t = r.tried = now - 400
j = json.loads(ask("/now/over/51.92/4.48", ip="5.0.0.1")[2])
ok("and then they take a break", not j["ok"] and j["planes"] == [] and j["wait"] == 120000 and len(asked) == n, j)
P.refresh(r)
j = json.loads(ask("/now/over/51.92/4.48", ip="5.0.0.1")[2])
ok("somebody at the large map asks: the small ones get it too", j["ok"] and len(asked) == n + 1, j)
P.framed_asked.clear()

# ---------- the ground ----------
lat, lon, z = 51.92, 4.48, 7
u, v = (lon + 180) / 360 * 2 ** z, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * 2 ** z
column, row, a, b = int(u), int(v), int(u % 1 * 4096), int(v % 1 * 4096)
side = math.cos(math.radians(lat)) * 2 * math.pi * P.EARTH / 2 ** z  # km
at = lambda e, n: (a + round(e / side * 4096), b - round(n / side * 4096))  # noqa: E731 - km to the east and to the north
TILE[(z, column, row)] = layer("water", 3, {"class": "lake"}, [[at(5, 5), at(15, 5), at(15, 15), at(5, 15)], [at(8, 8), at(8, 12), at(12, 12), at(12, 8)], [at(20, 0), at(20.1, 0), at(20.1, .1), at(20, .1)]], True) \
    + layer("transportation", 2, {"class": "motorway"}, [[at(-30, -10), at(-20, -10.02), at(-10, -10)]]) + layer("transportation", 2, {"class": "service"}, [[at(0, 0), at(9, 9)]]) + layer("place", 1, {"name": "kazakshtan"}, [[at(1, 1)]])
s, h, b = ask(f"/now/ground/{P.GROUND}/51.92/4.48", **{"Accept-Encoding": "gzip"})
ok("the address of the ground", s == 200 and h.get("content-encoding") == "gzip" and h["cache-control"] == "public, max-age=604800", (s, h, b[:100]))
g = json.loads(gzip.decompress(b))


def walk(line):
    x = y = 0
    out = []
    for i in range(0, len(line), 2):
        x, y = x + line[i], y + line[i + 1]
        out.append((round(x * P.UNIT, 1), round(y * P.UNIT, 1)))
    return out


lakes = [[walk(l) for l in area] for area in g["water"]]
near = lambda p, q: all(abs(x - y) < .11 for x, y in zip(p, q))  # noqa: E731
ok("a lake with an island, where it belongs", len(lakes) == 1 and len(lakes[0]) == 2 and any(near(p, (5, 5)) for p in lakes[0][0]) and any(near(p, (15, 15)) for p in lakes[0][0]) and any(near(p, (8, 12)) for p in lakes[0][1]), lakes)
roads = [walk(l) for l in g["road"]]
ok("a motorway, straightened, and no small street", len(roads) == 1 and len(roads[0]) == 2 and near(roads[0][0], (-30, -10)) and near(roads[0][1], (-10, -10)), roads)
names = [x[2] for x in g["towns"]]
ok("the names come from our own list", "kazakshtan" not in b.decode("latin-1") + json.dumps(g) and {"Rotterdam", "The Hague", "Delft"} & set(names) and "RTM" in [x[2] for x in g["ports"]], names[:12])
hague = next((x for x in g["towns"] if x[2] in ("The Hague", "Den Haag")), None)
ok("The Hague is where it is", hague and near((hague[0] * P.UNIT / 10, hague[1] * P.UNIT / 10), (-1.17, 1.79)), hague)
n = len(pieces)
s, h, plain = ask("/now/ground/51.92/4.48")
ok("the second time it comes from the disk, also unpacked", s == 200 and json.loads(plain) == g and "content-encoding" not in h and len(pieces) == n)
net.works = False
ok("the map's server doesn't answer: later", ask("/now/ground/" + next_[1])[0] == 503 and len(os.listdir(P.GROUND_DIR)) == 1)
net.works = True
ok("then it works again", ask("/now/ground/" + next_[1])[0] == 200 and len(os.listdir(P.GROUND_DIR)) == 2)
ok("no ground for a place we don't know", ask("/now/ground/10.00/-30.00")[0] == 404)
towns = [x[2:4] for x in CITIES[40:60]]
out = [ask(f"/now/ground/{float(x):.2f}/{float(y):.2f}", ip="6.6.6.6")[0] for x, y in towns]
ok("one person can't have the whole Earth drawn", out[:8] == [200] * 8 and out[8:] == [503] * 12, out)
P.ground_new.extend([time.time()] * P.NEW_GROUNDS)
ok("nor can many", ask(f"/now/ground/{float(towns[15][0]):.2f}/{float(towns[15][1]):.2f}", ip="7.7.7.7")[0] == 503)
open(os.path.join(P.GROUND_DIR, "0_1.00_1.00.gz"), "w").close()
P.tidy_grounds()
ok("an older kind of ground goes, the others stay", not os.path.exists(os.path.join(P.GROUND_DIR, "0_1.00_1.00.gz")) and os.path.exists(os.path.join(P.GROUND_DIR, f"{P.GROUND}_51.92_4.48.gz")))

# ---------- what we remember ----------
P.framed_seen.clear()
P.framed_on.clear()
for site in ("https://hotel.example/rooms?guest=7", "https://hotel.example/", "https://school.example/", "https://oradaro.com/embed.html", "", "http://[bad"):
    ok(f"opened on {site or 'a page that says nothing'}", ask("/now/map/rotterdam/51.92/4.48", **({"Referer": site} if site else {}))[0] == 200)
s, h, b = ask("/now/status")
ok("only how many: six maps on two websites", json.loads(b)["framed"][:2] == [6, 2] and b"hotel" not in b, json.loads(b).get("framed"))
ok("and nothing of what the visitor did there", list(P.framed_on) == ["hotel.example", "school.example"], P.framed_on)
P.fair_for("9.9.9.9")()
P.askers["old 8.8.8.8"] = [time.time() - 3700]
P.forget_askers()
ok("an address is forgotten after an hour", "old 8.8.8.8" not in P.askers and "9.9.9.9" in P.askers)
P.wrong = lambda *_: None
print("all right" if not bad else f"{bad} WRONG")
srv.shutdown()
shutil.rmtree(D, ignore_errors=True)
sys.exit(bool(bad))
