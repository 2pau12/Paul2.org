"""Paul2 messenger voice calls on the speaker.

Uses the same call system as the Paul2 app: the call is set up through api.paul2.org
(/api/p2/call/*) and the sound goes straight between the devices over WebRTC (aiortc on the Pi).

Who sends the first connection offer follows the app's rule: the person who joins a call last
offers to everyone already in it. So when the speaker calls someone, it waits for their offer; when
the speaker answers a call, it makes the offer itself.
"""
import asyncio
import fractions
import json
import queue
import threading
import time
from datetime import datetime, timezone

import numpy as np

from . import audio

CALL_RATE = 48000


def pb_date(t):
    return datetime.fromtimestamp(t, timezone.utc).strftime("%Y-%m-%d %H:%M:%S.") + "%03dZ" % int((t % 1) * 1000)


class MicTrack:
    """The speaker's microphone as a WebRTC audio track (16 kHz frames from audio.Mic)."""

    def __new__(cls, *a, **k):
        from aiortc.mediastreams import MediaStreamTrack

        class _Track(MediaStreamTrack):
            kind = "audio"

            def __init__(self):
                super().__init__()
                self.q = queue.Queue(maxsize=50)
                self.pts = 0
                self.buf = np.zeros(0, np.int16)

            def push(self, frame):
                try:
                    self.q.put_nowait(frame)
                except queue.Full:
                    pass

            async def recv(self):
                import av
                step = audio.RATE // 50          # 20 ms
                while len(self.buf) < step:
                    try:
                        self.buf = np.concatenate([self.buf, self.q.get_nowait()])
                    except queue.Empty:
                        await asyncio.sleep(0.01)
                chunk, self.buf = self.buf[:step], self.buf[step:]
                f = av.AudioFrame.from_ndarray(chunk.reshape(1, -1), format="s16", layout="mono")
                f.sample_rate = audio.RATE
                f.pts = self.pts
                f.time_base = fractions.Fraction(1, audio.RATE)
                self.pts += step
                return f
        return _Track()


class Call:
    """One call. All WebRTC work runs on its own asyncio loop in a background thread."""

    def __init__(self, paul2, mic, out_device=None, on_end=None, on_connected=None):
        self.paul2, self.mic, self.out_device = paul2, mic, out_device
        self.on_end, self.on_connected = on_end, on_connected
        self.c = None                # the call record
        self.pcs = {}                # other person id -> RTCPeerConnection
        self.seen = set()
        self.connected = False
        self.ended = threading.Event()
        self.loop = asyncio.new_event_loop()
        self.thread = threading.Thread(target=self.loop.run_forever, daemon=True)
        self.thread.start()
        self.track = None
        self.since = pb_date(time.time() - 5)
        self.out = None

    # ------------------------------------------------------------------ public (called from the main thread)
    def dial(self, friend_id):
        self.c = self.paul2.call_start(friend_id)
        self._begin()
        if len(self.c.get("joined") or []) > 1:
            # someone was already in (rare): we are the newcomer, so we offer
            for p in self.c["joined"]:
                if p != self.paul2.me:
                    self._run(self._offer(p))
        return self.c

    def answer(self, call):
        self.c = self.paul2.call_join(call["id"])
        self._begin()
        for p in self.c.get("joined") or []:
            if p != self.paul2.me:
                self._run(self._offer(p))
        return self.c

    def hang_up(self):
        if self.ended.is_set():
            return
        for p in list(self.pcs):
            try:
                self.paul2.call_signal(self.c["id"], p, "bye")
            except Exception:
                pass
        try:
            self.paul2.call_leave(self.c["id"])
        except Exception:
            pass
        self._end()

    def on_live(self, topic, data):
        """Events from Paul2's live connection (topic "p2" carries calls and connection notes)."""
        if self.ended.is_set() or not self.c:
            return
        if topic == "p2" and isinstance(data, dict):
            if data.get("t") == "sig":
                self._signal(data.get("record") or {})
            elif data.get("t") == "call":
                self._update((data.get("record") or {}))
        elif topic == "signals":
            self._signal(data.get("record") or {})
        elif topic == "calls":
            self._update(data.get("record") or {})

    # ------------------------------------------------------------------ inside
    def _run(self, coro):
        return asyncio.run_coroutine_threadsafe(coro, self.loop)

    def _begin(self):
        self.track = MicTrack()
        self.mic.taps.append(self.track.push)
        threading.Thread(target=self._poll, daemon=True).start()

    def _poll(self):
        """Backup for missed live messages: fetch connection notes and the call every 2.5 s."""
        n = 0
        while not self.ended.wait(2.5):
            try:
                for s in self.paul2.call_signals_since(self.c["id"], self.since):
                    self.since = max(self.since, s.get("created", self.since))
                    self._signal(s)
                n += 1
                if n % 2 == 0 or not self.connected:
                    self._update(self.paul2.call_get(self.c["id"]))
            except Exception:
                pass
            if not self.connected and self.c and time.time() - self._started() > 75:
                self.hang_up()      # nobody answered

    def _started(self):
        try:
            return datetime.strptime(self.c["created"][:19], "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc).timestamp()
        except (KeyError, ValueError):
            return time.time()

    def _update(self, rec):
        if not rec or rec.get("id") != (self.c or {}).get("id"):
            return
        self.c.update(rec)
        joined = rec.get("joined") or []
        if rec.get("ended") or (rec.get("answered") and len(joined) < 2 and not rec.get("group")):
            self._end()
            return
        for p in list(self.pcs):
            if p not in joined:
                self._run(self._close(p))

    def _signal(self, s):
        if not s or not s.get("id") or s["id"] in self.seen:
            return
        if s.get("to") and s["to"] != self.paul2.me:
            return
        if s.get("call") != (self.c or {}).get("id"):
            return
        self.seen.add(s["id"])
        kind = s.get("kind")
        if kind == "bye":
            self._run(self._close(s["from"]))
            if not self.c.get("group"):
                self._end()
            return
        try:
            data = json.loads(s.get("data") or "null")
        except ValueError:
            return
        self._run(self._on_signal(s["from"], kind, data))

    async def _peer(self, pid):
        if pid in self.pcs:
            return self.pcs[pid]
        from aiortc import RTCConfiguration, RTCIceServer, RTCPeerConnection
        servers = []
        for s in self.paul2.ice_servers() or [{"urls": "stun:stun.l.google.com:19302"}]:
            urls = s.get("urls")
            servers.append(RTCIceServer(urls=urls, username=s.get("username"), credential=s.get("credential")))
        pc = RTCPeerConnection(RTCConfiguration(iceServers=servers))
        self.pcs[pid] = pc
        pc.addTrack(self.track)
        pc.addTransceiver("video", direction="recvonly")   # the app always has a video line
        pc.createDataChannel("p2", negotiated=True, id=0)  # same channel the app makes

        @pc.on("track")
        def on_track(track):
            if track.kind == "audio":
                asyncio.ensure_future(self._play(track))

        @pc.on("connectionstatechange")
        async def on_state():
            if pc.connectionState == "connected" and not self.connected:
                self.connected = True
                if self.on_connected:
                    self.on_connected()
            elif pc.connectionState in ("failed", "closed") and not self.c.get("group"):
                self._end()
        return pc

    async def _offer(self, pid):
        pc = await self._peer(pid)
        await pc.setLocalDescription(await pc.createOffer())
        d = pc.localDescription
        self.paul2.call_signal(self.c["id"], pid, "offer", {"type": d.type, "sdp": d.sdp})

    async def _on_signal(self, pid, kind, d):
        from aiortc import RTCSessionDescription
        from aiortc.sdp import candidate_from_sdp
        pc = await self._peer(pid)
        if kind in ("offer", "answer") and d and d.get("type") in ("offer", "answer"):
            if d["type"] == "answer" and pc.signalingState != "have-local-offer":
                return
            await pc.setRemoteDescription(RTCSessionDescription(sdp=d["sdp"], type=d["type"]))
            if d["type"] == "offer":
                await pc.setLocalDescription(await pc.createAnswer())
                a = pc.localDescription
                self.paul2.call_signal(self.c["id"], pid, "answer", {"type": a.type, "sdp": a.sdp})
        elif kind == "ice" and d and d.get("candidate"):
            try:
                cand = candidate_from_sdp(d["candidate"].split(":", 1)[1])
                cand.sdpMid = d.get("sdpMid")
                cand.sdpMLineIndex = d.get("sdpMLineIndex")
                await pc.addIceCandidate(cand)
            except Exception:
                pass

    async def _play(self, track):
        """The other person's voice, out of the speaker."""
        import av
        import sounddevice as sd
        resampler = av.AudioResampler(format="s16", layout="mono", rate=CALL_RATE)
        out = sd.OutputStream(samplerate=CALL_RATE, channels=1, dtype="int16", device=self.out_device, latency="low")
        out.start()
        self.out = out
        try:
            while not self.ended.is_set():
                frame = await track.recv()
                for f in resampler.resample(frame):
                    pcm = f.to_ndarray().reshape(-1, 1)
                    await self.loop.run_in_executor(None, out.write, pcm)
        except Exception:
            pass
        finally:
            out.stop()
            out.close()

    async def _close(self, pid):
        pc = self.pcs.pop(pid, None)
        if pc:
            await pc.close()

    def _end(self):
        if self.ended.is_set():
            return
        self.ended.set()
        if self.track and self.track.push in self.mic.taps:
            self.mic.taps.remove(self.track.push)

        async def close_all():
            for pid in list(self.pcs):
                await self._close(pid)
        try:
            self._run(close_all()).result(5)
        except Exception:
            pass
        self.loop.call_soon_threadsafe(self.loop.stop)
        if self.on_end:
            self.on_end(self)
