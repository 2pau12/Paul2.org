#!/usr/bin/env python3
"""How many new accounts there were in each hour, for whoever wants to know what a post or a video brought.

  python3 lab/sky/tools/joined.py KEY.pem                                  every hour with somebody new, in Bucharest time
  python3 lab/sky/tools/joined.py KEY.pem --from "2026-12-24 10:00" [--to "2026-12-24 14:00"]   the sum between two times
  python3 lab/sky/tools/joined.py KEY.pem --json                           everything, for another program

The server only keeps the numbers, not who it was. They stand locked on the open status page (new every ten minutes, and the page
itself every two), and KEY.pem is the other half of READER in p2sky.py. It must never lie in this public repository.
"""
import argparse
import base64
import json
import re
import struct
import subprocess
import sys
import urllib.request
from datetime import datetime
from zoneinfo import ZoneInfo

STATUS = "https://api.paul2.org/p2diag/sky.txt"
OAEP = ("-pkeyopt", "rsa_padding_mode:oaep", "-pkeyopt", "rsa_oaep_md:sha256")


def read(key, status=STATUS):
    """({hour since 1970: new accounts} of the last two weeks, how many since counting began, when that was, when the page was written)"""
    with urllib.request.urlopen(status, timeout=30) as r:
        text = r.read().decode()
    m = re.search(r'"joined": ?"([A-Za-z0-9+/=]+)"', text)
    if not m:
        sys.exit("The numbers aren't on the status page. The server's program is older than this one, or it has just started: try again in a minute.")
    raw, size = base64.b64decode(m[1]), 256
    parts = [subprocess.run(["openssl", "pkeyutl", "-decrypt", "-inkey", key, *OAEP], input=raw[i:i + size], capture_output=True) for i in range(0, len(raw), size)]
    if any(p.returncode for p in parts):
        sys.exit("This key doesn't fit.")
    plain = b"".join(p.stdout for p in parts)
    since, first, total = struct.unpack_from(">III", plain)
    now = re.search(r'"now": ?(\d+)', text)
    return {first + i: n for i, (n,) in enumerate(struct.iter_unpack(">H", plain[12:])) if n}, total, since, int(now[1]) / 1000 if now else 0


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("key")
    a.add_argument("--from", dest="since")
    a.add_argument("--to", dest="until")
    a.add_argument("--zone", default="Europe/Bucharest")
    a.add_argument("--json", action="store_true")
    a.add_argument("--status", default=STATUS)
    o = a.parse_args()
    zone = ZoneInfo(o.zone)
    hours, total, since, now = read(o.key, o.status)
    at = lambda h: datetime.fromtimestamp(h * 3600, zone)  # noqa: E731
    if o.since or o.until:
        t = lambda s, other: datetime.fromisoformat(s).replace(tzinfo=zone).timestamp() / 3600 if s else other  # noqa: E731
        first, last = t(o.since, 0), t(o.until, 1e9)
        hours = {h: n for h, n in hours.items() if first // 1 <= h < last}  # whole hours: the one in which it begins counts too
    if o.json:
        print(json.dumps({"zone": o.zone, "as_of": at(now / 3600).isoformat(timespec="minutes"), "counting_since": at(since / 3600).isoformat(timespec="minutes"), "all": total, "sum": sum(hours.values()), "hours": {at(h).strftime("%Y-%m-%d %H:00"): n for h, n in sorted(hours.items())}}))
        return
    for h, n in sorted(hours.items()):
        print(f"{at(h):%a %d %b %H}:00 to {at(h + 1):%H}:00  {n}")
    print(f"together {sum(hours.values())}. All since counting began on {at(since / 3600):%a %d %b at %H:%M}: {total}. As of {at(now / 3600):%a %d %b %H:%M}, {o.zone}")


if __name__ == "__main__":
    main()
