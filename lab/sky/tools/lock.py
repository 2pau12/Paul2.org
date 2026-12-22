#!/usr/bin/env python3
"""Locks a key so that it can lie in this public repository: only our own server can open it (see p2sky.py).

  echo THE_KEY | python3 lab/sky/tools/lock.py planes

It takes the public half of the server's lock from the status page and writes data/locked.json.
A new key replaces the old one. When the server gets a new lock (a new server), run it again.
"""
import base64
import json
import os
import re
import subprocess
import sys
import tempfile
import urllib.request

STATUS = "https://api.paul2.org/p2diag/sky.txt"
FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "locked.json")


def lock(secret, public):
    with tempfile.NamedTemporaryFile(suffix=".der") as f:
        f.write(base64.b64decode(public))
        f.flush()
        return base64.b64encode(subprocess.run(["openssl", "pkeyutl", "-encrypt", "-pubin", "-keyform", "DER", "-inkey", f.name, "-pkeyopt", "rsa_padding_mode:oaep", "-pkeyopt", "rsa_oaep_md:sha256"],
                                               input=secret.encode(), capture_output=True, check=True).stdout).decode()


def main():
    name, secret = sys.argv[1], sys.stdin.read().strip()
    if not re.fullmatch(r"[\w.\-]{12,180}", secret):
        sys.exit("That doesn't look like a key.")
    with urllib.request.urlopen(STATUS, timeout=30) as r:
        public = re.search(r'"lock":"([A-Za-z0-9+/=]{300,})"', r.read().decode()).group(1)
    try:
        with open(FILE) as f:
            all_ = json.load(f)
    except FileNotFoundError:
        all_ = {}
    all_[name] = lock(secret, public)
    with open(FILE, "w") as f:
        json.dump(all_, f, indent=1)
        f.write("\n")
    print("locked:", name)


if __name__ == "__main__":
    main()
