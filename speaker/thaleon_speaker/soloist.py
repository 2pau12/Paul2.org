"""Spotify Soloist: Spotify's own Spotify Connect player for Linux, which plays the music on the Pi.

Spotify asks that the program is downloaded from Spotify itself (not shared), and each build stops
working 90 days after it was made, so the speaker downloads a fresh build every 30 days.
"""
import os
import platform
import shutil
import subprocess
import tarfile
import time
import urllib.request

from . import config

URL = "https://soloist-builds.spotifycdn.com/soloist_release_%s.tar.gz"
FOLDER = config.data("soloist")
EXE = os.path.join(FOLDER, "soloist")


def arch():
    m = platform.machine().lower()
    return {"aarch64": "arm64", "arm64": "arm64", "x86_64": "x86_64", "amd64": "x86_64"}.get(m, "arm32")


def install(force=False):
    """Downloads Soloist if it's missing or older than 30 days. Returns the program's path."""
    if not force and os.path.exists(EXE) and time.time() - os.path.getmtime(EXE) < 30 * 86400:
        return EXE
    os.makedirs(FOLDER, exist_ok=True)
    tmp = os.path.join(FOLDER, "download.tar.gz")
    urllib.request.urlretrieve(URL % arch(), tmp)
    with tarfile.open(tmp) as t:
        member = next(m for m in t.getmembers() if os.path.basename(m.name) == "soloist" and m.isfile())
        src = t.extractfile(member)
        with open(EXE + ".new", "wb") as f:
            shutil.copyfileobj(src, f)
    os.chmod(EXE + ".new", 0o755)
    os.replace(EXE + ".new", EXE)
    os.remove(tmp)
    return EXE


def save_key(key):
    config.write_secret("soloist.json", {"key": key.strip()})


def has_key():
    return bool(config.read_secret("soloist.json").get("key"))


def run(cfg):
    """Starts Soloist (the systemd service runs this). Never returns."""
    key = config.read_secret("soloist.json").get("key")
    if not key:
        raise SystemExit("No Spotify Soloist key yet. Run: thaleon-speaker spotify")
    exe = install()
    args = [exe, "-n", cfg["spotify"]["device"], "-k", key, "-D", config.data("soloist-data"),
            "-C", config.data("soloist-cache"), "-z", "500", "-i", "60", "--ws", "127.0.0.1:0"]
    os.execv(exe, args)


def pair(cfg):
    """Signs the speaker in to Spotify once, through Spotify Connect (pick it in the Spotify app)."""
    key = config.read_secret("soloist.json").get("key")
    exe = install()
    return subprocess.call([exe, "-n", cfg["spotify"]["device"], "-k", key, "-D", config.data("soloist-data"), "--pair"])
