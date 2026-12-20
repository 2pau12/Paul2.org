"""The speaker itself: listen for "Thaleon", hear the question, do it or ask Thaleon, answer out loud."""
import difflib
import logging
import re
import threading
import time
from datetime import date, datetime, timedelta

import numpy as np

from . import audio, config, intents, plan, speech
from .paul2 import Paul2, Paul2Error, SignedOut
from .spotify import Spotify, SpotifyError
from . import leds

log = logging.getLogger("thaleon")

LISTEN_MAX = 10.0       # seconds of question at most
LISTEN_START = 5.0      # seconds to start talking after the chime
SILENCE_END = 0.9       # this much quiet after talking = done


class Speaker:
    def __init__(self, cfg, mic=None, out=None, ears=None, voice=None, wake=None, paul2=None, spotify=None, ring=None):
        self.cfg = cfg
        self.ring = ring or (leds.Ring() if cfg.get("leds", True) else leds.NoRing())
        self.paul2 = paul2 or Paul2(cfg["api"])
        self.mic = mic or audio.Mic(cfg["audio"]["input"], cfg["audio"]["channel"])
        self.out = out or audio.Speaker(cfg["audio"]["output"])
        self.ears = ears or speech.Ears(cfg, self.paul2, config.data("whisper"))
        self.voice = voice or speech.Voice(cfg, _data_path(cfg["voice"]["model"]))
        if wake is None:
            from .wake import WakeWord
            wake = WakeWord(_data_path(cfg["wake"]["model"]), cfg["wake"]["threshold"],
                            self.ears.wake_check if cfg["wake"]["verify"] else None)
        self.wake = wake
        self.spotify = spotify or Spotify(cfg)
        self.history = []            # recent turns with Thaleon: [{"r": "u"|"a", "t": text}]
        self.history_at = 0
        self.timers = []             # [(when, label)]
        self.friends, self.friends_at = [], 0
        self.call = None             # the call going on now
        self.ringing = None          # a call ringing on the speaker
        self.music_paused_by_us = False
        self.stop = threading.Event()
        self.said_morning = None
        self.busy = threading.Event()     # set while Thaleon listens or talks (rings and alarms wait)

    # ------------------------------------------------------------------ main loop
    def run(self):
        self.mic.start()
        audio.set_volume(self.cfg["volume"])
        try:
            self.paul2.renew()
        except SignedOut:
            self.say("I'm not signed in to Paul2 yet. Run thaleon speaker sign in on the Pi.")
        except Paul2Error:
            pass
        threading.Thread(target=self._background, daemon=True).start()
        threading.Thread(target=self._load_friends, daemon=True).start()
        if self.cfg["calls"]["on"] and self.paul2.signed_in():
            threading.Thread(target=self.paul2.live, args=(["p2", "calls", "signals"], self._live, self.stop),
                             daemon=True).start()
        log.info("Listening for Thaleon")
        while not self.stop.is_set():
            try:
                frame = self.mic.read(timeout=1.0)
            except Exception:
                continue
            if self.wake.feed(frame):
                self.busy.set()
                try:
                    self.turn()
                except Exception:
                    log.exception("turn failed")
                    self.ring.flash_error()
                    self.sound("error")
                finally:
                    self.busy.clear()
                    self._rest_light()
                self.mic.drain()
                self.wake.reset()

    def turn(self, follow_up=False):
        """One question and answer, right after "Thaleon"."""
        resume = self._quiet_music()
        self.out.stop()
        self.ring.set("listening")
        self.sound("listen")
        self.mic.drain()
        clip = self.record()
        self.ring.set("thinking")
        if clip is None:
            if not follow_up:
                self.sound("done")
            self._restore_music(resume)
            return
        try:
            text = self.ears.text(clip)
        except Paul2Error:
            text = ""
        log.info("Heard: %r", text)
        if not text or re.fullmatch(r"[\W_]*(?:thank you|you)?[\W_]*", text.strip().lower()):
            self.sound("done")
            self._restore_music(resume)
            return
        reply, keep_music = self.handle(text)
        if reply:
            self.say(reply)
        if not keep_music:
            resume = False
        self._restore_music(resume)
        if reply and self.cfg["follow_up"] and reply.rstrip().endswith("?"):
            self.turn(follow_up=True)

    def record(self):
        """Records until the person stops talking. Returns int16 samples, or None if nobody spoke."""
        import webrtcvad
        vad = webrtcvad.Vad(2)
        frames, talked, quiet, t0 = [], 0, 0, time.monotonic()
        while True:
            frame = self.mic.read(timeout=2.0)
            frames.append(frame)
            pcm = frame.tobytes()
            # webrtcvad takes 10/20/30 ms pieces: check the four 20 ms parts of this 80 ms frame
            voiced = sum(vad.is_speech(pcm[i:i + 640], audio.RATE) for i in range(0, 2560, 640))
            if voiced >= 2:
                talked += 1
                quiet = 0
            elif talked:
                quiet += 1
            elapsed = time.monotonic() - t0
            if talked >= 3 and quiet * 0.08 >= SILENCE_END:
                break
            if not talked and elapsed > LISTEN_START:
                return None
            if elapsed > LISTEN_MAX:
                break
        return np.concatenate(frames) if talked >= 3 else None

    # ------------------------------------------------------------------ doing things
    def handle(self, text):
        """Returns (what to say, whether paused music should come back afterwards)."""
        kind, d = intents.parse(text)
        log.info("Intent: %s %s", kind, d)
        try:
            return self._do(kind, d, text)
        except SpotifyError as e:
            msg = str(e)
            if "not set up" in msg:
                return "Spotify isn't set up on the speaker yet. Run thaleon speaker spotify on the Pi.", True
            return "Spotify didn't work: " + msg + ".", True
        except SignedOut:
            return "I'm signed out of Paul2. Run thaleon speaker sign in on the Pi.", True
        except Paul2Error as e:
            return ("I can't reach Paul2 right now." if "reach" in str(e) else str(e)), True

    def _do(self, kind, d, text):
        if kind == "nothing":
            return "", True
        if kind == "stop":
            self.out.stop()
            self.ringing = None
            self._timers_stop_ringing()
            if self._music_playing() or self.music_paused_by_us:
                self.spotify.ctl("pause")
                self.music_paused_by_us = False
            return "", False
        if kind == "pause":
            self.spotify.ctl("pause")
            self.music_paused_by_us = False
            return "", False
        if kind == "resume":
            self.spotify.play()
            self.music_paused_by_us = False
            return "", False
        if kind == "next":
            self.spotify.ctl("next")
            return "", True
        if kind == "previous":
            self.spotify.ctl("prev")
            return "", True
        if kind == "shuffle":
            self.spotify.ctl("shuffle", "on" if d["on"] else "off")
            return "Shuffle is " + ("on." if d["on"] else "off."), True
        if kind == "now_playing":
            now = self.spotify.now()
            if not now or not now.get("name"):
                return "Nothing is playing.", True
            return "This is " + now["name"] + (" by " + now["artist"] if now.get("artist") else "") + ".", True
        if kind == "volume":
            v = d["to"] if "to" in d else audio.get_volume() + d["by"]
            v = audio.set_volume(v)
            self.sound("done")
            return "", True
        if kind == "play":
            return self._play(d)
        if kind == "call":
            return self._call(d["who"]), False
        if kind == "hang_up":
            if self.call:
                self.call.hang_up()
                return "Call ended.", True
            return "There's no call to end.", True
        if kind == "answer":
            if self.ringing:
                return self._answer(), False
            return "Nobody is calling right now.", True
        if kind == "decline":
            if self.ringing:
                try:
                    self.paul2.call_leave(self.ringing["id"])
                finally:
                    self.ringing = None
                return "OK, I declined it.", True
            return "Nobody is calling right now.", True
        if kind == "timer":
            when = datetime.now() + d["in"]
            self.timers.append([when, _say_duration(d["in"]), False])
            return "Timer set for " + _say_duration(d["in"]) + ".", True
        if kind == "timer_cancel":
            n = len(self.timers)
            self.timers = []
            return ("Timer cancelled." if n == 1 else "All timers cancelled.") if n else "There's no timer.", True
        if kind == "timer_left":
            if not self.timers:
                return "There's no timer.", True
            left = min(t[0] for t in self.timers) - datetime.now()
            return _say_duration(max(left, timedelta(seconds=1))) + " left.", True
        if kind == "time":
            n = datetime.now()
            return "It's " + _say_time(n) + ".", True
        if kind == "date":
            return "It's " + datetime.now().strftime("%A %-d %B") + ".", True
        if kind == "morning":
            return self.morning(), True
        if kind == "plan":
            today = date.today()
            return plan.say_day(self.paul2.plan(), today + timedelta(days=d["day"]), today), True
        if kind == "weather":
            q = d["q"] if d["has_place"] else d["q"].rstrip(" ?.!") + " in " + self.cfg["city"]
            return self.ask(q), True
        return self.ask(text), True

    def ask(self, q):
        if time.time() - self.history_at > 600:
            self.history = []
        out = self.paul2.ask(q, self.history, self.cfg["lang"], self.cfg["tier"])
        answer = speech.short(speech.speakable(out.get("text", "")))
        if out.get("need") == "loc":
            answer = "I don't know where you are. Ask me again with a town, like: restaurants in " + self.cfg["city"] + "."
        self.history = (self.history + [{"r": "u", "t": q}, {"r": "a", "t": out.get("text", "")[:2000]}])[-12:]
        self.history_at = time.time()
        return answer or "Sorry, I don't have an answer for that."

    def morning(self):
        now = datetime.now()
        hello = "Good morning" if now.hour < 12 else "Good afternoon" if now.hour < 18 else "Good evening"
        name = (self.paul2.user.get("name") or "").split(" ")[0]
        parts = ["%s%s! It's %s." % (hello, ", " + name if name else "", now.strftime("%A %-d %B"))]
        try:
            w = self.paul2.ask("weather in " + self.cfg["city"] + " today", [], self.cfg["lang"], "")
            parts.append(speech.short(speech.speakable(w.get("text", "")), 220))
        except Paul2Error:
            pass
        try:
            parts.append(plan.say_day(self.paul2.plan(), date.today(), date.today()))
        except Paul2Error:
            parts.append("I couldn't open your Plan right now.")
        if self.timers:
            parts.append("You have a timer running.")
        parts.append("Have a good day!" if now.hour < 18 else "")
        return " ".join(p for p in parts if p)

    # ------------------------------------------------------------------ Spotify
    def _music_playing(self):
        now = self.spotify.now()
        return bool(now and now.get("playing"))

    def _quiet_music(self):
        """Pauses music while Thaleon listens and talks. Returns True if it should come back after."""
        try:
            if self._music_playing():
                self.spotify.ctl("pause")
                self.music_paused_by_us = True
                return True
        except SpotifyError:
            pass
        return False

    def _restore_music(self, resume):
        if resume and self.music_paused_by_us:
            try:
                self.spotify.play()
            except SpotifyError:
                pass
        self.music_paused_by_us = False

    def _play(self, d):
        if d.get("liked"):
            uri, name = "spotify:collection:tracks", "your liked songs"
            try:
                uri = "spotify:user:%s:collection" % self.spotify._get("/me").get("id", "")
            except SpotifyError:
                pass
        else:
            hit = self.spotify.find(d["q"], d.get("kind"))
            if not hit:
                return "I couldn't find %s on Spotify." % d["q"], True
            uri, name = hit
        if d.get("shuffle"):
            try:
                self.spotify.ctl("shuffle", "on")
            except SpotifyError:
                pass
        self.say("Playing " + name + ".")
        self.spotify.play(uri)
        self.music_paused_by_us = False
        return "", False

    # ------------------------------------------------------------------ calls
    def _friends(self):
        if time.time() - self.friends_at > 600:
            self.friends = self.paul2.friends()
            self.friends_at = time.time()
            self.ears.names = [f["name"] or f["username"] for f in self.friends]
        return self.friends

    def _load_friends(self):
        try:
            if self.paul2.signed_in():
                self._friends()
        except Exception:
            pass

    def find_friend(self, who):
        who = re.sub(r"^(?:my (?:friend )?|the )", "", who.lower()).strip()
        best, score = None, 0.0
        for f in self._friends():
            for n in (f.get("name") or "", (f.get("name") or "").split(" ")[0], f.get("username") or ""):
                n = n.lower().strip()
                if not n:
                    continue
                s = 1.0 if n == who else difflib.SequenceMatcher(None, who, n).ratio()
                if s > score:
                    best, score = f, s
        return best if score >= 0.7 else None

    def _call(self, who):
        from .calls import Call
        if self.call and not self.call.ended.is_set():
            return "You're already in a call."
        f = self.find_friend(who)
        if not f:
            return "I couldn't find %s in your Paul2 friends." % who
        name = f.get("name") or f.get("username")
        self.say("Calling " + name + ".")
        self.call = Call(self.paul2, self.mic, self.cfg["audio"]["output"], on_end=self._call_ended,
                         on_connected=lambda: log.info("Call connected"))
        self.call.dial(f["id"])
        self.ring.set("call")
        threading.Thread(target=self._ringback, args=(self.call,), daemon=True).start()
        return ""

    def _ringback(self, call):
        while not call.connected and not call.ended.is_set():
            if self.busy.is_set():
                time.sleep(0.2)
                continue
            self.out.play(audio.sound("ringback"), audio.SR)
        self.out.stop()

    def _answer(self):
        from .calls import Call
        c, self.ringing = self.ringing, None
        self.out.stop()
        self.call = Call(self.paul2, self.mic, self.cfg["audio"]["output"], on_end=self._call_ended)
        try:
            self.call.answer(c)
        except Paul2Error as e:
            return str(e)
        self.ring.set("call")
        return ""

    def _call_ended(self, call):
        if call is self.call:
            self.call = None
            self._rest_light()
            if call.connected:
                self.sound("done")
            else:
                self.say("No answer.")

    def _live(self, topic, data):
        if self.call:
            self.call.on_live(topic, data)
        if topic == "p2" and isinstance(data, dict) and data.get("t") == "call":
            c = data.get("record") or {}
        elif topic == "calls":
            c = data.get("record") or {}
        else:
            return
        me = self.paul2.me
        if self.ringing and c.get("id") == self.ringing["id"] and (c.get("ended") or c.get("answered")):
            self.ringing = None     # answered on another device or they hung up
            self.out.stop()
            return
        if (not self.cfg["calls"]["ring_here"] or self.call or self.ringing or c.get("from") == me or c.get("ended")
                or c.get("answered") or me in (c.get("joined") or []) or c.get("group")):
            return
        self.ringing = c
        self.ring.set("ringing")
        threading.Thread(target=self._ring, args=(c,), daemon=True).start()

    def _ring(self, c):
        who = self.paul2.user_name(c.get("from", ""))
        self.say(who + " is calling. Say: Thaleon, answer.")
        t0 = time.time()
        while self.ringing is c and time.time() - t0 < 60:
            if self.busy.is_set():
                time.sleep(0.2)
                continue
            self.out.play(audio.sound("ring"), audio.SR)
        if self.ringing is c:
            self.ringing = None
        if not self.busy.is_set():
            self._rest_light()

    # ------------------------------------------------------------------ background: timers, morning, sign-in
    def _background(self):
        last_renew = time.time()
        while not self.stop.wait(1):
            now = datetime.now()
            for t in self.timers:
                if not t[2] and now >= t[0]:
                    t[2] = True
                    threading.Thread(target=self._timer_ring, args=(t,), daemon=True).start()
            m = self.cfg["morning"]
            if m.get("at") and now.strftime("%H:%M") == m["at"] and now.weekday() in m.get("days", []) \
                    and self.said_morning != now.date() and not self.call:
                self.said_morning = now.date()
                try:
                    self.say(self.morning())
                except Exception:
                    log.exception("morning summary")
            if time.time() - last_renew > 6 * 3600:
                last_renew = time.time()
                try:
                    self.paul2.renew()
                except Exception:
                    pass

    def _timer_ring(self, t):
        self.ring.set("alarm")
        self.say("Your %s timer is done." % t[1])
        for _ in range(15):
            if t not in self.timers:
                return
            if self.busy.is_set():
                time.sleep(0.5)
                continue
            self.out.play(audio.sound("alarm"), audio.SR)
            time.sleep(0.8)
        if t in self.timers:
            self.timers.remove(t)
        if not self.busy.is_set():
            self._rest_light()

    def _timers_stop_ringing(self):
        self.timers = [t for t in self.timers if not t[2]]

    # ------------------------------------------------------------------ talking
    def sound(self, name):
        self.out.play(audio.sound(name), audio.SR)

    def say(self, text):
        if not text:
            return
        log.info("Say: %s", text)
        samples = self.voice.render(text)
        before = self.ring.state
        self.ring.set("speaking")
        self.out.play(samples, self.voice.rate)
        if before not in (None, "speaking", "thinking", "listening"):
            self.ring.set(before)
        elif not self.busy.is_set():
            self._rest_light()

    def _rest_light(self):
        """The light when nothing is being said: green during a call, otherwise off."""
        if self.call and not self.call.ended.is_set():
            self.ring.set("call")
        elif self.ringing:
            self.ring.set("ringing")
        elif any(t[2] for t in self.timers):
            self.ring.set("alarm")
        else:
            self.ring.set("idle")


def _data_path(p):
    import os
    return p if os.path.isabs(p) else config.data(p)


def _say_duration(d):
    s = int(d.total_seconds())
    h, rest = divmod(s, 3600)
    m, s = divmod(rest, 60)
    parts = []
    if h:
        parts.append("%d hour%s" % (h, "" if h == 1 else "s"))
    if m:
        parts.append("%d minute%s" % (m, "" if m == 1 else "s"))
    if s and not h:
        parts.append("%d second%s" % (s, "" if s == 1 else "s"))
    return " and ".join(parts) or "0 seconds"


def _say_time(n):
    return n.strftime("%-H:%M") if n.minute else n.strftime("%-H o'clock")
