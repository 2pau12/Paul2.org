#!/usr/bin/env python3
"""Does the helper count the planes and helicopters over a town right? Run this before every change of the towns in server/p2sky.py goes online:

    python3 lab/sky/tools/citytest.py [a recording [seconds between two looks]]        about 10 seconds

It lets planes fly over a town whose ways it knows exactly: past it high up, landing and taking off next to it, and helicopters that stay
for a while. The helper only sees them every 380 seconds, the slowest it ever looks. A recording (one line of JSON for each look, with now, mid,
planes and ports as /now/planes sends them, one look every 12 seconds or so) shows the same with real planes over forty made-up towns."""
import importlib.util
import json
import math
import os
import random
import shutil
import sys
import tempfile
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
bad = 0


def helper():
    """A fresh copy of the helper with an empty folder and without any source."""
    os.environ["P2SKY_DIR"], os.environ["P2SKY_FI_KEY"] = tempfile.mkdtemp(prefix="citytest-"), ""
    sys.dont_write_bytecode = True
    spec = importlib.util.spec_from_file_location("helper", os.path.join(HERE, "..", "server", "p2sky.py"))
    p = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(p)
    p.say = lambda *_: None
    os.makedirs(p.LIVE)
    return p


def check(what, good, more=""):
    global bad
    bad += not good
    print("ok    " if good else "WRONG ", what, more)


def towns(p, list_, zone="Europe/London"):
    os.makedirs(os.path.join(p.DIR, "site", "data"), exist_ok=True)
    with open(os.path.join(p.DIR, "site", "data", "watch.json"), "w") as f:
        json.dump({"around": [[51, 0]], "towns": {k: [la, lo, zone, up] for k, (la, lo, up) in list_.items()}}, f)
    p.read_cities()


MID, UP = (51.5, -.13), 50  # the town, metres above the sea


def ways(kind, start):
    """One plane as a function of time: (km east, km north, metres above the ground, km/s, course, metres a second up) or None when it isn't in the air."""
    r, side = random.Random(f"{kind}{start}"), random.Random(f"{kind}{start}s").choice((-1, 1))
    if kind == "over":  # 900 km through the area, somewhere past the town
        c, off, v, h = r.uniform(0, 2 * math.pi), r.uniform(-30, 30), r.uniform(.19, .27), r.uniform(9000, 12000)

        def at(t):
            s = (t - start) * v - 430
            return (s * math.sin(c) + off * math.cos(c), s * math.cos(c) - off * math.sin(c), h, v, c, 0) if -430 < s < 430 else None
        return at
    # an airport 7 or 25 km from the middle, runway east and west. Landing: 25 km straight in at 3 degrees after a turn. Taking off: the other way round, but steeper
    px, py, v = r.choice(((-7, 0), (-25, 3))), 0, r.uniform(.065, .08)
    px, py = px
    steep = .052 if kind == "land" else .09

    def track(s):  # s: km from the runway along the way
        if s < 25:
            return px + side * s, py, 1e3 * steep * s
        a = min(math.pi / 2, (s - 25) / 8)  # a turn of 90 degrees with 8 km radius, then straight on
        x, y = px + side * (25 + 8 * math.sin(a)), py + 8 * (1 - math.cos(a))
        rest = max(0, s - 25 - 8 * math.pi / 2)
        return x, y + rest, min(11000, 1e3 * steep * 25 + 1e3 * .04 * (s - 25))

    def at(t):
        q = t - start if kind == "off" else start + 1800 - t
        s = q * v if q * v < 25 else 25 + (q - 25 / v) * v * 2
        if s <= 0 or s > 260:
            return None
        (x, y, h), (x2, y2, h2) = track(s), track(s + .1)
        f = 1 if kind == "off" else -1
        w = v if s < 25 else 2 * v
        return x, y, h, w, math.atan2(f * (x2 - x), f * (y2 - y)), f * (h2 - h) / .1 * w
    return at


def rows(planes, t):
    """What the source would say at a moment."""
    out = []
    for i, (kind, at) in enumerate(planes):
        q = at(t)
        if not q:
            continue
        x, y, h, v, c, climb = q
        lat, lon = MID[0] + y / 111.195, MID[1] + x / 111.195 / math.cos(math.radians(MID[0]))
        if math.hypot(lat - 51, lon * math.cos(math.radians(51))) * 111.195 > 463:
            continue
        out.append([f"{i:06x}", "UKP21" if kind == "heli" else f"BAW{i}", "GTEST", "EC45" if kind == "heli" else "A320", "A7" if kind == "heli" else "A3", lat, lon, round((h + UP) / .3048), v / .000514444, math.degrees(c) % 360,
                    round(climb * 196.85), int(t * 1000), "LHR", "JFK"])
    return out


class Area:
    lat, lon, ports = 51, 0, {"LHR": {"town": "London", "land": "GB"}, "JFK": {"town": "New York", "land": "US"}}
    planes = []


def pretended():
    p = helper()
    towns(p, {"town": (*MID, UP)})
    zero = datetime(2026, 7, 1, 20, 0, tzinfo=timezone.utc).timestamp()  # 9 in the evening there, so midnight is in between
    r = random.Random(4)
    planes = [(kind, ways(kind, zero + r.uniform(-1500, 6 * 3600))) for kind, n in (("over", 700), ("land", 300), ("off", 300)) for _ in range(n)]
    truth = {"over": 0, "land": 0, "off": 0}
    for kind, at in planes:
        near, t = 1e9, zero
        while t < zero + 56 * 380:  # what really comes closer than 10 km between the first look and the last one
            q = at(t)
            near = min(near, math.hypot(q[0], q[1])) if q else near
            t += 10
        truth[kind] += near <= 10

    def circles(first, last, dist=4):  # a helicopter that goes round and round over the town
        return "heli", lambda t: (dist * math.sin(t / 47), dist * math.cos(t / 47), 300, .05, t / 47 + math.pi / 2, 0) if first < t < last else None
    planes += [circles(zero + 3600, zero + 6000), circles(zero + 9000, zero + 9700, 7), circles(zero + 4000, zero + 9000, 14)]
    area, t, looks = Area(), zero, 0
    while t <= zero + 6 * 3600:
        area.planes = rows(planes, t)
        p.city_looked.clear()
        p.count_cities(area, t)
        looks += 1
        if looks == 30:  # the helper starts again in the middle: nothing may get lost or come twice
            p.keep_cities()
            kept = json.dumps(p.cities["town"]["days"])
            p.cities.clear()
            p.city_seen.clear()
            p.city_flew.clear()
            p.load_cities()
            p.read_cities()
            check("after a new start the numbers are the same", json.dumps(p.cities["town"]["days"]) == kept)
        t += 380
    c = p.cities["town"]
    n, real = sum(sum(d["n"]) for d in c["days"].values()), sum(truth.values())
    check("planes counted over the town", abs(n - real) < .05 * real, f"{n}, really {real} ({truth})")
    check("two days, the watched time is right", sorted(c["days"]) == ["2026-07-01", "2026-07-02"] and abs(sum(sum(d["w"]) for d in c["days"].values()) - 380 * (looks - 1)) < 60, str([(k, sum(d["w"]) // 60) for k, d in c["days"].items()]))
    v = [[round((x[1] / 1000 - zero) / 60), round((x[2] / 1000 - zero) / 60), *x[3:]] for x in c["heli"]]
    check("two helicopters over the town, the third stayed 14 km away", len(v) == 2 and 60 <= v[1][0] <= 67 and 93 <= v[1][1] <= 100 and 150 <= v[0][0] <= 157 and v[1][2:4] == ["EC45", "UKP"] and abs(v[1][4] - 300) < 5 and 2.5 < v[1][5] <= 4.1 and math.hypot(*v[1][6:8]) < 3 and v[1][8] == 6, str(v))
    p.tell_cities(t)
    with open(os.path.join(p.LIVE, "over-town.json")) as f:
        o = json.load(f)
    check("the file for the page", o["days"][0][2] + o["days"][1][2] == n and o["of"][0][0] == "LHR" and o["ports"]["JFK"] == ["New York", "US"] and len(json.dumps(o)) < 12000 and all(now[0] / 1000 > t - 3 * 3600 - 400 for now in o["last"]),
          f"{len(json.dumps(o))} characters, {len(o['last'])} planes of the last three hours")
    check("nothing of who it was", "GTEST" not in json.dumps(o) and "000514" not in json.dumps(o))


class Clock:
    """Takes the place of the module time in the helper."""
    now = datetime(2027, 1, 12, 0, 0, tzinfo=timezone.utc).timestamp()

    def time(self):
        return self.now

    def sleep(self, s):
        self.now += s


def a_day():
    """How often are the towns asked for in a day, and do they step back when people need the requests?"""
    p = helper()
    shutil.copytree(os.path.join(HERE, "..", "data"), os.path.join(p.DIR, "site", "data"))
    p.read_cities()
    clock = p.time = Clock()
    p.get = lambda *a, **k: (200, json.dumps({"now": clock.now * 1000, "ac": [{"hex": "4ca001", "flight": "EIN1", "t": "A320", "category": "A3", "lat": 51.5, "lon": -.1, "alt_baro": 30000, "gs": 440, "track": 90, "baro_rate": 0, "seen_pos": 1}]}).encode(), {"X-FIA-Limit-Per-Min": "30", "X-FIA-Quota-Month": "300000", "X-FIA-Used-Month": str(month)})
    p.use_key("pretended")
    s = p.SOURCES[0]
    out, month = [], 0
    for even, used, what in ((14000, 0, p.AREA), (14000, 8000, p.AREA), (14000, 10000, p.AREA), (14000, 12000, p.AREA), (14000, 5000, p.TV), (6000, 2500, p.AREA), (6000, 4500, p.AREA)):  # even: what every day left of the month gets when all get the same
        since, end = p.month_of(clock.now)
        month = int(.97 * 300000 - even * (end - clock.now) / 86400)
        s.month = [since, 300000, month]
        s.asked.clear()
        s.n[:] = [0] * 5
        p.city_asked.clear()
        for _ in range(used):  # what others asked for in the last hour
            s.asked.append((clock.now, what))
            s.n[what] += 1
        end, before = clock.now + 86000, len(s.asked)
        while clock.now < end:
            p.cities_job()
            clock.now += 8
        out.append(len(s.asked) - before)
    check("requests for the towns in a day", all(a <= n <= b for n, (a, b) in zip(out, ((3100, 3250), (3100, 3250), (1800, 2600), (0, 0), (0, 0), (2500, 3000), (0, 0)))), f"{out[0]}, when people used 8000 {out[1]}, 10000 {out[2]}, 12000 {out[3]}, when screens used 5000 {out[4]}. With little left of the month, when people used 2500 {out[5]}, 4500 {out[6]}")
    s.asked.clear()
    s.n[:] = [0] * 5
    p.city_asked.clear()
    for _ in range(5000):
        p.cities_job()
        clock.now += 8
    before = p.city_gap(), len(p.city_asked)
    p.keep_cities()
    p.city_asked.clear()
    p.cities.clear()
    p.load_cities()
    p.read_cities()
    check("after a new start it goes on as often as before", before == (p.city_gap(), len(p.city_asked)) and before[0] and before[1] > 1400, str(before))
    r = p.region_of(51, 0)
    clock.now += 1000
    s.asked.clear()
    s.n[:] = [0] * 5
    p.city_asked.clear()
    while r.t < clock.now - 5:  # until it is the turn of the area with Leeds
        clock.now += 8
        p.cities_job()
    with open(os.path.join(p.LIVE, "over-leeds.json")) as f:
        check("a look is in the files at once", json.load(f)["looked"] == int(p.cities["leeds"]["looked"] * 1000) > clock.now * 1000 - 9000, f"{clock.now - r.t:.0f} s old")
    check("every town has its file", sorted(os.listdir(p.LIVE)) == [f"over-{k}.json" for k in sorted(p.cities)] + ["over.json"], str(len(p.cities)))
    away = {k: min(p.km(c["lat"], c["lon"], *(lambda r: (r.lat, r.lon))(p.region_of(*a))) for a in p.around) for k, c in p.cities.items()}
    check("an area holds every town", max(away.values()) < 420, max(away, key=away.get))
    check("the status page says it", p.status()["cities"][0] == len(p.cities) and p.status()["boards"][1] == 0 and not p.trouble, str(p.status()["cities"]) + str(p.trouble))
    p.count_cities = lambda *a: 1 / 0  # a mistake in the counting
    clock.now += 1000
    r = p.region_of(51, 0)
    p.refresh(r)
    check("a mistake in here never costs the page its planes", len(r.planes) == 1 and r.t > clock.now - 5 and [x[1] for x in p.trouble] == ["cities"], str(p.trouble))


def recorded(path, gap):
    """Real planes: the ways of the recording, seen every 12 seconds, say what really came over forty made-up towns."""
    with open(path) as f:
        looks = [json.loads(x) for x in f]
    p, r, mid = helper(), random.Random(1), looks[0]["mid"]
    c = math.cos(math.radians(mid[0]))
    flat = lambda la, lo, q: (((lo - q[1] + 540) % 360 - 180) * 111.195 * math.cos(math.radians(q[0])), (la - q[0]) * 111.195)  # noqa: E731
    list_, busy = {}, [x for k in looks for x in k["planes"]]
    while len(list_) < 40:  # where planes fly, not in the middle of the sea
        x = r.choice(busy)
        q = x[5] + r.uniform(-.1, .1), x[6] + r.uniform(-.1, .1)
        if math.hypot(q[0] - mid[0], (q[1] - mid[1]) * c) * 111.195 < 330:
            list_[f"t{len(list_)}"] = (*q, 0)
    towns(p, list_, "UTC")
    flown = {}
    for k in looks:
        for x in k["planes"]:
            if not (x[4] == "A7" or p.ROTOR.match(x[3])):
                flown.setdefault(x[0], []).append((x[11] / 1000, x[5], x[6]))
    real = {}
    for name, q in list_.items():
        for hx, w in flown.items():
            near = min((p.closest([(*flat(a[1], a[2], q), a[0], 0), (*flat(b[1], b[2], q), b[0], 0)]) for a, b in zip(w, w[1:]) if b[0] - a[0] < 90), default=(99, 0))
            if near[0] <= 10:
                real[name, hx] = near[1]
    first, last, n, hit, wrong = looks[0]["now"] / 1000, looks[-1]["now"] / 1000, 0, 0, 0
    for off in range(0, int(gap), int(gap) // 8):  # the same with the first look at other moments
        for x in p.cities.values():
            x.update(looked=0, days={}, heli=[], last=[], ports={})
        for d in (p.city_seen, p.city_flew):
            d.clear()
        area, at = Area(), []
        area.lat, area.lon = mid
        for k in looks:
            if k["now"] / 1000 >= (at[-1] + gap if at else first + off):
                at.append(k["now"] / 1000)
                p.city_looked.clear()
                area.planes, area.ports = k["planes"], k["ports"]
                p.count_cities(area, at[-1])
        due = {k for k, t in real.items() if at[0] < t <= at[-1]}
        n, hit, wrong = n + len(due), hit + len(due & set(p.city_flew)), wrong + sum(k not in real and p.city_flew[k] < last - 400 for k in p.city_flew)
    check(f"real planes, {(last - first) / 60:.0f} minutes, a look every {gap:.0f} s", hit > .9 * n and wrong < .05 * n, f"{100 * hit / max(1, n):.0f} percent of {n // 8} found, {100 * wrong / max(1, n):.0f} percent never came over the town")


if __name__ == "__main__":
    pretended()
    a_day()
    if len(sys.argv) > 1:
        recorded(sys.argv[1], float(sys.argv[2]) if len(sys.argv) > 2 else 160)
    sys.exit(bool(bad))
