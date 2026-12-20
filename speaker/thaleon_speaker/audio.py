"""Microphone, speaker, volume and the little sounds Thaleon makes."""
import io
import queue
import re
import shutil
import subprocess
import threading
import wave

import numpy as np

RATE = 16000          # everything Thaleon hears is 16 kHz mono
FRAME = 1280          # 80 ms, what the wake word model wants


class Mic:
    """Reads the microphone all the time and hands out 80 ms frames (int16)."""

    def __init__(self, device=None, channel=None):
        import sounddevice as sd
        self.q = queue.Queue(maxsize=200)
        self.taps = []          # extra listeners (a call takes the microphone while it runs)
        if channel is None:
            # The ReSpeaker XVF3800 sends 2 channels: left = cleaned-up voice for calls, right = the
            # beam made for speech recognition. Thaleon listens to the right one.
            try:
                info = sd.query_devices(device, "input")
                channel = 1 if info["max_input_channels"] >= 2 and re.search(r"xvf|respeaker", info["name"], re.I) else 0
            except Exception:
                channel = 0
        self.channel = channel
        self.stream = sd.InputStream(samplerate=RATE, channels=channel + 1, dtype="int16", blocksize=FRAME,
                                     device=device, callback=self._cb)

    def _cb(self, data, frames, t, status):
        frame = data[:, self.channel].copy()
        for tap in list(self.taps):
            try:
                tap(frame)
            except Exception:
                pass
        try:
            self.q.put_nowait(frame)
        except queue.Full:
            try:
                self.q.get_nowait()
            except queue.Empty:
                pass
            self.q.put_nowait(frame)

    def start(self):
        self.stream.start()

    def read(self, timeout=1.0):
        return self.q.get(timeout=timeout)

    def drain(self):
        while True:
            try:
                self.q.get_nowait()
            except queue.Empty:
                return


class Speaker:
    """Plays sound and can be stopped half-way (so "Thaleon, stop" works)."""

    def __init__(self, device=None):
        self.device = device
        self.lock = threading.Lock()
        self.stop_now = threading.Event()

    def play(self, samples, rate, wait=True):
        """samples: float32 in -1..1 or int16, mono."""
        import sounddevice as sd
        if samples.dtype != np.float32:
            samples = samples.astype(np.float32) / 32768.0
        self.stop_now.clear()

        def run():
            with self.lock:
                with sd.OutputStream(samplerate=rate, channels=1, dtype="float32", device=self.device) as out:
                    step = rate // 10
                    for i in range(0, len(samples), step):
                        if self.stop_now.is_set():
                            break
                        out.write(samples[i:i + step].reshape(-1, 1))
        if wait:
            run()
        else:
            threading.Thread(target=run, daemon=True).start()

    def stop(self):
        self.stop_now.set()


def to_wav(samples, rate=RATE):
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        if samples.dtype != np.int16:
            samples = (np.clip(samples, -1, 1) * 32767).astype(np.int16)
        w.writeframes(samples.tobytes())
    return buf.getvalue()


# ---------------------------------------------------------------------- volume
def set_volume(percent):
    percent = max(0, min(100, int(percent)))
    if shutil.which("wpctl"):
        subprocess.run(["wpctl", "set-volume", "@DEFAULT_AUDIO_SINK@", "%d%%" % percent], check=False)
    elif shutil.which("amixer"):
        subprocess.run(["amixer", "-q", "sset", "Master", "%d%%" % percent], check=False)
    return percent


def get_volume():
    try:
        if shutil.which("wpctl"):
            out = subprocess.run(["wpctl", "get-volume", "@DEFAULT_AUDIO_SINK@"], capture_output=True, text=True).stdout
            return int(round(float(out.split()[1]) * 100))
    except (IndexError, ValueError):
        pass
    return 70


# ---------------------------------------------------------------------- sounds
SR = 22050


def _tone(freqs, length, decay=6.0, vol=0.25):
    t = np.arange(int(SR * length)) / SR
    wave_ = sum(np.sin(2 * np.pi * f * t) + 0.3 * np.sin(4 * np.pi * f * t) for f in freqs) / len(freqs)
    env = np.exp(-decay * t) * np.minimum(1, t / 0.01)
    return (wave_ * env * vol).astype(np.float32)


def _join(*parts, gap=0.0):
    silence = np.zeros(int(SR * gap), np.float32)
    out = []
    for p in parts:
        out += [p, silence]
    return np.concatenate(out)


def sound(name):
    """Short sounds: listening, done, error, ring (incoming call), ringback (calling), alarm."""
    if name == "listen":
        return _join(_tone([660], 0.12, 14), _tone([990], 0.22, 10))
    if name == "done":
        return _join(_tone([990], 0.1, 16), _tone([660], 0.2, 12))
    if name == "error":
        return _join(_tone([330], 0.18, 10), _tone([262], 0.3, 8))
    if name == "ring":
        one = _join(_tone([660, 880], 0.35, 3), _tone([660, 880], 0.35, 3), gap=0.08)
        return _join(one, np.zeros(int(SR * 1.2), np.float32))
    if name == "ringback":
        return _join(_tone([440, 480], 1.2, 0.6, 0.15), np.zeros(int(SR * 2.4), np.float32))
    if name == "alarm":
        beeps = [_tone([880], 0.15, 4) for _ in range(4)]
        return _join(*beeps, gap=0.08)
    raise KeyError(name)
