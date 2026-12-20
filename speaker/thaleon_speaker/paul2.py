"""Talking to Paul2 (api.paul2.org): sign-in, Thaleon, dictation, Plan, friends and calls.

The speaker signs in like any other Paul2 device, with an email code, and keeps the sign-in fresh
by renewing it every day. Only the sign-in token is stored (never a password).
"""
import base64
import hashlib
import json
import threading
import time

import requests

from . import config

UA = "ThaleonSpeaker/1.0"


class Paul2Error(Exception):
    def __init__(self, message, status=0, data=None):
        super().__init__(message)
        self.status = status
        self.data = data or {}


class SignedOut(Paul2Error):
    pass


class Paul2:
    def __init__(self, api, secret_name="paul2.json"):
        self.api = api.rstrip("/")
        self.secret_name = secret_name
        self.http = requests.Session()
        self.http.headers["User-Agent"] = UA
        saved = config.read_secret(secret_name)
        self.token = saved.get("token", "")
        self.user = saved.get("user") or {}
        self.renewed = saved.get("renewed", 0)
        self.lock = threading.Lock()

    # ------------------------------------------------------------------ basics
    @property
    def me(self):
        return self.user.get("id", "")

    def signed_in(self):
        return bool(self.token and self.me)

    def _store(self, auth):
        self.token = auth["token"]
        rec = auth.get("record") or {}
        self.user = {k: rec.get(k) for k in ("id", "username", "name", "email") if k in rec}
        self.renewed = time.time()
        config.write_secret(self.secret_name, {"token": self.token, "user": self.user, "renewed": self.renewed})

    def req(self, path, body=None, method=None, auth=True, timeout=30, params=None):
        headers = {}
        if auth:
            if not self.token:
                raise SignedOut("Not signed in to Paul2.")
            headers["Authorization"] = self.token
        method = method or ("POST" if body is not None else "GET")
        try:
            r = self.http.request(method, self.api + path, json=body, headers=headers, timeout=timeout, params=params)
        except requests.RequestException as e:
            raise Paul2Error("Can't reach Paul2: " + e.__class__.__name__) from e
        try:
            data = r.json()
        except ValueError:
            data = {}
        if r.status_code in (401, 403) and auth and path != "/api/collections/users/auth-refresh":
            if r.status_code == 401:
                raise SignedOut(data.get("message") or "Signed out of Paul2.", r.status_code, data)
        if r.status_code >= 400:
            raise Paul2Error(data.get("message") or ("Paul2 answered " + str(r.status_code)), r.status_code, data)
        return data

    # ------------------------------------------------------------------ sign-in
    def request_code(self, email, lang="en"):
        """Emails a 6-digit code. Returns the otpId needed by sign_in_with_code."""
        return self.req("/api/collections/users/request-otp", {"email": email, "lang": lang}, auth=False)["otpId"]

    def sign_in_with_code(self, otp_id, code, mfa_id=None):
        body = {"otpId": otp_id, "password": code}
        if mfa_id:
            body["mfaId"] = mfa_id
        try:
            auth = self.req("/api/collections/users/auth-with-otp", body, auth=False)
        except Paul2Error as e:
            if e.data.get("mfaId"):
                raise NeedsPassword(e.data["mfaId"]) from e
            raise
        self._store(auth)
        return self.user

    def sign_in_with_password(self, identity, password, mfa_id=None):
        body = {"identity": identity, "password": password}
        if mfa_id:
            body["mfaId"] = mfa_id
        try:
            auth = self.req("/api/collections/users/auth-with-password", body, auth=False)
        except Paul2Error as e:
            if e.data.get("mfaId"):
                raise NeedsCode(e.data["mfaId"]) from e
            raise
        self._store(auth)
        return self.user

    def renew(self, force=False):
        """Keeps the sign-in alive. Called at start and then once a day."""
        if not self.token:
            raise SignedOut("Not signed in to Paul2.")
        if not force and time.time() - self.renewed < 20 * 3600:
            return
        with self.lock:
            try:
                auth = self.req("/api/collections/users/auth-refresh", {}, timeout=20)
            except Paul2Error as e:
                if e.status in (401, 403, 404):
                    raise SignedOut("Signed out of Paul2. Run: thaleon-speaker signin") from e
                raise
            self._store(auth)

    def sign_out(self):
        self.token, self.user = "", {}
        config.write_secret(self.secret_name, {})

    # ------------------------------------------------------------------ Thaleon
    def ask(self, q, history=(), lang="en", tier="medium"):
        body = {"q": q[:4000], "history": list(history)[-12:], "lang": lang, "voice": True}
        if tier:
            body.update({"tier": tier, "pcOptIn": True})
        for attempt in range(2):
            out = self.req("/api/p2/thaleon/ask", body, timeout=125)
            if not out.get("retry") or attempt:
                return out
            time.sleep(4)
        return out

    def stt(self, wav_bytes, lang="auto"):
        out = self.req("/api/p2/thaleon/stt", {"audio": base64.b64encode(wav_bytes).decode(), "lang": lang}, timeout=95)
        return out.get("text", "")

    # ------------------------------------------------------------------ Plan
    def plan(self):
        """The person's Plan (the study/personal planner), decrypted like the Plan app does."""
        r = self.req("/api/p2/athena/state", {}, timeout=30)
        if not r.get("payload"):
            return {}
        return decrypt_plan(r["key"], r["payload"])

    # ------------------------------------------------------------------ friends
    def _all(self, collection, **params):
        items, page = [], 1
        while True:
            p = dict(params, page=page, perPage=200)
            r = self.req("/api/collections/%s/records" % collection, params=p)
            items += r.get("items", [])
            if page >= r.get("totalPages", 1):
                return items
            page += 1

    def friends(self):
        """People who are friends both ways (the only people Paul2 lets you call)."""
        me = self.me
        out = self._all("follows", filter="follower='%s'" % me, fields="following")
        inn = self._all("follows", filter="following='%s'" % me, fields="follower")
        back = {f["follower"] for f in inn}
        ids = [f["following"] for f in out if f["following"] in back]
        people = []
        for uid in ids:
            try:
                u = self.req("/api/collections/users/records/" + uid, params={"fields": "id,username,name"})
                people.append({"id": u["id"], "username": u.get("username", ""), "name": u.get("name", "")})
            except Paul2Error:
                pass
        return people

    def user_name(self, uid):
        try:
            u = self.req("/api/collections/users/records/" + uid, params={"fields": "id,username,name"})
            return u.get("name") or u.get("username") or "someone"
        except Paul2Error:
            return "someone"

    # ------------------------------------------------------------------ calls
    def call_start(self, to):
        return self.req("/api/p2/call/start", {"to": to, "video": False})

    def call_join(self, call_id):
        return self.req("/api/p2/call/join", {"call": call_id})

    def call_leave(self, call_id):
        return self.req("/api/p2/call/leave", {"call": call_id})

    def call_get(self, call_id):
        return self.req("/api/collections/calls/records/" + call_id)

    def call_signal(self, call_id, to, kind, data=None):
        return self.req("/api/p2/call/signal", {"call": call_id, "to": to, "kind": kind,
                                                "data": json.dumps(data) if data is not None else ""})

    def call_signals_since(self, call_id, since):
        r = self.req("/api/collections/signals/records", params={
            "filter": "call='%s'&&to='%s'&&created>='%s'" % (call_id, self.me, since), "sort": "created", "perPage": 200})
        return r.get("items", [])

    def ringing_calls(self):
        r = self.req("/api/collections/calls/records", params={
            "filter": "ended=false&&answered=false&&from!='%s'" % self.me, "sort": "-created", "perPage": 1})
        return r.get("items", [])

    def ice_servers(self):
        try:
            return self.req("/api/p2/call/ice").get("iceServers") or []
        except Paul2Error:
            return []

    # ------------------------------------------------------------------ live updates
    def live(self, topics, on_event, stop):
        """Listens to Paul2's live connection (server-sent events) until stop is set.
        on_event(topic, data) is called for each event. Reconnects by itself."""
        delay = 1
        while not stop.is_set():
            try:
                with self.http.get(self.api + "/api/realtime", stream=True, timeout=(10, 330),
                                   headers={"Accept": "text/event-stream"}) as r:
                    event, buf = "", []
                    for raw in r.iter_lines(decode_unicode=True):
                        if stop.is_set():
                            return
                        if raw is None:
                            continue
                        if raw == "":
                            if event and buf:
                                data = "\n".join(buf)
                                if event == "PB_CONNECT":
                                    cid = json.loads(data)["clientId"]
                                    self.req("/api/realtime", {"clientId": cid, "subscriptions": list(topics)})
                                    delay = 1
                                    on_event("_open", {})
                                else:
                                    try:
                                        on_event(event, json.loads(data))
                                    except ValueError:
                                        pass
                            event, buf = "", []
                        elif raw.startswith("event:"):
                            event = raw[6:].strip()
                        elif raw.startswith("data:"):
                            buf.append(raw[5:].lstrip())
            except Exception:
                pass
            stop.wait(delay)
            delay = min(30, delay * 2)


class NeedsPassword(Paul2Error):
    """The account has two-step sign-in: after the email code, the password is needed too."""
    def __init__(self, mfa_id):
        super().__init__("This account also needs its password.")
        self.mfa_id = mfa_id


class NeedsCode(Paul2Error):
    def __init__(self, mfa_id):
        super().__init__("This account also needs an email code.")
        self.mfa_id = mfa_id


def decrypt_plan(key_text, payload):
    """Plan stores 'v1.' + base64(12-byte nonce + AES-256-GCM ciphertext), with the key
    SHA-256(key the server hands to the signed-in person)."""
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    if not payload.startswith("v1."):
        raise ValueError("Unknown Plan format")
    raw = base64.b64decode(payload[3:])
    key = hashlib.sha256(key_text.encode()).digest()
    return json.loads(AESGCM(key).decrypt(raw[:12], raw[12:], None).decode())
