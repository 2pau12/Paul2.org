#!/usr/bin/env python3
"""How many accounts were logged in on a day: does everybody count once a day, does nothing about them stay after midnight, and can
only the owner of the key read the numbers?   python3 tools/insidetest.py"""
import json
import os
import subprocess
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer
from threading import Thread

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = tempfile.mkdtemp()
os.environ.update(P2SKY_DIR=D, P2SKY_SITE="0")
sys.dont_write_bytecode = True
sys.path[:0] = [os.path.join(HERE, "server"), os.path.join(HERE, "tools")]
import joined as J  # noqa: E402
import p2sky as P  # noqa: E402

KEY = os.path.join(D, "key.pem")
subprocess.run(["openssl", "genpkey", "-algorithm", "RSA", "-pkeyopt", "rsa_keygen_bits:2048", "-out", KEY], check=True, capture_output=True)
P.READER = P.base64.b64encode(subprocess.run(["openssl", "pkey", "-in", KEY, "-pubout", "-outform", "DER"], check=True, capture_output=True).stdout).decode()

bad, asked, clock = 0, [], [datetime(2026, 12, 26, 21, 50, tzinfo=timezone.utc)]  # 23:50 in Bucharest


class Clock(datetime):
    @classmethod
    def now(cls, tz=None):
        return clock[0].astimezone(tz)


def ask_pb(path, data=None, headers=None):
    asked.append(path)
    if path == "/api/p2/sky/who":
        if headers["Authorization"] == "wrong":
            raise P.urllib.error.HTTPError(path, 401, "", {}, None)
        return {"id": headers["Authorization"].split(".")[0]}
    if "totalItems" not in path and "perPage=1" in path:
        return {"totalItems": 41}
    return {"created": "2026-01-01 10:00:00.000Z"}


def check(what, got, want):
    global bad
    ok = got == want
    bad += not ok
    print("ok   " if ok else "WRONG", what, "" if ok else f"{got!r}, it should be {want!r}")


def numbers():
    """What whoever has the key reads on the status page."""
    P.lock_inside()
    page = json.dumps({"now": 1, "inside": P.news["inside"]}).encode()

    class Page(BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200)
            self.end_headers()
            self.wfile.write(page)

        def log_message(self, *a):
            pass
    s = HTTPServer(("127.0.0.1", 0), Page)
    Thread(target=s.handle_request, daemon=True).start()
    return J.people(KEY, f"http://127.0.0.1:{s.server_port}/")


P.datetime, P.ask_pb = Clock, ask_pb
A, B, C = "aaaaaaaaaaaaaaa", "bbbbbbbbbbbbbbb", "ccccccccccccccc"
P.load_inside()
check("nobody yet", numbers(), ({"2026-12-26": 0}, 0))
size = len(P.news["inside"])
for token in (A + ".1", A + ".1", A + ".2", B + ".1", "wrong"):  # twice, on a second device, somebody else, a login that is no longer good
    P.who(token)
check("two accounts, one of them on two devices", numbers(), ({"2026-12-26": 2}, 41))
check("the number of all accounts is asked for once an hour", sum("perPage=1" in x for x in asked), 1)
check("the field is always equally long", len(P.news["inside"]), size)
with open(P.INSIDE) as f:
    kept = f.read()
check("the file doesn't say who", [x in kept for x in (A, B)], [False, False])
check("only the helper may read the file", oct(os.stat(P.INSIDE).st_mode)[-3:], "600")
codes = json.loads(kept)["codes"]

P.inside.update(today="", salt="", codes=[], days={}, accounts=0, since="", asked=0)  # the helper starts again, as after every new version
P.load_inside()
P.who_cache.clear()
P.who(A + ".1")
check("nobody counts again after a new start", numbers(), ({"2026-12-26": 2}, 41))

clock[0] += timedelta(minutes=11)  # 00:01 in Bucharest, the login is still remembered
P.who(A + ".1")
check("a new day begins at midnight in Bucharest", numbers(), ({"2026-12-26": 2, "2026-12-27": 1}, 41))
with open(P.INSIDE) as f:
    now = json.load(f)
check("yesterday's codes are gone", ([x in json.dumps(now) for x in codes], len(now["codes"])), ([False, False], 1))
P.who_cache.clear()
P.who(C + ".1")
clock[0] += timedelta(days=1)
check("a day without anybody", numbers(), ({"2026-12-26": 2, "2026-12-27": 2, "2026-12-28": 0}, 41))
check("and then nobody is remembered", P.inside["codes"], [])
clock[0] += timedelta(days=40)
P.who(B + ".1")
days, total = numbers()
check("five weeks are kept", (len(days), min(days), max(days), days["2027-02-06"], sum(days.values())), (35, "2027-01-03", "2027-02-06", 1, 1))
check("still equally long", len(P.news["inside"]), size)


def broken(path, data=None, headers=None):
    if "perPage" in path:
        raise OSError("no answer")
    return ask_pb(path, data, headers)


P.ask_pb = broken
P.who_cache.clear()
P.inside["asked"] = 0
check("a login works although the number of all accounts can't be had", P.who(C + ".9"), C)
print("everything right" if not bad else f"{bad} wrong")
sys.exit(bool(bad))
