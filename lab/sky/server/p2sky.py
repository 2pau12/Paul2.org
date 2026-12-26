#!/usr/bin/env python3
"""Helper of the page that shows what is flying over you.

Listens on 127.0.0.1 only. Caddy passes /now/* on to it and serves the files it writes.

  /now/planes?lat=&lon=     planes with a live signal around a place (board=1: for a board, which stays on all day, see Source.calm)
  /now/flight?hex=          one plane: from where to where, when it took off, the way it came
  /now/flights?hex=,,       planes somebody follows, wherever they are
  /now/find?q=              a plane in the air by its flight number (RO391) or registration
  /now/soon?lat=&lon=       somebody opened the page: planes near this rough place are looked for already
  /now/clouds?lat=&lon=     clouds and fog of the next days for a rough place, from MET Norway
  /now/map/<town>/<lat>/<lon>  the small map for other people's websites, or /now/map/AMS (?lang=&look=). Its planes: /now/over/<lat>/<lon>, its ground: /now/ground/<n>/<lat>/<lon>
  /now/status               what works at the moment
  /now/oops                 the page tells what went wrong on a visitor's screen, or how long it took to open
  /now/remind.ics?t=&e=&a=&b=  a reminder as a calendar file (an iPhone only opens its calendar for one from a server)
  /now/marks                markers of the person who is logged in, with how much flew over them (tz: minutes ahead of UTC)
  /now/marks/<id>           one marker with every plane and station, one by one
  /now/iss, /now/flight-RO391, /now/launch-<id>, /now/sky-<id>   what somebody shared: the map with that open, and
                            for the messenger the words and the picture that belong to it
  /now/share                a page tells which satellites were over somebody who shares that, for the picture

It also keeps the satellite and rocket files fresh (/live/), counts what flies over the towns in data/watch.json
(/live/over-<town>.json), and when lab/sky changes on GitHub it puts the new page online and starts the new version
of itself (server/start.sh goes back if that one fails).

Rules it follows: a plane is only passed on with a signal of the last minute (a board gets older ones, and so does
everybody when many people look at once, see gathered(): they are moved on along their course like on the map from afar,
and the page says how old they are); every source is asked
less often than it allows; exact places of visitors never reach it (the page rounds them), and
nothing about visitors is written down, only how many new accounts there are in an hour and what
went wrong in which browser. It runs as its own user and can't open the account database:
PocketBase tells it who a login belongs to.

What somebody shared of their sky stays for 30 days: which kinds of satellites, where in the picture, and the
time on it. Nothing about who or where.

Before a change of this file goes online, run tools/renewtest.py: a version that can't replace
itself any more would have to be repaired on the server by hand. When it is about how often a source
is asked, run tools/monthtest.py too: do the planes last until the end of the month? And tools/crowdtest.py: what does a
crowd see? For the towns: tools/citytest.py, for the small map: tools/framedtest.py, for the airports: tools/waystest.py.

  P2SKY_DIR      where its files are (default /opt/paul2/sky)
  P2SKY_PB       PocketBase (default http://127.0.0.1:8090)
  P2SKY_FI_KEY   key of FlyItalyADSB (free, commercial use allowed). Without it: adsb.lol, 500 requests a day.
                 A key can also come locked with the page: data/locked.json, see tools/lock.py
  P2SKY_SITE     0 = leave the page and this program as they are
  P2SKY_BRANCH   the branch the page comes from (default main)
"""
import base64
import contextlib
import csv
import glob
import gzip
import hashlib
import io
import json
import math
import os
import random
import re
import resource
import shutil
import signal
import sqlite3
import struct
import subprocess
import sys
import tarfile
import threading
import time
import traceback
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
import zlib
from collections import deque
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timezone
from email.utils import parsedate_to_datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from zoneinfo import ZoneInfo

DIR = os.environ.get("P2SKY_DIR", "/opt/paul2/sky")
LIVE = os.path.join(DIR, "live")
PORT = int(os.environ.get("P2SKY_PORT", "8102"))
PB = os.environ.get("P2SKY_PB", "http://127.0.0.1:8090")
FI_KEY = os.environ.get("P2SKY_FI_KEY", "").strip()
REPO, BRANCH = "2pau12/paul2.org", os.environ.get("P2SKY_BRANCH", "main")
AGENT = "sky-helper/1"
MAX_MARKS = 5          # markers per account
KEEP_DAYS = 14         # how long a marker's list goes back
PAGE = 200             # so many planes of a marker's list at a time
EARTH = 6371.0088

BORN = time.time()
log_lock, trouble = threading.Lock(), []  # trouble: the last few problems, for /now/status


def say(*a):
    with log_lock:
        print(datetime.now(timezone.utc).strftime("%H:%M:%S"), *a, flush=True)


def wrong(what, e):
    say(what + ":", e)
    trouble.append([int(time.time()), what, str(e)[:160]])
    del trouble[:-8]


def get(url, headers=None, timeout=25, limit=40_000_000):
    """(status, body, headers). Raises only when nobody answered."""
    q = urllib.request.Request(url, headers={"User-Agent": AGENT, "Accept-Encoding": "gzip", **(headers or {})})
    try:
        with urllib.request.urlopen(q, timeout=timeout) as r:
            b = r.read(limit + 1)
            if len(b) > limit:
                raise ValueError("answer too large")
            if r.headers.get("Content-Encoding") == "gzip":
                b = gzip.decompress(b)
            return r.status, b, r.headers
    except urllib.error.HTTPError as e:
        b = e.read(2000) if e.code != 304 else b""
        if e.headers.get("Content-Encoding") == "gzip":
            try:
                b = zlib.decompressobj(31).decompress(b)
            except zlib.error:
                b = b""
        return e.code, b, e.headers


def after(h):
    """How many seconds later a source wants to be asked again. 0: it doesn't say."""
    try:
        return max(0, min(3600, int(h.get("Retry-After") or 0)))
    except ValueError:
        return 0


def put(path, data):
    """Write a file in one go, so that nobody reads half of it."""
    t = path + ".new"
    with open(t, "wb") as f:
        f.write(data)
    os.chmod(t, 0o644)
    os.replace(t, path)


def km(a, b, c, d):
    """Distance over the ground between two places."""
    r = math.pi / 180
    h = math.sin((c - a) * r / 2) ** 2 + math.cos(a * r) * math.cos(c * r) * math.sin((d - b) * r / 2) ** 2
    return 2 * EARTH * math.asin(min(1, math.sqrt(h)))


# ---------------------------------------------------------------- planes
ASKED, kept = os.path.join(DIR, "asked.json"), {"text": ""}


def keep_asked():
    """Writes down how often each source was asked and what is left of its month (nothing else), so that a restart can't make us ask more than is allowed."""
    out = {"month": {s.name: s.month for s in list(SOURCES) if s.month}}
    for s in list(SOURCES):
        b = out[s.name] = {}
        with s.lock:
            for t, what in s.asked:
                b.setdefault(str(int(t // 20)), [0] * 5)[what] += 1
    text = json.dumps(out, separators=(",", ":"))
    if text != kept["text"]:
        put(ASKED, text.encode())
        kept["text"] = text


def asked_before(name):
    try:
        with open(ASKED) as f:
            b, now = json.load(f).get(name, {}), time.time()
        return [(min(now, int(k) * 20 + 19), what) for k, n in sorted(b.items()) for what, many in enumerate(n[:5]) for _ in range(many) if now - 86400 < int(k) * 20 + 19 < now + 40]
    except (OSError, ValueError, AttributeError, TypeError, IndexError):
        return []


def month_before(name):
    try:
        with open(ASKED) as f:
            since, most, used = json.load(f)["month"][name]
        return [float(since), int(most), int(used)]
    except (OSError, ValueError, KeyError, TypeError):
        return None


def unknown(s, b, url):
    """The source answers that it hears no such plane, or that nothing was recorded of it. That is an answer and no trouble."""
    return s == 404 and ("/trace/" in url or "/history/" in url or any(k in b for k in (b'"tried"', b'"hint"', b'"last_seen"')))


def kind_in(url):
    """What a question about single planes is about: callsign, hex, reg, trace or history."""
    return "".join(url.split("/")[4:5])


def month_of(t):
    """The first second of a month and of the next one. FlyItalyADSB counts by the clock of Greenwich."""
    d = datetime.fromtimestamp(t, timezone.utc)
    return [datetime(d.year + m // 12, m % 12 + 1, 1, tzinfo=timezone.utc).timestamp() for m in (d.month - 1, d.month)]


AREA, MARK, ONE, WIDE, TV = 0, 1, 2, 3, 4  # what a request is for: an area somebody looks at, an area with markers, a single flight, a piece of the map seen from farther away, an area with a board that stays on all day
ONES = 110                 # so many of a day's requests may be about single flights


class Source:
    """One provider of live planes, and how often it may be asked."""

    def __init__(self, name, gap, minute, day, url, headers=None, box="", wide=0, keep=0, boards=40, ones=ONES, names=150, together=False):
        self.name, self.gap, self.minute, self.day, self.url, self.headers = name, gap, minute, day, url, headers or {}
        self.asked, self.rest = deque(asked_before(name)), 0  # asked: (when, what for) of the last 24 hours, what for: AREA, MARK, ONE, WIDE or TV
        self.n = [sum(q[1] == k for q in self.asked) for k in (AREA, MARK, ONE, WIDE, TV)]  # how many of them were for what
        self.box, self.wide, self.keep = box, wide, keep  # the address for a piece of the map (without one: around its middle), how many of a day's requests may be about those, and how many of a minute's they always leave for the areas
        self.boards = boards  # how many of a day's requests the boards may use
        self.names, self.together = names, together  # names: so many planes can be asked for by name in one request; together: its limit of a minute is one for everything, single flights too
        self.usual = (day, wide, boards, ones)
        self.easy, self.easy_wide, self.easy_boards = day, wide, boards  # easy: so many of a day's requests are used at full speed, those above it slowly, see plan()
        self.month, self.heard = month_before(name), 0  # month: [since when, how many it holds, how many are used], for a source that says so; heard: when it did
        self.share, self.ones, self.even = 0, ones, 0  # how many of a day's requests belong to the markers, how many may be about single flights, and how many each day gets when what is left of the month is shared out evenly, see plan()
        self.lock, self.tight, self.hungry = threading.Lock(), 0, 0  # tight: when an area had to wait because the minute was full; hungry: when that happened to somebody who missed most of the planes on the map
        self.failed, self.wide_rest = 0, 0           # pieces of the map: how often in a row it didn't work, and until when they are left alone
        self.no_time, self.no = 0, []                # no_time: how often in a row it was too busy for the rest; no: what it said when it sent no planes, see note()
        self.shut = {}                               # questions about single planes that didn't work (callsign, hex, reg, trace, history) -> until when that kind isn't asked

    def may(self, what=0, room=1.0):
        """Is there room for one more request? Markers and the people on the page can't use up each other's, and single flights not those of the areas. room: how much of a minute's requests for the map this one may use, see FIRST. For a board: 1 when it still has planes to show, more when somebody waits for the first ones. For an area below 1: a few of every minute stay free, see look_around."""
        t = time.time()
        with self.lock:
            n, last = self.today(t), [q[1] for q in self.recent(t)]
            self.plan(t)
            full = len(self.asked) >= self.day or (n[MARK] >= self.share if what == MARK else n[AREA] + n[ONE] + n[WIDE] + n[TV] >= self.day - self.share or (what == TV and n[TV] >= self.boards) or (what == ONE and n[ONE] >= self.ones) or (what == WIDE and n[WIDE] >= self.wide))
            if what == WIDE:  # the areas come first: these get what is left of a minute, and never all of it
                left = 1 - n[WIDE] / max(1, self.easy_wide)
                most = min(self.minute - max(self.keep, last.count(AREA) + 2) - last.count(MARK) - last.count(TV) - (last.count(ONE) if self.together else 0), 99 if left > .4 else 18 if room >= FIRST else 12 if left > .15 else 6)  # little left of an easy day: slower, so that it lasts. Hardly slower for the planes somebody misses
                if crowd["on"]:  # the looks around people show most of it as well, see Cell.fill
                    most = min(most, FEWER)
                full = full or last.count(WIDE) >= most * room or t - self.tight < 10 or t < self.wide_rest
            wait = 8 if what == TV and room <= 1 else KEPT if what == AREA and room < 1 else 0  # a board can wait: some of every minute stays free for the people at the map
            busy = len(last) >= self.minute - (8 if what == ONE and last.count(ONE) >= self.minute // (5 if crowd["on"] else 3) else wait) if self.together else sum((k == ONE) == (what == ONE) for k in last) >= self.minute * (2 if what == ONE else 1) - wait  # single flights: a third of a minute, and more when nobody else needs it
            if busy and what in (AREA, MARK) and not wait:
                self.tight = t
            if t < self.rest or busy:
                return False
            if full:
                if not self.month or what != AREA or t - self.heard < 600:
                    return False
                self.heard = t  # what we know about its month is old: one question every ten minutes brings new numbers, so a wrong one can't stop the planes for good
            self.asked.append((t, what))
            n[what] += 1
            if self.month:
                self.month[2] += 1  # until its answer says it exactly
            return True

    def today(self, t):
        """How many requests of the last 24 hours were for what. It needs the lock."""
        while self.asked and self.asked[0][0] <= t - 86400:
            self.n[self.asked.popleft()[1]] -= 1
        return self.n

    def recent(self, t):
        """The requests of the last minute, and of two seconds more: not every one travels equally fast, and the source counts them when they arrive. It needs the lock."""
        out = []
        for q in reversed(self.asked):
            if q[0] <= t - 62:
                break
            out.append(q)
        return out

    def told(self, h, sent):
        """Every answer of FlyItalyADSB says what our plan holds and how much of the month is used."""
        try:
            minute, most, used = (int(h.get("X-FIA-" + k)) for k in ("Limit-Per-Min", "Quota-Month", "Used-Month"))
        except (TypeError, ValueError):
            return
        t, (since, _) = time.time(), month_of(sent)
        if 10 <= minute <= 10000 and 10000 <= most <= 1e9 and used >= 0 and month_of(t)[0] == since:  # an answer from just before midnight would count for the wrong month
            with self.lock:
                self.month, self.heard, self.minute = [since, most, used], t, min(minute, 300) - 2

    def plan(self, t):
        """How many requests the last 24 hours may hold. What quiet days leave over of a month is there for a day on which many people come, and every day to come keeps enough for the usual visitors, so the planes never stop. The more is used, the slower: then screens that stay on all day can't use up a month either. It needs the lock."""
        if not self.month:
            return
        since, end = month_of(t)
        if since > self.month[0]:
            self.month = [since, self.month[1], 0]  # it counts from 0 again
        most, days = self.month[1], (end - t) / 86400
        k, left = min(5, most / 300_000), .97 * most - self.month[2]  # k: the usual numbers are made for 300,000 a month
        day, wide, boards, ones = (x * k for x in self.usual)
        even = self.even = max(0, left / max(1, days))  # when every day gets the same
        spare = max(0, left - 5000 * k * days)  # what nobody misses later
        more = spare / max(1, days)
        self.day = int(min(self.minute * 1440, max(even, min(5000 * k + 8 * more, len(self.asked) + spare))))  # after a week full of visitors it gets less bit by bit, not from one day to the next
        less = min(1, self.day / day)  # a month that is nearly used up: less of everything
        self.wide, self.boards = int(self.day * wide / day * less), int(boards * less + min(2 * boards, 2 * more))  # boards stay on for weeks, so they get only a part of what nobody misses
        self.ones = int(ones * less + min(3 * ones, 2 * more))
        slow = min(less, even / max(1, len(self.asked)))
        self.easy, self.easy_wide, self.easy_boards = int(day * slow), int(wide * slow), int(boards * slow)

    def free(self, kept):
        """Is there room for the next look in a crowd? Only a glance, nothing is counted. kept: so many of a minute's requests have to stay free."""
        t = time.time()
        with self.lock:
            return t >= self.rest and len(self.asked) < self.day and len(self.recent(t)) < self.minute - kept

    def rate(self):
        """How many times a minute a crowd may look: as often as there is room, and more seldom when a day's share gets small, so that it lasts through the night."""
        used, even = len(self.asked) / max(1, self.day), .85 * self.day / 1440
        return max(1, even + max(0, self.minute - KEPT - even) * max(0, min(1, (.9 - used) / .4)))

    def soon(self, s=0):
        """Is it only this minute that is full, or is it left alone for no more than s seconds? Then somebody who has no planes yet may ask again in a moment."""
        return time.time() + s >= self.rest and len(self.asked) < self.day

    def left(self):
        """How much of a day's requests for the map is still there, 0 to 1."""
        return 1 - self.n[WIDE] / max(1, self.easy_wide)

    def calm(self):
        """The same as pace, for boards. They stay on all day, so they have requests of their own and share them: the more areas with boards, the longer each of them waits. The people at the map never notice. What a month has left over keeps the planes of many boards young enough, it doesn't make them any faster."""
        t = time.time()
        many = 86400 * sum(t - r.board < BOARD + 60 for r in list(regions.values()))
        return max(60, min(many / max(1, self.easy_boards), max(BOARD - 60, many / max(1, self.boards))))

    def rhythm(self):
        """Seconds between two looks at the same area as long as there is room for all: slower when most of today's requests are used."""
        n = self.n
        easy = max(self.easy, self.day // 2) if self.month else self.easy  # as long as the month has much left, a day with many visitors stays fast too
        used = (n[AREA] + n[ONE]) / max(1, easy - self.share - n[WIDE] - n[TV])
        return self.gap if used < .4 else max(self.gap, 32) if used < .7 else max(self.gap, 48)

    def pace(self):
        """Seconds between two looks at the same area: slower too when many areas are looked at or when the map misses planes, never so slow that planes go missing."""
        t = time.time()
        many = sum(t - r.wanted < 60 for r in list(regions.values()))
        with self.lock:
            ones = sum(q[1] == ONE for q in self.recent(t)) if self.together else 0
        return max(self.rhythm(), min(50, many * 60 / max(1, self.minute - ones - (14 if t - self.hungry < 45 else 4))))

    def ask(self, lat, lon, what=AREA, again=False):
        return self.fetch(self.url.format(lat=f"{lat:.2f}", lon=f"{lon:.2f}"), what, again)

    def leave(self, seconds, what=AREA, wish=0, url=""):
        """Something went wrong: nothing is asked for a while. Trouble with a piece of the map only stops those, never the areas around people: hardly the first time, then more and more seldom. wish: the seconds the source itself named. Trouble with a single plane only stops this kind of question."""
        t = time.time()
        if what == ONE:
            self.shut[kind_in(url)] = t + seconds
        elif what != WIDE:
            self.rest = max(self.rest, t + seconds)
        elif t >= self.wide_rest:  # several at the same time count once
            self.failed += 1
            self.wide_rest = t + max(wish, 3 if self.failed == 1 else min(900, 15 * 2 ** min(self.failed - 2, 6)))

    def note(self, what, said):
        """Remembers for a day what came instead of planes and how many questions there were just before, so that the reason can be found. The last two: how often the same was asked again, and did that work?"""
        t = time.time()
        with self.lock:
            last = self.recent(t)
            e = [int(t), what, " ".join(re.sub(r"<[^>]*>|fia_\w+|[^\w .,:'-]", " ", said).split())[:140], [sum(q[0] > t - k for q in last) for k in (1, 10, 60)], 0, False]
            self.no = [x for x in self.no if x[0] > t - 86400][-1999:] + [e]
        return e

    def refused(self):
        """For the status page: how often no planes came today (for areas, single flights, pieces of the map), how often they did a moment later, and the last few with what was said."""
        no = [x for x in list(self.no) if x[0] > time.time() - 86400]
        return {"times": [sum(x[1] in k for x in no) for k in ((AREA, MARK, TV), (ONE,), (WIDE,))], "then_it_worked": sum(x[5] for x in no), "last": no[-6:]}

    def send(self, url, what):
        t = time.time()
        try:
            s, b, h = get(url, self.headers, 12)
        except Exception as e:  # nobody answered: leave it alone for a while, so that not everybody has to wait for it
            self.note(what, type(e).__name__)
            self.leave(60, what, url=url)
            raise
        self.told(h, t)
        return s, b, h, self.note(what, f"{s} after {after(h)} s: {b[:400].decode('utf-8', 'replace')}") if s != 200 and not unknown(s, b, url) else None

    def fetch(self, url, what=AREA, again=False):
        """The answer as an object. again: when the source has no time right now (503), the same is asked up to two more times. FlyItalyADSB serves paying customers first and wants those who don't pay to come back a few seconds later."""
        s, b, h, no = self.send(url, what)
        for pause in (1, 3) if again else ():
            if s != 503 or after(h) > 8:
                break
            time.sleep(max(pause, after(h)) + random.random())
            if not self.may(what, AGAIN):
                break
            s, b, h, _ = self.send(url, what)
            no[4] += 1
            no[5] = s == 200
        if unknown(s, b, url):
            return {}
        if s != 200:
            wait = 60
            if s == 429:
                wait = max(30, after(h) or 120)
            elif s in (401, 403):
                wait = 600
            elif s == 503 and what != WIDE:  # often only for a moment: soon again, then more and more seldom
                wait = max(after(h), (2, 10, 30, 90, 120)[min(self.no_time, 4)])
                self.no_time += what != ONE
            self.leave(wait, AREA if s in (401, 429) else what, after(h), url)  # a wrong key and too many requests concern everything
            raise RuntimeError(f"{self.name} answered {s}")
        try:
            j = json.loads(b)
        except ValueError:  # a page for people instead of numbers
            self.note(what, "no numbers: " + b[:400].decode("utf-8", "replace"))
            self.leave(60, what, url=url)
            raise
        if what == WIDE:
            self.failed = 0
        elif what != ONE:
            self.no_time = 0
        return j


SOURCES = [Source("adsb.lol", 20, 10, 480, "https://api.adsb.lol/v2/point/{lat}/{lon}/250", wide=100, keep=2)]


def use_key(key):
    """With a key FlyItalyADSB comes first: 300,000 requests a month instead of 500 a day."""
    if key and not any(s.headers.get("X-Api-Key") == key for s in SOURCES):
        fi = Source("FlyItalyADSB", 12, 28, 9800, "https://api.flyitalyadsb.com/v2/lat/{lat}/lon/{lon}/dist/463", {"X-Api-Key": key},
                    box="https://api.flyitalyadsb.com/v2/box/{:.4f}/{:.4f}/{:.4f}/{:.4f}?fields=light", wide=5000, keep=5, boards=4000, ones=3000, names=50, together=True)
        SOURCES[:] = [fi] + [s for s in SOURCES if s.name != fi.name]
        SOURCES[-1].ones = 420  # it is hardly needed for areas any more, but for the recorded ways of single flights
        say("a key for FlyItalyADSB is in use")


use_key(FI_KEY)

HEX = re.compile(r"^~?[0-9a-f]{6}$")
WORD = re.compile(r"[^A-Za-z0-9 \-]")


def slim(j, got):
    """The few numbers the page needs, only for planes in the air with a fresh position."""
    out, now = [], float(j.get("now") or 0)
    now = now / 1000 if now > 1e11 else now
    if not now or abs(now - got) > 90:
        now = got
    for a in j.get("ac") or j.get("aircraft") or []:
        try:
            alt, seen = a.get("alt_geom"), float(a.get("seen_pos", 999))
            base = a.get("alt_baro")
            if base == "ground" or seen > 45 or "lat" not in a or a.get("gs") is None or a.get("track") is None:
                continue
            alt = alt if isinstance(alt, (int, float)) else base
            if not isinstance(alt, (int, float)) or a["gs"] < 25 and a.get("category") not in ("A7", "B2"):
                continue
            hx = str(a.get("hex", "")).lower()
            if not HEX.match(hx):
                continue
            out.append([hx, WORD.sub("", str(a.get("flight") or "")).strip()[:9], WORD.sub("", str(a.get("r") or ""))[:10], WORD.sub("", str(a.get("t") or ""))[:6], str(a.get("category") or "")[:2],
                        round(float(a["lat"]), 5), round(float(a["lon"]), 5), int(alt), round(float(a["gs"]), 1), round(float(a["track"]), 1), int(a.get("baro_rate") or a.get("geom_rate") or 0), int((now - seen) * 1000)])
        except (TypeError, ValueError, KeyError):
            continue
    return out



def turns(j):
    """How fast planes turn, in degrees a second (more than 0: to the right), only for those that do. With it the page goes on along the curve until the next signal."""
    out = {}
    for a in j.get("ac") or j.get("aircraft") or []:
        try:
            roll, rate, gs = a.get("roll"), a.get("track_rate"), float(a.get("gs") or 0)
            if gs < 60 or float(a.get("seen_pos", 999)) > 45:
                continue
            w = math.degrees(9.81 * math.tan(math.radians(float(roll))) / (gs * .514444)) if roll is not None and abs(float(roll)) < 60 else float(rate or 0)
            if .15 <= abs(w) <= 5:
                out[str(a.get("hex", "")).lower()] = round(w, 2)
        except (TypeError, ValueError):
            continue
    return out


class Region:
    """An area of 463 km around the middle of a fixed cell; everybody in the cell shares it."""

    def __init__(self, lat, lon):
        self.lat, self.lon = lat, lon
        self.lock, self.planes, self.ports, self.text, self.t, self.src, self.tried, self.wanted, self.since, self.board = threading.Lock(), [], {}, b'"planes":[]', 0, "", 0, 0, 0, 0  # wanted: when somebody at the map asked last; board: when a board did
        self.turns, self.framed, self.busy = {}, 0, False  # framed: when a small map on somebody's website asked last; busy: a question about it is on its way, see look_around

    def holds(self, lat, lon, more=0):
        """Is this place in it, and so many km around it?"""
        return km(self.lat, self.lon, lat, lon) < BIG - more


STEP = 3.0
regions, regions_lock = {}, threading.Lock()


def region_of(lat, lon):
    i = round(lat / STEP)
    n = max(1, int(360 * max(.02, math.cos(math.radians(i * STEP))) / STEP))
    j = int(((lon + 180) % 360) / 360 * n) % n
    with regions_lock:
        if (i, j) not in regions:
            if len(regions) > 400:
                for k in sorted(regions, key=lambda k: max(regions[k].wanted, regions[k].board, regions[k].framed))[:100]:
                    del regions[k]
            regions[(i, j)] = Region(max(-89, min(89, i * STEP)), (j + .5) * 360 / n - 180)
        return regions[(i, j)]


def take(r, s, what, again):
    """Asks one source what flies in an area right now."""
    j = s.ask(r.lat, r.lon, what, again)
    got = time.time()
    r.planes, r.ports = with_ways([p for p in slim(j, got) if p[0] not in hidden])
    r.turns = {k: w for k, w in turns(j).items() if k not in hidden}
    r.text, r.t, r.src = json.dumps({"planes": r.planes, "ports": r.ports, "turns": r.turns}, ensure_ascii=False, separators=(",", ":")).encode()[1:-1], got, s.name
    watch_planes(r)
    watch_cities(r)


def refresh(r, gap=None, what=AREA, fair=None, empty=None):
    """Ask for the planes of a region unless what we have is young enough. When the first source has a problem the second is asked at once. empty: the room for somebody who has no planes yet, see Source.may."""
    with r.lock:
        t = time.time()
        if t - r.tried < 5:
            return
        for s in SOURCES:
            if t - r.t < (gap or s.pace()):
                return
            if fair and not fair():
                return
            if not s.may(what, (empty or NOTHING) if t - r.t > BOARD else 1):
                continue
            r.tried, fair = t, None  # the second source doesn't count as one more wish of this visitor
            try:
                return take(r, s, what, t - r.t < 60 or s is SOURCES[-1])  # again when there is something to show meanwhile, or nobody else to ask
            except Exception as e:  # noqa: BLE001 - the next source may work
                wrong("planes", e)


hidden = set()  # planes whose owner asked not to be shown (data/hide.txt of the page)
askers, askers_lock = {}, threading.Lock()


def fair_for(ip, hour=400, minute=14, what=""):
    """One visitor can't use up everybody's requests by turning the Earth all day. Only kept in memory, for an hour."""
    def fair(look=False):  # look: only see whether there is room for one more
        t, k = time.time(), what + ip
        with askers_lock:
            if len(askers) > 20000:
                askers.clear()
            q = askers[k] = [x for x in askers.get(k, ()) if x > t - 3600]
            if len(q) >= hour or sum(x > t - 60 for x in q) >= minute:
                return False
            if not look:
                q.append(t)
            return True
    return fair


def forget_askers():
    """Whoever hasn't asked for an hour is forgotten, address and all: the privacy page says so."""
    t = time.time()
    with askers_lock:
        for k in [k for k, q in askers.items() if not q or q[-1] < t - 3600]:
            del askers[k]


BOARD = 300  # seconds: older planes aren't passed on to a board either
NOTHING = 2  # a board has no planes to show, see Source.may


def planes(lat, lon, ip="", board=False):
    """The answer for the page, ready to send. Everybody in the same area gets the same list; the page leaves out signals older than a minute. board: nobody stands in front of it all the time, so its area is asked for less often."""
    q = looker(lat, lon, ip, board)
    if crowded():
        return gathered(q, board)
    r = region_of(lat, lon)
    if board:
        r.board = time.time()
    else:
        new = time.time() - r.wanted > 600
        r.wanted = time.time()
        if new:
            r.since = r.wanted
            helpers.submit(ahead)
    refresh(r, SOURCES[0].calm() if board else None, TV if board else AREA, fair_for(ip) if ip else None)
    now = time.time()
    gap = next((s.calm() if board else s.pace() for s in SOURCES if s.name == r.src), 20)
    ok = now - r.t < (BOARD if board else 75)
    wait = max(4, min(BOARD if board else 60, r.t + gap - now + .5 if ok else 8 if any(s.soon() for s in SOURCES) else 30))
    if (not ok or not board and now - r.t + wait > 55) and (old := gathered(q, board, False)):  # our source has a problem, and before the page asks again its planes would be older than a minute: then those of some minutes ago are better than none
        return old
    head = {"now": int(now * 1000), "src": r.src, "ok": ok, "mid": [round(r.lat, 3), round(r.lon, 3)], "wait": int(wait * 1000)}
    return json.dumps(head, separators=(",", ":")).encode()[:-1] + b"," + (r.text if ok else b'"planes":[]') + b"}"


# ---------------------------------------------------------------- a crowd
# Our source answers 28 times a minute. That is enough for about twenty areas, each looked at again before its planes are a minute old. When
# people look at more of them at once (a rocket lifts off, a large website writes about us), they share: the possible circles lie close
# together, the next look always goes where it helps most, and everybody gets the planes of all circles around. So a hundred people see
# planes that are half a minute old, a thousand see them after a little more than a minute, and nobody sees an empty sky.
BIG, ROUND, NEAR = 463, 150, 440  # km: how far one look reaches; so much around everybody it has to show; how far around a place planes are sent
CIRCLE = 1.5            # degrees between the middles of two possible circles
KEPT = 3                # so many requests of every minute stay free in a crowd, for whoever opens a plane or sees the map from afar
FEWER = 4               # and so many of them at most are for the map from afar
STAYS = 100             # seconds: whoever hasn't asked for so long is gone
circles, lookers = {}, {}  # (row, column) -> Region; rough place -> Looker
HOLD = 4                # seconds: so long the answer waits for somebody new who sees nothing yet
crowd = {"on": False, "t": 0, "next": 0, "stop": 0, "every": 60, "asks": deque(), "held": 0}  # t: when it was worked out; next: the next look not before; stop: not before that either, for nobody; every: seconds between two looks at the same place; asks: when pages asked; held: so many answers wait at the moment
crowd_new = threading.Condition()


def middle_of(i, j):
    n = max(1, int(360 * max(.02, math.cos(math.radians(i * CIRCLE))) / CIRCLE))
    return i * CIRCLE, (j % n + .5) * 360 / n - 180


class Looker:
    """A rough place that somebody looks at right now. Who, or how many, isn't known."""

    def __init__(self, lat, lon):
        self.lat, self.lon, self.t, self.board, self.area, self.piece = lat, lon, 0, 0, region_of(lat, lon), cell_at(lat, lon)  # t: when a page asked last; board: when a board or a small map did
        self.ways, self.key, self.kept, self.made, self.known = None, None, b"", 0, False  # key: the looks the kept answer was made from; made: when; known: it is one of the places that are looked at

    def shown_by(self):
        """The possible circles that show this place and ROUND km around it."""
        if self.ways is None:
            out, d = {}, (BIG - ROUND) / 111.195
            for i in range(math.ceil((self.lat - d) / CIRCLE), math.floor((self.lat + d) / CIRCLE) + 1):
                if abs(i * CIRCLE) < 89:
                    n = max(1, int(360 * max(.02, math.cos(math.radians(i * CIRCLE))) / CIRCLE))
                    m = int((self.lon + 180) * n / 360)
                    out.update({(i, j % n): 1 for j in range(m - 5, m + 6) if km(self.lat, self.lon, *middle_of(i, j)) <= BIG - ROUND})
            self.ways = list(out)
        return self.ways

    def looked(self, there=False):
        """When it was looked at last. A look that is on its way counts already. there: only when its planes have come."""
        mine, c = [x for x in map(circles.get, self.shown_by()) if x], cells.get(self.piece)
        return max([self.area.t, c.t if c and c.holds(self.lat, self.lon, ROUND) else 0] + [max(x.t, x.tried) if x.busy and not there else x.t for x in mine])


def looker(lat, lon, ip="", board=False):
    """Remembers that somebody looks at this place. One visitor can't fill the list by turning the Earth all day: then the place isn't looked at for them, but they get what is there."""
    now, k = time.time(), (round(lat * 2), round(lon * 2))
    q = lookers.get(k)
    if not q:
        q = Looker(lat, lon)
        if len(lookers) < 5000 and (not ip or fair_for(ip, 400, 14, "look ")()):
            q = lookers.setdefault(k, q)
            q.known = True
    if board:
        q.board = now
    else:
        q.t = now
    return q


def crowded():
    """Do people look at more areas than our sources can show again within a minute, each for itself? It ends later than it begins, so that it doesn't go back and forth."""
    now = time.time()
    if now - crowd["t"] >= 5:
        crowd["t"] = now
        for k in [k for k, q in list(lookers.items()) if now - max(q.t, q.board) > STAYS]:
            lookers.pop(k, None)
        for k in [k for k, c in list(circles.items()) if now - max(c.t, c.tried) > SHOWN + 30 and not c.busy]:
            circles.pop(k, None)
        many, room = len({id(q.area) for q in list(lookers.values()) if now - q.t < STAYS}), 0
        for s in SOURCES[:1] if now > SOURCES[0].rest - 20 else SOURCES[1:]:
            with s.lock:
                room += s.minute - KEPT - 1 - (sum(x[1] == ONE for x in s.recent(now)) if s.together else 0)
        crowd["on"] = many * 60 / max(1, room) > (30 if crowd["on"] else 45)
    return crowd["on"]


def look_around(mine=None):
    """In a crowd the next look goes to the circle that brings most: to many places at once, and to those that have waited longest. Boards wait three minutes longer. mine: the place of the page that asks. Is it new there, it doesn't wait until it is time for the next look."""
    with crowd_new:
        for n in range(4):  # several at once only when somebody sees nothing yet
            now, first = time.time(), SOURCES[0]
            new = n > 0 or mine and now - mine.looked() >= SHOWN
            free = [s for s in SOURCES if s.free(0 if new else KEPT) and (s is first or len(s.asked) < s.day / 2)]  # half of the second one's day is left for the ways of single flights
            if not free or now < crowd["stop"] or now < crowd["next"] and not new:
                return
            score, least, bare = {}, first.rhythm(), False
            for q in list(lookers.values()):
                old = min(SHOWN, now - q.looked())
                bare = bare or old >= SHOWN and now - q.t < STAYS
                if now - q.t >= STAYS:
                    old -= 180
                if old >= least:
                    for k in q.shown_by():
                        score[k] = score.get(k, 0) + old ** 3 * (10 if old >= SHOWN else 1)
            for k in [k for k in score if k in circles and now - circles[k].tried < 8]:  # just now that didn't work
                del score[k]
            k = max(score, key=score.get, default=None)
            s = k and next((s for s in free if (s is first or bare or now < first.rest) and s.may(AREA, 1 if bare else .9)), None)
            if not s:
                crowd["next"], crowd["stop"] = max(crowd["next"], now + .5), now + .4
                return
            crowd["next"] = max(crowd["next"], now - 10) + 60 / s.rate()
            c = circles.setdefault(k, Region(*middle_of(*k)))
            waited = max((now - q.looked() for q in list(lookers.values()) if k in q.shown_by()), default=SHOWN)
            if waited < SHOWN:
                crowd["every"] += (waited - crowd["every"]) * .1
            c.busy, c.tried = True, now
            helpers.submit(look_at, c, s)
            if not bare:
                return


def look_at(c, s):
    try:
        take(c, s, AREA, True)
    except Exception as e:  # noqa: BLE001 - somebody asks again soon
        wrong("planes", e)
    finally:
        with crowd_new:
            c.busy = False
            crowd_new.notify_all()


def areas():
    """Every area and every circle something is known about."""
    return [*list(regions.values()), *list(circles.values())]


def looks(now, lat, lon, reach, most=None, more=()):
    """What was seen around a place lately, the newest first. more: pieces of the map that are looked through as well."""
    return sorted((r for r in (*areas(), *more) if now - r.t < (most or SHOWN) and abs(r.lat - lat) * 111 < reach and km(lat, lon, r.lat, r.lon) < reach), key=lambda r: -r.t)


def moved(p, t):
    """Where a plane is at that time when it keeps its course."""
    d, a = p[8] * 1.852 / 3600 * (t - p[11] / 1000) / 111.195, math.radians(p[9])
    lat = max(-89.9, min(89.9, p[5] + d * math.cos(a)))
    return lat, (p[6] + d * math.sin(a) / math.cos(math.radians(lat)) + 540) % 360 - 180


def merged(near, wanted):
    """One list out of several looks, the newest first: every plane where it was heard last. One that is missing in a newer look, although it should be there by then, has landed. wanted(plane): does it belong in the list?"""
    rows, ports, bent = {}, {}, {}
    for n, r in enumerate(near):
        for p in r.planes:
            o = rows.get(p[0])
            if o and o[11] >= p[11] or not wanted(p) or not o and any(x.holds(*moved(p, x.t), 23) for x in near[:n]):
                continue
            rows[p[0]] = p
            bent.pop(p[0], None)
            if p[0] in r.turns:
                bent[p[0]] = r.turns[p[0]]
            for c in p[12:14]:
                ports.setdefault(c, r.ports.get(c))
    return {"planes": list(rows.values()), "ports": ports, "turns": bent}


def sources_of(some):
    """Whose planes these are. All are named on the page."""
    out = list(dict.fromkeys(filter(None, some)))
    return out[0] if len(out) == 1 else out


def wait_for(q, board, until):
    """Nobody has looked at this place yet: the answer waits a moment for its planes, so that somebody new sees them at once. A board only waits when they are on their way already."""
    with crowd_new:
        if crowd["held"] >= 60:  # each of them keeps a part of our small computer busy
            return
        crowd["held"] += 1
    try:
        while time.time() < until and time.time() - q.looked(True) >= SHOWN and (any(c and c.busy for c in map(circles.get, q.shown_by())) if board else any(s.soon(HOLD) for s in SOURCES)):
            with crowd_new:
                crowd_new.wait(.4)
            if not board:
                look_around(q)
    finally:
        with crowd_new:
            crowd["held"] -= 1


def gathered(q, board=False, ask=True):
    """The answer in a crowd: the planes out of all looks around a place, up to ten minutes old. The page moves them on along their course and says how old they are. Without ask only what is there, or None."""
    begun = time.time()
    if ask:
        if not board:
            crowd["asks"].append(begun)
        while crowd["asks"] and crowd["asks"][0] < begun - 60:
            crowd["asks"].popleft()
        look_around(None if board or not q.known else q)
    for again in (False, True):
        now = time.time()
        near = looks(now, q.lat, q.lon, BIG + NEAR, BOARD if board else None, list(cells.values()))
        t = next((r.t for r in near if r.holds(q.lat, q.lon, 50)), 0)  # when this place was looked at last
        if t or again or not ask:
            break
        wait_for(q, board or not q.known, begun + HOLD)
    if not t and not ask:
        return None
    key = (t, *(r.t for r in near))
    if key != q.key and (not q.key or t != q.key[0] or not begun - 20 < q.made <= begun):  # somewhere far from here there is news every few seconds: that can wait a little
        wide_ = 5.7 / max(.05, math.cos(math.radians(min(85, abs(q.lat) + 4))))

        def wanted(p):
            if abs(p[5] - q.lat) > 5.7 or 180 - abs(abs(p[6] - q.lon) - 180) > wide_:  # the quick way: more than it flies in ten minutes
                return False
            return km(q.lat, q.lon, *moved(p, now)) < NEAR + 20
        out = merged(near, wanted)
        out["mids"] = [[round(r.lat, 2), round(r.lon, 2), int(r.t * 1000)] for r in near if isinstance(r, Region)]  # there the list is complete
        q.key, q.kept, q.made = key, json.dumps(out, ensure_ascii=False, separators=(",", ":")).encode()[1:-1], begun
    least = max(10, min(60, len(crowd["asks"]) / 160))  # the more pages ask, the longer each of them waits: our own computer is small
    head = {"now": int(now * 1000), "src": sources_of(r.src for r in near), "ok": bool(t), "slow": 1, "of": [q.lat, q.lon], "wait": int(max(60 if board else least, min(BOARD if board else 60, t + crowd["every"] - now + 1.5)) * 1000) if t else (500 if now > begun + HOLD - 1 else 3000) if any(s.soon(5) for s in SOURCES) else 15000}
    return json.dumps(head, separators=(",", ":")).encode()[:-1] + b"," + (q.kept if t else b'"planes":[]') + b"}"


# ---------------------------------------------------------------- planes on the whole visible map
ROWS, WIDEST = 28, 6.2  # the Earth in fixed cells: 28 rows, no cell wider than 6.2 degrees at the equator. So half of its diagonal stays below the 500 km our source allows
SHOWN = 600             # seconds: an older answer isn't passed on. The page itself lets planes go sooner when they climb, sink or are about to land
cells, cells_new, helpers = {}, threading.Condition(), ThreadPoolExecutor(6)
usual, seen = {}, {}    # (row, column) -> how many planes are probably there by day: worked out from the world's routes; counted, see Cell.load
AGAIN, FIRST, REST = 1.2, 1, .5  # how much of a minute's requests for the map may be used: when the source had no time, for the cells with most of the planes somebody misses, and for all others. The rest is kept for somebody who jumps to another continent
MOSTLY, FEW = .75, 18   # so much of the planes in a view is wanted at once, or all of them when it has no more than so many cells: there an empty one catches the eye


def columns(i):
    """How many cells a row has. The page counts the same way (wide.js)."""
    edge = min(abs(i * 180 / ROWS - 90), abs((i + 1) * 180 / ROWS - 90))
    return max(1, math.ceil(360 * math.cos(math.radians(edge)) / WIDEST))


def cell_at(lat, lon):
    i = max(0, min(ROWS - 1, int((lat + 90) * ROWS / 180)))
    return i, int((lon + 180) % 360 / 360 * columns(i)) % columns(i)


def guess_usual():
    """How many planes are probably over each cell: every flight number we know flies its way once a day, and about 5,000 planes are heard at a time."""
    c = sqlite3.connect(f"file:{WAYS}?mode=ro", uri=True, timeout=5)
    try:
        at, pairs = {}, {}
        for code, la, lo in c.execute("select code, lat, lon from ports"):
            la, lo = math.radians(la), math.radians(lo)
            at[code] = (math.cos(la) * math.cos(lo), math.cos(la) * math.sin(lo), math.sin(la))
        for (way,) in c.execute("select way from ways"):
            for q in zip(way.split("-"), way.split("-")[1:]):
                pairs[q] = pairs.get(q, 0) + 1
    finally:
        c.close()
    out, row = {}, [columns(i) for i in range(ROWS)]
    for n, ((a, b), many) in enumerate(pairs.items()):
        if n % 300 == 0:
            time.sleep(.002)  # visitors come first
        p, q = at.get(a), at.get(b)
        w = math.acos(max(-1, min(1, sum(x * y for x, y in zip(p, q))))) if p and q else 0
        if not .01 < w < 3.1:
            continue
        k = max(2, int(w * EARTH / 150))
        for f in range(k + 1):  # along the shortest way over the ground
            u, v = math.sin((1 - f / k) * w), math.sin(f / k * w)
            x, y, z = (u * p[i] + v * q[i] for i in range(3))
            i = min(ROWS - 1, int((math.degrees(math.atan2(z, math.hypot(x, y))) + 90) * ROWS / 180))
            j = int((math.degrees(math.atan2(y, x)) + 180) / 360 * row[i]) % row[i]
            out[i, j] = out.get((i, j), 0) + many * w / (k + 1)
    total = sum(out.values()) or 1
    return {k: v / total * 5000 for k, v in out.items()}


def awake(k, now):
    """Far fewer planes fly at night."""
    return .4 if (now / 3600 + (k[1] + .5) * 24 / columns(k[0]) - 12) % 24 < 5 else 1


def worth(k, now):
    """How many planes are probably over a cell."""
    return seen.get(k, (usual.get(k, 0),))[0] * awake(k, now)


def expected(mine, now):
    """How many planes are probably over each of the cells somebody sees. Those we know tell how far off the routes are for the others: another hour, another season, few antennas."""
    known = [c for c in mine if now - c.t < SHOWN]
    a, b = sum(c.n for c in known), sum(usual.get(c.key, 0) * awake(c.key, now) for c in known)
    off = min(3, a / b) if b > 20 else 1
    return {c.key: c.n if now - c.t < SHOWN else worth(c.key, now) * (1 if c.key in seen else off) for c in mine}


class Cell:
    """A piece of the map that somebody sees from farther away. It is asked for less often than an area: the page moves its planes on along their course."""

    def __init__(self, i, j):
        w, h = 360 / columns(i), 180 / ROWS
        self.box = (i * h - 90, (i + 1) * h - 90, j * w - 180, (j + 1) * w - 180)
        self.key, self.text, self.v, self.t, self.n, self.tried, self.wanted, self.busy = (i, j), b"", 0, 0, -1, 0, 0, False
        self.lat, self.lon, self.planes, self.ports, self.turns, self.src = (i + .5) * h - 90, (j + .5) * w - 180, [], {}, {}, ""
        self.filled, self.part, self.news = (), 0, 0  # what was seen around people in a crowd, see fill: when, over how much of this piece, how new the newest is

    def holds(self, lat, lon, more=0):
        """Is this place in it, and so many km around it?"""
        d, e = more / 111, more / 111 / max(.05, math.cos(math.radians(lat)))
        return self.box[0] + d <= lat <= self.box[1] - d and self.box[2] + e <= lon <= self.box[3] - e

    def there(self, now):
        """How much of it can be shown, 0 to 1."""
        return 1 if now - self.t < SHOWN else self.part if now - self.news < SHOWN else 0

    def fill(self, now):
        """In a crowd hardly a request is left for the map from afar. But the looks around people show most of it as well, so what they saw stands in it too."""
        south, north, west, east = self.box
        near = [r for r in looks(now, self.lat, self.lon, BIG + 500) if r.t > self.t]
        key = tuple(r.t for r in near)
        if key == self.filled:
            return
        self.filled = key
        if not near:
            return
        out = merged([*near, self] if now - self.t < SHOWN else near, lambda p: south <= p[5] <= north and west <= p[6] <= east)
        spots = [(south + (north - south) * (a + .5) / 5, west + (east - west) * (b + .5) / 5) for a in range(5) for b in range(5)]
        self.part = sum(any(r.holds(*q) for r in near) for q in spots) / len(spots)
        if out["planes"] or self.part > .9:
            self.text = json.dumps({"planes": out["planes"], "ports": out["ports"], "src": sources_of(r.src for r in near)}, ensure_ascii=False, separators=(",", ":")).encode()
            self.news, self.v = near[0].t, (self.v + 1 + int(now) % 97) % 99990 + 1

    def gap(self, many):
        """Seconds between two looks at it: longer the more cells are wanted, and seldom where nobody flies, over seas and deserts."""
        g = max(60, min(280, many * 7))
        return g if self.n > 5 or self.n < 0 else max(g, 150) if self.n else SHOWN

    def ask(self, s, now):
        self.busy, self.tried = True, now
        helpers.submit(self.load, s)

    def load(self, s):
        try:
            south, north, west, east = self.box
            j = s.fetch(s.box.format(*self.box) if s.box else s.url.format(lat=f"{(south + north) / 2:.2f}", lon=f"{(west + east) / 2:.2f}"), WIDE, True)
            got = time.time()
            rows, ports = with_ways([p for p in slim(j, got) if p[0] not in hidden and south <= p[5] <= north and west <= p[6] <= east])
            self.text = json.dumps({"planes": rows, "ports": ports, "src": s.name}, ensure_ascii=False, separators=(",", ":")).encode()
            self.planes, self.ports, self.src, self.filled = rows, ports, s.name, ()
            self.n, self.t, self.v = len(rows), got, int(got) % 99990 + 1
            n, t = seen.get(self.key, (0, 0))
            seen[self.key] = max(self.n / awake(self.key, got), n * .5 ** ((got - t) / 43200)), got  # the most that was counted lately
        except Exception as e:  # noqa: BLE001 - it is asked for again later
            wrong("map", e)
        finally:
            with cells_new:
                self.busy = False
                cells_new.notify_all()


def tidy_cells(now):
    for k in [k for k, c in cells.items() if now - max(c.wanted, c.t) > 900 and not c.busy]:
        del cells[k]


def todo(mine, now):
    """Which of the cells somebody sees are asked for, the most important first: those with many planes, above all near the middle, until most of the planes are there. Then the others, then newer planes for those shown."""
    n, out = expected(mine, now), []
    total, have = sum(n.values()), sum(n[c.key] * c.there(now) for c in mine)
    for i, c in sorted(((i, c) for i, c in enumerate(mine) if now - c.t >= SHOWN), key=lambda q: -n[q[1].key] * (1 - q[1].there(now)) * (3 if q[0] < 5 else 1)):
        out.append((c, FIRST if not usual or have < MOSTLY * total or len(mine) <= FEW and n[c.key] >= 1 else REST))
        have += n[c.key]
    many = sum(now - c.wanted < 70 and c.n != 0 for c in cells.values())
    return out + [(c, REST) for c in sorted((c for c in mine if c.gap(many) <= now - c.t < SHOWN), key=lambda c: c.t)]


def wide(want, ip="", look=False):
    """The planes of the cells a page shows. want: (row, column, version the page has), the middle of the map first. The answer holds only what is new for this page, and how much of what is probably there is still missing (miss, percent). look: the map is still being moved, so only what is here anyway is wanted. A place somebody only passes isn't worth a request."""
    now = time.time()
    s = next((s for s in SOURCES if s.box), None)
    with cells_new:
        tidy_cells(now)
        mine = [(cells.setdefault((i, j), Cell(i, j)), v) for i, j, v in want]
        for c, _ in [] if look else mine:
            c.wanted = now
        for c, _ in mine if crowd["on"] else []:
            c.fill(now)
        more, fair = 0, fair_for(ip, 1000, 30, "w") if ip else None
        for c, room in [] if look else todo([c for c, _ in mine], now):
            if c.busy or now - c.tried < 15:
                continue
            x = None  # who is asked: where many planes are missing also the second source, for a few cells. For the last empty ones only while more than half of its day is left
            if s and (not fair or fair(True)):
                x = next((x for x in SOURCES if x.wide and (x is s or room == FIRST or now - c.t >= SHOWN and x.left() > .5) and x.may(WIDE, room)), None)
            if room == FIRST and s and x is not s:
                s.hungry = now
            if not x:
                more = 4 if room == FIRST else 6 if now - c.t >= SHOWN else 0
                break
            if fair:
                fair()
            c.ask(x, now)
        fresh = lambda: [c for c, v in mine if c.v != v and c.there(time.time())]  # noqa: E731
        while not look and not fresh() and any(c.busy for c, _ in mine) and time.time() < now + 3:
            cells_new.wait(now + 3 - time.time())
        t, new, busy, ok = time.time(), fresh(), any(c.busy for c, _ in mine), bool(s) and s.failed < 3 and s.n[WIDE] < s.wide or crowd["on"]  # not ok: the page asks for the area in the middle of the map instead
        many = sum(now - c.wanted < 70 and c.n != 0 for c in cells.values())
        wait = .15 if busy else 30 if not ok else more or max(5, min([20] + [(c.t + c.gap(many) if c.t >= c.tried else c.tried + 15.2) - t for c, _ in mine if c.t or c.tried]))
        if crowd["on"] and not busy:
            wait = max(wait, 10)
        n = expected([c for c, _ in mine], t)
        total, gone = sum(n.values()), sum(n[c.key] * (1 - c.there(t)) for c, _ in mine)
        head = {"now": int(t * 1000), "ok": ok, "src": s.name if s else "", "wait": int(wait * 1000), "miss": round(100 * gone / total) if total > 9 else 0}
        body = b",".join(b"[%d,%d,%d,%s]" % (*c.key, c.v, c.text) for c in new)
    return json.dumps(head, separators=(",", ":")).encode()[:-1] + b',"cells":[' + body + b"]}"


visits = {}             # rough place of somebody who opened the page -> when. Forgotten after a minute and a half


def visit(lat, lon, ip=""):
    """Somebody just opened the page. Most look at the planes a little later, so busy cells near them are loaded already, see ahead()."""
    now = time.time()
    for k, t in list(visits.items()):
        if now - t > 90:
            visits.pop(k, None)
    if len(visits) < 100 and (not ip or fair_for(ip, 12, 3, "v")()):
        visits[round(lat), round(lon)] = now
        helpers.submit(ahead)


def ahead():
    """Somebody opened the page or the planes a moment ago or looks at the map: with the requests that are left, busy cells nobody sees yet are asked for, those near the visitors first. So there are planes at once where they go next."""
    now, s = time.time(), next((s for s in SOURCES if s.box), None)
    here = [(r.lat, r.lon, r.since) for r in list(regions.values()) if now - r.wanted < 60]
    new = [(*k, t) for k, t in list(visits.items()) if now - t < 90]
    with cells_new:
        if any(now - c.wanted < 30 and now - c.t >= SHOWN and worth(c.key, now) >= 5 for c in cells.values()):
            return  # somebody still sees empty cells: those come first
        looks = any(now - q[2] < 300 for q in here) or any(now - c.wanted < 60 for c in cells.values())
        if not s or not usual or not (looks or new) or s.n[WIDE] > s.easy_wide / (2 if looks else 4):
            return
        here += new
        tidy_cells(now)
        rank = {}
        for k in usual:
            c, n = cells.get(k), worth(k, now)
            if n >= 8 and not (c and (c.busy or now - c.t < SHOWN - 150 or now - c.tried < 60)):
                la, lo = (k[0] + .5) * 180 / ROWS - 90, (k[1] + .5) * 360 / columns(k[0]) - 180
                rank[k] = n * max([1] + [5 * math.exp(-km(la, lo, q[0], q[1]) / 1500) for q in here])
        for k in sorted(rank, key=lambda k: -rank[k])[:12]:
            if not s.may(WIDE, REST):
                break
            cells.setdefault(k, Cell(*k)).ask(s, now)


# ---------------------------------------------------------------- one flight: from where, to where, since when
WAYS = os.path.join(DIR, "ways.sqlite")
# two letters on the ticket : what the airline calls itself on the radio
LINES = {a: b.split(",") for a, b in (x.split(":") for x in """
RO:ROT H4:HYS,HYM A2:AWG 5F:FIA FR:RYR,RUK RK:RUK W6:WZZ,WMT,WUK W4:WMT W9:WUK LH:DLH,LHX LX:SWR OS:AUA SN:BEL EW:EWG 4Y:OCN EN:DLA DE:CFG X3:TUI BY:TOM TB:JAF OR:TFL 6B:BLX BA:BAW,SHT,CFE
U2:EZY,EJU,EZS EC:EJU DS:EZS LS:EXS VS:VIR LM:LOG AF:AFR A5:HOP KL:KLM HV:TRA TO:TVF TX:FWI SS:CRL BF:FBU XK:CCM V7:VOE IB:IBE,IBS I2:IBS YW:ANE VY:VLG UX:AEA NT:IBB TP:TAP S4:RZO AZ:ITY NO:NOS
EI:EIN,EAI SK:SAS DY:NOZ,NSZ D8:NSZ WF:WIF AY:FIN FI:ICE BT:BTI LO:LOT OK:CSA QS:TVS FB:LZB JU:ASL OU:CTN 4O:MNE A3:AEE OA:OAL GQ:SEH CY:CYP KM:KMM LG:LGL 2L:OAW WK:EDW TK:THY VF:TKJ PC:PGT XQ:SXS
XC:CAI XR:CXI CD:CND FH:FHY SU:AFL S7:SBI DP:PBD U6:SVR UT:UTA FV:SDM B2:BRU J2:AHY A9:TGZ PS:AUI MS:MSR SM:MSC NP:NIA EK:UAE FZ:FDB EY:ETD G9:ABY 3L:ADY QR:QTR WY:OMA OV:OMS GF:GFA KU:KAC J9:JZR
SV:SVA XY:KNE F3:FAD RJ:RJA ME:MEA LY:ELY IZ:AIZ 6H:ISR IA:IAW ET:ETH KQ:KQA SA:SAA AT:RAM 3O:MAC TU:TAR BJ:LBT AH:DAH WB:RWD TC:ATC HM:SEY MK:MAU MD:MDG DT:DTA UU:REU AI:AIC 6E:IGO SG:SEJ QP:AKJ
IX:AXB UL:ALK BG:BBC PK:PIA NH:ANA JL:JAL MM:APJ GK:JJP BC:SKY KE:KAL OZ:AAR 7C:JJA LJ:JNA TW:TWB BX:ABL ZE:ESR RS:ASV YP:APZ CA:CCA MU:CES CZ:CSN HU:CHH 3U:CSC MF:CXA ZH:CSZ FM:CSH 9C:CQH HO:DKH
SC:CDG JD:CBJ GS:GCR CX:CPA UO:HKE HX:CRK NX:AMU CI:CAL BR:EVA JX:SJX IT:TTW SQ:SIA TR:TGW MH:MAS AK:AXM D7:XAX OD:MXD FD:AIQ XJ:TAX TG:THA PG:BKP DD:NOK SL:TLM VZ:TVJ VN:HVN VJ:VJC QH:BAV PR:PAL
5J:CEB Z2:APG GA:GIA JT:LNI ID:BTK QG:CTV QZ:AWQ BI:RBA KC:KZR DV:VSV HY:UZB QF:QFA,QLK JQ:JST VA:VOZ NZ:ANZ FJ:FJI AA:AAL,ENY,JIA,PDT,RPA,SKW DL:DAL,EDV,SKW,RPA UA:UAL,SKW,RPA,ASH,GJS,UCA WN:SWA
B6:JBU AS:ASA,QXE,SKW HA:HAL F9:FFT G4:AAY SY:SCX XP:CXP MX:MXY AC:ACA,JZA,ROU WS:WJA,WEN TS:TSC PD:POE F8:FLE AM:AMX,SLI Y4:VOI VB:VIV LA:LAN,TAM,LPE,LNE,ARE,DSM,LAP JJ:TAM G3:GLO AD:AZU AR:ARG
FO:FBZ JA:JAT WJ:JES AV:AVA,TAI,LRC CM:CMP H2:SKU OB:BOV CU:CUB FX:FDX 5X:UPS CV:CLX 5Y:GTI QY:BCS""".split())}
# the towns as people write them, where the list has another name or the wrong one
TOWNS = {"Roma": "Rome", "Kiev": "Kyiv", "Jebel Ali": "Dubai", "Kerkyra": "Corfu", "Rodes": "Rhodes", "Kefallinia": "Kefalonia", "Jerez de la Forntera": "Jerez de la Frontera", "Denpasar": "Bali", "Ujung Pandang": "Makassar", "Kotamadya Balikpapan": "Balikpapan",
         "USM": "Ko Samui", "SPC": "La Palma", "RMU": "Murcia", "NAT": "Natal", "RFD": "Rockford", "CTS": "Sapporo", "KOA": "Kona", "LDE": "Lourdes", "GUM": "Guam", "PTP": "Pointe-à-Pitre", "HHN": "Hahn", "FRA": "Frankfurt", "PIE": "St Petersburg", "VPS": "Destin",
         "EAP": "Basel", "BSL": "Basel", "MLH": "Mulhouse", "JER": "Jersey", "GCI": "Guernsey", "LHW": "Lanzhou", "HET": "Hohhot", "NLU": "Mexico City", "CEB": "Cebu", "KNO": "Medan", "GOI": "Goa", "KHH": "Kaohsiung", "TSA": "Taipei", "KWL": "Guilin", "DVO": "Davao",
         "DMM": "Dammam", "PQC": "Phu Quoc", "CJU": "Jeju", "SJO": "San José", "CRK": "Clark", "MRV": "Mineralnye Vody",
         "NAP": "Naples", "VCE": "Venice", "FLR": "Florence", "TRN": "Turin", "GOA": "Genoa", "SVQ": "Seville", "NUE": "Nuremberg", "BEG": "Belgrade", "LCA": "Larnaca", "MLA": "Malta", "CHQ": "Chania", "XIY": "Xi'an", "PTY": "Panama City", "NGO": "Nagoya",
         "OKA": "Okinawa", "OVD": "Asturias", "BAH": "Bahrain", "TRF": "Sandefjord", "SWA": "Shantou", "MDE": "Medellín", "MFM": "Macau", "SID": "Sal", "OGG": "Maui", "FSC": "Figari", "SAL": "San Salvador", "BOG": "Bogotá",
         # typed wrong in the list, or called something else today
         "NAG": "Nagpur", "USH": "Ushuaia", "KLR": "Kalmar", "SOC": "Surakarta", "BFN": "Bloemfontein", "BQS": "Blagoveshchensk", "KOS": "Sihanoukville", "AXD": "Alexandroupoli", "FJR": "Fujairah", "AAE": "Annaba", "ENU": "Enugu", "MGZ": "Myeik", "GRS": "Grosseto",
         "LBS": "Labasa", "AWA": "Hawassa", "PPK": "Petropavl", "LUW": "Luwuk", "TEE": "Tébessa", "KBR": "Kota Bharu", "HLY": "Anglesey", "VCS": "Con Dao", "ARH": "Arkhangelsk", "TRZ": "Tiruchirappalli", "PKN": "Pangkalan Bun", "GBI": "Kalaburagi", "LPQ": "Luang Prabang",
         "SCU": "Santiago de Cuba", "ODS": "Odesa", "VIN": "Vinnytsia", "OZH": "Zaporizhzhia", "WAG": "Whanganui", "AOR": "Alor Setar", "KZO": "Kyzylorda", "EYK": "Beloyarsky", "VNX": "Vilankulo", "DBM": "Debre Markos", "ABK": "Kebri Dahar", "XFN": "Xiangyang", "BWA": "Bhairahawa",
         "BNN": "Brønnøysund", "MJF": "Mosjøen", "UKK": "Ust-Kamenogorsk", "MZR": "Mazar-i-Sharif", "TCR": "Tuticorin", "ROI": "Roi Et", "RIZ": "Rizhao", "HIA": "Huai'an", "XAI": "Xinyang", "SZZ": "Szczecin", "KLU": "Klagenfurt", "JMU": "Jiamusi", "LSG": "Leshan", "WHA": "Wuhu",
         "JMJ": "Lancang", "AZS": "Samaná", "CDT": "Castellón", "VPE": "Ondjiva", "NLV": "Mykolaiv", "JYV": "Jyväskylä", "EBL": "Erbil", "PRN": "Pristina", "SSJ": "Sandnessjøen", "YXJ": "Fort St. John", "MFE": "McAllen", "Shakhristabz": "Shahrisabz"}
# airports whose official name nobody uses
CALLED = {"FCO": "Fiumicino", "CRL": "Charleroi", "JFK": "Kennedy", "YUL": "Trudeau", "YMX": "Mirabel", "YYZ": "Pearson", "YTZ": "City", "DME": "Domodedovo", "SVO": "Sheremetyevo", "VKO": "Vnukovo", "KUF": "", "TFN": "North", "TFS": "South", "NYO": "Skavsta", "IAH": "Intercontinental", "DCA": "Reagan", "HOU": "Hobby", "BHD": "City", "CMH": "", "NLU": "Felipe Ángeles", "TSA": "Songshan", "IEV": "Zhuliany", "GDL": "", "SZZ": "Goleniów", "LYR": "", "INL": "", "HYD": "Rajiv Gandhi", "SNA": "John Wayne", "HOV": "Hovden", "SSJ": "Stokka", "BTR": "Metropolitan", "MFE": "Miller"}

# What the list of airports has wrong (Dec 25, 2026, against airportsdata and our own towns): north and east the wrong way round, a minus left out,
# or still the place from before the airport moved. Luanda's new one was in Nigeria, 2,000 km off.
PLACED = {"FNBJ": (-9.05, 13.51), "VAKP": (16.66, 74.29), "ZWRQ": (38.97, 88.01), "ESOH": (60.02, 13.58), "ESST": (60.16, 12.99), "OIAD": (32.43, 48.4), "DISP": (4.75, -6.66), "VTCN": (18.81, 100.78), "VRQM": (.34, 73.51),
          "ZSQD": (36.36, 120.09), "GQNO": (18.31, -15.97), "ZSYT": (37.66, 120.99), "ZLIC": (38.32, 106.39), "ZSXZ": (34.06, 117.56), "RPML": (8.61, 124.46), "ZBUL": (46.2, 122.01), "ZSDY": (37.51, 118.79), "SLSU": (-19.24, -65.15)}
LANDS = {"DTNH": "TN", "VCRI": "LK", "BKPR": "XK"}  # Enfidha isn't in Spain, Hambantota isn't in Thailand, and Kosovo's letters are others
WAYS_KIND = 3  # goes up when the list has to be made again


def town_of(code, text, land):
    s = re.split(r"\s*[,/(]", text)[0].strip()
    if s == "Roma" and land != "IT":  # one is in Australia
        return s
    if land in ("GR", "ES", "PT", "ID", "IR", "SC", "TC", "HN", "MP", "WF"):  # "Kos Island", "Denpasar-Bali Island"
        s = re.sub(r"(?:-[A-Z]\w+)? Island$", "", s)
    return TOWNS.get(code) or TOWNS.get(s) or s.replace(" De ", " de ")


def short(name, town):
    """What tells two airports of one town apart: Heathrow, Luton, Orly."""
    s = re.sub(r"\([^)]*\)|\b(?:International|Intl|Airport|Aerodrome)\b", " ", name)
    for t in filter(None, (town, re.sub(r" (?:City|Islands?|County|Mine|Oil Field)$", "", town))):  # also "Fort St John" at Fort St. John, and "Iloilo" at Iloilo City
        s = re.sub(r"(?<!\w)" + r"[\s\-–.']*".join(map(re.escape, re.findall(r"\w+", t))) + r"(?!\w)[\s\-–/]*", "", s, flags=re.I)
    return " ".join(re.split(r"\s[-–/]\s|/", s.strip(" -–/"))[0].split())


def get_ways():
    """Once a week: the flight numbers of the world with their airports. Kept by the people of Virtual Radar Server (CC0), copied from ADSB.lol. It becomes a small database here."""
    lists = []
    for n in ("airports", "routes"):
        s, b, _ = get(f"https://vrs-standing-data.adsb.lol/{n}.csv.gz", timeout=90)
        if s != 200:
            raise RuntimeError(f"the list of {n} answered {s}")
        lists.append(csv.DictReader(io.TextIOWrapper(io.BytesIO(gzip.decompress(b) if b[:2] == b"\x1f\x8b" else b), encoding="utf-8-sig", newline="")))
    new = WAYS + ".new"
    if os.path.exists(new):
        os.remove(new)
    c = sqlite3.connect(new)
    try:
        c.executescript("create table ports(code text primary key, iata text, town text, name text, land text, lat real, lon real, ft integer, used integer, several integer default 0) without rowid; create table ways(call text primary key, way text) without rowid;")
        used, n = {}, 0  # used: how many flight numbers an airport has
        for r in lists[1]:
            if r["Callsign"] and "-" in r["AirportCodes"]:
                c.execute("insert or replace into ways values(?, ?)", (r["Callsign"], r["AirportCodes"]))
                for k in set(r["AirportCodes"].split("-")):
                    used[k] = used.get(k, 0) + 1
                n += 1
        for r in lists[0]:
            land = LANDS.get(r["Code"], r["CountryISO2"])
            town, called = town_of(r["IATA"], r["Location"], land), CALLED.get(r["IATA"])
            try:
                lat, lon = PLACED.get(r["Code"]) or (float(r["Latitude"]), float(r["Longitude"]))
                c.execute("insert or replace into ports(code, iata, town, name, land, lat, lon, ft, used) values(?, ?, ?, ?, ?, ?, ?, ?, ?)", (r["Code"], r["IATA"], town, short(r["Name"], town) if called is None else called, land, lat, lon, int(float(r["AltitudeFeet"] or 0)), used.get(r["Code"], 0)))
            except ValueError:
                continue
        c.executescript("create index ways_way on ways(way); create index ports_lat on ports(lat); create index ports_town on ports(town, land);"
                        "update ports set several = 1 where used > 0 and (select count(*) from ports p where p.town = ports.town and p.land = ports.land and p.used > 90) > 1;"
                        f"pragma user_version = {WAYS_KIND};")
        c.commit()
    finally:
        c.close()
    if n < 300000 or len(used) < 2000:
        raise ValueError(f"too few flight numbers: {n}, {len(used)} airports")
    os.replace(new, WAYS)
    Ways.ports.clear()
    say("flight numbers:", n)


def ways_job():
    try:
        old = time.time() - os.path.getmtime(WAYS)
        with contextlib.closing(sqlite3.connect(f"file:{WAYS}?mode=ro", uri=True)) as c:
            if c.execute("pragma user_version").fetchone()[0] != WAYS_KIND:
                old = 1e9
    except (OSError, sqlite3.Error):
        old = 1e9
    if old > 7 * 86400 - 60:
        get_ways()
        usual.clear()
    if not usual:
        usual.update(guess_usual())


class Ways:
    """The list of flight numbers and airports, open for one answer. Without the list it knows nothing, and the page says so."""
    ports = {}  # airports that were looked up before

    def __enter__(self):
        self.c = None
        if os.path.exists(WAYS):
            self.c = sqlite3.connect(f"file:{WAYS}?mode=ro", uri=True, timeout=5)
            self.c.row_factory = sqlite3.Row
        return self

    def __exit__(self, *_):
        if self.c:
            self.c.close()

    def rows(self, sql, *v):
        return self.c.execute(sql, v).fetchall() if self.c else []

    def port(self, code):
        if code not in self.ports and self.c:
            self.ports[code] = next(iter(self.rows("select * from ports where code = ?", code)), None)
        return self.ports.get(code)

    def way(self, call):
        return next((r["way"].split("-") for r in self.rows("select way from ways where call = ?", call)), []) if call else []

    def near(self, lat, lon, most=9):
        """The airport at a place: the nearest one with airlines, or an airfield right there."""
        y, x = most / 111, most / 111 / max(.05, math.cos(math.radians(lat)))
        l = sorted(((km(lat, lon, r["lat"], r["lon"]), r) for r in self.rows("select * from ports where lat between ? and ? and lon between ? and ?", lat - y, lat + y, lon - x, lon + x)), key=lambda q: q[0])
        return next((r for d, r in l if d < most and r["iata"]), None) or next((r for d, r in l if d < 3), None)

    def show(self, r):
        """An airport for the page. name: only where the town has several, they are not easy to tell apart otherwise."""
        if not r:
            return None
        return {"code": r["iata"] or r["code"], "town": r["town"], "name": r["name"] if r["several"] and r["name"] != r["town"] else "", "land": r["land"], "lat": round(r["lat"], 4), "lon": round(r["lon"], 4)}


def bearing(a, b, c, d):
    p, q, w = math.radians(a), math.radians(c), math.radians(d - b)
    return math.degrees(math.atan2(math.sin(w) * math.cos(q), math.cos(p) * math.sin(q) - math.sin(p) * math.cos(q) * math.cos(w))) % 360


def leg_of(ways, p, start=None):
    """(from, to) for a plane, from the list. Numbers are used again and lists get old, so only when the plane really flies that way:
    tested with 136 recorded flights, 125 right, 2 wrong, the others not shown. start: the airport it was seen starting from."""
    call, lat, lon, ft, track, climb = p[1], p[5], p[6], p[7], p[9], p[10]
    way, best = [ways.port(k) for k in ways.way(call)], None
    for a, b in zip(way, way[1:]):
        if not a or not b or a["code"] == b["code"] or (start and km(start["lat"], start["lon"], a["lat"], a["lon"]) > 12):
            continue
        whole, done, left = km(a["lat"], a["lon"], b["lat"], b["lon"]), km(a["lat"], a["lon"], lat, lon), km(lat, lon, b["lat"], b["lon"])
        more, off = done + left - whole, abs((track - bearing(lat, lon, b["lat"], b["lon"]) + 540) % 360 - 180)
        landing, rising = ft < 9000 and climb < -300 and left > 140, ft < 9000 and climb > 300 and done > 140
        end = min(90, .4 * whole)  # near an airport planes turn into every direction
        good = more <= max(min(70, 12 + .35 * whole), .16 * whole) and (off < 70 or left < end or done < end) and not rising
        if (good or (start and more <= .6 * whole)) and not landing and (not best or more / max(whole, 300) < best[0]):
            best = (more / max(whole, 300), a, b)
    return best[1:] if best else (start, None)


def with_ways(rows):
    """The planes, each with the codes of the airports it flies between as far as they are known, and those airports."""
    ports = {}
    try:
        with Ways() as w:
            for p in rows:
                del p[12:]
                q = tracks.get(p[0])  # somebody opened this flight: then it is known where it really started, and here must stand the same as on its card
                a, b = leg_of(w, p, started(w, q[3], q[4], w.way(p[1]))[0] if q and q[1] == p[1] else None)
                if a and b:
                    p += [r["iata"] or r["code"] for r in (a, b)]
                    ports.update({k: w.show(r) for k, r in zip(p[12:], (a, b)) if k not in ports})
    except sqlite3.Error as e:
        wrong("flight numbers", e)
    return rows, ports


def one_track(here, *parts):
    """What was recorded of a plane, one after the other, and as the last point where it is at this moment (here: its row)."""
    points = []
    for j in parts:
        t0, end = float(j.get("timestamp") or 0), points[-1][0] if points else 0
        points += [[t0 + q[0], *q[1:]] for q in j.get("trace") or [] if t0 + q[0] > end]
    if here and (not points or here[11] / 1000 > points[-1][0]):
        points.append([here[11] / 1000, *here[5:10], 0, here[10], {"flight": here[1]}])
    return points


def flown(points):
    """The flights in a track: [those that are over: (points in the air, the point on the ground just before or None, the one just after or None, flight number)], and the one it is on: points, ground before, number."""
    over, cur, ground, call, cut = [], [], None, "", None  # cut: where in cur the last long silence was, as long as no flight number came after it
    feet = lambda q: q[3] if isinstance(q[3], (int, float)) else 1e9  # noqa: E731
    air = lambda l: [[*q[:3], q[3] if isinstance(q[3], (int, float)) else None, q[7] or 0] for q in l]  # noqa: E731

    def end(pts, after=None):
        if pts:
            over.append((air(pts), ground and ground[:3], after and after[:3], call))
    for q in points:
        name = str((q[8] or {}).get("flight") or "").strip() if len(q) > 8 and isinstance(q[8], dict) else ""
        if q[3] == "ground":
            end(cur, q)
            cur, ground, cut = [], q, None
        else:
            if cur:
                p, gap = cur[-1], q[0] - cur[-1][0]
                cut = len(cur) if gap > 600 else cut
                slow = gap > 1200 and km(p[1], p[2], q[1], q[2]) / gap * 3600 < .75 * 1.852 * max(((p[4] or q[4] or 0) + (q[4] or p[4] or 0)) / 2, 120)  # it could have been on the ground meanwhile
                if (q[6] or 0) & 2 or slow:
                    end(cur)
                    cur, ground, cut = [], None, None
                elif name and call and name != call and (cut or (feet(p) < 12000 and feet(q) < 12000)):
                    end(cur[:cut] if cut else cur)
                    cur, ground = cur[cut:] if cut else [], None
            cur.append(q)
        if name:
            call, cut = name, None
    return over, air(cur), ground and ground[:3], call


def last_flight(here, *parts):
    """The flight a plane is on now, out of its track of the last 24 hours. (points in the air, the point on the ground just before, or None)
    here: its row, so where it is at this moment. A track can end with yesterday's flight."""
    return flown(one_track(here, *parts))[1:3]


def started(ways, pts, ground, way, rate=1800):
    """(airport, time, is the time only about right?) of a start, as far as the track tells. rate: feet a minute close to the airport."""
    if not pts:
        return None, None, False
    t, lat, lon, ft, climb = pts[0]
    ft = 1e9 if ft is None else ft
    if ground and t - ground[0] < 300:
        return ways.near(ground[1], ground[2]), t, False
    listed = sorted(((km(lat, lon, r["lat"], r["lon"]), r) for r in map(ways.port, way) if r), key=lambda q: q[0])[:1]  # of two airports close together the one on the list
    a = (listed[0][1] if listed and listed[0][0] < 15 else ways.near(lat, lon, 15)) if ft < 12000 else None
    if a and ft - (a["ft"] or 0) < 4000 and climb > (-200 if len(pts) > 1 else 300):  # the first signal came just after it left the ground
        return a, t - max(0, ft - (a["ft"] or 0)) / rate * 60, False
    a = ground and ways.near(ground[1], ground[2]) or (listed[0][1] if listed and listed[0][0] < 120 else None)
    if a and ft < 16000 and climb > 300 and km(lat, lon, a["lat"], a["lon"]) < 120:
        return a, t - max(0, ft - (a["ft"] or 0)) / rate * 60, True
    return None, None, False


def landed(ways, pts, ground, way):
    """The same for a landing. It is a start backwards, only slower."""
    a, t, about = started(ways, [[-q[0], *q[1:4], -q[4]] for q in pts[:-3:-1]], ground and [-ground[0], *ground[1:]], way[::-1], 750)
    return a, t and -t, about


def bends(pts, most=130, tol=.006):
    """Which points of a way are enough to draw it: only those where it turns, and both ends of every part where nobody heard it. (their numbers, the first ones after such a silence). tol: so many degrees it may be off."""
    if len(pts) < 2:
        return list(range(len(pts))), set()
    gaps = {i for i in range(1, len(pts)) if pts[i][0] - pts[i - 1][0] > 900}
    ends = sorted({0, len(pts) - 1} | gaps | {i - 1 for i in gaps})
    k = math.cos(math.radians(sum(p[1] for p in pts) / len(pts)))

    def keep(tol):
        use, todo = set(ends), list(zip(ends, ends[1:]))
        while todo:
            a, b = todo.pop()
            x0, y0 = pts[a][2] * k, pts[a][1]
            dx, dy = ((pts[b][2] - pts[a][2] + 540) % 360 - 180) * k, pts[b][1] - y0
            n, far, at = dx * dx + dy * dy, 0, 0
            for i in range(a + 1, b):
                px, py = ((pts[i][2] * k - x0 + 180 * k) % (360 * k)) - 180 * k, pts[i][1] - y0
                f = max(0, min(1, (px * dx + py * dy) / n)) if n else 0
                d = math.hypot(px - f * dx, py - f * dy)
                if d > far:
                    far, at = d, i
            if far > tol:
                use.add(at)
                todo += [(a, at), (at, b)]
        return sorted(use)
    use = keep(tol)
    while len(use) > max(most, 2 * len(ends)):
        tol *= 1.7
        use = keep(tol)
    return use, gaps


def thin(pts, most=130):
    """The way it came with fewer points, each with its height, and 1 behind the first one after a silence."""
    use, gaps = bends(pts, most)
    return [pts[i][1:4] + [int(i in gaps)] for i in use]


far_off, far_lock = {}, threading.Lock()  # planes somebody asked for by name or follows: hex -> [row or None, when we asked, when somebody wanted it, is it on the ground?]
far_ask, far_both = threading.Lock(), 0  # far_ask: held while we ask about them; far_both: when we last asked the second source as well
tracks, tracks_lock = {}, threading.Lock()  # hex -> [when we asked, flight number, the way with few points, its first two points, ground]


def newest(hx):
    """The last thing we heard of a plane, from any area."""
    best, t = (far_off.get(hx) or [None])[0], time.time()
    for r in areas():
        if t - r.t < 900:
            for p in r.planes:
                if p[0] == hx and (not best or p[11] > best[11]):
                    best = p
    return best if best and t - best[11] / 1000 < 900 else None


def about_one(s, path):
    """A question about single planes to one source. None: not now, its requests for that are used up."""
    url = s.url.split("/v2/")[0] + path
    if time.time() < max(s.rest, s.shut.get(kind_in(url), 0)) or not s.may(ONE):
        return None
    return s.fetch(url, ONE, True)


def anywhere(kind, names, fair=None, enough=lambda rows, down: rows, both=True):
    """Planes wherever they are, by their flight number on the radio (callsign), their registration (reg) or their own number (hex): (those in the air by their number, the numbers of those on the ground). None: nobody can be asked right now.
    Our first source hears more of them. The second one is asked too when that wasn't enough (both), as long as it has plenty left: it is needed for the ways they came."""
    if fair and not fair():
        return None
    rows, down, heard, broken = {}, set(), False, None
    for s in list(SOURCES):
        if heard and (not both or s.n[ONE] > .6 * s.ones):
            break
        for k in range(0, len(names), s.names):
            try:
                j = about_one(s, f"/v2/{kind}/" + ",".join(names[k:k + s.names]))
            except Exception as e:  # noqa: BLE001 - then the next one
                broken = e
                break
            if j is None:
                break
            j, heard = {"ac": [j]} if "hex" in j else j, True  # asked for one plane, FlyItalyADSB sends just that one
            for p in slim(j, time.time()):
                rows.setdefault(p[0], p)
            down |= {str(a.get("hex", "")).lower() for a in j.get("ac") or [] if a.get("alt_baro") == "ground"}
            if enough(rows, down):
                return rows, down
    if broken and not heard:
        raise broken
    return (rows, down) if heard else None


def recorded(p):
    """The flight a plane is on out of what was recorded of it: (its points, the point on the ground before). None: not now."""
    first, last, broken = SOURCES[0], SOURCES[-1], None
    try:
        j = about_one(last, "/1/trace/full/" + p[0])
        if j is not None:
            pts, ground = last_flight(p, j)
            if len(pts) < 2:  # written before this flight began: the newest part is kept separately
                pts, ground = last_flight(p, j, about_one(last, "/1/trace/recent/" + p[0]) or {})
            if len(pts) > 1 or first is last:
                return pts, ground
    except Exception as e:  # noqa: BLE001 - then the other one
        broken, j = e, None
        wrong("track", e)
    if first is not last:
        t, days = p[11] / 1000, []
        try:
            for n in (0, 1):  # it keeps one file for each day by the clock of Greenwich
                k = about_one(first, f"/v2/history/{p[0]}/{datetime.fromtimestamp(t - n * 86400, timezone.utc):%Y-%m-%d}")
                if k is None:
                    break
                days.insert(0, k)
                pts, ground = last_flight(p, *days)
                if ground or len(pts) > 1 and pts[0][0] % 86400 > 900:  # it took off today
                    break
        except Exception as e:  # noqa: BLE001 - then with what is there
            wrong("track", e)
        if days:
            return pts, ground
    if broken:
        raise broken
    return (pts, ground) if j is not None else None


def track_of(p, ip):
    """The points of the flight a plane is on, asked for once per flight and again after 25 minutes."""
    if not tracks_lock.acquire(timeout=8):  # one after the other: two people who tap the same plane need it only once
        return None
    try:
        old, t = tracks.get(p[0]), time.time()
        if old and old[1] == p[1] and t - old[0] < 1500:
            return old
        try:
            got = recorded(p) if not ip or fair_for(ip, 40, 10, "track ")() else None
        except Exception as e:  # noqa: BLE001 - then without it
            wrong("track", e)
            got = None
        if not got:
            return old if old and old[1] == p[1] else None
        if len(tracks) > 600:
            for k in sorted(tracks, key=lambda k: tracks[k][0])[:200]:
                del tracks[k]
        pts, ground = got
        tracks[p[0]] = [t, p[1], thin(pts), pts[:2], ground]
        return tracks[p[0]]
    finally:
        tracks_lock.release()

def flight(hx, ip=""):
    """From where, to where, since when and the way it came. What isn't known is missing."""
    if hx in hidden:
        return None
    p = newest(hx) or (flights([hx], ip) and newest(hx))
    if not p:
        return None
    q = track_of(p, ip) if not hx.startswith("~") else None
    with Ways() as w:
        a, up, about = started(w, q[3], q[4], w.way(p[1])) if q else (None, None, False)
        a, b = leg_of(w, p, a)
        return {"now": int(time.time() * 1000), "call": p[1], "from": w.show(a), "to": w.show(b), "up": int(up * 1000) if up else None, "about": about, "later": not q and not hx.startswith("~"), "way": [[round(x[0], 4), round(x[1], 4), x[2], x[3]] for x in q[2]] if q else []}


def keep_far(rows, t):
    with far_lock:
        if len(far_off) > 3000:
            for k in sorted(far_off, key=lambda k: far_off[k][2])[:1000]:
                del far_off[k]
        for p in rows:
            far_off[p[0]] = [p, t, t, False]


def flights(hexes, ip=""):
    """The planes somebody follows. Everybody's are asked for in one question: every three minutes, every minute when one is low, less often when most of a day's requests are used."""
    global far_both
    t = time.time()
    left = max((1 - s.n[ONE] / max(1, s.ones) for s in SOURCES if t >= s.rest), default=0)
    slow = 1 if left > .5 else 2 if left > .2 else 4
    heard = lambda h: (newest(h) or [0] * 12)[11] / 1000  # noqa: E731
    pause = lambda h: slow * (60 if (newest(h) or [99999] * 8)[7] < 12000 else 180)  # noqa: E731
    with far_lock:
        for h in hexes:
            far_off.setdefault(h, [None, 0, 0, False])[2] = t
        old = [h for h in hexes if h not in hidden and max(heard(h), far_off[h][1]) <= t - pause(h) * .8]
        ask = sorted((h for h, q in far_off.items() if t - q[2] < 400 * slow and h not in hidden), key=lambda h: far_off[h][1])[:150] if old else []
    if ask and far_ask.acquire(blocking=False):  # while somebody else asks, what we know has to do
        try:
            both = t - far_both > 480  # over the sea nobody hears them, so the second one is asked now and then
            got = anywhere("hex", ask, fair_for(ip, 90, 4, "far ") if ip else None, lambda rows, down: all(h in rows or h in down for h in ask), both)
            far_both = t if both else far_both
            if got:
                with far_lock:
                    for h in ask:
                        q = far_off.setdefault(h, [None, 0, t, False])
                        q[0], q[1], q[3] = got[0].get(h) or q[0], time.time(), h in got[1]
        except Exception as e:  # noqa: BLE001 - next time
            wrong("followed planes", e)
        finally:
            far_ask.release()
    down = [h for h in hexes if (far_off.get(h) or [0] * 4)[3]]
    lost = [h for h in hexes if h not in down and (far_off.get(h) or [0] * 4)[1] > heard(h) + 90]  # asked, and nobody heard them
    rows, ports = with_ways([p[:12] for p in (newest(h) for h in hexes if h not in hidden) if p])
    return {"now": int(time.time() * 1000), "list": rows, "ports": ports, "down": down, "lost": lost, "wait": int(min(map(pause, hexes), default=180) * 1000)}


asked_for, REG = {}, re.compile(r"^(?:[A-Z0-9]{1,3}-[A-Z0-9]{2,5}|N[1-9]\d{0,4}[A-Z]{0,2})$")


def names_of(s):
    """What a flight can be called on the radio: RO391 is ROT391 there, U2 8012 is EZY8012, EJU8012 or EZS8012."""
    m, out = re.match(r"^([A-Z]\d|\d[A-Z]|[A-Z]{2})0*(\d{1,4})([A-Z]?)$", s), [s]
    return out + [k + m[2] + m[3] for k in LINES.get(m[1], ())] if m else out


def find(text, ip=""):
    """Planes in the air with this flight number or registration. like: others of the same airline on the same way, for airlines that use other numbers on the radio."""
    s = re.sub(r"[^A-Z0-9\-]", "", text.upper())[:12]
    s = "".join(s.split("-")) if re.match(r"^([A-Z]\d|\d[A-Z]|[A-Z]{2})-\d{1,4}[A-Z]?$", s) and s[:2] in LINES else s  # RO-391 is a flight, YR-BGA a plane
    if len(s) < 3 or not re.search(r"[A-Z]", s) or not re.search(r"\d|-", s):
        raise ValueError("number")
    t = time.time()
    old = asked_for.get(s)
    if old and t - old[0] < 45:
        return old[1]
    calls, fair = names_of(s.replace("-", "")), fair_for(ip, 60, 10, "find ") if ip else None
    out = {"list": [], "like": [], "from": None, "to": None, "ok": True}

    bare = lambda call: re.sub(r"^([A-Z]{3})0+(?=\d)", r"\1", call)  # noqa: E731 - DAL012 and DAL12 are the same

    def look(names, kind="callsign", others=()):
        """The planes with one of these names. others: flights that weren't meant, but could help. FlyItalyADSB knows more airlines than our list, so whatever isn't one of those is the right one."""
        have = {p[0]: p for r in areas() if t - r.t < 45 for p in r.planes if p[1] in calls or p[2].upper() == s}
        if not have:
            got = anywhere(kind, names, fair, lambda rows, down: any(bare(p[1]) not in others for p in rows.values()))
            if not got:
                out["ok"] = False
                return []
            have = got[0]
            keep_far(have.values(), time.time())
        return [p for p in have.values() if p[0] not in hidden]
    try:
        if REG.match(s):
            out["list"] = look([s], "reg")[:12]
        else:
            with Ways() as w:
                call, same = next((k for k in calls if w.way(k)), None), []
                if call:
                    way = w.way(call)
                    line = set(sum((v for v in LINES.values() if call[:3] in v and len(v) < 4), [])) | {call[:3]}
                    same = [r["call"] for r in w.rows("select call from ways where way = ?", "-".join(way)) if r["call"][:3] in line and r["call"] not in calls][:100 - len(calls)]
                others = {bare(c) for c in same}
                have = look(calls + same, others=others)
                out["list"] = [p for p in have if bare(p[1]) not in others][:12]
                if call and not out["list"] and out["ok"]:
                    out["from"], out["to"] = w.show(w.port(way[0])), w.show(w.port(way[-1] if way[-1] != way[0] else way[-2]))
                    out["like"] = [p for p in have if leg_of(w, p)[1]][:12]  # only those really on that way
    except (RuntimeError, OSError) as e:
        wrong("search", e)
        out["ok"] = False
    if len(asked_for) > 2000:
        asked_for.clear()
    rows, out["ports"] = with_ways([p[:12] for p in out["list"] + out["like"]])
    out["list"], out["like"] = rows[:len(out["list"])], rows[len(out["list"]):]
    if out["ok"]:
        asked_for[s] = (t, out)
    return out


# ---------------------------------------------------------------- reminders
def reminder(q):
    """A calendar file for something to see: t and e in seconds, a: what, b: more about it. All of it comes with the question, and nothing is written down.
    Nobody should lead others into a trap with a file from here, so a link loses its form (evil.com becomes evil. com), and addresses and phone numbers are refused in a and left out with the rest of b."""
    start, end, now = int(q["t"]), int(q["e"]), time.time()
    a, b = (re.sub(r"[\x00-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]", "", re.sub(r"\s+", " ", q.get(k, ""))).strip()[:n] for k, n in (("a", 100), ("b", 400)))
    a, b = (re.sub(r"(?<=\w)\.(?=[^\W\d_]{2})", ". ", x) for x in (a, b))
    trap = re.compile(r"//|@|\d{7}|\+\d")
    if not a or trap.search(a) or not 0 < end - start <= 86400 or abs(start - now) > 400 * 86400:
        raise ValueError("reminder")
    if trap.search(b):
        b = ""
    host, safe = our_host() or "localhost", lambda s: re.sub(r"([,;\\])", r"\\\1", s)
    when = [time.strftime("%Y%m%dT%H%M%SZ", time.gmtime(t)) for t in (start, end, now)]
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Oradaro//EN", "X-WR-CALNAME:Oradaro", "BEGIN:VEVENT",
             f"UID:{hashlib.sha256(f'{start} {a}'.encode()).hexdigest()[:24]}@{host}",  # the same one again when somebody taps twice
             f"DTSTAMP:{when[2]}", f"DTSTART:{when[0]}", f"DTEND:{when[1]}", f"SUMMARY:{safe(a)}", "DESCRIPTION:" + (safe(b) + r"\n\n" if b else "") + f"https://{host}/",
             "BEGIN:VALARM", "TRIGGER:-PT10M", "ACTION:DISPLAY", f"DESCRIPTION:{safe(a)}", "END:VALARM", "END:VEVENT", "END:VCALENDAR"]
    out = b""
    for line in lines:  # no line longer than 75 bytes, the rest goes on in the next one behind a space
        n = 0
        for c in (ch.encode() for ch in line):
            if n + len(c) > 74:
                out, n = out + b"\r\n ", 1
            out, n = out + c, n + len(c)
        out += b"\r\n"
    return out


# ---------------------------------------------------------------- clouds
sky_over, sky_over_lock = {}, threading.Lock()  # (lat, lon) -> [good until, last modified, answer]


def our_host():
    """The first address in hosts.txt."""
    try:
        with open(os.path.join(DIR, "site", "hosts.txt")) as f:
            return f.readline().strip()
    except OSError:
        return ""


def our_name():
    """MET Norway wants to know which website is asking."""
    host = our_host()
    return f"{AGENT} https://{host}" if host else AGENT


def clouds(lat, lon):
    """t: [[time, clouds %, fog %, high clouds %], ...] by the hour, h: how high the land lies there, in metres. Asked here and not by the visitor's own device, so that MET Norway doesn't get to know visitors."""
    k, t = (round(lat, 1) + 0., round(lon, 1) + 0.), time.time()
    with sky_over_lock:
        old = sky_over.get(k)
    if old and old[0] > t:
        return old[2]
    h = {"User-Agent": our_name(), **({"If-Modified-Since": old[1]} if old and old[1] else {})}
    s, b, h = get(f"https://api.met.no/weatherapi/locationforecast/2.0/complete?lat={k[0]:.1f}&lon={k[1]:.1f}", h, 12)
    if s == 304 and old:
        text = old[2]
    elif s == 200:
        rows = []
        said = json.loads(b)
        for q in said["properties"]["timeseries"][:72]:
            d = q["data"]["instant"]["details"]
            if "cloud_area_fraction" in d:
                rows.append([int(datetime.fromisoformat(q["time"].replace("Z", "+00:00")).timestamp() * 1000), round(d["cloud_area_fraction"]), round(d.get("fog_area_fraction") or 0), round(d.get("cloud_area_fraction_high") or 0)])
        height = (said.get("geometry") or {}).get("coordinates") or []  # longitude, latitude, metres above the sea
        text = json.dumps({"t": rows, "h": round(height[2]) if len(height) > 2 else 0}, separators=(",", ":")).encode()
    else:
        raise RuntimeError(f"MET Norway answered {s}")
    try:
        until = max(t + 600, min(t + 7200, parsedate_to_datetime(h.get("Expires")).timestamp() + (hash(k) % 60)))
    except (TypeError, ValueError):
        until = t + 1800
    with sky_over_lock:
        if len(sky_over) > 4000:
            for q in sorted(sky_over, key=lambda q: sky_over[q][0])[:1000]:
                del sky_over[q]
        sky_over[k] = [until, h.get("Last-Modified"), text]
    return text


# ---------------------------------------------------------------- satellites and rockets
KINDS = ["other", "station", "internet", "navigation", "weather", "photos", "phone", "tv", "military", "science", "rocket"]
# What a satellite is for, as far as its name tells. The order counts. The same list is in tools/pack-live.mjs.
RULES = [(re.compile(a), KINDS.index(b)) for a, b in [
    (r"^(ISS \(|CSS \(|SHENZHOU|TIANZHOU|SOYUZ|PROGRESS|CREW DRAGON|DRAGON|CYGNUS|POISK|NAUKA|TIANHE|WENTIAN|MENGTIAN|HAVEN|STARLINER|HTV)", "station"),
    (r" R/B", "rocket"),
    (r"^(STARLINK|ONEWEB|KUIPER|LEO-\d{4}|AMAZON(?!AS|IA)|QIANFAN|HULIANWAN|GUOWANG|SPACEMOBILE|BLUEBIRD|O3B|RASSVET|ASTRANIS|HYLAS|JUPITER|SKY MUSTER|VIASAT|EUTELSAT K)", "internet"),
    (r"^(NAVSTAR|GPS|GSAT0|GALILEO|BEIDOU|IRNSS|NVS|QZS)|GLONASS|\(GALILEO|COSMOS \d+ \(7", "navigation"),
    (r"^(NOAA|GOES|METEOSAT|METOP|HIMAWARI|FENGYUN|METEOR-M|ELEKTRO|INSAT-3D|JPSS|SUOMI|DMSP|MTG|MSG|EWS|TIANMU|YUNYAO|YUNHAI|GEMS|ARKTIKA-M|ARCTIC WEATHER|TOMORROW-|WSF-M)", "weather"),
    (r"^(FLOCK|SKYSAT|PELICAN|TANAGER|WORLDVIEW|LEGION|GEOEYE|PLEIADES|SPOT|LANDSAT|SENTINEL|ICEYE|CAPELLA|UMBRA|JILIN|GAOFEN|SUPERVIEW|NUSAT|RESURS|KOMPSAT|CARTOSAT|TERRA$|AQUA$|RADARSAT|TERRASAR|TANDEM|COSMO-SKYMED|SAOCOM|ALOS|BIOMASS|BLACKSKY|GLOBAL-|AMAZONIA|BEIJING-|ZIYUAN|HUANJING|KANOPUS-V|GOKTURK|GRUS|PRISMA$|ENMAP|EROS |DUBAISAT|KHALIFASAT|MOHAMMED VI|PERUSAT|SSOT$|VNREDSAT|THEOS|KAZEOSAT|RESOURCESAT|CBERS|TIANHUI|SPACEEYE|NEONSAT|IRIDE|HOTSAT|BALKAN|STRIX|QPS-SAR|CSG-|PAZ$|RCM-|NISAR$|NOVASAR|RISAT|PIESAT|LUDI TANCE)", "photos"),
    (r"^(IRIDIUM|GLOBALSTAR|ORBCOMM|INMARSAT|THURAYA|GONETS|SPACEBEE|TIANQI(?!N)|KINEIS|ASTROCAST|LYNK|TIANTONG|GEESAT|SATELIOT|FOSSASAT|HUBBLE|SKYTERRA|TERRESTAR|CONNECTA IOT)", "phone"),
    (r"^(INTELSAT|EUTELSAT|SES|ASTRA|HOTBIRD|HOT BIRD|TELSTAR|ECHOSTAR|DIRECTV|GALAXY|AMC|NSS|TURKSAT|ARABSAT|NILESAT|HISPASAT|AMAZONAS|JCSAT|ASIASAT|APSTAR|CHINASAT|ZHONGXING|EXPRESS|YAMAL|THOR|HELLAS|BULGARIASAT|ANIK|NIMIQ|SIRIUS|XM-|SXM-|STAR ONE|BSAT|KOREASAT|MEASAT|THAICOM|OPTUS|SUPERBIRD|YAHSAT|AL YAH|ES.HAIL|AZERSPACE|RASCOM|BADR|VINASAT|AMOS-|ABS-|GSAT-\d|TELKOM|NUSANTARA|ARSAT-|TKSAT|KAZSAT|ALCOMSAT|NIGCOMSAT|ANGOSAT|BANGABANDHU|BELINTERSAT|LAOSAT|PAKSAT|QUETZSAT|SKY MEXICO|HORIZONS)", "tv"),
    (r"^(USA |COSMOS(?! \d+ \(ETALON)|YAOGAN|SHIYAN|SHIJIAN|SJ-|SBIRS|AEHF|WGS|MUOS|LUCH(?!-5[ABV])|HELIOS \d|CSO|SICRAL|SYRACUSE|SKYNET|OFEQ|SDA|PRAETORIAN SDA|TRANCHE|NROL|TJS|GSSAP|UFO |FLTSATCOM|SPAINSAT|COMSATBW|SAR-LUPE|MERIDIAN|HBTSS|SBSS|TACSAT|LES-|OPS )|\(USA \d", "military"),
    (r"^(HST|CHEOPS|XMM|CXO|CHANDRA|SWIFT|FERMI|FGRST|TESS|NUSTAR|IXPE|INTEGRAL|HINODE|SDO|IRIS$|XRISM|HXMT|ASTROSAT|SMAP|SMOS|CRYOSAT|ICESAT|GRACE|JASON|SWOT|AEOLUS|EARTHCARE|OCO|PACE$|EINSTEIN|SVOM|ACS3|AJISAI|LAGEOS|LARES|LARETS|STARLETTE|STELLA|WESTPAC|SPHEREX|PROBA|CALSPHERE|LCS|RIGIDSPHERE|THEMIS|MMS |POLAR$|TIMED|SORCE|AURA$|GPM|DAMPE|XPOSAT|ASO-S|SMILE$|PUNCH|TRACERS|EZIE|SCISAT|ASTRO-H|ARASE|HISAKI|REIMEI|CASSIOPE|CFOSAT|ZHANGHENG|TANSAT|GOSAT|MICROCARB|TIANQIN|MATS$|PANDORA$|SWARM|ENVISAT|MIDORI|SARAL)|\(ETALON", "science"),
]]


def kind_of(name, laps):
    """laps: how often a day it goes round. A television satellite does it once, whatever else has such a name isn't one."""
    return next((k for r, k in RULES if r.search(name) and (KINDS[k] != "tv" or .9 < float(laps) < 1.1)), 0)


def half_up(v):
    return math.floor(v + .5)  # as the page's own packer rounds


def navigation(o):
    return KINDS[kind_of(o["OBJECT_NAME"], o["MEAN_MOTION"])] == "navigation"


def sign_of(o, gps, others):
    """What the page reads behind the name of a navigation satellite that no phone uses now: [-] no longer in use, [S] not yet, [B] and [P] kept for something else.

    gps: the numbers of the GPS satellites in use, None when nobody told us. others: number -> sign, from the catalogue, see get_about().
    """
    if re.match(r"NAVSTAR|GPS", o["OBJECT_NAME"]):
        if not gps or int(o["NORAD_CAT_ID"]) in gps:
            return ""
        return " [S]" if int(o["OBJECT_ID"][:4]) >= datetime.now(timezone.utc).year - 1 else " [-]"
    sign = others.get(o["NORAD_CAT_ID"]) if navigation(o) else None
    return f" [{sign}]" if sign else ""


def pack_sats(active, visual, now, gps=None, others={}):  # noqa: B006 - it is only read
    """The satellites as the page reads them (see pack.js): numbers column by column, then names."""
    rows, bright = {}, set()
    for text, mark in ((active, False), (visual, True)):
        for o in csv.DictReader(io.StringIO(text)):
            if not o.get("MEAN_MOTION"):
                raise ValueError("not satellite data: " + text[:120])
            rows[o["NORAD_CAT_ID"]] = o
            if mark:
                bright.add(o["NORAD_CAT_ID"])
    if len(rows) < 8000 or len(bright) < 60:
        raise ValueError(f"too few satellites: {len(rows)}, {len(bright)}")
    ms = {}
    for k, o in rows.items():
        t = datetime.fromisoformat(o["EPOCH"][:26]).replace(tzinfo=timezone.utc)
        ms[k] = int(t.timestamp()) * 1000 + t.microsecond // 1000
    use = sorted((k for k in rows if -14 < (now * 1000 - ms[k]) / 864e5 < 21), key=int)
    return in_columns(rows, use, ms, bright, now, lambda o: sign_of(o, gps, others)), [rows[k] for k in use]


def in_columns(rows, use, ms, bright, now, sign):
    """rows: number -> what CelesTrak says. use: which of them, ms: how old each orbit is."""
    n, base = len(use), min(ms[k] for k in use) // 1000 - 10
    col = lambda v, f="I": b"".join(bytes(struct.pack("<" + f * n, *v)[k::4]) for k in range(4))  # noqa: E731
    num = lambda name, m: col([half_up(float(rows[k][name]) * m) for k in use])  # noqa: E731
    body = [b"SKY1", struct.pack("<III", n, int(now), base), col([int(k) for k in use]), col([half_up((ms[k] - base * 1000) / 10) for k in use]),
            num("MEAN_MOTION", 1e8), num("ECCENTRICITY", 1e8), num("INCLINATION", 1e4), num("RA_OF_ASC_NODE", 1e4), num("ARG_OF_PERICENTER", 1e4), num("MEAN_ANOMALY", 1e4), col([float(rows[k]["BSTAR"]) for k in use], "f"),
            bytes((128 if k in bright else 0) | kind_of(rows[k]["OBJECT_NAME"], rows[k]["MEAN_MOTION"]) for k in use), "\n".join(rows[k]["OBJECT_NAME"].strip() + sign(rows[k]) + "\t" + rows[k]["OBJECT_ID"] for k in use).encode()]
    return b"".join(body)


def tell_stations(rows):
    """The two space stations in a small file of their own, for a page that needs no other satellite."""
    two = {o["NORAD_CAT_ID"]: o for o in rows if o["NORAD_CAT_ID"] in ("25544", "48274")}
    if two:
        ms = {k: int(datetime.fromisoformat(o["EPOCH"][:26]).replace(tzinfo=timezone.utc).timestamp() * 1000) for k, o in two.items()}
        put(os.path.join(LIVE, "stations.gz"), gzip.compress(in_columns(two, sorted(two), ms, set(two), time.time(), lambda o: ""), 9, mtime=0))


def small(name, what=None):
    """A short list on the disk. With `what` it is written, without it is read; None: there is none yet."""
    path = os.path.join(DIR, name + ".json")
    if what is not None:
        return put(path, json.dumps(what).encode())
    try:
        with open(path) as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def gps_in_use():
    """The numbers of the GPS satellites that phones can use now. CelesTrak's list of them is right sooner than its catalogue. When it doesn't answer, the list of last time counts."""
    try:
        s, b, _ = get("https://celestrak.org/NORAD/elements/gp.php?GROUP=gps-ops&FORMAT=csv", timeout=60)
        use = [int(o["NORAD_CAT_ID"]) for o in csv.DictReader(io.StringIO(b.decode("utf-8", "replace")))] if s == 200 else []
        if 24 <= len(use) <= 40:
            small("gps", use)
        else:
            say("GPS satellites in use: CelesTrak answered", s, "with", len(use))
    except (OSError, ValueError, KeyError) as e:
        say("GPS satellites in use:", e)
    return small("gps")


def get_sats():
    f = "https://celestrak.org/NORAD/elements/gp.php?GROUP={}&FORMAT=csv"
    text = []
    for g in ("active", "visual"):
        s, b, _ = get(f.format(g), timeout=90)
        if s != 200:
            raise RuntimeError(f"CelesTrak answered {s}: {b[:80]!r}")
        text.append(b.decode("utf-8", "replace"))
    raw, rows = pack_sats(*text, time.time(), gps_in_use(), small("rests") or {})
    put(os.path.join(LIVE, "sats.gz"), gzip.compress(raw, 9, mtime=0))
    put(os.path.join(DIR, "sats.json.gz"), gzip.compress(json.dumps(rows).encode(), 6))
    sky.load(rows)
    tell_stations(rows)
    say("satellites:", len(rows))


MONTH = {m: i + 1 for i, m in enumerate("jan feb mar apr may jun jul aug sep oct nov dec".split())}
DATED = re.compile(r"\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? (\d{1,2})(?:st|nd|rd|th)?\b(?!:)(?:,? (20\d\d))?(?:,? (?:at )?(\d{1,2}):(\d\d))?", re.I)
PLANS = re.compile(r"\b(launch|target|delay|net|slip|mov|postpon|resched|schedul|t-0|now|earl|scrub)", re.I)
STOPS = re.compile(r"\bhold(?:s|ing)?\b|\babort|\bstand(?:s|ing)? down|\bstood down|\bstopp?ed|\bpaused?\b|\bscrub", re.I)
HOLDS = re.compile(r"\bhold(?:s|ing)? for (?!an?\b|the\b|now\b|at\b|about\b|up\b|t-|[^ ]*\d)([^.;(\[]{3,140})", re.I)
NEWTIME = re.compile(r"\bgo for\b|\bnew t-?0\b|\bt-?0 (?:is |now |at |set|moved)|\bresum", re.I)
REASON = re.compile(r"\b(?:due to|because of|owing to|caused by)\s+([^.;(\[]{3,140})", re.I)


def planned(comment, made):
    """The launch date a note speaks of, in seconds, and whether it names the minute too. None when it names no day."""
    m = PLANS.search(comment) and DATED.search(comment)
    if not m:
        return None
    y = int(m[3] or made.year)
    try:
        d = datetime(y, MONTH[m[1].lower()], int(m[2]), int(m[4] or 0), int(m[5] or 0), tzinfo=timezone.utc)
    except ValueError:
        return None
    if not m[3] and (made - d).days > 180:
        d = d.replace(year=y + 1)
    return d.timestamp(), bool(m[4])


def story(r, log):
    """What happened to the date of a launch: the first day it was planned for, and the last reason given for a delay (part: which only explains the smaller part of it). log: (seen, date, exact) as this helper saw it."""
    net, day = datetime.fromisoformat(r["net"].replace("Z", "+00:00")).timestamp(), 86400
    old, why = [], None
    for u in sorted((u for u in r.get("updates") or [] if u.get("comment") and u.get("created_on")), key=lambda u: u["created_on"]):
        made = datetime.fromisoformat(u["created_on"].replace("Z", "+00:00"))
        p, m = planned(u["comment"], made), REASON.search(u["comment"])
        if p and -day < p[0] - made.timestamp() < 15 * day and net - made.timestamp() < 45 * day:  # what is planned months ahead always moves
            old.append((made.timestamp(), *p))
        if m and re.search(r"delay|scrub|slip|postpon|hold|stand|abort|no earlier|net\b|mov|resched|now", u["comment"], re.I):
            why = {"told": int(made.timestamp() * 1000), "why": re.sub(r"\s+", " ", m[1]).strip(" ,")}
    old += [(s, d, e in ("SEC", "MIN")) for s, d, e in log if e in ("SEC", "MIN", "HR", "DAY")]
    if not old or (r.get("net_precision") or {}).get("abbrev") not in ("SEC", "MIN", "HR", "DAY"):
        return {}
    first = min(old)
    late = net - first[1] if first[2] else (net // day - first[1] // day) * day
    out = {"first": int(first[1] * 1000), "sharp": first[2]}
    if late >= (600 if first[2] else day):
        out["late"] = int(late)
        if why and why["told"] / 1000 > first[0]:
            out.update(why)
            was = max((o for o in old if o[0] < why["told"] / 1000 - 1800), default=first)  # what was planned just before this reason came up
            if (net - was[1] if was[2] else (net // day - was[1] // day) * day) < late / 2:
                out["part"] = True  # most of the delay was there already, so this is only the last of the reasons
    return out


def stopped(r):
    """Why the countdown stands still. The source has no field for it and only says so in its news, like "Hold due to aircraft in range."."""
    end = None
    for u in sorted((u for u in r.get("updates") or [] if u.get("comment") and u.get("created_on")), key=lambda u: u["created_on"], reverse=True):
        said, made = u["comment"], datetime.fromisoformat(u["created_on"].replace("Z", "+00:00"))
        end = end or made.timestamp() - 6 * 3600
        if made.timestamp() < end:
            break
        if STOPS.search(said):
            m = REASON.search(said) or HOLDS.search(said)
            if m:
                return re.sub(r"\s+", " ", m[1]).strip(" ,")
        elif NEWTIME.search(said) or planned(said, made):  # what was said before a new time is about an earlier stop
            break
    return ""


def videos(r):
    """Where one can watch it: the makers' own broadcast first, then others that can be shown inside the page."""
    out = []
    for v in r.get("vid_urls") or []:
        u = v.get("url") or ""
        if not re.match(r"https://[\w.-]+/", u):
            continue
        kind = ((v.get("type") or {}).get("name") or "").lower()
        yt = re.match(r"https://(?:www\.|m\.)?(?:youtube\.com/(?:watch\?(?:.*&)?v=|live/|embed/)|youtu\.be/)([\w-]{11})", u)
        at = v.get("start_time")
        out.append({"u": u[:300], "who": (v.get("publisher") or "")[:60], "own": "official" in kind and "unofficial" not in kind, "live": bool(v.get("live")), "yt": yt[1] if yt else "",
                    "at": int(datetime.fromisoformat(at.replace("Z", "+00:00")).timestamp() * 1000) if at else 0})
    return sorted(out, key=lambda v: (not v["own"], not v["yt"]))[:4]


def sentences(s, most):
    """As many whole sentences as fit."""
    s = re.sub(r"\s+", " ", s or "").strip()
    if len(s) <= most:
        return s
    cut = max((m.end() for m in re.finditer(r"[.!?](?= [A-Z0-9])", s[:most + 1])), default=0)
    return s[:cut] if cut > 40 else s[:s.rfind(" ", 0, most)] + "\u2026"


def on_board(s):
    """The description of the cargo without the notes of its authors about what they don't know."""
    s = re.sub(r"\s+", " ", s or "").strip()
    s = re.sub(r"^Note: .*?(?:TBC|TBD|confirmed|uncertain)[^.]*\.\s*", "", s)
    return "" if re.fullmatch(r"(Details|Payload)?[ \w]*TBD\.?", s, re.I) else sentences(s, 300)


def slim_launch(r, log=()):
    pad = r.get("pad") or {}
    loc = pad.get("location") or {}
    g = lambda a, b: (r.get(a) or {}).get(b) or ""  # noqa: E731
    t = datetime.fromisoformat(r["net"].replace("Z", "+00:00"))
    c = (r.get("rocket") or {}).get("configuration") or {}
    x = {"n": r["name"], "id": r.get("launch_designator") or None, "uid": r.get("id") or "", "t": int(t.timestamp() * 1000), "exact": g("net_precision", "abbrev"), "state": g("status", "abbrev"),
         "rocket": c.get("full_name") or "", "by": g("launch_service_provider", "name"), "from": loc.get("name") or "", "pad": pad.get("name") or "",
         "lat": round(float(pad["latitude"]), 3), "lon": round(float(pad["longitude"]), 3), "what": on_board(g("mission", "description")), "orbit": ((r.get("mission") or {}).get("orbit") or {}).get("name") or ""}
    if r.get("failreason"):
        x["fail"] = sentences(r["failreason"], 300)
    if "updates" in r:  # the long answer
        x.update(story(r, log), vid=videos(r))
        why = x["state"] == "Hold" and stopped(r)
        if why:
            x["stop"] = why
        k = {"tall": c.get("length"), "kg": c.get("leo_capacity"), "far": c.get("gto_capacity"), "done": c.get("total_launch_count"), "good": c.get("successful_launches"), "since": (c.get("maiden_flight") or "")[:4]}
        x["rk"] = {a: v for a, v in k.items() if v}
        cores = [s for s in (r.get("rocket") or {}).get("launcher_stage") or [] if s.get("launcher_flight_number")]
        if cores:
            l = cores[0].get("landing") or {}
            x["core"] = {"n": len(cores), "flight": cores[0]["launcher_flight_number"], "land": bool(l.get("attempt")), "at": ((l.get("landing_location") or {}).get("name") or "")[:60] if l.get("attempt") else "", "ok": l.get("success")}
    return x


past_launches, asked_launches = {"t": 0, "list": []}, []
LOG = os.path.join(DIR, "launch_log.json")  # which date each launch had when: [seen, date, how exact]


def get_launches():
    f = "https://ll.thespacedevs.com/2.3.0/launches/{}"

    def ask(q, use):
        s, b, _ = get(f.format(q), timeout=60)
        if s != 200:
            raise RuntimeError(f"Launch Library answered {s}")
        out = []
        for r in json.loads(b)["results"]:
            try:
                out.append(use(r))
            except (KeyError, TypeError, ValueError):
                continue
        return out
    try:
        with open(LOG) as h:
            log = json.load(h)
    except (OSError, ValueError):
        log = {}
    now = time.time()

    def seen(r):
        net, sharp, l = int(datetime.fromisoformat(r["net"].replace("Z", "+00:00")).timestamp()), (r.get("net_precision") or {}).get("abbrev") or "", log.setdefault(r["id"], [])
        if not l or l[-1][1] != net or l[-1][2] != sharp:
            l.append([int(now), net, sharp])
            del l[1:-30]
        return slim_launch(r, l)
    if now - past_launches["t"] > 3 * 3600:
        past_launches.update(list=ask("previous/?limit=25&mode=normal", slim_launch)[::-1], t=now)
    new = ask("upcoming/?limit=20&mode=detailed", seen)
    if new:
        put(LOG, json.dumps({k: v for k, v in log.items() if v and max(v[-1][0], v[-1][1]) > now - 30 * 86400}, separators=(",", ":")).encode())
    ids, out = {x["uid"] for x in new}, []
    for x in [x for x in past_launches["list"] if x["uid"] not in ids] + new:
        out.append(x)
    put(os.path.join(LIVE, "launches.json"), json.dumps({"made": int(time.time() * 1000), "list": out}, ensure_ascii=False, separators=(",", ":")).encode())
    say("launches:", len(out))


def get_crew():
    """Who is in space right now, on which station, and who flies up next. Three questions to the library that knows the rockets."""
    def ask(q):
        asked_launches.append(time.time())  # they count among the 15 an hour
        s, b, _ = get("https://ll.thespacedevs.com/2.3.0/" + q, timeout=60)
        if s != 200:
            raise RuntimeError(f"Launch Library answered {s} about the crews")
        return json.loads(b)["results"]

    def days(x):  # "P254DT12H24M37S"
        m = re.match(r"P(?:(\d+)D)?(?:T(?:(\d+)H)?)?", x or "")
        return round(int(m[1] or 0) + int(m[2] or 0) / 24, 1) if m else 0
    ms = lambda x: int(datetime.fromisoformat(x.replace("Z", "+00:00")).timestamp() * 1000)  # noqa: E731
    at, people, up = {}, [], []
    for x in ask("expeditions/?is_active=true&mode=detailed&limit=10"):
        for c in x.get("crew") or []:
            at[c["astronaut"]["id"]] = {4: "ISS", 18: "Tiangong"}.get(x["spacestation"]["id"]) or x["spacestation"]["name"]
    for p in ask("astronauts/?in_space=true&mode=normal&limit=60"):
        if (p.get("type") or {}).get("name") == "Non-Human" or not p.get("last_flight"):  # the doll in the car and the dog Laika are on that list, too
            continue
        people.append({"n": p["name"], "of": [[c["alpha_2_code"], c["name"]] for c in p.get("nationality") or [] if re.fullmatch("[A-Z]{2}", c.get("alpha_2_code") or "")],
                       "up": ms(p["last_flight"]), "f": p.get("flights_count") or 0, "all": days(p.get("time_in_space")), "at": at.get(p["id"], "")})
    if not 2 <= len(people) <= 60:  # since 2000 there have always been two at least
        raise ValueError(f"{len(people)} people in space can't be right")
    for r in ask("launches/upcoming/?is_crewed=true&mode=detailed&limit=5"):
        if ((r.get("mission") or {}).get("orbit") or {}).get("name") == "Suborbital":  # up and down again within minutes
            continue
        who = [c["astronaut"]["name"] for s in (r.get("rocket") or {}).get("spacecraft_stage") or [] for c in s.get("launch_crew") or [] if c.get("astronaut")]
        up.append({"n": r["name"].split(" | ")[-1], "t": ms(r["net"]), "exact": (r.get("net_precision") or {}).get("abbrev") or "", "who": who})
    put(os.path.join(LIVE, "crew.json"), json.dumps({"made": int(time.time() * 1000), "list": people, "next": up}, ensure_ascii=False, separators=(",", ":")).encode())
    say("people in space:", len(people))


def get_about():
    """Who sent up each satellite, when and from where. CelesTrak's catalogue, once a day."""
    s, b, _ = get("https://celestrak.org/pub/satcat.csv", timeout=120)
    if s != 200:
        raise RuntimeError(f"CelesTrak's catalogue answered {s}")
    with gzip.open(os.path.join(DIR, "sats.json.gz"), "rt") as f:
        rows = json.load(f)
    have, ways = {int(r["NORAD_CAT_ID"]) for r in rows}, {int(r["NORAD_CAT_ID"]) for r in rows if navigation(r)}
    del rows
    trips, own, dead, top, rests = {}, {}, [], 0, {}
    for o in csv.DictReader(io.StringIO(b.decode("utf-8", "replace"))):
        k = int(o["NORAD_CAT_ID"])
        top = max(top, k)
        if k not in have:
            continue
        have.discard(k)
        trips[o["OBJECT_ID"][:8]] = [o["LAUNCH_DATE"], o["LAUNCH_SITE"]]
        if o["OWNER"] != "US":
            own.setdefault(o["OWNER"], []).append(k)
        if o["OPS_STATUS_CODE"] == "-":
            dead.append(k)
        if k in ways and o["OPS_STATUS_CODE"] in ("-", "S", "B", "P"):
            rests[k] = o["OPS_STATUS_CODE"]
    if len(trips) < 800:
        raise ValueError(f"too few launches in the catalogue: {len(trips)}")
    own.setdefault("", []).extend(sorted(have))  # not in the catalogue yet
    put(os.path.join(LIVE, "about.json"), json.dumps({"made": int(time.time() * 1000), "top": top, "trips": trips, "own": own, "dead": dead}, separators=(",", ":")).encode())
    small("rests", rests)
    say("catalogue:", len(trips), "launches")


# ---------------------------------------------------------------- markers
def db():
    c = sqlite3.connect(os.path.join(DIR, "marks.sqlite"), timeout=20)
    c.row_factory = sqlite3.Row
    c.execute("pragma journal_mode=wal")
    return c


def make_db():
    with db() as c:
        old = c.execute("select sql from sqlite_master where name = 'marks'").fetchone()
        if old and "autoincrement" not in old[0]:  # the first version used the number of a deleted marker again
            c.executescript("alter table marks rename to marks_old; drop index if exists marks_user;")
        c.executescript("""
        create table if not exists marks(id integer primary key autoincrement, user text not null, name text not null, lat real not null, lon real not null, made integer not null, seen integer not null);
        create index if not exists marks_user on marks(user);
        create table if not exists log(mark integer not null, t integer not null, kind text not null, key text not null, info text not null);
        create index if not exists log_mark on log(mark, t);
        create table if not exists counts(mark integer not null, hour integer not null, kind text not null, n integer not null, primary key(mark, hour, kind)) without rowid;
        create table if not exists skies(id text primary key, made integer not null, what text not null) without rowid;
        drop table if exists bells;  -- the devices that got a message in the evening, which is gone since December 2026
        """)
        if c.execute("select 1 from sqlite_master where name = 'marks_old'").fetchone():
            c.executescript("insert into marks select * from marks_old; drop table marks_old;")
    for f in ("marks.sqlite", "marks.sqlite-wal", "marks.sqlite-shm"):  # whose marker is where is nobody else's business on this server
        if os.path.exists(os.path.join(DIR, f)):
            os.chmod(os.path.join(DIR, f), 0o600)


class Marks:
    """All markers in memory, for the two watchers below."""

    def __init__(self):
        self.lock, self.list, self.version = threading.Lock(), [], 0

    def load(self):
        with db() as c:
            rows = [dict(r) for r in c.execute("select id, lat, lon from marks order by id")]
        with self.lock:
            self.list, self.version = rows, self.version + 1


marks = Marks()
last_seen = {}      # hex -> (t, lat, lon, ft) of the time before
flew = {}           # (mark, hex) -> when it was written down
BRIDGE = 420        # seconds between two looks in which no plane can cross the area unseen
looked, watched, watched_lock = {}, {}, threading.Lock()  # mark -> last look; (mark, hour) -> seconds in which its planes were really followed


def watch_planes(r):
    """Which of these planes passed over a marker since the last look? Over means closer than it is high, at least 3 km."""
    near = [m for m in marks.list if km(m["lat"], m["lon"], r.lat, r.lon) < 420]
    if not near:
        return
    rows, now = [], time.time()
    with watched_lock:
        for m in near:
            gap, k = now - looked.get(m["id"], 0), (m["id"], int(now // 3600))
            looked[m["id"]] = now
            if gap < BRIDGE:
                watched[k] = watched.get(k, 0) + gap
    for p in r.planes:
        t, lat, lon, high = p[11] / 1000, p[5], p[6], p[7] * .0003048
        old = last_seen.get(p[0])
        if old and old[0] >= t:
            continue
        last_seen[p[0]] = (t, lat, lon, p[7])
        reach = max(3., high)
        for m in near:
            c = math.cos(math.radians(m["lat"])) * 111.195
            x, y = ((lon - m["lon"] + 540) % 360 - 180) * c, (lat - m["lat"]) * 111.195
            d, at = math.hypot(x, y), t
            if old and t - old[0] < BRIDGE:  # the straight way since the last look
                a, b = ((old[2] - m["lon"] + 540) % 360 - 180) * c, (old[1] - m["lat"]) * 111.195
                l2 = (x - a) ** 2 + (y - b) ** 2
                f = max(0., min(1., -(a * (x - a) + b * (y - b)) / l2)) if l2 else 1.
                d, at = math.hypot(a + (x - a) * f, b + (y - b) * f), old[0] + (t - old[0]) * f
            if d > reach or now - flew.get((m["id"], p[0]), 0) < 1500:
                continue
            flew[(m["id"], p[0])] = now
            info = {"flight": p[1], "reg": p[2], "type": p[3], "cat": p[4], "m": round(p[7] * .3048), "km": round(d, 1), "to": p[9]}
            if len(p) > 13:
                info["way"] = [r.ports[k]["town"] for k in p[12:14]]
            rows.append((m["id"], int(at * 1000), "plane", p[0], json.dumps(info, ensure_ascii=False, separators=(",", ":"))))
    if rows:
        with db() as c:
            c.executemany("insert into log values(?,?,?,?,?)", rows)
    if len(last_seen) > 60000 or len(flew) > 60000:
        for d, old in ((last_seen, now - 600), (flew, now - 1500)):
            for k in [k for k, v in list(d.items()) if (v[0] if isinstance(v, tuple) else v) < old]:
                d.pop(k, None)


COUNT = "insert into counts values(?,?,?,?) on conflict(mark, hour, kind) do update set n = n + excluded.n"


def write_watched():
    with watched_lock:
        rows = [(m, h, "watched", round(n)) for (m, h), n in watched.items()]
        watched.clear()
    if rows:
        with db() as c:
            c.executemany(COUNT, rows)


# ---------------------------------------------------------------- towns
# What flies over some towns, counted day and night for their pages. Which towns, and which areas hold them, stands in data/watch.json of the page.
CITIES = os.path.join(DIR, "cities.json")
OVER, KEEP_CITY = 10, 28  # km from the middle of a town that still count as over it; days
ROTOR = re.compile(r"^(?:EC\d|H1[2-7]|H160|H269|H47|H5[03]|H6[04]|AS(?:32|3B|50|55|65)|R44|R22|R66|B06|B47[GJ]|B2[1-3]\d|B4[0-3]\d|B505|A109|A119|A139|A149|A169|A189|S61|S64|S76|S92|MI\d|KA\d|GAZL|NH90|EH10|UH1|AH1|AH64|BK17|EXPL|LAMA|ALO\d|LYNX|PUMA|TIGR|EN[24]8|G2CA|V22)")  # the same as in things.js
cities, around, city_lock = {}, [], threading.RLock()
city_seen, city_flew = {}, {}  # hex -> (t, lat, lon, ft, km/s east, km/s north) of the look before; (town, hex) -> when it was counted
city_looked, city_told, city_asked = {}, {}, deque()  # area -> its last look; town -> when its file was written ("": the one with all towns); when an area was asked for only because of the towns


def read_cities():
    """The list of towns from the page. What was counted for a town stays when only its place in the list changes."""
    try:
        with open(os.path.join(DIR, "site", "data", "watch.json")) as f:
            j = json.load(f)
    except (OSError, ValueError):
        return
    with city_lock:
        around[:] = j["around"]
        for k, (lat, lon, zone, up) in j["towns"].items():
            c = cities.setdefault(k, {"looked": 0, "days": {}, "heli": [], "last": [], "ports": {}})
            try:
                c["zone"] = ZoneInfo(zone)
            except (ValueError, OSError, KeyError) as e:  # a server without the list of clocks
                c["zone"] = timezone.utc
                wrong("clock", e)
            c.update(lat=lat, lon=lon, up=up / .3048, cos=math.cos(math.radians(lat)))
        for k in [k for k in cities if k not in j["towns"]]:
            del cities[k]


def load_cities():
    try:
        with open(CITIES) as f:
            j = json.load(f)
    except (OSError, ValueError):
        return
    with city_lock:
        city_asked.extend(j.pop("", []))
        cities.update({k: {"looked": c["looked"], "days": c["days"], "heli": [e for e in c["heli"] if len(e) == 10], "last": c["last"], "ports": c["ports"]} for k, c in j.items()})


def keep_cities():
    with city_lock:
        text = json.dumps({"": [int(t) for t in list(city_asked)], **{k: {q: c[q] for q in ("looked", "days", "heli", "last", "ports")} for k, c in cities.items()}}, ensure_ascii=False, separators=(",", ":"))  # "": when it asked, otherwise its own requests would look like somebody else's after a new start, see city_gap
    if cities:
        put(CITIES, text.encode())


def city_day(c, t):
    """The numbers of the day a moment belongs to, by the town's own clock, and its hour. w: seconds that were watched, n: planes, h: helicopters."""
    d = datetime.fromtimestamp(t, c["zone"])
    k = d.strftime("%Y-%m-%d")
    if k not in c["days"]:
        for o in c["days"].values():  # of the days before only what was seen most often stays
            for q in ("to", "of", "by", "t"):
                o[q] = dict(sorted(o[q].items(), key=lambda x: -x[1])[:12])
        c["days"][k] = {"w": [0] * 24, "n": [0] * 24, "h": 0, "low": 0, "high": 0, "to": {}, "of": {}, "by": {}, "t": {}}
        for o in sorted(c["days"])[:-KEEP_CITY]:
            del c["days"][o]
    return c["days"][k], d.hour


def between(a, b):
    """The way from one look to the next as short straight pieces: a curve that leaves and arrives in the directions the plane flew. a, b: (km east of the town, km north, when, how high, km/s east, km/s north)"""
    s = b[2] - a[2]
    n = max(1, min(12, int(s / 30)))
    out = [a[:4]]
    for i in range(1, n + 1):
        f = i / n
        p, q, u, v = 2 * f ** 3 - 3 * f * f + 1, 3 * f * f - 2 * f ** 3, (f ** 3 - 2 * f * f + f) * s, (f ** 3 - f * f) * s
        out.append((p * a[0] + q * b[0] + u * a[4] + v * b[4], p * a[1] + q * b[1] + u * a[5] + v * b[5], a[2] + s * f, a[3] + (b[3] - a[3]) * f))
    return out


def closest(way):
    """Where a way comes closest to the middle of the town: (km, when, how high, km east of it, km north)"""
    best = None
    for a, b in zip(way, way[1:]) if len(way) > 1 else [(way[0], way[0])]:
        x, y = b[0] - a[0], b[1] - a[1]
        l2 = x * x + y * y
        f = max(0., min(1., -(a[0] * x + a[1] * y) / l2)) if l2 else 1.
        d = math.hypot(a[0] + x * f, a[1] + y * f)
        if not best or d < best[0]:
            best = d, a[2] + (b[2] - a[2]) * f, a[3] + (b[3] - a[3]) * f, a[0] + x * f, a[1] + y * f
    return best


def count_cities(r, now):
    near = [(k, c) for k, c in cities.items() if "zone" in c and km(c["lat"], c["lon"], r.lat, r.lon) < 440]
    if not near or now - city_looked.get((r.lat, r.lon), 0) < 60:
        return
    city_looked[r.lat, r.lon] = now
    for _, c in near:
        gap = c["gap"] = now - c["looked"]
        c["looked"] = now
        if gap < BRIDGE:
            d, h = city_day(c, now - gap / 2)
            d["w"][h] += round(gap)
    for p in r.planes:
        hx, call, kind, t, ft, climb, v = p[0], p[1], p[3], p[11] / 1000, p[7], p[10], p[8] * .000514444
        old = city_seen.get(hx)
        if old and old[0] >= t - 1:
            continue
        dx, dy = v * math.sin(math.radians(p[9])), v * math.cos(math.radians(p[9]))
        city_seen[hx] = (t, p[5], p[6], ft, dx, dy)
        if old and t - old[0] > BRIDGE:
            old = None
        rotor = p[4] == "A7" and kind not in ("BALL", "GLID", "SHIP") or p[4] not in ("B1", "B2") and bool(ROTOR.match(kind))
        for k, c in near:
            place = lambda la, lo: (((lo - c["lon"] + 540) % 360 - 180) * 111.195 * c["cos"], (la - c["lat"]) * 111.195)  # noqa: E731, B023
            x, y = place(p[5], p[6])
            if abs(x) > 130 or abs(y) > 130:  # nobody comes from there since the look before
                continue
            here, high, way = (x, y, t, ft, dx, dy), (ft - c["up"]) * .0003048, []  # high: km above the town
            if old:
                a = (*place(old[1], old[2]), old[0], *old[3:])
                if math.hypot(x, y) + math.hypot(a[0], a[1]) < 1.3 * max(v, math.hypot(a[4], a[5])) * (t - a[2]) + 2 * OVER:  # else both ends are too far away for a way over the town
                    e, n, w = x - a[0], y - a[1], math.hypot(a[4], a[5])  # helicopters go round and round: only when one flew straight on, the line between two looks is its way
                    straight = min(e * dx + n * dy - .75 * math.hypot(e, n) * v, e * a[4] + n * a[5] - .75 * math.hypot(e, n) * w) > 0
                    way = between(a, here) if not rotor else [a[:4], here[:4]] if straight else []
            elif not rotor and v and c["gap"] < BRIDGE:  # new here: it flew in from outside, or it took off since the look before, climbing at least as steeply as now
                s = min(c["gap"], max(0, high) / max(.1, climb * 5.08e-6 / v) / v if climb > 300 and high < 3.5 else BRIDGE)
                way = [(x - dx * s, y - dy * s, t - s, ft - climb * s / 60)]
            way = way or [here[:4]]
            if way[-1][2] != t:
                way.append(here[:4])
            if not rotor and v and climb < -300 and 0 < high < 1.6:  # about to land, on the slope of 3 degrees that every airport uses: the next look won't see it any more
                s = high / .0524 / v
                way.append((x + dx * s, y + dy * s, t + s, c["up"]))
            d, at, ft_at, east, north = closest(way)
            if d > OVER:
                continue
            m = max(0, round((ft_at - c["up"]) * .3048))
            if rotor:
                since = until = int(at * 1000)
                if math.hypot(x, y) <= OVER:  # it is there right now
                    until, east, north = int(t * 1000), x, y
                e = next((e for e in c["heli"] if e[0] == hx and at - e[2] / 1000 < 1800), None)
                if e:  # still the same visit
                    n = e[9]
                    e[1:3], e[5:] = [min(e[1], since), max(e[2], until)], [min(e[5], m), min(e[6], round(d, 1)), round((e[7] * n + east) / (n + 1), 1), round((e[8] * n + north) / (n + 1), 1), n + 1]
                else:
                    word = re.match(r"[A-Z]{3,7}(?=\d)", call)  # who flies: police and rescue have words of their own. The names of private ones aren't written down
                    c["heli"].insert(0, [hx, since, until, kind, word[0] if word else "", m, round(d, 1), round(east, 1), round(north, 1), 1])  # from, until, type, who, lowest height, nearest, where it was most of the time, how often it was seen
                    city_day(c, at)[0]["h"] += 1
                continue
            if now - city_flew.get((k, hx), 0) < 1500:
                continue
            city_flew[k, hx] = now
            day, h = city_day(c, at)
            day["n"][h] += 1
            if m < 3000 or m > 8000:
                day["low" if m < 3000 else "high"] += 1
            line = call[:3] if re.match(r"[A-Z]{3}\d", call) else ""
            a, b = p[12:14] if len(p) > 13 else ("", "")
            for q, w in (("of", a), ("to", b), ("by", line), ("t", kind)):
                if w:
                    day[q][w] = day[q].get(w, 0) + 1
            c["ports"].update({w: [r.ports[w]["town"], r.ports[w]["land"]] for w in (a, b) if w})
            c["last"].insert(0, [int(at * 1000), call if line else "", kind, m, round(d, 1), a, b])
    for _, c in near:
        c["last"] = sorted((x for x in c["last"] if x[0] / 1000 > now - 3 * 3600), reverse=True)[:80]
        c["heli"] = [x for x in c["heli"] if x[2] / 1000 > now - 7 * 86400][:200]
    for d, since in ((city_seen, now - 600), (city_flew, now - 1500)):
        if len(d) > 9000:
            for k in [k for k, v in d.items() if (v[0] if isinstance(v, tuple) else v) < since]:
                del d[k]


def watch_cities(r):
    """What came over a town since the look before? A mistake in here stays in here: the planes of the page don't depend on it."""
    try:
        with city_lock:
            count_cities(r, time.time())
    except Exception as e:  # noqa: BLE001
        wrong("cities", e)


def tell_cities(now):
    """A small file for each town, and over.json with the last days of all of them: their pages ask nobody for planes to say what flew there."""
    with city_lock:
        if now - city_told.get("", 0) > 50 and any(c["looked"] > city_told.get("", 0) for c in cities.values()):
            city_told[""] = now
            put(os.path.join(LIVE, "over.json"), json.dumps({"now": int(now * 1000), "towns": {k: [[o, sum(d["w"]), sum(d["n"]), d["h"]] for o, d in sorted(c["days"].items())[-3:]] for k, c in cities.items()}}, separators=(",", ":")).encode())
        for k, c in cities.items():
            if "zone" not in c or city_told.get(k, 0) >= c["looked"] or now - city_told.get(k, 0) < 50:
                continue
            city_told[k] = now
            days = sorted(c["days"].items())
            week = [d for _, d in days[-8:]]
            most = lambda q: sorted(((w, sum(d[q].get(w, 0) for d in week)) for w in {w for d in week for w in d[q]}), key=lambda x: (-x[1], x[0]))[:10]  # noqa: E731, B023
            seen_h, seen_n = ([sum(d[q][h] for d in week) for h in range(24)] for q in ("w", "n"))
            out = {"now": int(now * 1000), "looked": int(c["looked"] * 1000), "days": [[o, sum(d["w"]), sum(d["n"]), d["h"], d["low"], d["high"]] for o, d in days],
                   "hours": [round(n * 3600 / w, 1) if w > 1800 else None for w, n in zip(seen_h, seen_n)], "of": most("of"), "to": most("to"), "by": most("by"), "types": most("t"),
                   "heli": [v[1:] for v in c["heli"][:60]], "last": [x for x in c["last"] if x[0] <= now * 1000][:60]}
            there = {w for x in out["last"] for w in x[5:7] if w} | {w for w, _ in out["of"] + out["to"]}
            days_ports = {w for d in c["days"].values() for q in ("of", "to") for w in d[q]} | there
            c["ports"] = {w: v for w, v in c["ports"].items() if w in days_ports}
            out["ports"] = {w: c["ports"][w] for w in sorted(there) if w in c["ports"]}
            put(os.path.join(LIVE, f"over-{k}.json"), json.dumps(out, ensure_ascii=False, separators=(",", ":")).encode())


def city_gap():
    """Seconds between two looks at the same area for the towns, 0: leave it for now. They get what nobody else needs, so that people always come first: together never more than 85 percent of what a day gets when the rest of the month is shared out evenly, and half of what the screens may use.
    With a look every 160 seconds about 95 of 100 planes over a town are found (every 380: all that pass high up, but only two of three that land or take off nearby). More often would only cost requests."""
    s, own = SOURCES[0], len(city_asked)
    with s.lock:
        s.plan(time.time())
    free = min((.85 * s.even if s.month else .6 * s.easy) - (len(s.asked) - own), .5 * s.boards - (s.n[TV] - own))
    gap = max(160, len(around) * 86400 / max(1, free))
    return gap if s.box and gap <= BRIDGE - 40 else 0


def cities_job():
    """Looks at the areas with the towns, evenly through day and night, one after the other."""
    now = time.time()
    while city_asked and city_asked[0] < now - 86400:
        city_asked.popleft()
    gap = city_gap()
    r = min((region_of(*a) for a in list(around)), key=lambda r: r.t, default=None)
    if r and gap and now - r.t >= gap:
        refresh(r, gap=gap, what=TV)
        if r.t >= now:
            city_asked.append(now)
    tell_cities(time.time())


# ---------------------------------------------------------------- the Belugas
# Airbus has six planes that look like a whale and carry wings and other large parts from factory to factory. Their page (beluga.html) says
# where each of them is and when one last came past your town, so their flights are written down here with the way they took: the source
# keeps the tracks for seven days only. The last three are of the older kind, which may still fly until the middle of 2027.
# The page only reads the file this makes. However many people look at it, the source is asked just as often.
WHALES = {"395d66": "F-GXLG", "395d67": "F-GXLH", "395d68": "F-GXLI", "395d69": "F-GXLJ", "395d6d": "F-GXLN", "395d6e": "F-GXLO", "394a60": "F-GSTA", "394a62": "F-GSTC", "394a65": "F-GSTF"}
WHALE_FILE, WHALE_DAYS = os.path.join(DIR, "whales.json"), 40
whales = {h: {"up": False, "here": None, "due": 0, "tries": 0, "days": {}} for h in WHALES}  # here: the last row we heard; due: when to ask what was recorded today; days: "2026-12-25" -> {"over": was it asked after the day had ended, "list": flights}
whale_at, whale_ports = {"looked": 0, "asked": 0}, {}


def day_of(t):
    return datetime.fromtimestamp(t, timezone.utc).strftime("%Y-%m-%d")


def load_whales():
    try:
        with open(WHALE_FILE) as f:
            j = json.load(f)
    except (OSError, ValueError):
        return
    whale_ports.update(j["ports"])
    for h, days in j["days"].items():
        if h in whales:
            whales[h].update(days=days, due=int(any(not f[1] for x in days.values() for f in x["list"])))  # it was in the air when this program ended


def whale_day(j, here, up):
    """The flights in what was recorded on one day: [start, landing (0: it still flies), from, to, flight number, its way]. The way is a row of numbers, four for each point:
    latitude and longitude in thousandths of a degree, seconds since the start (below 0: -1 minus that, nobody heard it on the piece before), feet."""
    over, cur, ground, call = flown(one_track(here, j))
    out = []
    with Ways() as w:
        for pts, before, after, name in over + ([(cur, ground, None, call)] if cur else []):
            still = up and here and pts is cur
            if not still and pts[-1][0] - pts[0][0] < 400:  # the first signals often still come with the number of the flight before
                continue
            way = w.way(name)
            a, start, _ = started(w, pts, before, way)
            b, end, _ = landed(w, pts, after, way) if not still else (leg_of(w, here, a)[1], 0, False)
            t0, (use, gaps) = round(start or pts[0][0]), bends(pts, 60, .012)
            for r in (a, b):
                if r:
                    whale_ports[r["iata"] or r["code"]] = w.show(r)
            line = [(round(q[1] * 1000), round(q[2] * 1000), (lambda s: -1 - s if i in gaps else s)(max(0, round(q[0]) - t0)), round(q[3] or 0)) for i, q in ((i, pts[i]) for i in use)]
            out.append([t0, 0 if still else round(end or pts[-1][0]), *((r["iata"] or r["code"]) if r else "" for r in (a, b)), name, sum(line, ())])
    return out


def whale_flights(days):
    """All flights of one of them, the oldest first. Midnight cuts a flight in two: that is put together again. Where nobody heard it land or take off, the flight after or before tells, if that is near: it can't have moved otherwise."""
    out = []
    near = lambda code, lat, lon: code in whale_ports and km(whale_ports[code]["lat"], whale_ports[code]["lon"], lat / 1000, lon / 1000) < 250  # noqa: E731
    for f in (list(f) for d in sorted(days) for f in days[d]["list"]):
        e = out[-1] if out else None
        if e and e[1] and not e[3] and not f[2]:
            if 0 <= f[0] - e[1] < 1200:
                more, line = f[0] - e[0], list(f[5])
                line[2::4] = [x + more if x >= 0 else x - more for x in line[2::4]]
                e[1], e[3], e[4], e[5] = f[1], f[3], e[4] or f[4], [*e[5], *line]
                continue
        elif e and not e[3] and near(f[2], *e[5][-4:-2]):
            e[3] = f[2]
        elif e and not f[2] and near(e[3], *f[5][:2]):
            f[2] = e[3]
        out.append(f)
    return out


def tell_whales():
    """The two files for their page. Whoever has it open reads the first one every minute, so only today and the three days before are in it.
    The older flights are in the second one, which is only written when something in it is new: then a browser that has it already gets no more than a "still the same"."""
    now, rows, used, planes = time.time(), [], set(), []
    with Ways() as ways:
        for i, (h, w) in enumerate(whales.items()):
            fly = whale_flights(w["days"])
            rows += [[i, *f] for f in fly]
            p, here = w["here"], None
            if w["up"]:
                on = fly[-1][2:4] if fly and not fly[-1][1] else [None, None]
                a, b = leg_of(ways, p) if not on[0] else (None, None)  # its track isn't there yet: from the list of flight numbers
                for r in (a, b):
                    if r:
                        whale_ports[r["iata"] or r["code"]] = ways.show(r)
                here = [p[1], *p[5:12], *(on if on[0] else [(r["iata"] or r["code"]) if r else "" for r in (a, b)])]
                used |= set(here[-2:])
            planes.append([h, WHALES[h], here])  # here: flight number, latitude, longitude, feet, knots, course, feet a minute, when, from, to. None: not in the air
    rows.sort(key=lambda f: -f[1])
    used |= {c for f in rows for c in f[3:5]}
    known = [d for w in whales.values() for d, x in w["days"].items() if x["over"]]
    cut = int(now // 86400 - 3) * 86400
    old = json.dumps({"flights": [f for f in rows if f[1] < cut]}, ensure_ascii=False, separators=(",", ":"))
    if old != whale_at.get("old"):
        put(os.path.join(LIVE, "beluga-old.json"), old.encode())
        whale_at["old"] = old
    put(os.path.join(LIVE, "beluga.json"), json.dumps({
        "now": int(now * 1000), "looked": int(whale_at["looked"] * 1000), "since": min(known, default=None), "planes": planes,
        "cut": cut, "flights": [f for f in rows if f[1] >= cut], "ports": {c: whale_ports[c] for c in sorted(used - {""})}}, ensure_ascii=False, separators=(",", ":")).encode())


def whales_job():
    """One question about all of them: every minute while one is in the air, else every five, at night every fifteen. When one took off or landed, and once more when the day is over, what was recorded of it."""
    now = time.time()
    if len(SOURCES) < 2:  # the second source alone has only 500 requests a day and keeps no days
        return
    day = 3 <= datetime.fromtimestamp(now, timezone.utc).hour < 22
    if now - whale_at["looked"] >= (58 if any(w["up"] for w in whales.values()) else 290 if day else 890):
        got = anywhere("hex", list(WHALES), both=False)
        if got:
            whale_at["looked"] = now
            for h, w in whales.items():
                row = got[0].get(h)
                if row and row[2] in ("", WHALES[h]):
                    if not w["up"]:
                        w["up"], w["due"], w["tries"] = True, now + 90, 0
                    w["here"] = row[:12]
                elif w["up"] and (h in got[1] or now - w["here"][11] / 1000 > (240 if w["here"][7] < 6000 and w["here"][10] < 0 else 1200)):
                    w["up"], w["due"], w["tries"] = False, now, 0
            tell_whales()
    today, before = day_of(now), [day_of(now - n * 86400) for n in range(1, 7)] if now % 86400 > 1500 else []
    h, d = next(((h, today) for h, w in whales.items() if w["due"] and now >= w["due"]), None) or next(((h, d) for d in before for h, w in whales.items() if not (w["days"].get(d) or {}).get("over")), (None, ""))
    if not h or now - whale_at["asked"] < 5:
        return
    whale_at["asked"], w = now, whales[h]
    j = about_one(SOURCES[0], f"/v2/history/{h}/{d}")
    if j is None:  # not now
        return
    if j and str(j.get("r") or WHALES[h]) != WHALES[h]:
        wrong("belugas", f"{h} is {str(j.get('r'))[:12]}")
        j = {}
    here = w["here"] if w["here"] and day_of(w["here"][11] / 1000) == d else None
    w["days"][d] = {"over": d != today, "list": whale_day(j, here, w["up"] and d == today) if j or here else []}
    if d == today:
        late = here and here[11] / 1000 - (float(j.get("timestamp") or 0) + j["trace"][-1][0] if j.get("trace") else 0) > 120  # the end is only written there a little later
        w["tries"] += 1
        w["due"] = now + 600 if w["up"] or late and w["tries"] < 5 else 0
    for x in whales.values():
        x["days"] = {k: v for k, v in x["days"].items() if k > day_of(now - WHALE_DAYS * 86400)}
    put(WHALE_FILE, json.dumps({"ports": whale_ports, "days": {h: w["days"] for h, w in whales.items()}}, ensure_ascii=False, separators=(",", ":")).encode())
    tell_whales()


class Sky:
    """Every satellite against every marker, twice a minute."""

    def __init__(self):
        self.lock, self.arr, self.rows, self.prev, self.version, self.runs = threading.Lock(), None, [], None, -1, {}

    def load(self, rows):
        from sgp4 import omm
        from sgp4.api import Satrec, SatrecArray
        sats, keep = [], []
        for o in rows:
            s = Satrec()
            try:
                omm.initialize(s, {**o, "CLASSIFICATION_TYPE": o.get("CLASSIFICATION_TYPE") or "U"})
            except (ValueError, KeyError):
                continue
            sats.append(s)
            keep.append((o["OBJECT_NAME"].strip(), int(o["NORAD_CAT_ID"]), kind_of(o["OBJECT_NAME"], o["MEAN_MOTION"])))
        with self.lock:
            self.arr, self.rows, self.prev = SatrecArray(sats), keep, None

    def step(self, t):
        """Counts satellites that come over the marker (45 degrees up or more, the same rule as on the page); space stations are written down one by one."""
        with self.lock:
            if self.arr is None or not marks.list:
                return 0
            import numpy as np
            with marks.lock:
                ms, v = marks.list, marks.version
            days = t / 86400 + 2440587.5
            jd = math.floor(days)
            err, pos, _ = self.arr.sgp4(np.array([float(jd)]), np.array([days - jd]))
            p = pos[:, 0, :]
            p[err[:, 0] != 0] = 1e-9
            u = days - 2451545.0  # how far the Earth has turned
            g = math.radians((280.46061837 + 360.98564736629 * u) % 360)
            x, y = p[:, 0] * math.cos(g) + p[:, 1] * math.sin(g), -p[:, 0] * math.sin(g) + p[:, 1] * math.cos(g)
            ecef = np.stack([x, y, p[:, 2]], 1).astype(np.float32)
            if self.prev is None or self.version != v or self.prev.shape != (len(ms), len(ecef)):
                self.prev, self.version, self.runs, fresh = np.zeros((len(ms), len(ecef)), bool), v, {}, True
            else:
                fresh = False
            hour, counts, rows = int(t // 3600), [], []
            for i, m in enumerate(ms):
                la, lo = math.radians(m["lat"]), math.radians(m["lon"])
                n = np.array([math.cos(la) * math.cos(lo), math.cos(la) * math.sin(lo), math.sin(la)], np.float32)
                q = 6378.137 / math.sqrt(1 - .00669438 * math.sin(la) ** 2)
                spot = np.array([q * n[0], q * n[1], q * .99330562 * n[2]], np.float32)
                d = ecef - spot
                up = d @ n / np.maximum(1e-3, np.sqrt((d * d).sum(1)))
                over = up > .70710678
                new = np.flatnonzero(over & ~self.prev[i])
                if not fresh:
                    c = {}
                    for k in new:
                        kind = KINDS[self.rows[k][2]]
                        if kind != "station":
                            c[kind] = c.get(kind, 0) + 1
                    counts += [(m["id"], hour, k, n_) for k, n_ in c.items()]
                self.prev[i] = over
                for k, (name, cat, kind) in self.stations():  # from 10 degrees up you can see a station
                    key, s = (m["id"], cat), float(up[k])
                    run = self.runs.get(key)
                    if s > .1736:
                        if not run:
                            self.runs[key] = [t, s, t]
                        elif s > run[1]:
                            run[1], run[2] = s, t
                    elif run:
                        del self.runs[key]
                        rows.append((m["id"], int(run[2] * 1000), "station", str(cat), json.dumps({"name": name, "up": round(math.degrees(math.asin(min(1, run[1])))), "from": int(run[0] * 1000), "till": int(t * 1000)}, separators=(",", ":"))))
        if counts or rows:
            with db() as c:
                c.executemany(COUNT, counts)
                c.executemany("insert into log values(?,?,?,?,?)", rows)
        return len(ms)

    def stations(self):
        return [(i, r) for i, r in enumerate(self.rows) if r[1] in (25544, 48274)]


sky = Sky()
who_cache, who_lock = {}, threading.Lock()


class Busy(Exception):
    """PocketBase can't answer at the moment, so nobody may be told that their login is wrong."""


def ask_pb(path, data=None, headers=None):
    q = urllib.request.Request(PB + path, data=None if data is None else json.dumps(data).encode(), headers={"Content-Type": "application/json", **(headers or {})})
    with urllib.request.urlopen(q, timeout=8) as r:
        return json.load(r)


def who(token, ip=""):
    """The account a login belongs to. PocketBase decides (pb_hooks/p2_sky.pb.js); the answer is remembered for five minutes."""
    if not token or len(token) > 4000 or not re.match(r"^[\w.\-]+$", token):
        return None
    k, t = hashlib.sha256(token.encode()).digest(), time.time()
    with who_lock:
        hit = who_cache.get(k)
    if hit and hit[1] > t:
        if hit[0]:
            here_today(hit[0])
        return hit[0]
    as_them = {"Authorization": token, **({"X-Forwarded-For": ip} if ip else {})}
    try:
        user = ask_pb("/api/p2/sky/who", headers=as_them)["id"]
    except urllib.error.HTTPError as e:
        if e.code not in (401, 403, 404):
            raise Busy from None
        user = None
    except OSError:
        raise Busy from None
    if user:
        newcomer(user, as_them)
        here_today(user, as_them)
    with who_lock:
        if len(who_cache) > 5000:
            who_cache.clear()
        who_cache[k] = (user, t + (300 if user else 20))
    return user


# ---------------------------------------------------------------- new accounts
# How many there are in each hour, so that one sees whether a post or a video brought somebody. Only the numbers are kept, never who it was.
# The page asks for the markers right after somebody signed up, so nothing has to be sent for this.
# The number is nobody else's business, but the status page is open to everybody. So there it is locked, always equally long and new every
# ten minutes, whether something happened or not. Only who has the other half of READER can read it: tools/joined.py.
JOINED, HOURS = os.path.join(DIR, "joined.json"), 336
READER = (
    "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAl6Vyv1LxCxXYAVyO40F5KWURODNGSrf33NZR6wr+r87BPPdLLXEjId8outixjmqMnnxNWe13kXj1UvAwJGNQOy"
    "ppfuYgkZDvi8O1/WVwSTG+MTNxJh01bC+Wc0n4kqHDKUxyLvDDcgTJlWQYJc45vtAwPsgLoNiEcT5IjtRTGHqnlP541LGIiwWTQyoVV8UT2IRYkjN3HbBxfezWcYVzHXwR"
    "L1UgLeVXxy/txbv9mhFcLf5OI6C0TqZlFAReoTfKAM0sRpQctsywPxiOaak/7hMBHYB1KhmnN6CnM2rEB22PM/t/xCgMnIXTyUyFLvd1OeGv/GYUlmDlxuzvX3udRwIDAQ"
    "AB"
)
joined, joined_lock = {"since": 0, "newest": 0, "hours": {}}, threading.Lock()  # since: when counting began. newest: when the newest account was made (milliseconds). hours: hour since 1970 -> new accounts
known, news = set(), {"before": 0, "locked": "", "inside": "", "oops": ""}  # known: accounts that were looked at since this program started. before: those made until then were counted earlier


def keep_joined():
    put(JOINED, json.dumps(joined).encode())
    os.chmod(JOINED, 0o600)


def load_joined():
    try:
        with open(JOINED) as f:
            joined.update(json.load(f))
    except FileNotFoundError:
        pass
    news["before"] = joined["newest"]
    if not joined["since"]:
        joined["since"] = int(time.time())
        keep_joined()


def newcomer(user, headers):
    """Somebody's login is seen for the first time. An account made in the last day counts, once, in the hour it was made."""
    with joined_lock:
        if user in known:
            return
        if len(known) > 20000:
            known.clear()
            news["before"] = joined["newest"]
        known.add(user)
    try:
        said = ask_pb(f"/api/collections/users/records/{user}?fields=created", headers=headers)["created"]
        made = round(datetime.fromisoformat(said.replace(" ", "T").replace("Z", "+00:00")).timestamp() * 1000)
        with joined_lock:
            if made > max(news["before"], time.time() * 1000 - 86400000):
                h = str(made // 3600000)
                joined["hours"][h], joined["newest"] = joined["hours"].get(h, 0) + 1, max(joined["newest"], made)
                keep_joined()
    except Exception as e:  # noqa: BLE001 - nobody's login may fail because of this. It is tried again in five minutes
        known.discard(user)
        wrong("joined", e)


def lock_joined():
    """The numbers of the last two weeks and of all time, for /now/status."""
    with joined_lock:
        n, first = {int(k): v for k, v in joined["hours"].items()}, int(time.time() // 3600) - HOURS + 1
    news["locked"] = locked(struct.pack(f">III{HOURS}H", joined["since"], first, sum(n.values()), *(min(65535, n.get(first + i, 0)) for i in range(HOURS))))


def locked(raw):
    """Only who has the other half of READER can open this. In pieces, because such a lock takes only a little at a time."""
    half = os.path.join(DIR, "reader.der")
    put(half, base64.b64decode(READER))
    return base64.b64encode(b"".join(openssl("pkeyutl", "-encrypt", "-pubin", "-keyform", "DER", "-inkey", half, *OAEP, data=raw[i:i + 171]) for i in range(0, len(raw), 171))).decode()


# ---------------------------------------------------------------- who comes back
# On how many different accounts somebody was logged in on a day (in Bucharest). It tells whether people come back, and it is counted here
# because the visitor's browser gets no mark for it. Only the number is kept, for five weeks. So that nobody counts twice, the server knows
# until the end of the day who was there already: not the account, only a code that fits this one day, because its salt goes away with the day.
# On the open status page the numbers stand locked, like the new accounts above.
INSIDE, DAYS = os.path.join(DIR, "inside.json"), 35
inside, inside_lock = {"since": "", "today": "", "salt": "", "codes": [], "days": {}, "accounts": 0, "asked": 0}, threading.Lock()  # since: the first day that was counted. days: day -> how many. accounts: how many there are in all, asked last at


def keep_inside():
    put(INSIDE, json.dumps(inside).encode())
    os.chmod(INSIDE, 0o600)


def load_inside():
    try:
        with open(INSIDE) as f:
            inside.update(json.load(f))
    except FileNotFoundError:
        pass


def turn_day():
    """At midnight yesterday's codes and their salt go, only its number stays. The caller holds inside_lock."""
    d = str(datetime.now(ZoneInfo("Europe/Bucharest")).date())
    if inside["today"] == d:
        return
    inside.update(since=inside["since"] or d, today=d, salt=os.urandom(16).hex(), codes=[])
    for old in sorted(inside["days"])[:-DAYS]:
        del inside["days"][old]
    keep_inside()


def here_today(user, headers=None):
    """Somebody is logged in. An account counts once a day. headers: their login, with it the number of all accounts is asked for, once an hour."""
    try:
        with inside_lock:
            turn_day()
            code = hashlib.blake2b(user.encode(), key=bytes.fromhex(inside["salt"]), digest_size=8).hexdigest()
            if code not in inside["codes"]:
                inside["codes"].append(code)
                inside["days"][inside["today"]] = len(inside["codes"])
                keep_inside()
            ask = headers and time.time() - inside["asked"] > 3600
            if ask:
                inside["asked"] = int(time.time())
        if ask:
            n = ask_pb("/api/collections/users/records?perPage=1&fields=id&filter=verified%3Dtrue", headers=headers)["totalItems"]
            with inside_lock:
                inside["accounts"] = n
                keep_inside()
    except Exception as e:  # noqa: BLE001 - nobody's login may fail because of this
        wrong("inside", e)


def lock_inside():
    """The numbers of the last five weeks and of all accounts, for /now/status. Always equally long, new every ten minutes."""
    with inside_lock:
        turn_day()
        day, first, n, days = date.fromisoformat(inside["today"]).toordinal(), date.fromisoformat(inside["since"]).toordinal(), inside["accounts"], dict(inside["days"])
    zero = date(1970, 1, 1).toordinal()
    news["inside"] = locked(struct.pack(f">HHI{DAYS}H", day - zero, first - zero, n, *(min(65535, days.get(str(date.fromordinal(day - i)), 0)) for i in range(DAYS))))


# ---------------------------------------------------------------- what goes wrong on visitors' screens
# A fault that nobody tells us about is never repaired. So the page tells it by itself (theme.js), and also how long it took to open.
# Kept is what went wrong, in which line of which of our files, how often, when, and with which kind of browser. Never who it was or where.
# A message is text from outside: it is cut, and on the open status page it stands locked like the numbers above. tools/oops.py reads it.
OOPS, FAULTS, WAITS = os.path.join(DIR, "oops.json"), 60, (1, 2, 3, 5, 8, 12, 20, 40)  # WAITS: seconds until the page was of use, one step after the other
oops, oops_lock = {"list": [], "opened": {}, "left": {}, "lost": 0}, threading.Lock()  # opened, left: day -> kind of browser -> how many in each step of WAITS. left: gone before the page was of use
shouts = deque(maxlen=300)  # when the last ones came. More than this in an hour isn't a fault any more, somebody is playing
APPS = (("musical_ly|bytedance|tiktok|trill_", "TikTok"), ("instagram", "Instagram"), (r"fban|fbav|fb_iab", "Facebook"), ("twitter", "X"), ("snapchat", "Snapchat"), ("reddit", "Reddit"), ("pinterest", "Pinterest"), ("linkedinapp", "LinkedIn"), ("whatsapp", "WhatsApp"))
BROWSERS = ((r"samsungbrowser/(\d+)", "Samsung"), (r"edg(?:a|ios)?/(\d+)", "Edge"), (r"opr/(\d+)", "Opera"), (r"(?:firefox|fxios)/(\d+)", "Firefox"), (r"(?:chrome|crios)/(\d+)", "Chrome"), (r"version/(\d+)[\d.]* .*safari", "Safari"))
SYSTEMS = ((r"iphone os (\d+)", "iPhone"), (r"ipad.* os (\d+)", "iPad"), (r"android (\d+)", "Android"), (r"smart-?tv|web0s|tizen", "TV"), ("windows", "Windows"), ("mac os x", "Mac"), ("cros", "ChromeOS"), ("linux", "Linux"))


def browser_of(ua):
    """The kind of browser, for instance "TikTok, Chrome 139, Android 14"."""
    ua = ua.lower()
    if re.search(r"bot\b|crawl|spider|slurp|headless|lighthouse|externalhit|preview", ua):
        return "a robot"
    first = lambda l: next((f"{name} {m.group(1)}" if m.groups() and m.group(1) else name for how, name in l for m in [re.search(how, ua)] if m), "")  # noqa: E731
    return ", ".join(x for x in (first(APPS), first(BROWSERS), first(SYSTEMS)) if x) or "something else"


def plain(s, most):
    return re.sub(r"[^\x20-\x7e\u00a0-\u017f]+", " ", str(s or "")).strip()[:most]


def complain(o, ua, ip):
    """What a page says about itself. More than a few in an hour from one place are left out."""
    if not fair_for(ip, 20, 8, "oops ")():
        return
    t, kind = int(time.time()), browser_of(ua)
    s = o.get("s") if isinstance(o.get("s"), (int, float)) else -1
    with oops_lock:
        if len(shouts) == shouts.maxlen and t - shouts[0] < 3600:
            oops["lost"] += 1
            return
        shouts.append(t)
        if o.get("is") in ("opened", "left"):
            if 0 <= s < 3600:
                steps = oops[o["is"]].setdefault(datetime.fromtimestamp(t, timezone.utc).strftime("%Y-%m-%d"), {}).setdefault(kind, [0] * (len(WAITS) + 1))
                steps[sum(s >= w for w in WAITS)] += 1
            return
        what = plain(re.sub(r"\S+@\S+", "(email)", re.sub(r"-?\d+\.\d+|\d{5,}", "#", str(o.get("what") or "")[:400])), 160)  # the page leaves these out already
        at, page = plain(o.get("at"), 200), plain(o.get("page"), 60)
        if not what:
            return
        r = next((r for r in oops["list"] if r["what"] == what and r["at"] == at), None)
        if not r:
            r = {"what": what, "at": at, "pages": [], "n": 0, "first": t, "last": t, "with": {}, "sha": site["sha"]}
            oops["list"].append(r)
        r["n"], r["last"], r["new"] = r["n"] + 1, t, site["sha"]
        if page and page not in r["pages"]:
            r["pages"] = (r["pages"] + [page])[-6:]
        if kind in r["with"] or len(r["with"]) < 12:
            r["with"][kind] = r["with"].get(kind, 0) + 1
        if len(oops["list"]) > FAULTS:
            oops["list"].remove(min(oops["list"], key=lambda q: q["last"]))


def keep_oops():
    """What is older than 30 days is forgotten, the rest is written down."""
    t = time.time()
    day = datetime.fromtimestamp(t - 30 * 86400, timezone.utc).strftime("%Y-%m-%d")
    with oops_lock:
        oops["list"] = [r for r in oops["list"] if r["last"] > t - 30 * 86400]
        for k in ("opened", "left"):
            oops[k] = {d: v for d, v in oops[k].items() if d > day}
        raw = json.dumps(oops, separators=(",", ":"))
        put(OOPS, raw.encode())
        os.chmod(OOPS, 0o600)
    return raw


def lock_oops():
    """The same for /now/status, the newest first and as much as fits on it."""
    few = json.loads(keep_oops())
    few["list"].sort(key=lambda r: -r["last"])
    while True:
        raw = zlib.compress(json.dumps(few, separators=(",", ":")).encode(), 9)
        if len(raw) < 6000 or not few["list"]:
            break
        del few["list"][-5:]
    news["oops"] = locked(raw)


def load_oops():
    try:
        with open(OOPS) as f:
            oops.update(json.load(f))
    except FileNotFoundError:
        pass


def clean_name(s):
    return re.sub(r"[\x00-\x1f\x7f<>\u200b-\u200f\u202a-\u202e\u2066-\u2069]", "", re.sub(r"\s+", " ", str(s or ""))).strip()[:40]


def about_mark(c, m, tz):
    """What flew over one marker: since its owner last looked, and by the days of their own calendar (tz: minutes ahead of UTC)."""
    new, by, first = {"planes": 0, "stations": 0, "sats": 0, "watched": 0}, {}, m["seen"] // 3600000 + (m["seen"] > m["made"])
    names = {"plane": "planes", "station": "stations", "watched": "watched"}
    for r in c.execute("select kind, count(*) n from log where mark = ? and t > ? group by kind", (m["id"], m["seen"])):
        new[names[r["kind"]]] = r["n"]
    for r in c.execute("select kind, sum(n) n from counts where mark = ? and hour >= ? group by kind", (m["id"], first)):
        new[names.get(r["kind"], "sats")] += r["n"]
    for q in ("select (t / 1000 + ?) / 86400 d, kind, count(*) n from log where mark = ? group by 1, 2", "select (hour * 3600 + ?) / 86400 d, kind, sum(n) n from counts where mark = ? group by 1, 2"):
        for r in c.execute(q, (tz * 60, m["id"])):
            d = by.setdefault(r["d"], {"day": date.fromordinal(719163 + r["d"]).isoformat(), "planes": 0, "stations": 0, "sats": 0, "watched": 0})
            d[names.get(r["kind"], "sats")] += r["n"]
    return {"id": m["id"], "name": m["name"], "lat": m["lat"], "lon": m["lon"], "made": m["made"], "seen": m["seen"], "new": new, "by": [by[d] for d in sorted(by, reverse=True)]}


def list_marks(user, tz=0):
    with db() as c:
        return {"now": int(time.time() * 1000), "most": MAX_MARKS, "days": KEEP_DAYS, "marks": [about_mark(c, m, tz) for m in c.execute("select * from marks where user = ? order by id", (user,)).fetchall()]}


def one_mark(user, i, tz, before):
    """One marker with its planes and stations one by one, newest first, a page at a time."""
    with db() as c:
        m = c.execute("select * from marks where id = ? and user = ?", (i, user)).fetchone()
        if not m:
            return None
        rows = c.execute("select t, kind, key, info from log where mark = ? and t < ? order by t desc limit ?", (i, before, PAGE + 1)).fetchall()
        return {"now": int(time.time() * 1000), "mark": about_mark(c, m, tz), "more": len(rows) > PAGE, "log": [{"t": r["t"], "kind": r["kind"], "key": r["key"], **json.loads(r["info"])} for r in rows[:PAGE]]}


def add_mark(user, o, tz=0):
    name, lat, lon = clean_name(o.get("name")) or "My marker", float(o["lat"]), float(o["lon"])
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        raise ValueError("place")
    t = int(time.time() * 1000)
    with db() as c:
        if c.execute("select count(*) from marks where user = ?", (user,)).fetchone()[0] >= MAX_MARKS:
            return None
        c.execute("insert into marks(user, name, lat, lon, made, seen) values(?,?,?,?,?,?)", (user, name, round(lat, 4), round(lon, 4), t, t))
    marks.load()
    return list_marks(user, tz)


def drop_marks(c, where, args):
    """Markers and everything written down about them."""
    c.execute(f"delete from marks where {where}", args)
    for t in ("log", "counts"):
        c.execute(f"delete from {t} where mark not in (select id from marks)")


def tidy():
    """Forget what is older than two weeks, and everything of accounts that no longer exist."""
    old = int((time.time() - KEEP_DAYS * 86400) * 1000)
    with db() as c:
        c.execute("delete from log where t < ?", (old,))
        c.execute("delete from counts where hour < ?", (old // 3600000,))
        c.execute("delete from skies where made < ?", (int(time.time()) - SHARED_DAYS * 86400,))
        drop_marks(c, "0", ())  # what the watchers wrote down in the moment a marker was deleted
        users = [r[0] for r in c.execute("select distinct user from marks")]
    gone = []
    for i in range(0, len(users), 200):
        gone += [u for u in ask_pb("/api/p2/sky/gone", {"ids": users[i:i + 200]})["gone"] if u in users]
    if gone:
        with db() as c:
            for u in gone:
                drop_marks(c, "user = ?", (u,))
        marks.load()
        say("markers of deleted accounts forgotten:", len(gone))
    return len(gone)


# ---------------------------------------------------------------- keys that come with the page
# The code is public, so a key in it has to be locked. This server makes its own lock (lock.pem, never leaves it) and
# shows the public half in /now/status. What tools/lock.py locks with that half, only this server can open.
LOCK, lock = os.path.join(DIR, "lock.pem"), {"public": ""}
OAEP = ("-pkeyopt", "rsa_padding_mode:oaep", "-pkeyopt", "rsa_oaep_md:sha256")


def openssl(*a, data=None):
    r = subprocess.run(["openssl", *a], input=data, capture_output=True, timeout=60)
    if r.returncode:
        raise RuntimeError("openssl " + a[0] + ": " + r.stderr.decode("utf-8", "replace").strip()[-100:])
    return r.stdout


def make_lock():
    if not os.path.exists(LOCK):
        with os.fdopen(os.open(LOCK + ".new", os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "wb") as f:
            f.write(openssl("genpkey", "-algorithm", "RSA", "-pkeyopt", "rsa_keygen_bits:2048"))
        os.replace(LOCK + ".new", LOCK)
    lock["public"] = base64.b64encode(openssl("pkey", "-in", LOCK, "-pubout", "-outform", "DER")).decode()


def read_keys():
    try:
        with open(os.path.join(DIR, "site", "data", "locked.json")) as f:
            got = json.load(f)
        key = openssl("pkeyutl", "-decrypt", "-inkey", LOCK, *OAEP, data=base64.b64decode(got["planes"])).decode("ascii").strip()
        if not re.fullmatch(r"[\w.\-]{12,200}", key):
            raise ValueError("this is not a key")
        use_key(key)
    except FileNotFoundError:
        pass
    except Exception as e:  # noqa: BLE001 - then it goes on with what it has
        wrong("keys", e)


# ---------------------------------------------------------------- the page itself, and this program
SKIP = ("tools/", "server/", "data/live/", ".")
site = {"etag": "", "sha": ""}


def unpack(sha, to):
    """Writes the page into a new folder. Returns the helper that belongs to it."""
    q = urllib.request.Request(f"https://codeload.github.com/{REPO}/tar.gz/{sha}", headers={"User-Agent": AGENT})
    total, helper = 0, b""
    with urllib.request.urlopen(q, timeout=120) as r, tarfile.open(fileobj=r, mode="r|gz") as t:
        for m in t:
            p = m.name.split("/", 1)[-1]
            if not p.startswith("lab/sky/") or not m.isfile() or ".." in p.split("/") or m.size > 20_000_000:
                continue
            p = p[len("lab/sky/"):]
            if p == "server/p2sky.py":
                helper = t.extractfile(m).read()
            total += m.size
            if p.startswith(SKIP) or total > 80_000_000:
                continue
            f, b = os.path.join(to, p), t.extractfile(m).read()
            os.makedirs(os.path.dirname(f), exist_ok=True)
            put(f, b)
            if len(b) > 900 and p.endswith((".js", ".mjs", ".css", ".html", ".json", ".txt", ".svg", ".webmanifest", ".pbf")):
                put(f + ".gz", gzip.compress(b, 9, mtime=0))  # Caddy sends this one, so nothing is packed again for every visitor
    for d, _, _ in os.walk(to):
        os.chmod(d, 0o755)
    if not all(os.path.isfile(os.path.join(to, f)) for f in ("index.html", "app.js", "app.css")):
        raise RuntimeError("the download is not complete")
    return helper


def programs(site):
    """The programs of the page: everything it loads that is written by us."""
    return sorted(os.path.relpath(f, site) for d in ("", "lib", "tongues") for f in glob.glob(os.path.join(site, d, "*js")) if f.endswith((".js", ".mjs")))


def own_address(site):
    """Every version of the map page gets an address for its programs that no other version has, art/p/<ten letters made of what is in it>, and fetches
    them from there. A browser can go on using programs that it has already: Apple's engine takes what a page asked for in advance (modulepreload)
    from the page before, even after a reload and without asking us. A new address can't bring an old program. And a page that was open for long sees
    by it that there is a newer one (theme.js). It also saves time: what is under art/ is kept for a week. Everything else of ours still lies where it was, for the other pages."""
    files, h = programs(site), hashlib.sha256()
    for f in ["index.html", "app.css", *files]:
        with open(os.path.join(site, f), "rb") as r:
            h.update(f.encode() + b"\0" + hashlib.sha256(re.sub(rb"/art/p/\w+/", b"", r.read())).digest())
    name = "art/p/" + h.hexdigest()[:10]
    to = os.path.join(site, name)
    if not os.path.isdir(to):
        shutil.rmtree(to + ".part", ignore_errors=True)
        for f in files:
            for end in ("", ".gz"):
                if os.path.exists(os.path.join(site, f + end)):
                    os.makedirs(os.path.dirname(os.path.join(to + ".part", f)), exist_ok=True)
                    os.link(os.path.join(site, f + end), os.path.join(to + ".part", f + end))
        os.rename(to + ".part", to)
        for d in (os.path.join(site, "art"), os.path.join(site, "art", "p"), *(x[0] for x in os.walk(to))):
            os.chmod(d, 0o755)
    index = os.path.join(site, "index.html")
    with open(index, encoding="utf-8") as r:
        page = r.read()
    new = re.sub(r'(<(?:script|link rel="modulepreload")(?: [^<>]*)? (?:src|href)=")(?!/|https?:|vendor/)', lambda m: f"{m[1]}/{name}/", page)
    if new != page:
        put(index, new.encode())
        put(index + ".gz", gzip.compress(new.encode(), 9, mtime=0))
    return name


def keep_addresses(was, new):
    """Whoever has an older page open still finds its programs, for a week."""
    try:
        old = sorted((d for d in os.scandir(os.path.join(was, "art", "p")) if d.is_dir() and not d.name.endswith(".part") and d.stat().st_mtime > time.time() - 8 * 86400), key=lambda d: -d.stat().st_mtime)
    except OSError:
        return  # there were none yet
    for d in old[:12]:
        if not os.path.exists(os.path.join(new, "art", "p", d.name)):
            shutil.copytree(d.path, os.path.join(new, "art", "p", d.name), copy_function=os.link)


def renew(code):
    """A newer version of this program came with the page: check it, put it in place and start again (see start.sh)."""
    own = os.path.join(DIR, "own")
    with open(__file__, "rb") as f:
        if not code or f.read() == code:
            return False
    bad = os.path.join(own, "bad.py")
    if os.path.exists(bad):
        with open(bad, "rb") as f:
            if f.read() == code:
                return False
    compile(code, "p2sky.py", "exec")
    os.makedirs(own, exist_ok=True)
    put(os.path.join(own, "p2sky.py"), code)
    say("a new version of the helper is here, starting again")
    return True


def get_site():
    """Puts lab/sky from GitHub online when it changed."""
    s, b, h = get(f"https://api.github.com/repos/{REPO}/commits?sha={BRANCH}&path=lab/sky&per_page=1", {"If-None-Match": site["etag"], "Accept": "application/vnd.github+json"})
    if s == 304:
        return False
    if s != 200:
        raise RuntimeError(f"GitHub answered {s}")
    j = json.loads(b)
    sha = j[0]["sha"] if j else ""
    if not re.match(r"^[0-9a-f]{40}$", sha):
        raise RuntimeError("no version found")
    link, new = os.path.join(DIR, "site"), "site-" + sha[:12]
    was, mine = os.readlink(link) if os.path.islink(link) else "", os.path.join(DIR, new, ".helper")
    if was != new:
        tmp = os.path.join(DIR, new + ".part")
        shutil.rmtree(tmp, ignore_errors=True)
        os.makedirs(tmp)
        helper = unpack(sha, tmp)
        put(os.path.join(tmp, ".helper"), helper)
        own_address(tmp)
        if was:
            keep_addresses(os.path.join(DIR, was), tmp)
        shutil.rmtree(os.path.join(DIR, new), ignore_errors=True)
        os.rename(tmp, os.path.join(DIR, new))
        if os.path.lexists(link + ".new"):
            os.unlink(link + ".new")
        os.symlink(new, link + ".new")
        os.replace(link + ".new", link)
        for d in os.listdir(DIR):  # keep this one and the one before
            if d.startswith("site-") and d not in (new, was):
                shutil.rmtree(os.path.join(DIR, d), ignore_errors=True)
        say("page online:", sha[:12])
    elif not os.path.isdir(os.path.join(DIR, new, "art", "p")):  # the version of this program before this one put it there
        own_address(os.path.join(DIR, new))
    site.update(etag=h.get("ETag") or "", sha=sha[:12])
    read_hidden()
    read_keys()
    read_cities()
    if os.path.exists(mine):
        with open(mine, "rb") as f:
            if renew(f.read()):
                stop()
    return was != new


def read_hidden():
    try:
        with open(os.path.join(DIR, "site", "data", "hide.txt")) as f:
            now = {w.group(1).lower() for w in re.finditer(r"^([0-9A-Fa-f]{6})\b", f.read(), re.M)}
    except OSError:
        return
    hidden.clear()
    hidden.update(now)


# ---------------------------------------------------------------- jobs
def age(name):
    try:
        return time.time() - os.path.getmtime(os.path.join(LIVE, name))
    except OSError:
        return 1e9


def every(seconds, what, first=0, retry=900):
    def run():
        time.sleep(first)
        while True:
            try:
                what()
                time.sleep(seconds)
            except Exception as e:  # noqa: BLE001 - a job must never stop for good
                wrong(what.__name__, e)
                if not isinstance(e, (RuntimeError, OSError, ValueError)):
                    traceback.print_exc()
                time.sleep(min(retry, seconds))
    threading.Thread(target=run, daemon=True).start()


def sky_loop():
    while True:
        try:
            t = time.time()
            sky.step(t)
            time.sleep(max(5, 30 - (time.time() - t)))
        except Exception as e:  # noqa: BLE001
            wrong("sky_loop", e)
            traceback.print_exc()
            time.sleep(60)


def mark_regions():
    """Looks at the planes around markers, evenly through the whole day. Too many areas for our requests: then for a part of the day, which the page says."""
    write_watched()
    todo = {id(r): r for r in (region_of(m["lat"], m["lon"]) for m in marks.list)}
    s = SOURCES[0]
    gap = max(170, min(BRIDGE - 40, len(todo) * 86400 / max(1, s.easy / 2)))
    s.share = min(s.easy // 2, int(len(todo) * 86400 / gap))
    for r in sorted(todo.values(), key=lambda r: r.t):
        refresh(r, gap=gap, what=MARK)


def load_old_sats():
    """After a restart CelesTrak is not asked again: the last download is still on the disk."""
    p = os.path.join(DIR, "sats.json.gz")
    if os.path.exists(p) and age("sats.gz") < 3 * 86400:
        with gzip.open(p, "rt") as f:
            rows = json.load(f)
        sky.load(rows)
        tell_stations(rows)


def sats_job():
    if age("sats.gz") > 3 * 3600 - 60:
        get_sats()


ending = []


def stop(*_):
    """The last things to write down before this program ends."""
    if ending:
        return  # systemd says it to everybody and start.sh once more: the second time would wait for ever for a lock that the first time holds
    ending.append(True)  # a plain list, because threading.Event has a lock of its own
    for what in (keep_asked, write_watched, keep_oops, keep_cities):
        try:
            what()
        except Exception as e:  # noqa: BLE001
            say(what.__name__, e)
    os._exit(0)


busy = []  # [time, work waiting for each processor], every two minutes for a day


def machine():
    """Is there still room on the server? [work waiting for each processor (1 = just all it can do), the most of the last 24 hours, free memory in MB]"""
    t = time.time()
    if not busy or t - busy[-1][0] > 100:
        busy.append([t, os.getloadavg()[1] / (os.cpu_count() or 1)])
        while t - busy[0][0] > 86400:
            busy.pop(0)
    try:
        with open("/proc/meminfo") as f:
            free = next(int(x.split()[1]) // 1024 for x in f if x.startswith("MemAvailable"))
    except (OSError, StopIteration, ValueError, IndexError):
        free = None
    return [round(busy[-1][1], 2), round(max(b[1] for b in busy), 2), free]


def memory():
    try:
        with open("/proc/self/status") as f:
            return int(re.search(r"VmRSS:\s+(\d+)", f.read()).group(1)) // 1024
    except (OSError, AttributeError):
        return 0


def status():
    """What works at the moment. Open to everybody, so no places and no names in it."""
    t, n = time.time(), {}
    for s in list(SOURCES):
        with s.lock:
            n[s.name] = list(s.today(t))
    first, last = n[SOURCES[0].name], n[SOURCES[-1].name]
    return {"now": int(t * 1000), "marks": True, "planes": SOURCES[0].name, "sats": int(age("sats.gz")), "launches": int(age("launches.json")), "page": site["sha"], "up": int(t - BORN), "memory_mb": memory(), "machine": machine(),
            "asked_today": {k: sum(v) for k, v in n.items()}, "single": {s.name: [n[s.name][ONE], s.ones] for s in SOURCES}, "month": {s.name: [s.month[1], s.month[2], s.day, s.boards] for s in SOURCES if s.month}, "areas_watched": sum(t - r.wanted < 90 for r in list(regions.values())), "crowd": [int(crowd["on"]), len(lookers), sum(t - c.t < SHOWN for c in list(circles.values())), round(crowd["every"]), len(crowd["asks"])], "boards": [sum(t - r.board < BOARD + 60 for r in list(regions.values())), max(0, first[TV] - len(city_asked) - len(framed_asked))],
            "framed": [len(framed_seen), len(framed_on), len(framed_asked), len(glob.glob(os.path.join(GROUND_DIR, "*.gz")))], "wide": [sum(t - c.wanted < 90 for c in list(cells.values())), first[WIDE], sum(t - c.t < SHOWN for c in list(cells.values())), last[WIDE]], "cities": [len(cities), len(city_asked), round(city_gap()), int(t - max((c["looked"] for c in list(cities.values())), default=t))], "refused": {s.name: s.refused() for s in SOURCES}, "markers": len(marks.list), "shared": shared_today[1:] if shared_today[0] == int(t) // 86400 else [0, 0, 0], "trouble": trouble[-8:], "lock": lock["public"], "joined": news["locked"], "inside": news["inside"], "oops": news["oops"]}


def launches_job():
    """Every 20 minutes. Around a launch every 6, and right after its time every 2: then one wants to know whether it really flew."""
    now, wait = time.time(), 1200
    try:
        with open(os.path.join(LIVE, "launches.json")) as f:
            for x in json.load(f)["list"]:
                since = now - x["t"] / 1000
                if x["exact"] in ("SEC", "MIN") and -1500 < since < (10800 if x.get("state") == "Hold" else 2400):
                    wait = min(wait, 140 if 60 < since < 700 and x.get("state") == "Go" else 360)
    except (OSError, ValueError, KeyError):
        pass
    asked_launches[:] = [t for t in asked_launches if now - t < 3600]
    if age("launches.json") > (wait if len(asked_launches) < 13 else 1200) - 30:  # 15 questions an hour are free
        asked_launches.append(now)
        get_launches()


def about_job():
    if age("about.json") > 86400 - 60 or small("rests") is None:
        get_about()


def crew_job():
    """Every three hours, but not around a launch: then launches_job needs its questions."""
    now = time.time()
    if age("crew.json") < 3 * 3600 - 60 or sum(now - t < 3600 for t in list(asked_launches)) > 7:
        return
    try:
        with open(os.path.join(LIVE, "launches.json")) as f:
            if any(-3600 < now - x["t"] / 1000 < (10800 if x.get("state") == "Hold" else 3600) for x in json.load(f)["list"] if x["exact"] in ("SEC", "MIN")):
                return
    except (OSError, ValueError, KeyError):
        pass
    get_crew()


# ---------------------------------------------------------------- what somebody shares
# A shared link opens the map itself. A messenger reads its first lines and shows the words and the picture that stand there, so
# the friend sees what was shared before opening it. The picture of a single thing is ready made (art/share, tools/sharekit.mjs).
# Somebody's sky is painted here, from the list that their page sends in the moment they share it. The words and all parts of the
# picture are our own: nobody can put anything of theirs under our address.
LANGS, PICTURES, SHARED_DAYS = ("en", "de", "nl", "fr", "ro"), 1, 30
MONTHS = {"en": "January February March April May June July August September October November December", "de": "Januar Februar März April Mai Juni Juli August September Oktober November Dezember",
          "nl": "januari februari maart april mei juni juli augustus september oktober november december", "fr": "janvier février mars avril mai juin juillet août septembre octobre novembre décembre",
          "ro": "ianuarie februarie martie aprilie mai iunie iulie august septembrie octombrie noiembrie decembrie"}
FLIGHT = {"en": "Flight", "de": "Flug", "nl": "Vlucht", "fr": "Vol", "ro": "Zborul"}
SEE = "See what's flying over you: satellites, space stations, planes and rockets, live."
KNOWN = {"iss": "Space station (ISS)", "tiangong": "Chinese space station", "hubble": "Hubble telescope"}  # the page has them in five languages
WRITTEN = {k.lower(): k for k in "NOAA GOES OneWeb SpaceMobile BlueBird TerraSAR ICEYE SWOT SMAP GSAT SES JPSS KOMPSAT RADARSAT COSMO SKYMED LEMUR SAR USA GPS NISAR PACE AQUA".split()}
share_lock, share_wait, painted, shared_today, named_like = threading.Lock(), threading.Semaphore(20), {}, [0, 0, 0, 0], {"rows": None, "all": {}}  # painted: the last pictures; shared_today: [day, sent, painted, ms for the last one]


def share_file(name, mode="rb"):
    return open(os.path.join(DIR, "site", "art", "share", str(PICTURES), name), mode, **({} if "b" in mode else {"encoding": "utf-8"}))


def said(text, lang):
    """A text of the page in another language, from the page's own files."""
    if lang == "en":
        return text
    try:
        with open(os.path.join(DIR, "site", "tongues", lang + ".js"), encoding="utf-8") as f:
            k = "  " + json.dumps(text, ensure_ascii=False) + ": "
            return next(json.loads(x[len(k):].rstrip().rstrip(",")) for x in f if x.startswith(k))
    except (OSError, ValueError, StopIteration):
        return text


def sat_called(link):
    """The name of a satellite as the page writes it into a link (starlink-30107, or only its number), and how one writes it."""
    if named_like["rows"] is not sky.rows:
        rows, every_one = sky.rows, {}
        for n, i, _ in rows:
            for k in (re.sub(r"[^a-z0-9]+", "-", re.sub(r" \[.*", "", n).lower()).strip("-"), str(i)):
                every_one.setdefault(k, n)
        named_like.update(rows=rows, all=every_one)
    n = named_like["all"].get(link)
    return n and " ".join(WRITTEN.get(w.lower()) or (w if re.search(r"\d", w) or len(w) < 4 else w.capitalize()) for w in re.split(r"[\s-]+", re.sub(r" ?[\[(].*", "", n)) if w)


def shared(name, hint):
    """What a shared link means: {to: what the map opens, title, thing: which ready picture, id: whose sky}. None: this is no such link."""
    words = re.split(r"[^a-z0-9_]+", hint.lower())[:4]
    lang = next((w for w in words if w in LANGS), "en")
    thing = next((w for w in words if w not in LANGS and re.fullmatch(r"[a-z0-9_]{2,16}", w) and os.path.isfile(os.path.join(DIR, "site", "art", "share", str(PICTURES), w + ".jpg"))), "")
    r = {"lang": lang, "thing": thing, "title": "", "id": ""}
    if m := re.fullmatch(r"sky(?:-([a-z0-9]{10}))?", name):
        return {**r, "to": "see=sky", "id": m.group(1) or "", "title": said("See what's flying over you", lang), "thing": ""}
    if m := re.fullmatch(r"flight-((?:[A-Z]{2,3}|[A-Z]\d|\d[A-Z])\d{1,4}[A-Z]{0,2}|N\d{1,5}[A-Z]{0,2}|[A-Z0-9]{1,2}-[A-Z0-9]{3,5})", name, re.I):
        return {**r, "to": "flight=" + m.group(1).upper(), "title": f"{FLIGHT[lang]} {m.group(1).upper()}", "thing": thing or "a320"}
    if m := re.fullmatch(r"launch-([0-9a-f]{8})", name):
        try:
            with open(os.path.join(LIVE, "launches.json"), encoding="utf-8") as f:
                q = next(x for x in json.load(f)["list"] if str(x.get("uid") or "").startswith(m.group(1)))
            r["title"] = plain(str(q.get("name") or "").replace(" | ", ": "), 80)
        except (OSError, ValueError, KeyError, StopIteration):
            pass
        return {**r, "to": "launch=" + m.group(1), "thing": thing or "falcon"}
    if len(name) <= 50 and re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", name):
        title = said(KNOWN[name], lang) if name in KNOWN else sat_called(name) or ""  # nobody knows it: then the words and the picture of the map
        return {**r, "to": "see=" + name, "title": title, "thing": (thing or (name if name in KNOWN else "")) if title else ""}
    return None


def shared_page(name, hint):
    """The map's own page, with the words and the picture for the messenger in its first lines. theme.js opens what it says in data-to."""
    w = shared(name, hint)
    if not w:
        return None
    with open(os.path.join(DIR, "site", "index.html"), encoding="utf-8") as f:
        page = f.read()
    home, picture = f"https://{our_host() or 'oradaro.com'}", ""
    if w["id"]:
        o = some_sky(w["id"], 4)
        if o:
            w["lang"], w["title"], picture = o["l"], f"{counted(o)} {' '.join(share_kit()['words'][words_for(o)][1])}", f"{home}/now/{name}.png"
    if not picture:
        picture = f"{home}/art/share/{PICTURES}/{w['thing']}.jpg" if w["thing"] else f"{home}/share.jpg"
    esc = lambda x: x.replace("&", "&amp;").replace('"', "&quot;").replace("<", "&lt;")  # noqa: E731
    page = re.sub(r'<link rel="canonical"[^>]*>\n?', '<meta name="robots" content="noindex">\n', page, count=1)
    for k, v in (("url", f"{home}/now/{name}" + (f"?{hint}" if re.fullmatch(r"[a-z0-9_.]{1,40}", hint) else "") if w["title"] else home + "/"), ("title", w["title"]), ("description", said(SEE, w["lang"])), ("image", picture), ("image:alt", w["title"])):
        if v:
            page = re.sub(rf'(<meta property="og:{k}" content=")[^"]*', lambda m: m.group(1) + esc(v), page, count=1)
    page = re.sub(r'\b(href|src)="(?![a-z]+:|/|#)', r'\1="/', page)  # it stands one floor deeper than the page itself
    return page.replace("<html ", f'<html data-to="?{esc(w["to"])}" ', 1).encode()


def counted(o):
    return sum(len(v) // 4 for v in o["s"].values())


def words_for(o):
    """Which of the ready written words go with the number: '1 satellite is ...', '7 satellites are ...', and in Romanian another one from 20 on."""
    n = counted(o)
    return o["l"] + ("0" if n == 1 else "1" if o["l"] != "ro" or n % 100 in range(1, 20) else "2")


def sky_sent(o, ip):
    """A page tells what was over somebody who shares it. Only our own names, whole numbers and a time fit into this."""
    kit = share_kit()
    i, day = o["id"], [int(x) for x in o["day"]]
    date(*day)
    if not re.fullmatch(r"[a-z0-9]{10}", i) or o["l"] not in LANGS or not re.fullmatch(r"\d{1,2}[:.]\d\d(?: [AP]M)?", o["at"]) or not 2000 < day[0] < 2100:
        raise ValueError("sky")
    for k, v in o["s"].items():
        if "i" + k not in kit["where"] or not v or len(v) % 4 or not all(type(x) is int for x in v):
            raise ValueError("sky")
        if any(v[j] ** 2 + v[j + 1] ** 2 > 1e6 or abs(v[j + 2]) > 360 or not 40 <= v[j + 3] <= 700 for j in range(0, len(v), 4)):
            raise ValueError("sky")
    if not 0 < counted(o) <= 400 or not fair_for(ip, 40, 8, "share ")():
        raise ValueError("sky")
    t = int(time.time())
    with db() as c:
        c.execute("insert or ignore into skies values(?, ?, ?)", (i, t, json.dumps({k: o[k] for k in ("l", "at", "day", "s")}, separators=(",", ":"))))
        c.execute("delete from skies where id in (select id from skies order by made desc limit -1 offset 5000)")
    with share_lock:
        if shared_today[0] != t // 86400:
            shared_today[:] = [t // 86400, 0, 0, 0]
        shared_today[1] += 1


def some_sky(i, wait=0):
    """wait: the messenger can be faster than the page, which sends its list in the same moment. The first four letters of the
    number are the minute it was made in (share.js), so nobody waits for a sky that we have forgotten long ago."""
    def kept():
        with db() as c:
            r = c.execute("select what from skies where id = ?", (i,)).fetchone()
        return json.loads(r[0]) if r else None

    o = kept()
    if not o and wait and (time.time() // 60 - int(i[:4], 36) + 5) % 36 ** 4 < 15 and share_wait.acquire(blocking=False):
        try:
            end = time.time() + wait
            while not o and time.time() < end:
                time.sleep(.25)
                o = kept()
        finally:
            share_wait.release()
    return o


def share_kit():
    """The parts of the picture, read once for each version of the page."""
    if share_kit.of != site["sha"] or not share_kit.kit:
        with share_file("kit.json", "r") as f:
            kit = json.load(f)
        share_kit.kit, share_kit.of = kit, site["sha"]
    return share_kit.kit


share_kit.kit, share_kit.of = None, ""


def sky_picture(i):
    """The picture for one shared sky, as a PNG. One at a time: this server is small, and the planes come first."""
    if i in painted:
        return painted[i]
    o = some_sky(i, 4)
    if not o:
        return None
    if not share_lock.acquire(timeout=12):
        raise Busy
    try:
        if i not in painted:
            t = time.time()
            painted[i] = paint_sky(o)
            for k in list(painted)[:-12]:
                del painted[k]
            shared_today[2], shared_today[3] = shared_today[2] + 1, round((time.time() - t) * 1000)
        return painted[i]
    finally:
        share_lock.release()


def paint_sky(o):
    import numpy as np
    kit = share_kit()
    with share_file("kit.bin") as f:
        raw = zlib.decompress(f.read())

    def part(name):
        shape, at = kit["where"][name]
        return np.frombuffer(raw, np.uint8, math.prod(shape), at).reshape(shape).astype(np.float32) / 255

    ink = part("paper").copy()  # how black each point is; the rest is yellow

    def on(mask, x, y, f):
        h, w = mask.shape
        ink[y:y + h, x:x + w] = f(ink[y:y + h, x:x + w], mask)

    more, less = lambda a, b: np.maximum(a, b), lambda a, b: a * (1 - b)
    # the number in yellow on a black sign, like the way to a gate
    n, size, left = str(counted(o)), kit["digit"], kit["left"]
    wide = [kit["digits"][int(c)] for c in n]
    w, h, y0, r = round(sum(wide) + size * .56), round(size * 1.24), 150, size * .17
    gy, gx = np.mgrid[0:h, 0:w].astype(np.float32) + .5
    dx, dy = np.maximum(np.abs(gx - w / 2) - w / 2 + r, 0), np.maximum(np.abs(gy - h / 2) - h / 2 + r, 0)
    on(np.clip(r + .5 - np.hypot(dx, dy), 0, 1), left, y0, more)
    x = left + size * .28
    for c, a in zip(n, wide):
        on(part("d" + c), round(x) - 10, y0, less)
        x += a
    # the words below it, and the time
    on(part(words_for(o)), left - 4, y0 + h + 24, more)
    d, m, y = o["day"][2], MONTHS[o["l"]].split()[o["day"][1] - 1], o["day"][0]
    x = left
    for c in f"{o['at']}, {d}{'.' if o['l'] == 'de' else ''} {m} {y}":
        if "s" + c in kit["where"]:
            on(part("s" + c), round(x) - 8, 540, more)
        x += kit["letters"].get(c, 10)
    black, yellow = np.array([15, 16, 18], np.float32), np.array([255, 198, 41], np.float32)
    rgb = yellow + (black - yellow) * ink[..., None]
    # every satellite where it stood in the picture on the phone, turned the way it flew
    cx, cy, big = kit["disc"]
    s = kit["icon"]
    for name, v in o["s"].items():
        a = part("i" + name)
        a = np.pad(np.concatenate([a[..., :3] * a[..., 3:] * 255, a[..., 3:]], 2), ((1, 1), (1, 1), (0, 0)))
        for j in range(0, len(v), 4):
            px, py, turn, w = cx + v[j] / 1000 * big, cy + v[j + 1] / 1000 * big, math.radians(v[j + 2]), v[j + 3] / 1000 * big
            q = int(w * .75) + 1
            x0, y0 = max(0, int(px) - q), max(0, int(py) - q)
            x1, y1 = min(ink.shape[1], int(px) + q), min(ink.shape[0], int(py) + q)
            gy, gx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
            gx, gy = gx + .5 - px, gy + .5 - py
            u = np.clip((gx * math.cos(turn) + gy * math.sin(turn)) * s / w + s / 2 + .5, 0, s + .999)
            t = np.clip((-gx * math.sin(turn) + gy * math.cos(turn)) * s / w + s / 2 + .5, 0, s + .999)
            u0, t0 = u.astype(np.int32), t.astype(np.int32)
            fu, ft = (u - u0)[..., None], (t - t0)[..., None]
            c = (a[t0, u0] * (1 - fu) + a[t0, u0 + 1] * fu) * (1 - ft) + (a[t0 + 1, u0] * (1 - fu) + a[t0 + 1, u0 + 1] * fu) * ft
            rgb[y0:y1, x0:x1] = np.minimum(rgb[y0:y1, x0:x1] * (1 - c[..., 3:]) + c[..., :3] * 1.45, 255)  # a little brighter than on the map, on black
    return png(np.round(rgb).astype(np.uint8))


def png(rgb):
    import numpy as np
    h, w, _ = rgb.shape
    flat = rgb.reshape(h, w * 3)
    rows = np.zeros((h, w * 3 + 1), np.uint8)
    rows[1:, 0], rows[0, 1:], rows[1:, 1:] = 2, flat[0], flat[1:] - flat[:-1]  # each line as the difference to the one above: smaller

    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(rows.tobytes(), 6)) + chunk(b"IEND", b"")


# ---------------------------------------------------------------- the small map for other people's websites
# Anybody may put a small live map of a town or an airport on their website; embed.html makes the one line of code for it. It is a page of its
# own in a frame: /now/map/rotterdam/51.92/4.48 or /now/map/AMS. Caddy forbids for every answer of ours that others frame it, only this one
# says otherwise. Everything on it comes from here: the planes of the shared areas, and the ground, drawn once for each place.
FRAMED = "default-src 'none'; script-src 'self'; style-src '{}'; font-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors * file: data:"  # file: for somebody who tries it out with a file on the own computer
FRAMED_SHARE = .5        # so much of what the boards may ask in a day is there for the small maps
AROUND = 118             # km: the planes a small map gets
REACH, UNIT = 80, .05    # km: how far its ground goes to each side, and how long one step on it is
GROUND = 2               # goes up when the drawn ground changes
GROUND_DIR = os.path.join(DIR, "ground")
GROUNDS, NEW_GROUNDS = 5000, 90  # so many stay on the disk, so many new ones are drawn in an hour
PIECE = "https://tiles.openfreemap.org/planet"  # says where the pieces of the map are this week
framed_asked, framed_seen, framed_on = deque(), deque(), {}  # when an area was asked for only because of the small maps; when one was opened; website -> when, never written down
SAYS = ("small", "words", "flight")  # the programs that say something on a small map
framed_kept, over_kept, spots_kept = {}, {}, {}  # the page without its place, for (version, language); (place) -> planes; place -> what is there
ground_lock, ground_new, piece = threading.Lock(), deque(), {"at": "", "t": 0}


def slug(name):
    """'São Paulo' -> 'sao-paulo', as embed.js writes it into the address."""
    return re.sub(r"[^a-z0-9]+", "-", unicodedata.normalize("NFKD", name.lower().replace("ł", "l").replace("ı", "i").replace("ø", "o").replace("ß", "ss").replace("đ", "d")).encode("ascii", "ignore").decode()).strip("-")


def spot_at(lat, lon, name="", port=""):
    """What stands in our lists at this place: (name, land, lat, lon, letters of the airport), or None. Only such places get a small map, so nobody can ask for thousands of others."""
    k = port or f"{lat:.2f}|{lon:.2f}", name
    if k not in spots_kept:
        if len(spots_kept) > 3000:
            spots_kept.clear()
        with open(os.path.join(DIR, "site", "data", "ports.txt" if port else "cities.txt"), encoding="utf-8") as f:
            text = f.read()
        if port:
            m = re.search(rf"^{re.escape(port)}\|[^|\n]*\|([^|\n]*)\|([^|\n]*)\|([A-Z]{{2}})\|([-\d.]+)\|([-\d.]+)(?:\||$)", text, re.M)
            out = m and (f"{m[1]}|{m[2]}" if m[2] else m[1], m[3], float(m[4]), float(m[5]), port)
        else:
            q = [(m[1], m[2]) for m in re.finditer(rf"^([^|\n]+)\|([A-Za-z]{{2}})\|{re.escape(k[0])}(?:\||$)", text, re.M)]
            q = next((x for x in q if slug(x[0]) == name), q[0] if q else None)  # two at the same place: a town and one of its quarters
            out = q and (q[0], q[1].upper(), lat, lon, "")
            if not q and name:  # the list has changed since somebody put the map on their page: the town of this name, or the closest one
                near = [(km(lat, lon, float(x[2]), float(x[3])), x) for x in (y.split("|") for y in text.splitlines()) if abs(float(x[2]) - lat) < .3]
                near = min(((slug(x[0]) != name, d, x) for d, x in near if d < 25), default=None)
                out = near and (near[2][0], near[2][1].upper(), float(near[2][2]), float(near[2][3]), "")
        spots_kept[k] = out
    return spots_kept[k]


def is_spot(lat, lon):
    """Is it one of our towns or airports?"""
    if spot_at(lat, lon):
        return True
    k = f"{lat:.2f}|{lon:.2f}", "an airport"
    if k not in spots_kept:
        with open(os.path.join(DIR, "site", "data", "ports.txt"), encoding="utf-8") as f:
            spots_kept[k] = any(abs(float(a) - lat) < .006 and abs(float(b) - lon) < .006 for a, b in (x.rstrip("\n").split("|")[5:7] for x in f if x.count("|") > 5))
    return spots_kept[k]


def framed_page(spot, lang, look):
    """The page in the frame. Its programs come from the address of this version, see own_address, and it holds only those sentences of its language that they can say."""
    top = os.path.join(DIR, "site")
    k = os.path.realpath(top), lang
    if k not in framed_kept:
        def text(name):
            with open(os.path.join(top, name), encoding="utf-8") as f:
                return f.read()
        page, style, code, words = text("small.html"), text("small.css"), "".join(text(n + ".js") for n in SAYS), {}
        style = re.sub(r"\s*\n\s*", " ", re.sub(r"/\*.*?\*/", "", style, flags=re.S)).strip()
        if lang != "en":
            for x in text(f"tongues/{lang}.js").splitlines():
                m = re.fullmatch(r'  ("(?:[^"\\]|\\.)*"): ("(?:[^"\\]|\\.)*"),?', x)
                if m and (m[1][1] == "@" or json.loads(m[1]) in code):
                    words[json.loads(m[1])] = json.loads(m[2])
        at = re.search(r'src="(/art/p/\w+/)', text("index.html"))
        page = page.replace("{style}", style).replace("{at}", at[1] if at else "/").replace("{words}", json.dumps(words, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c"))
        if len(framed_kept) > 20:
            framed_kept.clear()
        framed_kept[k] = page, words, FRAMED.format("sha256-" + base64.b64encode(hashlib.sha256(style.encode()).digest()).decode())
    page, words, rule = framed_kept[k]
    esc = lambda x: str(x).replace("&", "&amp;").replace('"', "&quot;").replace("<", "&lt;")  # noqa: E731
    name, land, lat, lon, port = spot
    for a, b in (("lang", lang), ("look", look), ("name", name), ("land", land), ("lat", f"{lat:g}"), ("lon", f"{lon:g}"), ("port", port), ("ground", GROUND)):
        page = page.replace("{" + a + "}", esc(b))
    return page.encode(), rule


def framed_gap():
    """Seconds between two looks at the same area for the small maps, 0: today's share is used up. It is a part of what the boards may use, so the people at the map never notice."""
    used = len(framed_asked) / max(1, FRAMED_SHARE * SOURCES[0].boards)
    return 0 if used >= 1 else 60 if used < .5 else 120 if used < .8 else 240


def over(lat, lon, ip=""):
    """The planes around a place, for the small maps, ready to send. All of them in the same area share one look at the sky, and an area next to it does as well when it holds everything around the place."""
    r, now = region_of(lat, lon), time.time()
    r.framed = now
    while framed_asked and framed_asked[0] < now - 86400:
        framed_asked.popleft()
    gap = framed_gap()
    r = max((x for x in areas() if x.t > r.t and now - x.t < (gap or BOARD) and x.holds(lat, lon, AROUND)), key=lambda x: x.t, default=r)
    if crowded():
        looker(lat, lon, board=True)  # in a crowd it waits for its turn like a board, see look_around
    elif gap and now - r.t >= gap:
        refresh(r, gap, TV, fair_for(ip, 90, 6, "framed ") if ip else None, 1)  # 1: some of every minute always stays free for the people at the map
        if r.t >= now:
            framed_asked.append(now)
    now, k = time.time(), (round(lat, 2), round(lon, 2))
    ok, kept = now - r.t < BOARD, over_kept.get(k)
    if not kept or kept[0] != r.t:
        near = [p for p in r.planes if km(lat, lon, p[5], p[6]) < AROUND]
        some = {c for p in near for c in p[12:14]}
        if len(over_kept) > 2000:
            over_kept.clear()
        kept = over_kept[k] = r.t, json.dumps({"planes": near, "ports": {c: v for c, v in r.ports.items() if c in some}, "turns": {p[0]: r.turns[p[0]] for p in near if p[0] in r.turns}}, ensure_ascii=False, separators=(",", ":")).encode()[1:-1]
    head = {"now": int(now * 1000), "src": r.src, "ok": ok, "wait": int(max(12, min(BOARD, r.t + (gap or 120) - now + 1)) * 1000) if ok else 30000 if gap else 120000}
    return json.dumps(head, separators=(",", ":")).encode()[:-1] + b"," + (kept[1] if ok else b'"planes":[]') + b"}"


# The ground of a small map: sea and lakes, rivers, built-up land, woods, motorways and borders. OpenFreeMap has all of it in pieces of 200 KB, up to
# nine of them for one place. Drawn a little coarser and without what nobody sees here it is 35 KB, and no visitor of another website has to fetch
# anything from a third one. The names of the towns come from our own list: in the map that everybody can edit one near Rotterdam was called "kazakshtan".
def number_at(b, i):
    r = s = 0
    while True:
        c = b[i]
        i, r, s = i + 1, r | (c & 127) << s, s + 7
        if c < 128:
            return r, i


def parts_of(b, i, end):
    """What stands in a piece (protocol buffers): (number of the field, value) or (number, begin, end)."""
    while i < end:
        k, i = number_at(b, i)
        if k & 7 == 2:
            n, i = number_at(b, i)
            yield k >> 3, i, i + n
            i += n
        elif k & 7 == 0:
            v, i = number_at(b, i)
            yield k >> 3, v, 0
        else:
            n = 4 if k & 7 == 5 else 8
            yield k >> 3, i, i + n
            i += n


def numbers_in(b, i, end):
    out = []
    while i < end:
        v, i = number_at(b, i)
        out.append(v)
    return out


def value_in(b, i, end):
    f, x, e = next(parts_of(b, i, end))
    return b[x:e].decode("utf-8", "replace") if f == 1 else x if f in (4, 5) else (x >> 1) ^ -(x & 1) if f == 6 else bool(x) if f == 7 else None


def lines_in(g):
    """The drawing commands of a thing: every line or edge as a list of points."""
    out, x, y, i = [], 0, 0, 0
    while i < len(g):
        what, n = g[i] & 7, g[i] >> 3
        i += 1
        if what == 7:
            continue
        for _ in range(n):
            x, y, i = x + ((g[i] >> 1) ^ -(g[i] & 1)), y + ((g[i + 1] >> 1) ^ -(g[i + 1] & 1)), i + 2
            if what == 1:
                out.append([(x, y)])
            else:
                out[-1].append((x, y))
    return out


def things_in(b, want):
    """(layer, 1 a point, 2 a line or 3 an area, what is written on it, its lines, how fine they are) for everything in these layers of a piece."""
    for f, i, e in parts_of(b, 0, len(b)):
        if f != 3:
            continue
        layer = next(b[x:y].decode() for g, x, y in parts_of(b, i, e) if g == 1)
        if layer not in want:
            continue
        keys, values, things, fine = [], [], [], 4096
        for g, x, y in parts_of(b, i, e):
            if g == 2:
                things.append((x, y))
            elif g == 3:
                keys.append(b[x:y].decode())
            elif g == 4:
                values.append(value_in(b, x, y))
            elif g == 5:
                fine = x
        for x, y in things:
            p = {g: (u, v) for g, u, v in parts_of(b, x, y)}
            t = numbers_in(b, *p[2]) if 2 in p else []
            yield layer, p.get(3, (0,))[0], {keys[a]: values[c] for a, c in zip(t[::2], t[1::2])}, lines_in(numbers_in(b, *p[4])) if 4 in p else [], fine


def coarser(p, most):
    """The same line with fewer points, none of which was farther than `most` from the new one (Douglas and Peucker)."""
    keep, todo = {0, len(p) - 1}, [(0, len(p) - 1)]
    while todo:
        a, z = todo.pop()
        (ax, ay), far, at = p[a], most * most, 0
        dx, dy = p[z][0] - ax, p[z][1] - ay
        w = dx * dx + dy * dy
        for i in range(a + 1, z):
            x, y = p[i][0] - ax, p[i][1] - ay
            if w:
                s = max(0, min(1, (x * dx + y * dy) / w))
                x, y = x - s * dx, y - s * dy
            if x * x + y * y > far:
                far, at = x * x + y * y, i
        if at:
            keep.add(at)
            todo += [(a, at), (at, z)]
    return [p[i] for i in sorted(keep)]


def cut(p, m):
    """What lies of an area in the square from -m to m (Sutherland and Hodgman)."""
    if all(-m <= x <= m and -m <= y <= m for x, y in p):
        return p
    for axis, side in ((0, 1), (0, -1), (1, 1), (1, -1)):
        out = []
        for a, b in zip(p[-1:] + p[:-1], p):
            if (a[axis] * side <= m) != (b[axis] * side <= m):
                s = (m * side - a[axis]) / (b[axis] - a[axis])
                o = a[1 - axis] + s * (b[1 - axis] - a[1 - axis])
                out.append((o, m * side) if axis else (m * side, o))
            if b[axis] * side <= m:
                out.append(b)
        p = out
    return p


def cuts(p, m):
    """The pieces of a line in this square, each with one more point behind the edge."""
    inside, out = [max(abs(x), abs(y)) <= m for x, y in p], [[]]
    for i, q in enumerate(p):
        if any(inside[max(0, i - 1):i + 2]):
            out[-1].append(q)
        elif out[-1]:
            out.append([])
    return [c for c in out if len(c) > 1]


def steps(p):
    """Whole numbers, each point as the way from the one before."""
    out, x, y = [], 0, 0
    for a, b in p:
        a, b = round(a), round(b)
        out += [a - x, b - y]
        x, y = a, b
    return out


BUILT = ("residential", "commercial", "industrial", "suburb", "neighbourhood")
ON_GROUND = {  # layer -> (its name for the page, which things of it)
    "water": ("water", lambda t: t.get("brunnel") != "tunnel"), "landuse": ("built", lambda t: t.get("class") in BUILT), "landcover": ("green", lambda t: t.get("class") in ("wood", "grass")),
    "waterway": ("river", lambda t: t.get("brunnel") != "tunnel"), "transportation": ("road", lambda t: t.get("class") in ("motorway", "trunk")), "boundary": ("border", lambda t: t.get("admin_level") == 2 and not t.get("maritime")),
}


def draw_ground(lat, lon, load):
    """The ground around a place: steps of 50 m to the east and to the north of it. load(zoom, column, row): a piece of the map."""
    z = 7 if abs(lat) < 61 else 6 if abs(lat) < 75 else 5  # a piece is about 200 km wide
    n, around_it, reach = 2 ** z, math.cos(math.radians(lat)) * 2 * math.pi * EARTH / UNIT, REACH / UNIT
    u, v, d = (lon + 180) / 360, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2, reach / around_it
    out = {k: [] for k, _ in ON_GROUND.values()}
    for column in range(math.floor((u - d) * n), math.floor((u + d) * n) + 1):
        for row in range(max(0, math.floor((v - d) * n)), min(n - 1, math.floor((v + d) * n)) + 1):
            for layer, kind, t, lines, fine in things_in(load(z, column % n, row), ON_GROUND):
                k, wanted = ON_GROUND[layer]
                if not lines or not wanted(t):
                    continue
                s, x0, y0 = around_it / n / fine, (column / n - u) * around_it, (v - row / n) * around_it
                lines = [[(x0 + x * s, y0 - y * s) for x, y in p] for p in lines]
                if kind == 3:
                    least, rough = (30, 1.6) if k == "water" else (400, 5)  # 0.08 and 1 square kilometres; 80 and 250 metres
                    big = [p for p in lines if abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p, p[1:] + p[:1]))) / 2 >= least]
                    area = [steps(p) for p in (coarser(p, rough) for p in (cut(p, reach) for p in big) if p) if len(p) > 2]
                    out[k] += [area] if area else []
                elif kind == 2:
                    for p in (coarser(p, 2) for q in lines for p in cuts(q, reach)):
                        if len(p) > 2 or math.dist(p[0], p[-1]) > 8:
                            out[k].append(steps(p))
    return out


def on_ground(lat, lon):
    """The towns and the airports on the ground of a small map, the largest first: [steps to the east, steps to the north, name, land]."""
    wide, up = math.cos(math.radians(lat)) * EARTH / UNIT, lambda a: math.asinh(math.tan(math.radians(a)))

    def near(name, most, what, where):
        out = []
        with open(os.path.join(DIR, "site", "data", name), encoding="utf-8") as f:
            for i, x in enumerate(f):
                if what and i > 1300 and len(out) > 3:  # the busiest come first: next to Heathrow nobody looks for the small ones
                    break
                x = x.rstrip("\n").split("|")
                a, b = float(x[where]), float(x[where + 1])
                if abs(a - lat) < 2 and len(out) < most:
                    e, n = ((b - lon + 540) % 360 - 180) * math.pi / 180 * wide, (up(a) - up(lat)) * wide
                    if max(abs(e), abs(n)) < REACH / UNIT and (what > 0 or x[1].isupper()):  # small letters: only a quarter of a town
                        out.append([round(e), round(n), x[0], x[1]] if not what else [round(e), round(n), x[0]])
        return out
    return {"towns": near("cities.txt", 60, 0, 2), "ports": near("ports.txt", 12, 1, 5)}


def piece_of_map(z, x, y):
    now = time.time()
    if now - piece["t"] > 43200:
        s, b, _ = get(PIECE, timeout=15)
        at = json.loads(b)["tiles"][0] if s == 200 else ""
        if not re.fullmatch(r"https://tiles\.openfreemap\.org/[\w/{}.-]+", at):
            raise RuntimeError(f"OpenFreeMap answered {s}")
        piece.update(at=at, t=now)
    s, b, _ = get(piece["at"].replace("{z}", str(z)).replace("{x}", str(x)).replace("{y}", str(y)), timeout=15, limit=4_000_000)
    if s in (204, 404):
        return b""  # nothing there
    if s != 200:
        piece["t"] = 0
        raise RuntimeError(f"OpenFreeMap answered {s}")
    return b


def ground_at(lat, lon, ip=""):
    """The ground of a small map, packed (gzip). It is drawn when somebody asks for the place for the first time and then stays on the disk."""
    f = os.path.join(GROUND_DIR, f"{GROUND}_{lat:.2f}_{lon:.2f}.gz")

    def kept():
        with open(f, "rb") as r:
            b = r.read()
        os.utime(f)  # the ones nobody looks at any more go first
        return b
    if os.path.exists(f):
        return kept()
    if not ground_lock.acquire(timeout=25):  # one after the other: there is only one processor
        raise Busy()
    try:
        if os.path.exists(f):
            return kept()
        now = time.time()
        while ground_new and ground_new[0] < now - 3600:
            ground_new.popleft()
        if len(ground_new) >= NEW_GROUNDS or (ip and not fair_for(ip, 25, 8, "ground ")()):
            raise Busy()
        ground_new.append(now)
        o = {**draw_ground(lat, lon, piece_of_map), **on_ground(lat, lon)}
        b = gzip.compress(json.dumps(o, ensure_ascii=False, separators=(",", ":")).encode(), 9, mtime=0)
        os.makedirs(GROUND_DIR, exist_ok=True)
        put(f, b)
        return b
    except (OSError, ValueError, KeyError, IndexError, StopIteration, RuntimeError) as e:
        wrong("ground", e)
        raise Busy() from e
    finally:
        ground_lock.release()


def tidy_grounds():
    """Only the grounds somebody looked at lately stay, and none of an older kind."""
    if os.path.isdir(GROUND_DIR):
        old = sorted(os.scandir(GROUND_DIR), key=lambda d: (d.name.startswith(f"{GROUND}_"), d.stat().st_mtime), reverse=True)
        for d in [d for i, d in enumerate(old) if i >= GROUNDS or not d.name.startswith(f"{GROUND}_")]:
            os.unlink(d.path)


def opened_framed(site):
    """Counts the small maps that were opened, and on how many websites. The names of those stay in memory for a day and are never shown."""
    now = time.time()
    framed_seen.append(now)
    while framed_seen and framed_seen[0] < now - 86400 or len(framed_seen) > 200000:
        framed_seen.popleft()
    try:
        host = urllib.parse.urlsplit(site).hostname or ""
    except ValueError:
        host = ""
    if host and host != our_host():
        framed_on.pop(host, None)
        framed_on[host] = now
        if len(framed_on) > 5000:
            del framed_on[next(iter(framed_on))]


class Handler(BaseHTTPRequestHandler):
    server_version, sys_version, protocol_version = "p2sky", "", "HTTP/1.1"
    disable_nagle_algorithm = True  # an answer goes out at once, not 40 ms later

    def log_message(self, *a):
        pass

    def answer(self, code, obj, kind="application/json", name="", keep="", **more):
        """keep: how many seconds a browser may keep it. more: other headers, with _ for -."""
        b = obj if isinstance(obj, bytes) else json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode()
        self.send_response(code)
        self.send_header("Content-Type", kind if kind.startswith("image/") else kind + "; charset=utf-8")
        if name:
            self.send_header("Content-Disposition", f'inline; filename="{name}"')
        self.send_header("Content-Length", str(len(b)))
        self.send_header("Cache-Control", f"public, max-age={keep or 2592000}" if keep or kind.startswith("image/") else "no-store")
        for k, v in more.items():
            self.send_header(k.replace("_", "-"), v)
        if self.close_connection:
            self.send_header("Connection", "close")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(b)

    def ip(self):
        """The visitor's address as Caddy saw it. Only used to share the requests fairly, never written down."""
        return (self.headers.get("X-Forwarded-For") or "").split(",")[-1].strip()

    def user(self):
        return who((self.headers.get("Authorization") or "").replace("Bearer ", "").strip(), self.ip())

    def take(self):
        """Reads what was sent along, always and completely: Caddy uses a connection again for somebody else's request."""
        n = self.headers.get("Content-Length") or "0"
        if not n.isdigit() or int(n) > 8000 or self.headers.get("Transfer-Encoding"):
            self.close_connection = True
            if n.isdigit() and int(n) <= 100000:
                self.rfile.read(int(n))  # what lies there unread would cut off the answer
            return None
        return self.rfile.read(int(n))

    def body(self):
        o = json.loads(self.sent or b"{}")
        if not isinstance(o, dict):
            raise ValueError("form")
        return o

    def handle_one(self, method):
        self.sent = self.take()
        if self.sent is None:
            return self.answer(413, {"error": "too long"})
        u = urllib.parse.urlsplit(self.path)
        q = {k: v[0] for k, v in urllib.parse.parse_qs(u.query).items()}
        try:
            if u.path == "/now/planes" and method == "GET":
                lat, lon = float(q["lat"]), float(q["lon"])
                if not (abs(lat) <= 90 and abs(lon) <= 180):
                    raise ValueError("place")
                return self.answer(200, planes(lat, lon, self.ip(), "board" in q))
            if u.path == "/now/wide" and method == "GET":  # c=row.column.version,...  look=1: the map is still being moved
                want = [tuple(int(x) for x in k.split(".")) for k in q["c"].split(",")[:90]]
                if not all(len(k) == 3 and 0 <= k[0] < ROWS and 0 <= k[1] < columns(k[0]) for k in want):
                    raise ValueError("cells")
                return self.answer(200, wide(want, self.ip(), "look" in q))
            if u.path in ("/now/flight", "/now/flights") and method == "GET":
                hexes = q["hex"].lower().split(",")[:12]
                if not all(HEX.match(h) for h in hexes):
                    raise ValueError("plane")
                if u.path == "/now/flights":
                    return self.answer(200, flights(hexes, self.ip()))
                r = flight(hexes[0], self.ip())
                return self.answer(200, r) if r else self.answer(404, {"error": "gone"})
            if u.path == "/now/find" and method == "GET":
                return self.answer(200, {**find(q["q"], self.ip()), "now": int(time.time() * 1000)})
            if u.path == "/now/soon" and method == "GET":
                lat, lon = float(q["lat"]), float(q["lon"])
                if not (abs(lat) <= 90 and abs(lon) <= 180):
                    raise ValueError("place")
                visit(lat, lon, self.ip())
                return self.answer(200, {"ok": True})
            if u.path == "/now/clouds" and method == "GET":
                lat, lon = float(q["lat"]), float(q["lon"])
                if not (abs(lat) <= 90 and abs(lon) <= 180):
                    raise ValueError("place")
                try:
                    return self.answer(200, clouds(lat, lon))
                except (RuntimeError, OSError, KeyError) as e:
                    wrong("clouds", e)
                    return self.answer(503, {"error": "busy"})
            if u.path == "/now/remind.ics" and method == "GET":
                return self.answer(200, reminder(q), "text/calendar", "oradaro.ics")
            if u.path == "/now/oops" and method == "POST":
                complain(self.body(), self.headers.get("User-Agent") or "", self.ip())
                return self.answer(200, {"ok": True})
            if u.path == "/now/status" and method == "GET":
                return self.answer(200, status())
            m = re.match(r"^/now/marks(?:/(\d{1,12})(/seen)?)?$", u.path)
            if m:
                user = self.user()
                if not user:
                    return self.answer(401, {"error": "login"})
                i, tz = int(m.group(1)) if m.group(1) else 0, max(-900, min(900, int(q.get("tz", 0))))
                if method == "GET":
                    r = one_mark(user, i, tz, int(q.get("before", 1 << 53))) if i else list_marks(user, tz)
                    return self.answer(200, r) if r else self.answer(404, {"error": "gone"})
                if method == "POST" and not i:
                    r = add_mark(user, self.body(), tz)
                    return self.answer(200, r) if r else self.answer(409, {"error": "full", "most": MAX_MARKS})
                if method == "DELETE" and not i:  # the account is being deleted
                    with db() as c:
                        drop_marks(c, "user = ?", (user,))
                    marks.load()
                    return self.answer(200, list_marks(user, tz))
                if i and method in ("POST", "DELETE"):
                    o = self.body() if method == "POST" else {}
                    with db() as c:
                        if not c.execute("select 1 from marks where id = ? and user = ?", (i, user)).fetchone():
                            return self.answer(404, {"error": "gone"})
                        if method == "DELETE":
                            drop_marks(c, "id = ?", (i,))
                        elif m.group(2):
                            c.execute("update marks set seen = ? where id = ?", (int(time.time() * 1000), i))
                        else:
                            c.execute("update marks set name = ? where id = ?", (clean_name(o.get("name")) or "My marker", i))
                    if method == "DELETE":
                        marks.load()
                    return self.answer(200, list_marks(user, tz))
            if u.path == "/now/share" and method == "POST":
                sky_sent(self.body(), self.ip())
                return self.answer(200, {"ok": True})
            m = re.fullmatch(r"/now/(map|over|ground)/(?:([A-Z]{3})|(?:([a-z0-9-]{1,60})/)?(-?\d{1,2}(?:\.\d{1,2})?)/(-?\d{1,3}(?:\.\d{1,2})?))", u.path)
            if m and method == "GET":
                lat, lon = (float(m[4]), float(m[5])) if m[4] else (0, 0)
                if abs(lat) > 85 or abs(lon) > 180:
                    raise ValueError("place")
                if m[1] == "map":
                    spot = spot_at(lat, lon, m[3] or "", m[2] or "")
                    if not spot:
                        return self.answer(404, {"error": "gone"})
                    page, rule = framed_page(spot, q["lang"] if q.get("lang") in LANGS else "en", q["look"] if q.get("look") in ("dark", "light") else "auto")
                    opened_framed(self.headers.get("Referer") or "")
                    return self.answer(200, page, "text/html", keep=600, Content_Security_Policy=rule)
                if m[2] or not is_spot(lat, lon):
                    return self.answer(404, {"error": "gone"})
                if m[1] == "over":
                    return self.answer(200, over(lat, lon, self.ip()))
                b = ground_at(lat, lon, self.ip())
                if "gzip" not in (self.headers.get("Accept-Encoding") or ""):
                    return self.answer(200, gzip.decompress(b), keep=604800)
                return self.answer(200, b, keep=604800, Content_Encoding="gzip", Vary="Accept-Encoding")
            m = re.fullmatch(r"/now/([A-Za-z0-9-]{1,60})(\.png)?", u.path)
            if m and method == "GET":
                b = sky_picture(m.group(1)[4:]) if m.group(2) else shared_page(m.group(1), urllib.parse.unquote(u.query)[:60])
                return self.answer(200, b, "image/png" if m.group(2) else "text/html") if b else self.answer(404, {"error": "gone"})
            return self.answer(404, {"error": "not here"})
        except (KeyError, ValueError, TypeError):
            return self.answer(400, {"error": "form"})
        except (BrokenPipeError, ConnectionResetError):
            return None
        except Busy:
            return self.answer(503, {"error": "busy"})
        except Exception:  # noqa: BLE001
            traceback.print_exc()
            return self.answer(500, {"error": "server"})

    def do_GET(self):
        self.handle_one("GET")

    def do_HEAD(self):
        self.handle_one("GET")

    def do_POST(self):
        self.handle_one("POST")

    def do_DELETE(self):
        self.handle_one("DELETE")


class Server(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 1024  # so many may knock at the same moment. With Python's usual 5 all others are turned away and try again after one, three and seven seconds: 300 people at once waited for a quarter of a minute


def main():
    os.makedirs(LIVE, exist_ok=True)
    for d in (DIR, LIVE):
        os.chmod(d, 0o755)
    make_db()
    marks.load()
    try:
        load_joined()
    except Exception as e:  # noqa: BLE001 - then counting starts again
        wrong("load_joined", e)
    try:
        load_inside()
    except Exception as e:  # noqa: BLE001 - then counting starts again
        wrong("load_inside", e)
    try:
        load_oops()
    except Exception as e:  # noqa: BLE001 - then without the old ones
        wrong("load_oops", e)
    try:
        load_old_sats()
    except Exception as e:  # noqa: BLE001 - then the next download brings them
        say("old satellites:", e)
    signal.signal(signal.SIGTERM, stop)
    try:  # every question of a page is an open file as well, and the usual 1,024 of them are few on a day when many come
        most = resource.getrlimit(resource.RLIMIT_NOFILE)[1]
        resource.setrlimit(resource.RLIMIT_NOFILE, (min(most, 20000) if most > 0 else 20000, most))
    except (OSError, ValueError) as e:
        wrong("files", e)
    try:
        make_lock()
    except Exception as e:  # noqa: BLE001 - it works without
        wrong("lock", e)
    every(600, sats_job, 1)
    every(120, launches_job, 3)
    every(3600, about_job, 45)
    every(600, crew_job, 60)
    every(3600, ways_job, 15)
    every(30, mark_regions, 20)
    every(4, ahead, 25)
    every(8, cities_job, 40)
    every(10, whales_job, 50)
    every(60, keep_asked, 60)
    every(600, keep_cities, 600)
    every(600, forget_askers, 600)
    every(86400, tidy, 300)
    every(86400, tidy_grounds, 900)
    every(600, lock_joined, 8)
    every(600, lock_inside, 9)
    every(600, lock_oops, 9)
    read_hidden()
    read_keys()
    try:
        load_cities()
        read_cities()
    except Exception as e:  # noqa: BLE001 - then their numbers begin again
        wrong("load_cities", e)
    try:
        load_whales()
    except Exception as e:  # noqa: BLE001 - then the last seven days are fetched again
        wrong("load_whales", e)
    if os.environ.get("P2SKY_SITE", "1") == "1":
        every(180, get_site, 0, 300)
    threading.Thread(target=sky_loop, daemon=True).start()
    say("listening on", PORT, "planes from", ", ".join(s.name for s in SOURCES))
    Server(("127.0.0.1", PORT), Handler).serve_forever()


if __name__ == "__main__":
    sys.exit(main())
