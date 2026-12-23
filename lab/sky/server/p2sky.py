#!/usr/bin/env python3
"""Helper of the page that shows what is flying over you.

Listens on 127.0.0.1 only. Caddy passes /now/* on to it and serves the files it writes.

  /now/planes?lat=&lon=     planes with a live signal around a place
  /now/clouds?lat=&lon=     clouds and fog of the next days for a rough place, from MET Norway
  /now/status               what works at the moment
  /now/marks                markers of the person who is logged in, with how much flew over them (tz: minutes ahead of UTC)
  /now/marks/<id>           one marker with every plane and station, one by one
  /now/bell                 the message in the evening: GET the key for the browser, POST a device, DELETE it

It also keeps the satellite and rocket files fresh (/live/), and when lab/sky changes on GitHub it puts
the new page online and starts the new version of itself (server/start.sh goes back if that one fails).

Rules it follows: a plane is only passed on with a signal of the last minute; every source is asked
less often than it allows; exact places of visitors never reach it (the page rounds them), and
nothing about visitors is written down. It runs as its own user and can't open the account database:
PocketBase tells it who a login belongs to.

  P2SKY_DIR      where its files are (default /opt/paul2/sky)
  P2SKY_PB       PocketBase (default http://127.0.0.1:8090)
  P2SKY_FI_KEY   key of FlyItalyADSB (free, commercial use allowed). Without it: adsb.lol, 500 requests a day.
                 A key can also come locked with the page: data/locked.json, see tools/lock.py
  P2SKY_SITE     0 = leave the page and this program as they are
  P2SKY_BRANCH   the branch the page comes from (default main)
"""
import base64
import csv
import gzip
import hashlib
import io
import json
import math
import os
import re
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
import urllib.error
import urllib.parse
import urllib.request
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
MAX_BELLS = 8          # devices per account that get the evening message
EVENING = 20           # at this hour, where its owner lives, the evening message goes out
PUSH = os.environ.get("P2SKY_PUSH", "http://127.0.0.1:8099")  # the sender of messages on this server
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
        return e.code, e.read(2000) if e.code != 304 else b"", e.headers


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
    """Writes down how often each source was asked (nothing else), so that a restart can't make us ask more than is allowed."""
    out = {}
    for s in list(SOURCES):
        b = out[s.name] = {}
        with s.lock:
            for t, mark in s.asked:
                b.setdefault(str(int(t // 20)), [0, 0])[bool(mark)] += 1
    text = json.dumps(out, separators=(",", ":"))
    if text != kept["text"]:
        put(ASKED, text.encode())
        kept["text"] = text


def asked_before(name):
    try:
        with open(ASKED) as f:
            b, now = json.load(f).get(name, {}), time.time()
        return [(min(now, int(k) * 20 + 19), m) for k, n in sorted(b.items()) for m in (False, True) for _ in range(n[m]) if now - 86400 < int(k) * 20 + 19 < now + 40]
    except (OSError, ValueError, AttributeError, TypeError, IndexError):
        return []


class Source:
    """One provider of live planes, and how often it may be asked."""

    def __init__(self, name, gap, minute, day, url, headers=None):
        self.name, self.gap, self.minute, self.day, self.url, self.headers = name, gap, minute, day, url, headers or {}
        self.asked, self.rest, self.share = asked_before(name), 0, 0  # asked: (when, for a marker?); share: how many of a day's requests belong to the markers
        self.lock = threading.Lock()

    def may(self, mark=False):
        """Is there room for one more request? Markers and the people on the page can't use up each other's."""
        t = time.time()
        with self.lock:
            self.asked = [q for q in self.asked if q[0] > t - 86400]
            if t < self.rest or len(self.asked) >= self.day or sum(q[0] > t - 60 for q in self.asked) >= self.minute or sum(q[1] == mark for q in self.asked) >= (self.share if mark else self.day - self.share):
                return False
            self.asked.append((t, mark))
            return True

    def pace(self):
        """Seconds between two looks at the same area: slower when most of today's requests are used, never so slow that planes go missing."""
        used = sum(not q[1] for q in self.asked) / max(1, self.day - self.share)
        return self.gap if used < .4 else max(self.gap, 32) if used < .7 else max(self.gap, 48)

    def ask(self, lat, lon):
        s, b, h = get(self.url.format(lat=f"{lat:.2f}", lon=f"{lon:.2f}"), self.headers, 12)
        if s != 200:
            wait = 120
            try:
                wait = max(30, min(3600, int(h.get("Retry-After") or 120)))
            except ValueError:
                pass
            self.rest = time.time() + (wait if s in (429, 503) else 600 if s in (401, 403) else 60)
            raise RuntimeError(f"{self.name} answered {s}")
        return json.loads(b)


SOURCES = [Source("adsb.lol", 20, 6, 480, "https://api.adsb.lol/v2/point/{lat}/{lon}/250")]


def use_key(key):
    """With a key FlyItalyADSB comes first: 300,000 requests a month instead of 500 a day."""
    if key and not any(s.headers.get("X-Api-Key") == key for s in SOURCES):
        fi = Source("FlyItalyADSB", 12, 28, 9800, "https://api.flyitalyadsb.com/v2/lat/{lat}/lon/{lon}/dist/463", {"X-Api-Key": key})
        SOURCES[:] = [fi] + [s for s in SOURCES if s.name != fi.name]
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


class Region:
    """An area of 463 km around the middle of a fixed cell; everybody in the cell shares it."""

    def __init__(self, lat, lon):
        self.lat, self.lon = lat, lon
        self.lock, self.planes, self.text, self.t, self.src, self.tried, self.wanted = threading.Lock(), [], b"[]", 0, "", 0, 0


STEP = 3.0
regions, regions_lock = {}, threading.Lock()


def region_of(lat, lon):
    i = round(lat / STEP)
    n = max(1, int(360 * max(.02, math.cos(math.radians(i * STEP))) / STEP))
    j = int(((lon + 180) % 360) / 360 * n) % n
    with regions_lock:
        if (i, j) not in regions:
            if len(regions) > 400:
                for k in sorted(regions, key=lambda k: regions[k].wanted)[:100]:
                    del regions[k]
            regions[(i, j)] = Region(max(-89, min(89, i * STEP)), (j + .5) * 360 / n - 180)
        return regions[(i, j)]


def refresh(r, gap=None, mark=False, fair=None):
    """Ask for the planes of a region unless what we have is young enough."""
    with r.lock:
        t = time.time()
        for s in SOURCES:
            if t - r.t < (gap or s.pace()) or t - r.tried < 5:
                return
            if fair and not fair():
                return
            if not s.may(mark):
                continue
            r.tried = t
            try:
                j = s.ask(r.lat, r.lon)
                got = time.time()
                r.planes = [p for p in slim(j, got) if p[0] not in hidden]
                r.text, r.t, r.src = json.dumps(r.planes, separators=(",", ":")).encode(), got, s.name
                watch_planes(r)
                return
            except Exception as e:  # noqa: BLE001 - the next source may work
                wrong("planes", e)


hidden = set()  # planes whose owner asked not to be shown (data/hide.txt of the page)
askers, askers_lock = {}, threading.Lock()


def fair_for(ip):
    """One visitor can't use up everybody's requests by turning the Earth all day. Only kept in memory, for an hour."""
    def fair():
        t = time.time()
        with askers_lock:
            if len(askers) > 20000:
                askers.clear()
            q = askers[ip] = [x for x in askers.get(ip, ()) if x > t - 3600]
            if len(q) >= 400 or sum(x > t - 60 for x in q) >= 14:
                return False
            q.append(t)
            return True
    return fair


def planes(lat, lon, ip=""):
    """The answer for the page, ready to send. Everybody in the same area gets the same list; the page leaves out signals older than a minute."""
    r = region_of(lat, lon)
    r.wanted = time.time()
    refresh(r, fair=fair_for(ip) if ip else None)
    now = time.time()
    gap = next((s.pace() for s in SOURCES if s.name == r.src), 20)
    ok = now - r.t < 75
    head = {"now": int(now * 1000), "src": r.src, "ok": ok, "wait": int(max(4, min(60, r.t + gap - now + .5 if ok else 30)) * 1000)}
    return json.dumps(head, separators=(",", ":")).encode()[:-1] + b',"planes":' + (r.text if ok else b"[]") + b"}"


# ---------------------------------------------------------------- clouds
sky_over, sky_over_lock = {}, threading.Lock()  # (lat, lon) -> [good until, last modified, answer]


def our_name():
    """MET Norway wants to know which website is asking: the first address in hosts.txt."""
    try:
        with open(os.path.join(DIR, "site", "hosts.txt")) as f:
            host = f.readline().strip()
    except OSError:
        host = ""
    return f"{AGENT} https://{host}" if host else AGENT


def clouds(lat, lon):
    """[[time, clouds %, fog %, high clouds %], ...] by the hour. Asked here and not by the visitor's own device, so that MET Norway doesn't get to know visitors."""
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
        for q in json.loads(b)["properties"]["timeseries"][:72]:
            d = q["data"]["instant"]["details"]
            if "cloud_area_fraction" in d:
                rows.append([int(datetime.fromisoformat(q["time"].replace("Z", "+00:00")).timestamp() * 1000), round(d["cloud_area_fraction"]), round(d.get("fog_area_fraction") or 0), round(d.get("cloud_area_fraction_high") or 0)])
        text = json.dumps({"t": rows}, separators=(",", ":")).encode()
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


def pack_sats(active, visual, now):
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
    n, base = len(use), min(ms[k] for k in use) // 1000 - 10
    col = lambda v, f="I": b"".join(bytes(struct.pack("<" + f * n, *v)[k::4]) for k in range(4))  # noqa: E731
    num = lambda name, m: col([half_up(float(rows[k][name]) * m) for k in use])  # noqa: E731
    body = [b"SKY1", struct.pack("<III", n, int(now), base), col([int(k) for k in use]), col([half_up((ms[k] - base * 1000) / 10) for k in use]),
            num("MEAN_MOTION", 1e8), num("ECCENTRICITY", 1e8), num("INCLINATION", 1e4), num("RA_OF_ASC_NODE", 1e4), num("ARG_OF_PERICENTER", 1e4), num("MEAN_ANOMALY", 1e4), col([float(rows[k]["BSTAR"]) for k in use], "f"),
            bytes((128 if k in bright else 0) | kind_of(rows[k]["OBJECT_NAME"], rows[k]["MEAN_MOTION"]) for k in use), "\n".join(rows[k]["OBJECT_NAME"].strip() + "\t" + rows[k]["OBJECT_ID"] for k in use).encode()]
    return b"".join(body), [rows[k] for k in use]


def get_sats():
    f = "https://celestrak.org/NORAD/elements/gp.php?GROUP={}&FORMAT=csv"
    text = []
    for g in ("active", "visual"):
        s, b, _ = get(f.format(g), timeout=90)
        if s != 200:
            raise RuntimeError(f"CelesTrak answered {s}: {b[:80]!r}")
        text.append(b.decode("utf-8", "replace"))
    raw, rows = pack_sats(*text, time.time())
    put(os.path.join(LIVE, "sats.gz"), gzip.compress(raw, 9, mtime=0))
    put(os.path.join(DIR, "sats.json.gz"), gzip.compress(json.dumps(rows).encode(), 6))
    sky.load(rows)
    say("satellites:", len(rows))


MONTH = {m: i + 1 for i, m in enumerate("jan feb mar apr may jun jul aug sep oct nov dec".split())}
DATED = re.compile(r"\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? (\d{1,2})(?:st|nd|rd|th)?\b(?!:)(?:,? (20\d\d))?(?:,? (?:at )?(\d{1,2}):(\d\d))?", re.I)
PLANS = re.compile(r"\b(launch|target|delay|net|slip|mov|postpon|resched|schedul|t-0|now|earl|scrub)", re.I)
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
    """What happened to the date of a launch: the first day it was planned for, and the last reason given for a delay. log: (seen, date, exact) as this helper saw it."""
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
    return out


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
    for k, v in (("hold", r.get("holdreason")), ("fail", r.get("failreason"))):
        if v:
            x[k] = sentences(v, 300)
    if "updates" in r:  # the long answer
        x.update(story(r, log), vid=videos(r))
        k = {"tall": c.get("length"), "kg": c.get("leo_capacity"), "far": c.get("gto_capacity"), "done": c.get("total_launch_count"), "good": c.get("successful_launches"), "since": (c.get("maiden_flight") or "")[:4]}
        x["rk"] = {a: v for a, v in k.items() if v}
        cores = [s for s in (r.get("rocket") or {}).get("launcher_stage") or [] if s.get("launcher_flight_number")]
        if cores:
            l = cores[0].get("landing") or {}
            x["core"] = {"n": len(cores), "flight": cores[0]["launcher_flight_number"], "land": bool(l.get("attempt")), "at": ((l.get("landing_location") or {}).get("name") or "")[:60] if l.get("attempt") else "", "ok": l.get("success")}
    return x


past_launches = {"t": 0, "list": []}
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


def get_about():
    """Who sent up each satellite, when and from where. CelesTrak's catalogue, once a day."""
    s, b, _ = get("https://celestrak.org/pub/satcat.csv", timeout=120)
    if s != 200:
        raise RuntimeError(f"CelesTrak's catalogue answered {s}")
    with gzip.open(os.path.join(DIR, "sats.json.gz"), "rt") as f:
        have = {int(r["NORAD_CAT_ID"]) for r in json.load(f)}
    trips, own, dead, top = {}, {}, [], 0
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
    if len(trips) < 800:
        raise ValueError(f"too few launches in the catalogue: {len(trips)}")
    own.setdefault("", []).extend(sorted(have))  # not in the catalogue yet
    put(os.path.join(LIVE, "about.json"), json.dumps({"made": int(time.time() * 1000), "top": top, "trips": trips, "own": own, "dead": dead}, separators=(",", ":")).encode())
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
        create table if not exists bells(endpoint text primary key, user text not null, p256dh text not null, auth text not null, zone text not null, made integer not null, told text not null) without rowid;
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
            rows.append((m["id"], int(at * 1000), "plane", p[0], json.dumps({"flight": p[1], "reg": p[2], "type": p[3], "cat": p[4], "m": round(p[7] * .3048), "km": round(d, 1), "to": p[9]}, separators=(",", ":"))))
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
            return hit[0]
    try:
        user = ask_pb("/api/p2/sky/who", headers={"Authorization": token, **({"X-Forwarded-For": ip} if ip else {})})["id"]
    except urllib.error.HTTPError as e:
        if e.code not in (401, 403, 404):
            raise Busy from None
        user = None
    except OSError:
        raise Busy from None
    with who_lock:
        if len(who_cache) > 5000:
            who_cache.clear()
        who_cache[k] = (user, t + (300 if user else 20))
    return user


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


# ---------------------------------------------------------------- the message in the evening
# A device that wants it gives us the address its browser got from its maker, two keys and its time zone. Only these services are ever asked:
POSTMEN = re.compile(r"^https://(?:fcm\.googleapis\.com|(?:[\w-]+\.)*push\.services\.mozilla\.com|(?:[\w-]+\.)*notify\.windows\.com|(?:[\w-]+\.)*push\.apple\.com)/[\x21-\x7e]{10,1500}$")


def there(zone, t):
    """The time of day where somebody lives."""
    return datetime.fromtimestamp(t, ZoneInfo(zone))


def bell_key():
    s, b, _ = get(PUSH + "/vapid", timeout=5)
    if s != 200:
        raise Busy
    return json.loads(b)["key"]


def set_bell(user, o):
    keys, zone, t = o["keys"], str(o["zone"]), time.time()
    end, p, a = str(o["endpoint"]), str(keys["p256dh"]), str(keys["auth"])
    if not (POSTMEN.match(end) and re.match(r"^[\w-]{80,100}=*$", p) and re.match(r"^[\w-]{16,40}=*$", a) and re.match(r"^[A-Za-z][\w+\-/]{1,50}$", zone)):
        raise ValueError("form")
    try:
        here = there(zone, t)
    except (KeyError, OSError, ValueError):
        raise ValueError("zone") from None
    with db() as c:
        old = c.execute("select user, told from bells where endpoint = ?", (end,)).fetchone()
        told = old["told"] if old and old["user"] == user else here.date().isoformat() if here.hour >= EVENING else ""
        c.execute("insert or replace into bells values(?,?,?,?,?,?,?)", (end, user, p, a, zone, int(t * 1000), told))
        c.execute("delete from bells where user = ? and endpoint not in (select endpoint from bells where user = ? order by made desc limit ?)", (user, user, MAX_BELLS))


def count(n, one, more):
    return f"{n:,} {one if n == 1 else more}"


def evening_words(c, user, start):
    """What flew over somebody's markers since `start`, in two lines. None when there is nothing to tell."""
    rows, all_ = [], {"planes": 0, "sats": 0, "stations": 0}
    for m in c.execute("select id, name from marks where user = ? order by id", (user,)).fetchall():
        n = {r["kind"]: r["n"] for r in c.execute("select kind, count(*) n from log where mark = ? and t >= ? group by kind", (m["id"], int(start * 1000)))}
        q = {"planes": n.get("plane", 0), "stations": n.get("station", 0), "sats": c.execute("select coalesce(sum(n), 0) from counts where mark = ? and hour >= ? and kind != 'watched'", (m["id"], int(start // 3600))).fetchone()[0]}
        rows.append((m, q))
        for k in all_:
            all_[k] += q[k]
    if not rows or not any(all_.values()):
        return None
    main, rest = (count(all_["planes"], "plane", "planes"), count(all_["sats"], "satellite", "satellites") if all_["sats"] else "") if all_["planes"] else (count(all_["sats"], "satellite", "satellites"), "")
    pas = count(all_["stations"], "space station pass", "space station passes") if all_["stations"] else ""
    if not all_["planes"] and not all_["sats"]:
        main, pas = pas, ""
    also = " and ".join(x for x in (rest, pas) if x)
    if len(rows) == 1:
        m, q = rows[0]
        near = c.execute("select key, info from log where mark = ? and t >= ? and kind = 'plane' order by json_extract(info, '$.km') limit 1", (m["id"], int(start * 1000))).fetchone()
        body = (f"Also {also}. " if also else "")
        if near:
            i = json.loads(near["info"])
            body += f"The closest plane: {i['flight'] or i['reg'] or near['key']}, {i['km']} km away and {round(i['m'] / 100) / 10:g} km high."
        return {"title": f"{main} flew over {m['name']} today", "body": body.strip() or "See which ones.", "to": f"/#mark-{m['id']}"}
    lines = [f"{m['name']} {count(q['planes'], 'plane', 'planes')}" for m, q in rows if q["planes"]]
    return {"title": f"{main} flew over your places today", "body": ". ".join(x for x in (", ".join(lines), f"Also {also}" if also else "") if x) + ".", "to": "/#places"}


def evening():
    """At eight in the evening, where its owner lives: what flew over the markers today. One message a day, never at night."""
    t, todo = time.time(), {}
    with db() as c:
        for r in c.execute("select * from bells").fetchall():
            try:
                here = there(r["zone"], t)
            except (KeyError, OSError, ValueError):
                continue
            day = here.date().isoformat()
            if here.hour >= EVENING and r["told"] < day:
                todo.setdefault((r["user"], day, here.replace(hour=0, minute=0, second=0, microsecond=0).timestamp()), []).append(r)
        for (user, day, start), subs in todo.items():
            c.executemany("update bells set told = ? where endpoint = ?", [(day, r["endpoint"]) for r in subs])  # first: rather no message than two
            c.commit()
            text = evening_words(c, user, start)
            if not text:
                continue
            q = urllib.request.Request(PUSH + "/push", data=json.dumps({"subs": [{k: r[k] for k in ("endpoint", "p256dh", "auth")} for r in subs], "payload": {**text, "tag": "evening"}, "ttl": 3 * 3600}).encode(), headers={"Content-Type": "application/json"})
            with urllib.request.urlopen(q, timeout=60) as a:
                gone = json.load(a).get("gone") or []
            c.executemany("delete from bells where endpoint = ?", [(g if isinstance(g, str) else g.get("endpoint", ""),) for g in gone])
            c.commit()
    return len(todo)


def tidy():
    """Forget what is older than two weeks, and everything of accounts that no longer exist."""
    old = int((time.time() - KEEP_DAYS * 86400) * 1000)
    with db() as c:
        c.execute("delete from log where t < ?", (old,))
        c.execute("delete from counts where hour < ?", (old // 3600000,))
        drop_marks(c, "0", ())  # what the watchers wrote down in the moment a marker was deleted
        users = [r[0] for r in c.execute("select user from marks union select user from bells")]
    gone = []
    for i in range(0, len(users), 200):
        gone += [u for u in ask_pb("/api/p2/sky/gone", {"ids": users[i:i + 200]})["gone"] if u in users]
    if gone:
        with db() as c:
            for u in gone:
                drop_marks(c, "user = ?", (u,))
                c.execute("delete from bells where user = ?", (u,))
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
            if len(b) > 900 and p.endswith((".js", ".mjs", ".css", ".html", ".json", ".txt", ".svg", ".webmanifest")):
                put(f + ".gz", gzip.compress(b, 9, mtime=0))  # Caddy sends this one, so nothing is packed again for every visitor
    for d, _, _ in os.walk(to):
        os.chmod(d, 0o755)
    if not all(os.path.isfile(os.path.join(to, f)) for f in ("index.html", "app.js", "app.css")):
        raise RuntimeError("the download is not complete")
    return helper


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
    site.update(etag=h.get("ETag") or "", sha=sha[:12])
    read_hidden()
    read_keys()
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
    gap = max(170, min(BRIDGE - 40, len(todo) * 86400 / (s.day / 2)))
    s.share = min(s.day // 2, int(len(todo) * 86400 / gap))
    for r in sorted(todo.values(), key=lambda r: r.t):
        refresh(r, gap=gap, mark=True)


def load_old_sats():
    """After a restart CelesTrak is not asked again: the last download is still on the disk."""
    p = os.path.join(DIR, "sats.json.gz")
    if os.path.exists(p) and age("sats.gz") < 3 * 86400:
        with gzip.open(p, "rt") as f:
            sky.load(json.load(f))


def sats_job():
    if age("sats.gz") > 3 * 3600 - 60:
        get_sats()


def stop(*_):
    """The last things to write down before this program ends."""
    for what in (keep_asked, write_watched):
        try:
            what()
        except Exception as e:  # noqa: BLE001
            say(what.__name__, e)
    os._exit(0)


def memory():
    try:
        with open("/proc/self/status") as f:
            return int(re.search(r"VmRSS:\s+(\d+)", f.read()).group(1)) // 1024
    except (OSError, AttributeError):
        return 0


def status():
    """What works at the moment. Open to everybody, so no places and no names in it."""
    t = time.time()
    return {"now": int(t * 1000), "marks": True, "planes": SOURCES[0].name, "sats": int(age("sats.gz")), "launches": int(age("launches.json")), "page": site["sha"], "up": int(t - BORN), "memory_mb": memory(),
            "asked_today": {s.name: len([q for q in s.asked if q[0] > t - 86400]) for s in SOURCES}, "areas_watched": sum(t - r.wanted < 90 for r in regions.values()), "markers": len(marks.list), "trouble": trouble[-8:], "lock": lock["public"]}


def launches_job():
    """Every 20 minutes. Around a launch every 6: then one wants to know whether it really flew."""
    try:
        with open(os.path.join(LIVE, "launches.json")) as f:
            near = any(-1500 < time.time() - x["t"] / 1000 < 2400 and x["exact"] in ("SEC", "MIN") for x in json.load(f)["list"])
    except (OSError, ValueError, KeyError):
        near = False
    if age("launches.json") > (360 if near else 1200) - 30:
        get_launches()


def about_job():
    if age("about.json") > 86400 - 60:
        get_about()


class Handler(BaseHTTPRequestHandler):
    server_version, sys_version, protocol_version = "p2sky", "", "HTTP/1.1"
    disable_nagle_algorithm = True  # an answer goes out at once, not 40 ms later

    def log_message(self, *a):
        pass

    def answer(self, code, obj):
        b = obj if isinstance(obj, bytes) else json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(b)))
        self.send_header("Cache-Control", "no-store")
        if self.close_connection:
            self.send_header("Connection", "close")
        self.end_headers()
        self.wfile.write(b)

    def ip(self):
        """The visitor's address as Caddy saw it. Only used to share the requests fairly, never written down."""
        return (self.headers.get("X-Forwarded-For") or "").split(",")[-1].strip()

    def user(self):
        return who((self.headers.get("Authorization") or "").replace("Bearer ", "").strip(), self.ip())

    def take(self):
        """Reads what was sent along, always and completely: Caddy uses a connection again for somebody else's request."""
        n = self.headers.get("Content-Length") or "0"
        if not n.isdigit() or int(n) > 4000 or self.headers.get("Transfer-Encoding"):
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
                return self.answer(200, planes(lat, lon, self.ip()))
            if u.path == "/now/clouds" and method == "GET":
                lat, lon = float(q["lat"]), float(q["lon"])
                if not (abs(lat) <= 90 and abs(lon) <= 180):
                    raise ValueError("place")
                try:
                    return self.answer(200, clouds(lat, lon))
                except (RuntimeError, OSError, KeyError) as e:
                    wrong("clouds", e)
                    return self.answer(503, {"error": "busy"})
            if u.path == "/now/status" and method == "GET":
                return self.answer(200, status())
            if u.path == "/now/bell":  # the evening message on this device: on, off
                if method == "GET":
                    try:
                        return self.answer(200, {"key": bell_key()})
                    except (OSError, ValueError, KeyError):
                        raise Busy from None
                user = self.user()
                if not user:
                    return self.answer(401, {"error": "login"})
                o = self.body()
                if method == "POST":
                    set_bell(user, o)
                else:
                    with db() as c:
                        c.execute("delete from bells where endpoint = ? and user = ?", (str(o["endpoint"]), user))
                return self.answer(200, {"on": method == "POST"})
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
                        c.execute("delete from bells where user = ?", (user,))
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

    def do_POST(self):
        self.handle_one("POST")

    def do_DELETE(self):
        self.handle_one("DELETE")


def main():
    os.makedirs(LIVE, exist_ok=True)
    for d in (DIR, LIVE):
        os.chmod(d, 0o755)
    make_db()
    marks.load()
    try:
        load_old_sats()
    except Exception as e:  # noqa: BLE001 - then the next download brings them
        say("old satellites:", e)
    signal.signal(signal.SIGTERM, stop)
    try:
        make_lock()
    except Exception as e:  # noqa: BLE001 - it works without
        wrong("lock", e)
    every(600, sats_job, 1)
    every(120, launches_job, 3)
    every(3600, about_job, 45)
    every(30, mark_regions, 20)
    every(60, keep_asked, 60)
    every(60, evening, 45, 300)
    every(86400, tidy, 300)
    read_hidden()
    read_keys()
    if os.environ.get("P2SKY_SITE", "1") == "1":
        every(180, get_site, 0, 300)
    threading.Thread(target=sky_loop, daemon=True).start()
    say("listening on", PORT, "planes from", ", ".join(s.name for s in SOURCES))
    s = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    s.daemon_threads = True
    s.serve_forever()


if __name__ == "__main__":
    sys.exit(main())
