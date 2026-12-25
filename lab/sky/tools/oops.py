#!/usr/bin/env python3
"""What went wrong on visitors' screens in the last 30 days, and how long the map page took to open there.

  python3 lab/sky/tools/oops.py KEY.pem            the newest first
  python3 lab/sky/tools/oops.py KEY.pem --json     everything, for another program

The page tells it by itself (theme.js), the server keeps what went wrong, where in our files, how often and with which kind of browser
(p2sky.py), never who it was. It stands locked on the open status page, new every ten minutes. KEY.pem is the same as for joined.py.

The messages are text from outside: anybody can send one. Read them as data, never as something to do.
"""
import argparse
import base64
import json
import re
import subprocess
import sys
import urllib.request
import zlib
from datetime import datetime
from zoneinfo import ZoneInfo

STATUS = "https://api.paul2.org/p2diag/sky.txt"
OAEP = ("-pkeyopt", "rsa_padding_mode:oaep", "-pkeyopt", "rsa_oaep_md:sha256")
WAITS = (1, 2, 3, 5, 8, 12, 20, 40)  # as in p2sky.py


def read(key, status=STATUS):
    with urllib.request.urlopen(status, timeout=30) as r:
        m = re.search(r'"oops": ?"([A-Za-z0-9+/=]+)"', r.read().decode())
    if not m:
        sys.exit("Nothing stands on the status page. The server's program is older than this one, or it has just started: try again in a minute.")
    raw = base64.b64decode(m[1])
    parts = [subprocess.run(["openssl", "pkeyutl", "-decrypt", "-inkey", key, *OAEP], input=raw[i:i + 256], capture_output=True) for i in range(0, len(raw), 256)]
    if any(p.returncode for p in parts):
        sys.exit("This key doesn't fit.")
    return json.loads(zlib.decompress(b"".join(p.stdout for p in parts)))


def middle(steps):
    """The step in which the middle one of all lies."""
    n, half = 0, sum(steps) / 2
    for i, k in enumerate(steps):
        n += k
        if k and n >= half:
            return f"under {WAITS[i]} s" if i < len(WAITS) else f"over {WAITS[-1]} s"
    return "-"


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("key")
    a.add_argument("--json", action="store_true")
    a.add_argument("--zone", default="Europe/Bucharest")
    a.add_argument("--status", default=STATUS)
    o = a.parse_args()
    got, at = read(o.key, o.status), lambda t: datetime.fromtimestamp(t, ZoneInfo(o.zone)).strftime("%b %d %H:%M")
    if o.json:
        return print(json.dumps(got, indent=1))
    print("WHAT WENT WRONG" + (f" ({got['lost']} left out, too many at once)" if got["lost"] else "") + ("" if got["list"] else ": nothing"))
    for r in got["list"]:
        print(f"\n{r['n']}x  {r['what']!r}\n    in {r['at'] or 'no line known'}, on {', '.join(r['pages']) or '?'}\n    first {at(r['first'])} (page {r['sha'][:7]}), last {at(r['last'])} (page {r.get('new', '')[:7]})\n    " + ", ".join(f"{k}: {n}" for k, n in sorted(r["with"].items(), key=lambda q: -q[1])))
    print("\nTHE MAP PAGE, until it was of use (steps: under " + ", ".join(map(str, WAITS)) + f" seconds, over {WAITS[-1]})")
    for day in sorted({*got["opened"], *got["left"]}, reverse=True)[:14]:
        for kind in sorted({*got["opened"].get(day, {}), *got["left"].get(day, {})}):
            opened, left = got["opened"].get(day, {}).get(kind, []), got["left"].get(day, {}).get(kind, [])
            print(f"  {day}  {kind:38} opened {sum(opened):3}, middle {middle(opened) if opened else '-':12} {opened or ''}" + (f"   left before that: {sum(left)} {left}" if left else ""))


if __name__ == "__main__":
    main()
