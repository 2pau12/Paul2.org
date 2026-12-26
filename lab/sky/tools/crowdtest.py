#!/usr/bin/env python3
"""What do people see when a crowd comes, for instance because a rocket lifts off or a large website links to us? Run this before a change
of how planes are asked for (Source, refresh, wide and gathered in server/p2sky.py) goes online:

    python3 lab/sky/tools/crowdtest.py [name of a case]

A pretended crowd looks at towns all over the Earth, every page asks as the real one does, and a pretended source allows as many questions
a minute as FlyItalyADSB. At every place stands a plane that is always there. So it can be counted how long somebody sees nothing, and
how old the positions are. Half an hour goes by in seconds, each case in its own process. In the last two cases people come and go: there it
counts how soon somebody new sees planes (nine of ten within five seconds, says the thread that decides). It touches nothing online."""
import concurrent.futures
import heapq
import importlib.util
import json
import math
import os
import random
import re
import socket
import sys
import tempfile
import threading
import time
from collections import deque

HERE = os.path.dirname(os.path.abspath(__file__))
HELPER = os.environ.get("HELPER") or os.path.join(HERE, "..", "server", "p2sky.py")
# Where people come from when a website read all over the world links to us, in percent. Inside a country the large towns more often.
FROM = {"US": 44, "CA": 5, "GB": 8, "DE": 7, "NL": 3, "FR": 4, "BE": 1, "IT": 2, "ES": 2, "PL": 2, "SE": 2, "RO": 1, "CH": 1, "AT": 1, "PT": 1, "CZ": 1, "IN": 4, "AU": 3, "BR": 2, "JP": 1, "SG": 1, "ZA": 1, "MX": 1, "TR": 1, "NZ": 1}
CASES = {  # how many pages are open, and where. each: every page looks at another area. far: so many of them see the map from afar as well. boards: screens that stay on, and small maps on other websites. every: how often it is looked at what they show
    "20 people": (20, {}), "50 people": (50, {}), "100 people": (100, {"far": 20, "boards": 10}), "300 people": (300, {"far": 60, "boards": 20}), "1,000 people": (1000, {"far": 100, "minutes": 20}),
    "300 areas at once": (300, {"each": True}), "300 areas, many planes tapped": (300, {"each": True, "taps": 40, "far": 30}),
    "40 people for four days early in a month": (40, {"minutes": 5760, "every": 60, "begin": 1_798_934_400}),
    "5 people, the source is away for 5 minutes": (5, {"away": (900, 1200)}), "300 people, the source is away for 4 minutes": (300, {"away": (900, 1140)}),
    "60 new people a minute for an hour": (0, {"come": 60, "minutes": 60}), "10 new people a minute for an hour": (0, {"come": 10, "minutes": 60}),
}
EUROPE_AND_AMERICA = "US CA GB DE NL FR BE IT ES PL SE RO CH AT PT CZ".split()
STAY = 120              # seconds somebody new stays on the page, in the middle
KNOCK = "300 people at the same moment"
MINUTES, EVERY = 30, 5  # so long, and every so many seconds it is written down what each page shows


class Clock:
    """Takes the place of the module time in the helper."""
    now = 1_798_300_000.0

    def time(self):
        return self.now

    def sleep(self, s):
        self.now += s


def km(a, b, c, d):
    x = math.sin(math.radians(a)) * math.sin(math.radians(c)) + math.cos(math.radians(a)) * math.cos(math.radians(c)) * math.cos(math.radians(b - d))
    return 6371 * math.acos(max(-1, min(1, x)))


class Sky:
    """The source: 30 questions a minute, and a plane over every place somebody looks at, with four more 150 km around it. away: from when to when it only answers that it has no time."""

    def __init__(self, clock, spots, away=(0, 0)):
        self.clock, self.last, self.asked, self.refused, self.away = clock, deque(), 0, 0, [clock.now + x for x in away]
        self.planes = []
        for i, (la, lo) in enumerate(spots):
            for j, (n, e) in enumerate(((0, 0), (150, 0), (0, 150), (-150, 0), (0, -150))):
                self.planes.append((f"{i * 5 + j + 0x100000:06x}", max(-89, min(89, la + n / 111.2)), (lo + e / 111.2 / max(.1, math.cos(math.radians(la))) + 540) % 360 - 180))

    def get(self, url, headers=None, timeout=25, limit=0):
        t = self.clock.now
        self.last = deque(x for x in self.last if x > t - 61)
        come = t + random.uniform(.1, 1.2)  # not every question travels equally fast
        if "flyitaly" not in url or sum(come - 60 < x <= come for x in self.last) >= 30:
            self.refused += "flyitaly" in url
            return 429, b"{}", {}
        if random.random() < .03 or self.away[0] < t < self.away[1]:
            return 503, b"{}", {"Retry-After": "2"}
        self.last.append(come)
        self.asked += 1
        if m := re.search(r"/box/([-\d.]+)/([-\d.]+)/([-\d.]+)/([-\d.]+)", url):
            s, n, w, e = map(float, m.groups())
            here = [p for p in self.planes if s <= p[1] <= n and w <= p[2] <= e]
        else:
            la, lo, r = map(float, re.search(r"/lat/([-\d.]+)/lon/([-\d.]+)/dist/([\d.]+)", url).groups())
            here = [p for p in self.planes if abs(p[1] - la) < r / 111 and km(la, lo, p[1], p[2]) <= r]
        return 200, json.dumps({"now": t * 1000, "ac": [{"hex": h, "flight": "TST1", "r": "", "t": "A320", "category": "A3", "lat": a, "lon": b, "alt_baro": 36000, "gs": 450, "track": 90, "seen_pos": 0} for h, a, b in here]}).encode(), {}


class Now:
    """In place of the helpers' threads: what is asked for is there at once."""

    def submit(self, what, *a):
        if what.__name__ != "ahead":
            what(*a)


def towns():
    out = {}
    with open(os.path.join(HERE, "..", "data", "cities.txt"), encoding="utf-8") as f:
        for line in f:
            x = line.rstrip("\n").split("|")
            if len(x) > 3 and x[1].isupper():
                out.setdefault(x[1], []).append((float(x[2]), float(x[3])))
    return out


def crowd(p, n, each=False):
    """Where the pages look. each: every one of them at an area of its own."""
    t, out, had = towns(), [], set()
    while len(out) < n:
        if each and len(out) > 200:  # the usual countries have no areas left
            la, lo = random.choice(random.choice(list(t.values())))
        else:
            c = random.choices(list(FROM), FROM.values())[0]
            k = min(len(t[c]) - 1, int(random.paretovariate(.6)) - 1)
            la, lo = t[c][k]
        r = p.region_of(la, lo)
        if each and (r.lat, r.lon) in had:
            if random.random() < .02:
                la, lo = random.choice(t[random.choices(list(FROM), FROM.values())[0]])
                r = p.region_of(la, lo)
            if (r.lat, r.lon) in had:
                continue
        had.add((r.lat, r.lon))
        out.append((la, lo))
    p.regions.clear()
    return out, len(had)


class Page:
    """One open page: it asks as app.js does and shows a plane as long as app.js would."""

    def __init__(self, i, spot, taps):
        self.i, self.spot, self.taps, self.missed, self.t, self.ok, self.list, self.head, self.held = i, spot, taps, 0, 0, False, {}, {}, 0
        self.mine = [f"{i * 5 + j + 0x100000:06x}" for j in range(5)]

    def again(self, p, j, now):
        """There were no planes in the answer: when does the page ask again? In a crowd the answer waits inside the helper for some seconds. Here the page asks again and again instead."""
        if not j.get("slow"):
            self.missed += 1
            return min(30, 6 * 2 ** (self.missed - 1))
        self.held = self.held or now
        if now - self.held < getattr(p, "HOLD", 0):
            return .4
        self.held = 0
        return j["wait"] / 1000

    def ask(self, p, now):
        la, lo = (round(x * 2) / 2 for x in self.spot)
        j = json.loads(p.planes(la, lo, f"10.0.{self.i // 250}.{self.i % 250}"))
        if not j["ok"]:
            if now - self.t > 60:
                self.list = {}
            return self.again(p, j, now)
        self.t, self.missed, self.held, self.head = now, 0, 0, j
        self.list = {q[0]: q[11] / 1000 for q in j["planes"] if q[0] in self.mine}
        return max(1, j["wait"] / 1000)

    def shows(self, now):
        """How old the positions of the plane over this place and of those around it are. None: it isn't shown."""
        most = 600 if self.head.get("slow") else 60  # a plane on its way high up. Those that climb or sink are gone sooner, see life in ground.js
        out = [now - self.list[h] if h in self.list and now - self.list[h] <= most and now - self.t < (max(60, self.head.get("wait", 0) / 1000 + 20)) else None for h in self.mine]
        return out


class Far(Page):
    """Somebody who sees a whole continent. The pieces of the map are asked for as wide.js does."""

    def __init__(self, p, i, spot, sky):
        super().__init__(i, spot, 0)
        self.cells, self.have = {}, {}
        la, lo = spot
        for i in range(p.ROWS):
            for j in range(p.columns(i)):
                a, b = (i + .5) * 180 / p.ROWS - 90, (j + .5) * 360 / p.columns(i) - 180
                if km(la, lo, a, b) < 1600:
                    self.cells[i, j] = km(la, lo, a, b)
        self.cells = dict(sorted(self.cells.items(), key=lambda q: q[1])[:60])
        self.all = {h for h, a, b in sky.planes if self.piece(p, a, b) in self.cells}

    @staticmethod
    def piece(p, lat, lon):
        i = min(p.ROWS - 1, int((lat + 90) * p.ROWS / 180))
        return i, int((lon + 180) % 360 / 360 * p.columns(i)) % p.columns(i)

    def ask(self, p, now):
        j = json.loads(p.wide([(*k, self.have.get(k, (0,))[0]) for k in self.cells], f"10.0.{self.i // 250}.{self.i % 250}"))
        for a, b, v, c in j["cells"]:
            self.have[a, b] = v, {q[0]: q[11] / 1000 for q in c["planes"]}
        return max(.1, j["wait"] / 1000)

    def shows(self, now):
        """How many of the planes in the view stand there."""
        return len({h for _, c in self.have.values() for h, t in c.items() if now - t < 600} & self.all) / max(1, len(self.all))


class Screen(Page):
    """A board, or a small map on somebody's website: a plane is moved on for up to five minutes."""

    def ask(self, p, now):
        j = json.loads(p.planes(*(round(x * 2) / 2 for x in self.spot), "", True) if self.i % 2 else p.over(*self.spot, f"10.1.{self.i // 250}.{self.i % 250}"))
        if j["ok"]:
            self.list = {q[0]: q[11] / 1000 for q in j["planes"] if q[0] in self.mine[:1]}
        return max(30, j["wait"] / 1000)

    def shows(self, now):
        return any(now - t < 300 for t in self.list.values())


class New(Page):
    """Somebody new. The page begins at the large city of the time zone, and more than half of them press "Use my exact spot" a little later: then it asks for the planes there. saw: how long each of the two took until there were planes, and how old these were."""

    def __init__(self, i, t, first, own):
        super().__init__(i, first, 0)
        self.own, self.end, self.stage, self.since, self.saw = own, t + max(8, random.expovariate(1 / STAY)), 0, t, [None, None]

    def ask(self, p, now, at, sky):
        k, before = at[rough(self.spot)], sky.asked
        j = json.loads(p.planes(*rough(self.spot), f"10.{self.i >> 16}.{self.i >> 8 & 255}.{self.i & 255}"))
        if not j["ok"]:
            return self.again(p, j, now)
        self.held = self.missed = 0
        ages = [now - q[11] / 1000 for q in j["planes"] if q[0] in {f"{k * 5 + n + 0x100000:06x}" for n in range(5)}]
        if ages and not self.saw[self.stage]:
            self.saw[self.stage] = now + (random.uniform(.5, 1.5) if sky.asked > before else .2) - self.since, min(ages)
        return max(1, j["wait"] / 1000)


def rough(spot):
    return tuple(round(x * 2) / 2 for x in spot)


def somebody(t, everywhere, zones):
    """Three of four come from the large towns of North America and Europe, the others from anywhere on Earth. Back come the city of the time zone and the own town."""
    if random.random() < .75:
        c = random.choices(EUROPE_AND_AMERICA, [FROM[c] for c in EUROPE_AND_AMERICA])[0]
        la, lo = t[c][min(len(t[c]) - 1, int(random.paretovariate(.6)) - 1)]
    else:
        c, (la, lo) = random.choice(everywhere)
    west = {"US": ((-87, "New_York"), (-101, "Chicago"), (-114, "Denver"), (-130, "Los_Angeles"), (-180, "Anchorage")), "CA": ((-90, "Toronto"), (-102, "Winnipeg"), (-114, "Edmonton"), (-180, "Vancouver"))}.get(c)
    zone = zones["America/" + next(z for w, z in west if lo > w)] if west else min(zones.values(), key=lambda q: (q[0] - la) ** 2 + ((q[1] - lo) * math.cos(math.radians(la))) ** 2)
    return tuple(zone), (la, lo)


def arrivals(p, clock, o):
    """People come and go for an hour, as on the day a large website writes about us. How soon do they see planes?"""
    with open(os.path.join(HERE, "..", "data", "zones.json"), encoding="utf-8") as f:
        zones = json.load(f)
    t, t0, end, come = towns(), clock.now, clock.now + o["minutes"] * 60, []
    everywhere, now = [(c, q) for c, l in t.items() for q in l], t0
    while now < end:
        now += random.expovariate(o["come"] / 60)
        come.append((now, somebody(t, everywhere, zones)))
    spots = sorted({rough(q) for _, w in come for q in w})
    sky, at = Sky(clock, spots), {q: i for i, q in enumerate(spots)}
    p.get, s = sky.get, p.SOURCES[0]
    s.month, s.heard = [p.month_of(t0)[0], 300_000, 45_000], t0
    todo, people, far, n = [(when, i, "come", w) for i, (when, w) in enumerate(come)], [], [Far(p, i, random.choice(spots), sky) for i in range(10)], len(come)
    todo += [(t0 + 6 * i, n + i, "far", q) for i, q in enumerate(far)]
    heapq.heapify(todo)
    n += len(far)

    def later(s, what, who):
        nonlocal n
        n += 1
        heapq.heappush(todo, (clock.now + s, n, what, who))
    while todo and todo[0][0] < end:
        when, _, what, w = heapq.heappop(todo)
        clock.now = max(clock.now, when)
        if what == "come":
            q = New(len(people), clock.now, *w)
            people.append(q)
            later(.7, "ask", (q, 0))
            if random.random() < .6:
                later(random.uniform(4, 20), "exact", q)
            if random.random() < .5:
                later(random.uniform(5, 60), "tap", q)
        elif what == "exact" and clock.now < w.end and rough(w.own) != rough(w.spot):
            w.stage, w.since, w.missed, w.held, w.spot = 1, clock.now, 0, 0, w.own
            later(.1, "ask", (w, 1))
        elif what == "tap" and clock.now < w.end:  # its way is asked for, one or two questions
            for _ in range(random.choice((1, 2))):
                if s.may(p.ONE):
                    sky.get("https://api.flyitalyadsb.com/one/lat/0/lon/0/dist/1")
        elif what == "far":
            later(w.ask(p, clock.now), "far", w)
        elif what == "ask" and clock.now < w[0].end and w[1] == w[0].stage:
            later(w[0].ask(p, clock.now, at, sky), "ask", w)
    out = {}
    for k, say in enumerate(("opens the page", "uses the exact spot")):
        got = [q.saw[k] for q in people if q.since < end - 60 and q.stage >= k]
        ages = sorted(a for _, a in filter(None, got))
        out[say] = len(got), *(sum(bool(g) and g[0] <= s for g in got) / len(got) for s in (5, 15)), ages[len(ages) // 2], ages[int(len(ages) * .9)]
    return {"new": out, "asked a minute": sky.asked / o["minutes"], "refused": sky.refused}


def load():
    sys.dont_write_bytecode = True
    spec = importlib.util.spec_from_file_location("helper", HELPER)
    p = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(p)
    return p


def case(name):
    random.seed(name)
    folder = tempfile.mkdtemp(prefix="crowd-")
    os.environ["P2SKY_DIR"], os.environ["P2SKY_FI_KEY"] = folder, "pretended"
    p = load()
    clock, (n, o) = Clock(), CASES[name]
    clock.now, every = o.get("begin", clock.now), o.get("every", EVERY)
    p.time, p.say, p.helpers, p.wait_for = clock, lambda *_: None, Now(), lambda *_: None  # nobody can wait inside the helper here, see Page.again
    if "come" in o:
        return name, 0, arrivals(p, clock, o)
    spots, areas = crowd(p, n, o.get("each"))
    sky, minutes = Sky(clock, spots, o.get("away", (0, 0))), o.get("minutes", MINUTES)
    p.get = sky.get
    s = p.SOURCES[0]
    s.month, s.heard = [p.month_of(clock.now)[0], 300_000, 20_000 if "begin" in o else 45_000], clock.now  # a month with quiet days so far
    pages = [Page(i, q, o.get("taps", 2)) for i, q in enumerate(spots)]
    pages += [Far(p, i, random.choice(spots), sky) for i in range(o.get("far", 0))]
    some = random.sample(range(n), o.get("boards", 0))
    for i in some:
        pages.append(Screen(i, spots[i], 0))
    t0 = clock.now
    todo = [(t0 + random.uniform(0, 240), i, 0, "ask") for i in range(len(pages))] + [(t0 + random.uniform(0, 3600 / (pages[0].taps * n)), -1, 0, "tap")]
    heapq.heapify(todo)
    watch, ages, gone, around, begun, first, asks, k = t0 + 420, [], 0, 0, {}, [], 0, 0
    far, screens = [], []
    while todo and todo[0][0] < t0 + minutes * 60:
        t, i, _, what = heapq.heappop(todo)
        while watch < t:  # what every page shows at this moment
            for q in pages[n:]:
                (far if isinstance(q, Far) else screens).append(q.shows(watch))
            for q in pages[:n]:
                a = q.shows(watch)
                gone += a[0] is None
                around += sum(x is None for x in a[1:])
                k += 1
                if a[0] is not None:
                    ages.append(a[0])
            watch += every
        clock.now = max(clock.now, t)
        t = clock.now
        if what == "tap":  # somebody taps a plane: its way is asked for, one or two questions
            for _ in range(random.choice((1, 2))):
                if s.may(p.ONE):
                    sky.get("https://api.flyitalyadsb.com/one/lat/0/lon/0/dist/1")
            heapq.heappush(todo, (t + random.expovariate(pages[0].taps * n / 3600), -1, 0, "tap"))
        else:
            begun.setdefault(i, t)
            asks += 1
            wait = max(every if every > 30 else 0, pages[i].ask(p, t))
            if i < n and pages[i].list and i not in first:
                first.append(i)
                begun[i] = t - begun[i]
            heapq.heappush(todo, (t + wait, i, asks, "ask"))
    ages.sort()
    late = sorted(begun[i] for i in first)
    at = lambda l, f: l[min(len(l) - 1, int(len(l) * f))] if l else float("nan")  # noqa: E731
    per = asks / minutes / 60
    return name, areas, {"nothing over them": gone / k, "nothing around": around / k / 4, "age": [at(ages, .5), at(ages, .9), at(ages, .99)], "first planes after": [at(late, .5), at(late, .95)], "never": n - len(first), "asked a minute": sky.asked / minutes, "refused": sky.refused, "requests a second": per, "far": sum(far) / len(far) if far else None, "screens": sum(screens) / len(screens) if screens else None}


def knock(n):
    """So many people ask at the same moment, for instance when a rocket lifts off. How long do half of them, nine of ten and the last one wait?"""
    os.environ["P2SKY_DIR"], os.environ["P2SKY_FI_KEY"] = tempfile.mkdtemp(prefix="crowd-"), "pretended"
    p = load()
    s = p.Server(("127.0.0.1", 0), p.Handler)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    go, took = threading.Event(), []

    def one():
        go.wait()
        t = time.time()
        try:
            with socket.create_connection(s.server_address, 20) as c:
                c.settimeout(20)
                c.sendall(b"GET /now/status HTTP/1.1\r\nHost: here\r\nConnection: close\r\n\r\n")
                took.append(time.time() - t if c.recv(99).startswith(b"HTTP/1.1 200") else 99)
        except OSError:
            took.append(99)
    all_ = [threading.Thread(target=one) for _ in range(n)]
    for q in all_:
        q.start()
    time.sleep(.5)
    go.set()
    for q in all_:
        q.join()
    s.shutdown()
    took.sort()
    return took[n // 2], took[int(n * .9)], took[-1]


def main():
    names = sys.argv[1:] or [*CASES, KNOCK]
    bad = 0
    if KNOCK in names:
        names.remove(KNOCK)
        a, b, c = knock(300)
        bad += b > 1.5
        print(f"{'ok   ' if b <= 1.5 else 'WRONG'} {KNOCK}: half of them have their answer after {a:.2f} s, nine of ten after {b:.2f} s, the last one after {c:.2f} s")
    with concurrent.futures.ProcessPoolExecutor(3) as pool:
        for name, areas, r in pool.map(case, names):
            if "new" in r:
                fine = not r["refused"] and all(q[1] >= .9 for q in r["new"].values())
                bad += not fine
                print(f"{'ok   ' if fine else 'WRONG'} {name}: {r['asked a minute']:.1f} questions a minute, {r['refused']} refused. Who sees planes within 5 seconds, and within 15?")
                for say, (n, a, b, old, older) in r["new"].items():
                    print(f"       {say}: {a:.1%} and {b:.1%} of {n}. The positions are {old:.0f} s old then, nine of ten below {older:.0f} s")
                continue
            few = .05 if "areas" in name else .01  # 300 different areas are more than 28 questions a minute can show all the time
            fine = r["nothing over them"] < few and r["nothing around"] < few and r["age"][2] < 600 and not r["never"] and not r["refused"] and (r["far"] is None or r["far"] > .9) and (r["screens"] is None or r["screens"] > .9)
            bad += not fine
            print(f"{'ok   ' if fine else 'WRONG'} {name} ({areas} areas): no plane where one is {r['nothing over them']:.1%} of the time, around them {r['nothing around']:.1%}. Positions {r['age'][0]:.0f} s old, nine of ten below {r['age'][1]:.0f} s, nearly all below {r['age'][2]:.0f} s.")
            if r["far"] is not None or r["screens"] is not None:
                print("       " + ", ".join(f"{say} {r[k]:.0%} of the {what}" for k, say, what in (("far", "from afar one sees", "planes"), ("screens", "screens and small maps show their plane", "time")) if r[k] is not None))
            print(f"       first planes after {r['first planes after'][0]:.0f} s, for the slowest {r['first planes after'][1]:.0f} s, {r['never']} never. {r['asked a minute']:.1f} questions a minute, {r['refused']} refused. Our server: {r['requests a second']:.1f} answers a second")
    print("everything right" if not bad else f"{bad} wrong")
    sys.exit(bool(bad))


if __name__ == "__main__":
    main()
