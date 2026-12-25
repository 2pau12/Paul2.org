#!/usr/bin/env python3
"""Are single flights found, and does trouble with them never stop the planes on the map? Run this before every change of
anywhere(), recorded(), find() or flights() in server/p2sky.py goes online:

    python3 lab/sky/tools/flighttest.py

Two pretended sources answer the way the real ones do: FlyItalyADSB sends one plane alone when asked for one, a list when
asked for several, and 404 when it hears none. It touches nothing online."""
import importlib.util
import json
import os
import re
import sys
import tempfile
import time
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
os.environ["P2SKY_DIR"], os.environ["P2SKY_FI_KEY"] = tempfile.mkdtemp(prefix="flight-"), "pretended"
sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location("helper", os.path.join(HERE, "..", "server", "p2sky.py"))
p = importlib.util.module_from_spec(spec)
spec.loader.exec_module(p)
p.say = lambda *_: None
bad, asked = 0, []


def plane(hx, call, reg="", ground=False, **o):
    return {"hex": hx, "flight": call.ljust(8), "r": reg, "t": "A320", "category": "A3", "lat": 45.5, "lon": 22.1, "alt_baro": "ground" if ground else 35000, "gs": 12 if ground else 440, "track": 300, "seen_pos": 1.5, "seen": .2, **o}


AIR = [plane("4a0001", "ROT391", "YR-BGA"), plane("4a0002", "ROT5", "YR-BGB", ground=True), plane("4b0003", "RYR7HK", "EI-DCL"), plane("4b0004", "RYR8AB", "EI-DCM"), plane("4d0006", "QQX123", "9H-XYZ")]
ALSO = {"X9123": "QQX123"}  # FlyItalyADSB tries the letters on the ticket too, and knows airlines that aren't on our list
FAR = [plane("c00005", "ACA850", "C-FIVS")]  # only the second source hears this one
KEYS = {"callsign": "flight", "hex": "hex", "reg": "r"}
trouble = {}  # (source, kind) -> what it answers instead
NOW = time.time()
MIDNIGHT = NOW - NOW % 86400


def track(start, end, day=None):
    """A recorded flight: from the ground at Bucharest on, one point a minute. day: only what happened on that one."""
    pts = [[start - 120, 44.5722, 26.1022, "ground", 9, 0, 0, 0, {"flight": "ROT391  "}, ""]]
    pts += [[t, 44.6 + .001 * i, 26.0 - .01 * i, min(35000, 800 + 2000 * i), 430, 300, 0, 1500 if i < 17 else 0, {"flight": "ROT391  "}, ""] for i, t in enumerate(range(int(start), int(end), 60))]
    first = day if day is not None else start - 120
    return {"icao": "4a0001", "timestamp": first, "trace": [[q[0] - first, *q[1:]] for q in pts if day is None or day <= q[0] < day + 86400]}


FLOWN = {"start": NOW - 3600, "trace": True, "history": True}


def get(url, headers=None, timeout=25, limit=0):
    own = "flyitaly" in url
    kind = p.kind_in(url)
    asked.append(("FIA" if own else "lol", kind, url.rsplit("/", 1)[1].count(",") + 1))
    said = {"X-FIA-Limit-Per-Min": "30", "X-FIA-Quota-Month": "300000", "X-FIA-Used-Month": "5000"} if own else {}
    if ("FIA" if own else "lol", kind) in trouble:
        what = trouble["FIA" if own else "lol", kind]
        if isinstance(what, Exception):
            raise what
        return what[0], what[1], {**said, "Retry-After": "0"}
    if kind in ("trace", "history"):
        if not FLOWN[kind]:
            return 404, b'{"error": "no trace"}', said
        day = None if kind == "trace" else datetime.strptime(url.rsplit("/", 1)[1], "%Y-%m-%d").replace(tzinfo=timezone.utc).timestamp()
        j = track(FLOWN["start"], NOW, day)
        return (200, json.dumps(j).encode(), said) if j["trace"] else (404, b'{"error": "no trace"}', said)
    if kind not in KEYS:
        return 200, json.dumps({"now": time.time() * 1000, "ac": AIR}).encode(), said
    names = [ALSO.get(n, n) if own else n for n in url.rsplit("/", 1)[1].split(",")]
    hit = [a for a in AIR + ([] if own else FAR) if a[KEYS[kind]].strip() in names]
    if not own:
        return 200, json.dumps({"now": int(time.time() * 1000), "ac": hit, "total": len(hit)}).encode(), said
    if len(names) > 50:
        return 400, b'{"error": "at most 50"}', said
    if len(names) == 1:
        return (200, json.dumps(hit[0]).encode(), said) if hit else (404, b'{"error": "not in the air", "tried": ["%s"], "hint": "", "last_seen": null}' % names[0].encode(), said)
    return 200, json.dumps({"now": time.time(), "count": len(hit), "total": len(hit), "ac": hit, "not_found": [], "matched": {}}).encode(), said


p.get = get


class Ways:
    """A few routes, instead of the public list that has to be fetched first."""
    port_ = {"OTP": {"code": "OTP", "lat": 44.5722, "lon": 26.1022, "ft": 314}, "BRU": {"code": "BRU", "lat": 50.9014, "lon": 4.4844, "ft": 184}, "CRL": {"code": "CRL", "lat": 50.4592, "lon": 4.4538, "ft": 614}}
    list_ = {"ROT391": "OTP-BRU", "RYR2102": "OTP-CRL", "RYR7HK": "OTP-CRL", "RYR8AB": "OTP-CRL", **{f"RYR{n}": "OTP-CRL" for n in range(100, 280)}}

    def __enter__(self):
        return self

    def __exit__(self, *_):
        pass

    def way(self, call):
        return self.list_[call].split("-") if call in self.list_ else []

    def port(self, code):
        return self.port_.get(code)

    def show(self, a):
        return a and a["code"]

    def rows(self, _, way):
        return [{"call": c} for c, w in self.list_.items() if w == way]

    def near(self, lat, lon, far=15):
        return next((a for a in self.port_.values() if p.km(lat, lon, a["lat"], a["lon"]) < far), None)


p.Ways, p.leg_of, p.with_ways = Ways, lambda w, row, a=None: [w.port(c) for c in w.way(row[1])] or [None, None], lambda rows: (rows, {})


def check(what, got, want):
    global bad
    fine = want(got) if callable(want) else got == want
    bad += not fine
    print("ok    " if fine else "WRONG ", what, "" if fine else f"\n       got {got}")


def fresh():
    """Everything forgotten, both sources rested."""
    asked.clear(), trouble.clear(), p.asked_for.clear(), p.far_off.clear(), p.tracks.clear(), p.askers.clear(), p.regions.clear()
    p.far_both = 0
    FLOWN.update(start=NOW - 3600, trace=True, history=True)
    for s in p.SOURCES:
        s.asked.clear()
        s.n[:], s.rest, s.no_time = [0] * 5, 0, 0
        s.shut.clear()


names = lambda j, k="list": [q[1] for q in j[k]]  # noqa: E731
first, last = p.SOURCES
p.time.sleep, really = lambda s: None, time.sleep

fresh()
j = p.find("ro 391")
check("the number on the ticket finds the plane", (names(j), j["ok"], asked), (["ROT391"], True, [("FIA", "callsign", 2)]))
p.find("RO391")
check("again within 45 seconds: nobody is asked", len(asked), 1)
fresh()
check("an airline that isn't on our list", names(p.find("X9 123")), ["QQX123"])
fresh()
check("a registration, asked for alone", (names(p.find("yr-bga")), asked), (["ROT391"], [("FIA", "reg", 1)]))
fresh()
check("a registration that isn't in the air: both are asked", (names(p.find("YR-XXX")), p.find("YR-XXX")["ok"], asked), ([], True, [("FIA", "reg", 1), ("lol", "reg", 1)]))
fresh()
check("only the second one hears it", (names(p.find("AC850")), asked), (["ACA850"], [("FIA", "callsign", 4), ("lol", "callsign", 4)]))
fresh()
j = p.find("FR2102")
check("another number on the radio: those on the same way", (j["list"], sorted(names(j, "like")), j["from"], j["to"]), ([], ["RYR7HK", "RYR8AB"], "OTP", "CRL"))
check("never more than 50 names in one question", asked, [("FIA", "callsign", 50), ("FIA", "callsign", 50), ("lol", "callsign", 100)])
fresh()
j = p.find("RO5")
check("on the ground is not in the air", (j["list"], j["ok"]), ([], True))

fresh()
trouble["FIA", "callsign"] = (500, b"oops")
check("trouble with flight numbers: the second one answers", (names(p.find("RO391")), first.rest), (["ROT391"], 0))
check("the planes on the map go on", first.may(p.AREA), True)
p.asked_for.clear(), asked.clear()
p.find("RO391")
check("and it isn't asked for flight numbers for a while", asked, [("lol", "callsign", 2)])
check("but for other things", first.shut.get("hex", 0), 0)
fresh()
trouble["FIA", "callsign"] = (404, b'{"error": "no such endpoint"}')
check("an address that is gone doesn't mean that no plane is there", (names(p.find("RO391")), "callsign" in first.shut), (["ROT391"], True))
fresh()
trouble["FIA", "callsign"], trouble["lol", "callsign"] = (503, b"busy"), OSError("nobody answers")
j = p.find("RO391")
check("nobody answers: it says so", (j["ok"], j["list"], first.rest, last.rest), (False, [], 0, 0))
fresh()
trouble["FIA", "callsign"] = (429, b"too many")
p.find("RO391")
check("too many questions: then everything waits", first.rest > time.time() + 20, True)
fresh()
last.n[p.ONE] = 300
check("most of the second one's day is used: kept for the ways", (names(p.find("RO777")), asked), ([], [("FIA", "callsign", 2)]))

fresh()
many = [f"4c{n:04x}" for n in range(118)] + ["4a0001", "4a0002"]
j = p.flights(many)
check("120 flights are followed", (names(j), j["down"], sorted(set(asked))), (["ROT391"], ["4a0002"], [("FIA", "hex", 20), ("FIA", "hex", 50), ("lol", "hex", 120)]))
check("those nobody hears", len(j["lost"]), 118)
asked.clear()
for q in p.far_off.values():
    q[1] = 0
p.flights(["4a0009"])
check("the second one isn't asked again so soon", {a for a, *_ in asked}, {"FIA"})

fresh()
row = p.slim({"ac": AIR[:1]}, time.time())[0]
j = p.track_of(row, "")
check("the way it came, from the second one", (len(j[3]), j[4] is not None, asked), (2, True, [("lol", "trace", 1)]))
fresh()
FLOWN["trace"] = False
j = p.track_of(row, "")
today = NOW - 3600 - 120 > MIDNIGHT
check("nothing there: from the first one", (len(j[3]), abs(j[3][0][0] - FLOWN["start"]) < 61, [a for a in asked if a[1] == "history"]), (2, True, [("FIA", "history", 1)] * (1 if today else 2)))
fresh()
FLOWN.update(trace=False, start=MIDNIGHT - 5000)
j = p.track_of(row, "")
check("it took off before midnight: two days", (abs(j[3][0][0] - FLOWN["start"]) < 61, [a for a in asked if a[1] == "history"]), (True, [("FIA", "history", 1)] * 2))
fresh()
FLOWN.update(trace=False)
trouble["FIA", "history"] = (403, b'{"error": "not in your plan", "code": "flights-depth"}')
j = p.track_of(row, "")
check("not allowed: only this kind of question stops", (len(j[2]) <= 1, first.rest, "history" in first.shut, first.may(p.AREA)), (True, 0, True, True))
fresh()
trouble["lol", "trace"] = (503, b"busy")
check("the second one has no time", len((p.track_of(row, "") or [0] * 4)[3]), 2)
fresh()
last.n[p.ONE] = 420
check("its day is used up", (len(p.track_of(row, "")[3]), [a for a in asked if a[0] == "lol"]), (2, []))
fresh()
FLOWN.update(trace=False, history=False)
j = p.flight("4a0001")
check("nobody recorded anything", (j["call"], j["from"], j["to"], j["way"], j["later"]), lambda g: g[0] == "ROT391" and g[4] is False and len(g[3]) <= 1)

fresh()
got = sum(first.may(p.ONE) for _ in range(40))
check("alone they may use most of a minute, not all of it", got, lambda n: 18 <= n <= 20)
fresh()
others = sum(first.may(p.AREA) for _ in range(15))
got = sum(first.may(p.ONE) for _ in range(40))
check("beside the map a third, and never more than a minute holds together", (others, got, others + got + sum(first.may(p.AREA) for _ in range(40))), lambda g: g[0] == 15 and 8 <= g[1] <= 9 and g[2] == first.minute)
print(bad, "wrong")
sys.exit(1 if bad else 0)
