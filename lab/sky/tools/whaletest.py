#!/usr/bin/env python3
"""Does the server write down every flight of the Belugas, with the right airports and times? Run this before every change of
whales_job(), flown(), started() or landed() in server/p2sky.py goes online:

    python3 lab/sky/tools/whaletest.py

A pretended FlyItalyADSB lets some planes fly for a few days and hears them the way the real one does: close to small airports
not down to the ground, now and then not at all, and what it recorded is a few minutes behind. It touches nothing online."""
import importlib.util
import json
import math
import os
import sqlite3
import sys
import tempfile
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
HELPER = os.path.join(HERE, "..", "server", "p2sky.py")
bad = 0
at = lambda *d: datetime(2027, 1, *d, tzinfo=timezone.utc).timestamp()  # noqa: E731
PORTS = [("LFBO", "TLS", "Toulouse", "FR", 43.6291, 1.3638, 499), ("EDHI", "XFW", "Hamburg", "DE", 53.5353, 9.8356, 23), ("EDDH", "HAM", "Hamburg", "DE", 53.6304, 9.9882, 53), ("EGNR", "CEG", "Hawarden", "GB", 53.1781, -2.9778, 45),
         ("EDDW", "BRE", "Bremen", "DE", 53.0475, 8.7867, 14), ("LFRZ", "SNR", "Saint-Nazaire", "FR", 47.3122, -2.1492, 13), ("LFRS", "NTE", "Nantes", "FR", 47.1532, -1.6107, 90), ("LEGT", "", "Getafe", "ES", 40.2941, -3.7238, 2031)]
ROUTES = {"BGA131A": "EDHI-LFBO", "BGA113A": "LFBO-EDHI", "BGA134B": "EDHI-EGNR", "BGA141C": "EGNR-LFBO", "BGA112A": "LFBO-LFRZ", "BGA121A": "LFRZ-LFBO", "BGA118A": "LFBO-LEGT"}
WHERE = {c: (la, lo, ft) for c, _, _, _, la, lo, ft in PORTS}


class Clock:
    """Takes the place of the module time in the helper."""
    now = 0.0

    def time(self):
        return self.now

    def sleep(self, s):
        self.now += s


class Flight:
    """plane, number, from, to, take-off. low: so many feet above the ground it is heard, at both ends. silent: (from, until) as shares of the way. taxi: is it heard on the ground?"""

    def __init__(self, hx, call, a, b, start, low=(0, 0), silent=None, taxi=True, reg=None):
        self.hx, self.call, self.a, self.b, self.start, self.low, self.silent, self.taxi, self.reg = hx, call, a, b, start, low, silent, taxi, reg
        (la, lo, _), (lb, lp, _) = WHERE[a], WHERE[b]
        self.km = 111.195 * math.hypot(lb - la, (lp - lo) * math.cos(math.radians((la + lb) / 2)))
        self.end = start + self.km / 760 * 3600 + 600

    def point(self, t):
        """What it sends at a moment, or None when nobody hears it."""
        (la, lo, fa), (lb, lp, fb) = WHERE[self.a], WHERE[self.b]
        if not self.start <= t <= self.end:
            if not self.taxi or not self.start - 300 < t < self.end + 300:
                return None
            la, lo = (la, lo) if t < self.start else (lb, lp)
            return [t, la, lo, "ground", 12, 0, 0, 0]
        up, down = (t - self.start) / 60, (self.end - t) / 60
        ft = min(31000, fa + 1800 * up, fb + 1000 * down)
        s, whole = t - self.start, self.end - self.start
        slow = lambda x: x - 300 * (1 - math.exp(-x / 300))  # noqa: E731
        f = slow(s) / (slow(s) + slow(whole - s) or 1)
        if self.silent and self.silent[0] < f < self.silent[1] or ft - fa < self.low[0] and up < 20 or ft - fb < self.low[1] and down < 40:
            return None
        return [t, la + (lb - la) * f, lo + (lp - lo) * f, round(ft), 160 if ft < 4000 else 430, round(math.degrees(math.atan2((lp - lo) * math.cos(math.radians(la)), lb - la)) % 360, 1), 0, 1800 if up < 17 and ft < 31000 else -1000 if ft < 31000 else 0]


class Fia:
    """The source. late: so many seconds what it recorded is behind. moods: answers instead of the right one, one after the other."""

    def __init__(self, clock, flights, late=400):
        self.clock, self.flights, self.late, self.moods, self.asked = clock, flights, late, [], []

    def get(self, url, headers=None, timeout=25, limit=0):
        t = self.clock.now
        kind, name = url.split("/")[4], url.split("/v2/")[1].split("/")[1:]
        self.asked.append((t, kind, name[-1]))
        said = {"X-FIA-Limit-Per-Min": "30", "X-FIA-Quota-Month": "300000", "X-FIA-Used-Month": "5000"}
        if self.moods and self.moods[0][0] == kind:
            _, code = self.moods.pop(0)
            return code, b'{"error": "deferred"}', {**said, "Retry-After": "2"}
        if kind == "hex":
            hit = []
            for hx in name[0].split(","):
                for f in self.flights:
                    p = f.hx == hx and (f.point(t - 3) or f.point(t - 12))
                    if p:
                        hit.append({"hex": hx, "flight": f.call.ljust(8), "r": f.reg or "", "t": "A337", "category": "A5", "lat": p[1], "lon": p[2], "alt_baro": p[3], "gs": p[4], "track": p[5], "baro_rate": p[7], "seen_pos": 2, "seen": 1})
                        break
            return 200, json.dumps({"now": t, "ac": hit}).encode(), said
        hx, day = name
        d = datetime.strptime(day, "%Y-%m-%d").replace(tzinfo=timezone.utc).timestamp()
        if d < t - 7 * 86400:
            return 403, b'{"error": "flights-depth"}', said
        pts = [q for f in self.flights if f.hx == hx for x in range(int(max(d, f.start - 300)), int(min(d + 86400, t - self.late, f.end + 300)), 20) if (q := f.point(x))]
        pts = [[round(q[0] - d, 1), *q[1:8], {"flight": f.call} if i % 20 == 0 else None, ""] for i, (q, f) in enumerate(sorted(((q, next(f for f in self.flights if f.hx == hx and f.start - 301 < q[0] < f.end + 301)) for q in pts), key=lambda x: x[0][0]))]
        reg = next((f.reg for f in self.flights if f.hx == hx and f.reg), None)
        return (200, json.dumps({"icao": hx, **({"r": reg} if reg else {}), "timestamp": d, "trace": pts}).encode(), said) if pts else (404, b'{"error": "no trace"}', said)


def helper(clock, fia, folder):
    """The server's program as if it had just been started, with the clock and the source from here."""
    os.environ["P2SKY_DIR"], os.environ["P2SKY_FI_KEY"] = folder, "pretended"
    sys.dont_write_bytecode = True
    spec = importlib.util.spec_from_file_location("helper", HELPER)
    p = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(p)
    p.time, p.get, p.said = clock, fia.get, []
    p.say = lambda *a: p.said.append(" ".join(map(str, a)))
    p.wrote, write = [], p.put
    p.put = lambda path, data: (p.wrote.append(os.path.basename(path)), write(path, data))
    os.makedirs(p.LIVE, exist_ok=True)
    if not os.path.exists(p.WAYS):
        c = sqlite3.connect(p.WAYS)
        c.executescript("create table ports(code text primary key, iata text, town text, name text, land text, lat real, lon real, ft integer, used integer, several integer default 0); create table ways(call text primary key, way text);")
        c.executemany("insert into ports values(?, ?, ?, '', ?, ?, ?, ?, 100, 0)", PORTS)
        c.executemany("insert into ways values(?, ?)", ROUTES.items())
        c.commit()
        c.close()
    p.load_whales()
    return p


def go(p, until):
    """The job every ten seconds, the way every() calls it. Then both files together, the way the page puts them together."""
    clock = p.time
    while clock.now < until:
        try:
            p.whales_job()
        except (RuntimeError, OSError, ValueError) as e:
            p.said.append(f"trouble: {e}")
        clock.now += 10
    with open(os.path.join(p.LIVE, "beluga.json"), encoding="utf-8") as f, open(os.path.join(p.LIVE, "beluga-old.json"), encoding="utf-8") as g:
        j, old = json.load(f), json.load(g)["flights"]
    p.small = j["flights"]
    return {**j, "flights": j["flights"] + [q for q in old if q[1] < j["cut"]]}


def check(what, got, want=True):
    global bad
    bad += got != want
    print("ok    " if got == want else "WRONG ", what, "" if got == want else f"\n         got  {got}\n         want {want}")


def told(j, hx, slack=240):
    """The flights the page gets, against those that were flown: only what doesn't fit."""
    i = [q[0] for q in j["planes"]].index(hx)
    return [f[1:6] for f in j["flights"] if f[0] == i][::-1]


def fits(j, flights, slack=240):
    """Is every flight there with its airports, and are take-off and landing right within so many seconds?"""
    out = []
    code = {c: i or c for c, i, *_ in PORTS}
    for hx in {f.hx for f in flights}:
        own, there = sorted((f for f in flights if f.hx == hx), key=lambda f: f.start), told(j, hx)
        if len(own) != len(there):
            out.append(f"{hx}: {len(there)} instead of {len(own)}: {there}")
            continue
        for f, (up, down, a, b, call) in zip(own, there):
            if (a, b, call) != (code[f.a], code[f.b], f.call) or abs(up - f.start) > slack or abs(down - f.end) > slack:
                out.append(f"{f.call} {f.a}-{f.b}: {a}-{b}, {round(up - f.start)} s and {round(down - f.end)} s off")
    return out


def main():
    one, two, three, old = "395d66", "395d67", "395d68", "394a65"
    before = [Flight(one, "BGA131A", "EDHI", "LFBO", at(4, 8)), Flight(one, "BGA113A", "LFBO", "EDHI", at(4, 12)), Flight(two, "BGA112A", "LFBO", "LFRZ", at(5, 7), low=(0, 1500), taxi=False), Flight(two, "BGA121A", "LFRZ", "LFBO", at(5, 10), low=(1800, 0), taxi=False),
              Flight(old, "BGA118A", "LFBO", "LEGT", at(6, 9), low=(0, 2500), taxi=False)]
    later = [Flight(one, "BGA134B", "EDHI", "EGNR", at(8, 6), low=(0, 1200), taxi=False), Flight(one, "BGA141C", "EGNR", "LFBO", at(8, 11), low=(900, 0), silent=(.4, .5), taxi=False), Flight(three, "BGA113A", "LFBO", "EDHI", at(8, 23, 0)),
             Flight(two, "BGA112A", "LFBO", "LFRZ", at(9, 9, 30), taxi=False)]
    clock, folder = Clock(), tempfile.mkdtemp(prefix="whale-")
    fia = Fia(clock, before + later)
    clock.now = at(8, 0, 40)
    p = helper(clock, fia, folder)

    j = go(p, at(8, 1, 30))
    check("the days before are fetched", fits(j, before), [])
    check("one question for each plane and day", sum(k == "history" for _, k, _ in fia.asked), len(p.WHALES) * 6)
    check("known since", j["since"], "2027-01-02")
    check("nobody in the air", [q[2] for q in j["planes"]], [None] * len(p.WHALES))
    check("airports have a place", sorted(j["ports"]), ["LEGT", "SNR", "TLS", "XFW"])

    j = go(p, at(8, 6, 40))
    q = j["planes"][0][2]
    check("in the air, on the way from Hamburg to Hawarden", q and (q[0], q[8:]), ("BGA134B", ["XFW", "CEG"]))
    check("its flight is open", [f[2:6] for f in j["flights"][:1]], [[0, "XFW", "CEG", "BGA134B"]])
    check("where it is, a minute old at most", clock.now * 1000 - q[7] < 90000)
    n, m = len(fia.asked), len(p.wrote)
    j = go(p, at(8, 7, 0))
    check("asked once a minute while it flies", 18 <= sum(k == "hex" for _, k, _ in fia.asked[n:]) <= 22)
    check("the new flights are written each time, the older ones not", (p.wrote[m:].count("beluga.json") >= 18, p.wrote[m:].count("beluga-old.json")), (True, 0))
    check("the small file holds today and three days", sorted({datetime.fromtimestamp(q[1], timezone.utc).day for q in p.small}), [5, 6, 8])

    p = helper(clock, fia, folder)  # a new version of this program while it flies
    j = go(p, at(8, 7, 3))
    check("still in the air after a restart", bool(j["planes"][0][2]))
    end = later[0].end
    j = go(p, end + 420)
    check("landed, seven minutes later the page knows", (j["planes"][0][2], [f[2] > 0 for f in j["flights"][:1]], j["flights"][0][4]), (None, [True], "CEG"))
    j = go(p, at(8, 14))
    check("a silence on the way doesn't make two flights of one", fits(j, [f for f in before + later[:2] if f.hx == one]), [])
    gap = [f for f in j["flights"] if f[5] == "BGA141C"][0][6]
    check("and is marked in its way", sum(s < 0 for s in gap[2::4]), 0 if (later[1].end - later[1].start) * .1 < 900 else 1)

    p = helper(clock, fia, folder)
    j = go(p, at(8, 23, 58))
    check("late in the evening one is on its way", [bool(q[2]) for q in j["planes"][:3]], [False, False, True])
    j = go(p, at(9, 2))
    check("a flight over midnight stays one flight", fits(j, [f for f in later if f.hx == three]), [])

    fia.moods = [("hex", 503), ("history", 503), ("history", 500), ("hex", 503)]
    j = go(p, at(9, 9, 50))
    p = helper(clock, fia, folder)  # and one more, that only comes back after the landing
    clock.now = at(9, 11)
    j = go(p, at(9, 11, 20))
    check("it landed while nobody looked", fits(j, [f for f in before + later if f.hx == two]), [])
    j = go(p, at(10, 0, 0))
    day = [k for t, k, _ in fia.asked if at(9, 0) <= t < at(10, 0)]
    check("a day costs few questions", (day.count("hex") < 420, day.count("history") < 60), (True, True))
    j = go(p, at(11, 0, 0))
    check("everything after all", fits(j, before + later), [])
    check("nothing was asked that is too old", not [x for x in p.said if "403" in x])

    clock.now = at(12, 6)
    fia.flights.append(Flight("395d6e", "BGA131A", "EDHI", "LFBO", at(12, 6, 30), reg="F-ABCD"))
    j = go(p, at(12, 7))
    check("nor is it shown", j["planes"][5][2], None)
    j = go(p, at(13, 6))
    check("a plane with another registration isn't taken for a Beluga", (told(j, "395d6e"), any("F-ABCD" in x for x in p.said)), ([], True))
    size = os.path.getsize(os.path.join(p.LIVE, "beluga.json")) + os.path.getsize(os.path.join(p.LIVE, "beluga-old.json"))
    check(f"{len(j['flights'])} flights are {size} characters for the page", size < 700 * len(j["flights"]) + 3000)
    check("five days later none of them is in the small file", p.small, [])
    clock.now = at(13, 6) + 45 * 86400
    j = go(p, clock.now + 3600)
    check("after forty days they are forgotten", j["flights"], [])
    print(bad, "wrong")
    return bad


if __name__ == "__main__":
    sys.exit(1 if main() else 0)
