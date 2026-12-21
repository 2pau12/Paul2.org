"""Spotify: finding what to play (Spotify Web API) and playing it on the Pi (Spotify Soloist).

Spotify Soloist is Spotify's own Spotify Connect player for a Raspberry Pi (needs Premium). The
speaker shows up in the Spotify app as "Thaleon" too, so you can also pick it from your phone.

Finding songs needs a free Spotify developer app (Personal tier). The speaker signs in to it once
with your Spotify account, so "play my playlist Chill" can find your own playlists.
"""
import base64
import hashlib
import json
import os
import re
import secrets
import shutil
import subprocess
import time
import urllib.parse

import requests

from . import config

AUTH = "https://accounts.spotify.com"
API = "https://api.spotify.com/v1"
REDIRECT = "http://127.0.0.1:8888/callback"
SCOPES = "playlist-read-private playlist-read-collaborative user-library-read user-read-playback-state"


class SpotifyError(Exception):
    pass


class Spotify:
    def __init__(self, cfg):
        self.cfg = cfg["spotify"]
        self.secret = config.read_secret("spotify.json")
        self.http = requests.Session()

    # ------------------------------------------------------------------ sign-in (once, in the terminal)
    def ready(self):
        return bool(self.cfg.get("client_id") and self.secret.get("refresh_token"))

    def login_url(self):
        verifier = secrets.token_urlsafe(64)[:96]
        challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
        state = secrets.token_urlsafe(12)
        self._pending = (verifier, state)
        q = {"client_id": self.cfg["client_id"], "response_type": "code", "redirect_uri": REDIRECT, "scope": SCOPES,
             "code_challenge_method": "S256", "code_challenge": challenge, "state": state}
        return AUTH + "/authorize?" + urllib.parse.urlencode(q)

    def finish_login(self, pasted_url):
        verifier, state = self._pending
        q = urllib.parse.parse_qs(urllib.parse.urlparse(pasted_url.strip()).query)
        if q.get("error"):
            raise SpotifyError("Spotify said: " + q["error"][0])
        if q.get("state", [""])[0] != state or not q.get("code"):
            raise SpotifyError("That isn't the right link. Copy the whole address from the browser.")
        r = self.http.post(AUTH + "/api/token", data={
            "grant_type": "authorization_code", "code": q["code"][0], "redirect_uri": REDIRECT,
            "client_id": self.cfg["client_id"], "code_verifier": verifier}, timeout=20)
        if r.status_code != 200:
            raise SpotifyError("Spotify sign-in failed: " + r.text[:200])
        self._save(r.json())

    def _save(self, tok):
        self.secret = {"access_token": tok["access_token"], "expires": time.time() + int(tok.get("expires_in", 3600)) - 60,
                       "refresh_token": tok.get("refresh_token") or self.secret.get("refresh_token")}
        config.write_secret("spotify.json", self.secret)

    def _token(self):
        if not self.ready():
            raise SpotifyError("not set up")
        if time.time() < self.secret.get("expires", 0):
            return self.secret["access_token"]
        r = self.http.post(AUTH + "/api/token", data={
            "grant_type": "refresh_token", "refresh_token": self.secret["refresh_token"],
            "client_id": self.cfg["client_id"]}, timeout=20)
        if r.status_code != 200:
            raise SpotifyError("Spotify sign-in expired. Run: thaleon-speaker spotify")
        self._save(r.json())
        return self.secret["access_token"]

    def _get(self, path, **params):
        r = self.http.get(API + path, params=params, headers={"Authorization": "Bearer " + self._token()}, timeout=15)
        if r.status_code == 429:
            raise SpotifyError("Spotify is busy")
        if r.status_code >= 400:
            raise SpotifyError("Spotify answered %d" % r.status_code)
        return r.json()

    # ------------------------------------------------------------------ finding things
    def my_playlists(self):
        out, url = [], "/me/playlists"
        offset = 0
        while True:
            page = self._get(url, limit=50, offset=offset)
            out += [p for p in page.get("items") or [] if p]
            if not page.get("next") or offset > 400:
                return out
            offset += 50

    def find(self, query, kind=None):
        """query: what the person said after "play". Returns (uri, spoken name) or None."""
        q = query.strip()
        if not q:
            return None
        if kind == "playlist":
            mine = self.my_playlists()
            best = _best_name(q, [(p["name"], p) for p in mine])
            if best:
                return best["uri"], "your playlist " + best["name"]
        types = {"playlist": "playlist", "album": "album", "artist": "artist", "song": "track", "podcast": "show"}.get(kind, "track,artist,album,playlist")
        res = self._get("/search", q=q, type=types, limit=5, best_match="true")
        hit = ((res.get("best_match") or {}).get("items") or [None])[0]
        if not hit:
            for key in ("tracks", "artists", "albums", "playlists", "shows"):
                items = [i for i in (res.get(key) or {}).get("items") or [] if i]
                if items:
                    hit = items[0]
                    break
        if not hit:
            return None
        name = hit.get("name", q)
        if hit.get("type") == "track" and hit.get("artists"):
            name += " by " + hit["artists"][0]["name"]
        elif hit.get("type") == "show":
            # Soloist plays episodes, not whole shows: start the newest episode
            eps = self._get("/shows/%s/episodes" % hit["id"], limit=1).get("items") or []
            if eps:
                return eps[0]["uri"], eps[0].get("name", name)
        return hit["uri"], name

    # ------------------------------------------------------------------ playing (Spotify Soloist)
    def ctl(self, *args):
        from . import soloist
        exe = self.cfg.get("soloist") or soloist.EXE
        if not shutil.which(exe) and not os.path.exists(exe):
            raise SpotifyError("Spotify Soloist isn't installed")
        r = subprocess.run([exe, "ctl", "-D", config.data("soloist-data"), *args], capture_output=True, text=True, timeout=15)
        if r.returncode == 2:
            raise SpotifyError("Spotify isn't running on the speaker")
        if r.returncode == 3:
            raise SpotifyError("Spotify isn't signed in on the speaker")
        if r.returncode:
            raise SpotifyError((r.stderr or r.stdout or "Spotify error").strip()[:200])
        return r.stdout

    def play(self, uri=None):
        self.ctl("activate")
        self.ctl("play", uri) if uri else self.ctl("play")

    def now(self):
        """What's playing: {'playing': bool, 'name': str, 'artist': str, 'volume': int} or None."""
        try:
            data = json.loads(self.ctl("now", "--json") or "{}")
        except (SpotifyError, ValueError):
            return None
        item = data.get("item") or data.get("track") or {}
        artists = item.get("artists") or []
        return {"playing": bool(data.get("is_playing", data.get("playing"))),
                "name": item.get("name", ""),
                "artist": (artists[0].get("name") if artists and isinstance(artists[0], dict) else ""),
                "volume": data.get("volume")}


def _norm(s):
    return re.sub(r"[^a-z0-9 ]", "", s.lower()).strip()


def _best_name(q, named):
    import difflib
    qn = _norm(q)
    best, score = None, 0.0
    for name, item in named:
        n = _norm(name)
        s = 1.0 if n == qn else (0.9 if qn and (qn in n or n in qn) else difflib.SequenceMatcher(None, qn, n).ratio())
        if s > score:
            best, score = item, s
    return best if score >= 0.6 else None
