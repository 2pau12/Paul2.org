#!/usr/bin/env python3
"""Do the planes last until the end of the month, and does a day with many visitors get them too? Run this before
every change of the class Source in server/p2sky.py goes online:

    python3 lab/sky/tools/monthtest.py

A pretended FlyItalyADSB counts every question with a clock of its own, refuses what is too much and writes that down.
Weeks go by in seconds, each case in its own process. It touches nothing online."""
import concurrent.futures
import importlib.util
import json
import os
import random
import sys
import tempfile
from collections import deque
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
HELPER = os.path.join(HERE, "..", "server", "p2sky.py")
DAY = 86400
at = lambda *d: datetime(*d, tzinfo=timezone.utc).timestamp()  # noqa: E731


class Clock:
    """Takes the place of the module time in the helper."""
    now = 0.0

    def time(self):
        return self.now

    def sleep(self, s):
        self.now += s


class Fia:
    """The source, as its rules say: so many questions a minute and a month (by the clock of Greenwich), refused ones don't count, every answer says what is used."""

    def __init__(self, clock, used, minute=30, most=300_000, off=0.0):
        self.clock, self.used, self.minute, self.most, self.off = clock, used, minute, most, off  # off: how many seconds its clock is ahead of ours
        self.last, self.month, self.silent, self.wrong = deque(), None, False, []  # silent: it says nothing about the month any more
        self.months, self.days, self.gap, self.before = {}, {}, 0, None

    def get(self, url, headers=None, timeout=25, limit=0):
        self.clock.now += random.uniform(.05, .3)  # the way there
        t = self.clock.now + self.off
        d = datetime.fromtimestamp(t, timezone.utc)
        if self.month not in (None, d.month):
            self.used = 0
        self.month = d.month
        while self.last and self.last[0] <= t - 60:
            self.last.popleft()
        s = 429 if len(self.last) >= self.minute or self.used >= self.most else 503 if random.random() < .03 else 200
        if s == 429:
            self.wrong.append(f"{d:%b %d %H:%M:%S} refused: {len(self.last)} in a minute, {self.used} in the month")
        else:
            self.last.append(t)
            self.used += 1
            self.months[d.month] = self.used
            self.days[f"{d:%m-%d}"] = self.days.get(f"{d:%m-%d}", 0) + 1
            self.gap, self.before = max(self.gap, t - (self.before or t)), t
        self.clock.now += random.uniform(.05, .5)  # and back
        said = {} if self.silent else {"X-FIA-Plan": "free", "X-FIA-Limit-Per-Min": str(self.minute), "X-FIA-Quota-Month": str(self.most), "X-FIA-Used-Month": str(self.used)}
        return s, b'{"ac": [], "now": 0}' if s == 200 else b'{"error": "deferred"}', said


def case(name):
    """One story. Returns what it is about, whether it went well, and the numbers."""
    random.seed(name)
    folder = tempfile.mkdtemp(prefix="month-")
    os.environ["P2SKY_DIR"], os.environ["P2SKY_FI_KEY"] = folder, "pretended"
    sys.dont_write_bytecode = True
    spec = importlib.util.spec_from_file_location("helper", HELPER)
    p = importlib.util.module_from_spec(spec)
    clock = Clock()
    clock.now = at(2026, 12, 25)
    spec.loader.exec_module(p)
    p.time, p.say = clock, lambda *_: None
    kinds = p.AREA, p.WIDE, p.TV, p.ONE
    made = p.SOURCES[0]

    def again():
        """It fell over and starts again: it only knows what is written down. What it asked in the last minute may be missing there, and a few questions too many in that minute do no harm."""
        fia.last.clear()
        s = p.SOURCES[0] = p.Source(made.name, made.gap, 28, made.usual[0], made.url, made.headers, box=made.box, wide=made.usual[1], keep=made.keep, boards=made.usual[2], ones=made.usual[3], names=made.names, together=made.together)
        return s

    def go(until, a_day, restarts=False, mix=(5, 3, 2, 1)):
        """Until then so many wishes a day come in, at random moments. mix: how many of them are for areas, pieces of the map, boards and single flights. Returns how many of them were granted, by kind."""
        s, got, asked, stop, kept = p.SOURCES[0], [0] * 5, [0] * 5, clock.now + random.uniform(.3, 1.2) * DAY, False
        while clock.now < until:
            clock.now += random.expovariate(a_day / DAY)
            if restarts and clock.now > stop - 60 and not kept:  # it writes once a minute, so at worst the last minute is lost
                kept = p.keep_asked() is None
            if restarts and clock.now > stop:
                s, stop, kept = again(), clock.now + random.uniform(.3, 1.2) * DAY, False
            k = random.choices(kinds, mix)[0]
            asked[k] += 1
            if s.may(k):
                got[k] += 1
                try:
                    s.fetch("https://source/", k)
                except RuntimeError:
                    pass
        return [g / max(1, a) for g, a in zip(got, asked)], got

    fia = Fia(clock, 45_000, off=random.uniform(-2, 2))
    p.get = fia.get
    s, notes = p.SOURCES[0], []
    if name == "quiet days":
        share, _ = go(at(2027, 1, 3), 2400)
        fine = min(share[k] for k in kinds) > .99 and s.easy == 9800 and s.day > 40000 and s.pace() == s.gap
        notes = [f"{share[p.AREA]:.0%} of the wishes granted", f"a day may hold {s.day}, {s.easy} of them at full speed"]
    elif name == "many people around New Year":
        go(at(2026, 12, 30, 18), 2400)
        rush, _ = go(at(2027, 1, 2, 18), 34_000, restarts=True)
        gap = fia.gap
        after, _ = go(at(2027, 1, 31, 23), 2400, restarts=True)
        fine = min(rush[p.AREA], rush[p.WIDE]) > .5 and gap < 700 and after[p.AREA] > .97
        notes = [f"in the rush {rush[p.AREA]:.0%} of the areas and {rush[p.WIDE]:.0%} of the map", f"never longer than {gap:.0f} s without planes, also at midnight", f"afterwards {after[p.AREA]:.0%}"]
    elif name == "a film brings many flight numbers":
        go(at(2026, 12, 28, 18), 2400)
        rush, _ = go(at(2026, 12, 31, 18), 30_000, restarts=True, mix=(4, 2, 1, 8))
        after, _ = go(at(2027, 1, 31, 23), 3000, restarts=True)
        fine = rush[p.AREA] > .9 and rush[p.ONE] > .5 and min(after[p.AREA], after[p.ONE]) > .97
        notes = [f"in the rush {rush[p.AREA]:.0%} of the areas and {rush[p.ONE]:.0%} of the single flights", f"afterwards {after[p.AREA]:.0%} and {after[p.ONE]:.0%}"]
    elif name == "far too many for a whole month":
        go(at(2027, 1, 1), 2400)
        fia.gap = 0
        go(at(2027, 2, 1), 60_000, restarts=True)
        days = [n for d, n in fia.days.items() if d.startswith("01")]
        fine = min(days) > 4300 and fia.months[1] > 270_000
        notes = [f"the best day {max(days)}, the worst {min(days)}"]
    elif name == "forty boards all day":
        go(at(2027, 1, 1), 2400)
        low = [1.0]
        for d in range(1, 32):
            until = at(2027, 1, d) + DAY
            got = asked = 0
            while clock.now < until:
                clock.now += random.expovariate((2000 + 14_400) / DAY)
                if random.random() < 2000 / 16_400:
                    asked, k = asked + 1, p.AREA
                else:
                    k = p.TV
                if s.may(k):
                    got += k == p.AREA
                    try:
                        s.fetch("https://source/", k)
                    except RuntimeError:
                        pass
            low.append(got / asked)
        fine = min(low) > .95
        notes = [f"the people at the map got at least {min(low):.0%} on every day", f"boards now {s.boards} a day"]
    elif name == "small maps on 300 websites":
        go(at(2027, 1, 1), 2400)
        towns, low, seen, most = [(round(random.uniform(37, 58), 2), round(random.uniform(-9, 27), 2)) for _ in range(220)] + [(round(random.uniform(-40, 60), 2), round(random.uniform(-180, 180), 2)) for _ in range(80)], [1.0], [], 0  # most in Europe
        for d in range(1, 32):
            until = at(2027, 1, d) + DAY
            got = asked = live = looks = 0
            while clock.now < until:
                clock.now += random.expovariate((2000 + 30_000) / DAY)
                if random.random() < 2000 / 32_000:
                    asked += 1
                    if s.may(p.AREA):
                        got += 1
                        try:
                            s.fetch("https://source/", p.AREA)
                        except RuntimeError:
                            pass
                else:
                    looks += 1
                    live += json.loads(p.over(*random.choice(towns), f"10.0.{random.randrange(20)}.{random.randrange(250)}"))["ok"]
                    most = max(most, len(p.framed_asked) / (p.FRAMED_SHARE * s.boards))
            low.append(got / asked)
            seen.append(live / looks)
        fine = min(low) > .95 and most < 1.1 and max(fia.months.values()) < 270_000
        notes = [f"the people at the map got at least {min(low):.0%} on every day", f"the small maps showed planes {min(seen):.0%} to {max(seen):.0%} of the time", f"at most {most:.0%} of their share"]
    elif name == "it says nothing about the month any more":
        go(at(2027, 1, 5), 2400)
        fia.silent = True
        go(at(2027, 2, 3), 60_000, restarts=True)
        fine = fia.months[1] > 200_000
    elif name == "it never said anything":
        fia.silent = True
        go(at(2026, 12, 29), 60_000)
        fine = s.month is None and max(fia.days.values()) <= 9800 + 9800 * .2
        notes = [f"{max(fia.days.values())} on the busiest day"]
    elif name == "nonsense in the file and in the answers":
        go(at(2026, 12, 26), 2400)
        p.keep_asked()
        with open(p.ASKED) as f:
            o = json.load(f)
        o["month"][s.name][2] = 10 ** 9  # as if everything were used
        with open(p.ASKED, "w") as f:
            json.dump(o, f)
        s = again()
        t, first = clock.now, None
        while clock.now < t + 3600 and first is None:
            clock.now += 5
            if s.may(p.AREA):
                s.fetch("https://source/", p.AREA)
                first = clock.now - t if s.may(p.AREA) else None
        for h in ({"X-FIA-Limit-Per-Min": "none", "X-FIA-Quota-Month": "none", "X-FIA-Used-Month": "0"}, {"X-FIA-Limit-Per-Min": "0", "X-FIA-Quota-Month": "0", "X-FIA-Used-Month": "0"}, {}):
            was = list(s.month), s.minute
            s.told(h, clock.now)
            fine = (list(s.month), s.minute) == was
        fine = fine and first is not None and first < 700
        notes = [f"planes again after {first or 9999:.0f} s"]
    elif name == "a bigger plan is bought":
        go(at(2027, 1, 5), 2400)
        fia.minute, fia.most = 60, 1_000_000
        share, _ = go(at(2027, 1, 12), 60_000, restarts=True)
        fine = p.SOURCES[0].minute == 58 and share[p.AREA] > .9 and p.SOURCES[0].day > 60_000
        notes = [f"{share[p.AREA]:.0%} of 60,000 wishes a day granted"]
    over = {m: n for m, n in fia.months.items() if n > fia.most * .985}
    notes.append("in the months " + ", ".join(f"{m}: {n}" for m, n in fia.months.items()))
    if fia.wrong:
        notes.append(f"{len(fia.wrong)} refused, first {fia.wrong[0]}")
    return name, bool(fine and not over and not fia.wrong), notes


CASES = ["quiet days", "many people around New Year", "a film brings many flight numbers", "far too many for a whole month", "forty boards all day", "small maps on 300 websites", "it says nothing about the month any more", "it never said anything", "nonsense in the file and in the answers", "a bigger plan is bought"]

if __name__ == "__main__":
    bad = 0
    with concurrent.futures.ProcessPoolExecutor(max_tasks_per_child=1) as pool:
        for f in [pool.submit(case, c) for c in sys.argv[1:] or CASES]:
            name, ok, notes = f.result()
            bad += not ok
            print("OK: " if ok else "NOT:", name, "|", " | ".join(notes), flush=True)
    print(bad, "wrong")
    sys.exit(1 if bad else 0)
