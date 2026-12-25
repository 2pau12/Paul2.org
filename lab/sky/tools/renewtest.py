#!/usr/bin/env python3
"""Can the helper on the server still replace itself? Run this before every change of server/p2sky.py goes online:

  python3 lab/sky/tools/renewtest.py [the version that runs now, else the one of origin/main]        about 30 seconds

The server fetches new versions of the helper by itself. A version that can't do that any more would stay there until somebody repairs it
on the server by hand, and every page test would still be right (that was in PR 186 for two minutes). So this plays what happens there, with
a pretended GitHub and start.sh: the version of now fetches the one of this folder, and that one fetches a later one. At the end
the helper is told to stop the way systemd does it, start.sh and the program at once, and has to be gone quickly.
"""
import gzip
import io
import json
import os
import re
import shutil
import signal
import subprocess
import sys
import tarfile
import tempfile
import time
import urllib.error
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
SERVER, PORT = os.path.join(HERE, "..", "server"), "8155"


def run_helper(github, path):
    """The helper with a pretended GitHub, asked every two seconds. Nothing else of the internet can be reached."""
    real = urllib.request.urlopen

    class Answer(io.BytesIO):
        def __init__(self, b, etag=""):
            super().__init__(b)
            self.status, self.headers = 200, {"ETag": etag}

    def pretended(q, *a, **k):
        url = q if isinstance(q, str) else q.full_url
        if "127.0.0.1" in url:
            return real(q, *a, **k)
        if "api.github.com" in url:
            with open(os.path.join(github, "newest")) as f:
                sha = f.read()
            if q.get_header("If-none-match") == sha:
                raise urllib.error.HTTPError(url, 304, "the same", {}, None)
            return Answer(json.dumps([{"sha": sha}]).encode(), sha)
        if "codeload.github.com" in url:
            with open(os.path.join(github, url.rsplit("/", 1)[1]), "rb") as f:
                return Answer(f.read())
        raise OSError("no internet in this test")

    urllib.request.urlopen = pretended
    with open(path) as f:
        code = f.read()
    quick = code.replace("every(180, get_site,", "every(2, get_site,")
    if quick == code:
        sys.exit("renewtest.py doesn't find the job that fetches new versions")
    sys.dont_write_bytecode = True
    exec(compile(quick, path, "exec"), {"__name__": "__main__", "__file__": path})


def pack(to, sha, helper):
    with tarfile.open(os.path.join(to, sha), "w:gz") as t:
        for name in ("index.html", "app.js", "app.css"):
            with open(os.path.join(HERE, "..", name), "rb") as f:
                b = f.read() + (b"\n// " + sha.encode() if name == "app.js" else b"")  # every version has other programs
            m = tarfile.TarInfo("x/lab/sky/" + name)
            m.size = len(b)
            t.addfile(m, io.BytesIO(b))
        m = tarfile.TarInfo("x/lab/sky/server/p2sky.py")
        m.size = len(helper)
        t.addfile(m, io.BytesIO(helper))


def main():
    with open(os.path.join(SERVER, "p2sky.py"), "rb") as f:
        new = f.read()
    if len(sys.argv) > 1:
        with open(sys.argv[1], "rb") as f:
            old = f.read()
    else:
        old = subprocess.run(["git", "-C", HERE, "show", "origin/main:lab/sky/server/p2sky.py"], capture_output=True, check=True).stdout
    d, bad = tempfile.mkdtemp(prefix="renewtest-"), 0
    files, base, github = (os.path.join(d, n) for n in ("files", "base", "github"))
    for n in (files, base, github):
        os.mkdir(n)
    shutil.copy(os.path.join(SERVER, "start.sh"), base)
    with open(os.path.join(base, "p2sky.py"), "wb") as f:
        f.write(old)
    python = os.path.join(d, "python")  # start.sh calls it like the real one: -I and the program
    with open(python, "w") as f:
        f.write(f'#!/bin/bash\nexec "{sys.executable}" "{os.path.abspath(__file__)}" --as-helper "{github}" "$2"\n')
    os.chmod(python, 0o755)
    later = new + b"\n# a later version\n"
    env = {**os.environ, "P2SKY_DIR": files, "P2SKY_PORT": PORT, "P2SKY_PYTHON": python, "P2SKY_SITE": "1"}
    log = open(os.path.join(d, "log"), "wb")
    start = lambda: subprocess.Popen(["bash", os.path.join(base, "start.sh")], env=env, stdout=log, stderr=log, start_new_session=True)  # noqa: E731
    p, starts = start(), 1

    def until(what, done, seconds=25):
        nonlocal p, bad, starts
        t = time.time()
        while time.time() - t < seconds:
            if p.poll() is not None:  # systemd starts it again
                p, starts = start(), starts + 1
            if done():
                print(f"ok     {what} ({time.time() - t:.0f} s)")
                return
            time.sleep(.3)
        bad += 1
        print("WRONG ", what)

    def runs(code, sha, n):
        """Did the program end itself, does this version run now, and is its page online?"""
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{PORT}/now/status", timeout=3) as r:
                s = json.load(r)
            with open(os.path.join(files, "own", "p2sky.py"), "rb") as f:
                there = f.read()
        except (OSError, ValueError):
            return False
        return starts > n and there == code and s["page"] == sha[:12]

    def addresses(sha, before):
        """Does the page fetch its programs from an address of their own, and are those of the versions before still there?"""
        site = os.path.join(files, "site")
        try:
            with open(os.path.join(site, "index.html"), encoding="utf-8") as f:
                page = f.read()
            with gzip.open(os.path.join(site, "index.html.gz"), "rt", encoding="utf-8") as f:
                packed = f.read()
            now, there = set(re.findall(r'"/art/p/(\w+)/', page)), set(os.listdir(os.path.join(site, "art", "p")))
            with open(os.path.join(site, "art", "p", *now, "app.js"), encoding="utf-8") as f:
                right = f.read().endswith(sha)
        except (OSError, TypeError):
            return False
        return right and page == packed and len(now) == 1 and len(there) == before + 1 and now <= there and not re.search(r'<script[^>]* src="[^/]', page)

    before = 0
    for n, (what, code) in enumerate((("the version of now fetches the one of this folder and starts it", new), ("this one fetches a later one and starts it", later))):
        if code == old:
            print("       (this folder has the version that runs now)")
            continue
        sha = "ab"[n] * 40
        pack(github, sha, code)
        with open(os.path.join(github, "newest"), "w") as f:
            f.write(sha)
        until(what, lambda n=starts: runs(code, sha, n))
        until("  its programs have an address of their own, and those of the versions before are still there", lambda: addresses(sha, before), 10)
        before += 1
    os.killpg(p.pid, signal.SIGTERM)  # everybody in the group, and start.sh tells the program once more
    try:
        p.wait(10)
        print("ok     told to stop: gone")
    except subprocess.TimeoutExpired:
        bad += 1
        print("WRONG  told to stop: still there after 10 s")
        os.killpg(p.pid, signal.SIGKILL)
    log.close()
    if bad:
        with open(os.path.join(d, "log")) as f:
            print("".join("       " + x for x in f.readlines()[-12:]))
    shutil.rmtree(d, ignore_errors=True)
    sys.exit(bool(bad))


if __name__ == "__main__":
    if sys.argv[1:2] == ["--as-helper"]:
        run_helper(*sys.argv[2:])
    else:
        main()
