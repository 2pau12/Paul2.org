"""Hearing "Thaleon".

Step 1: openWakeWord (runs on the Pi, about 5% of one core) scores every 80 ms of sound.
Step 2: when it fires, a quick Whisper check on the last 2 seconds makes sure the word really was
"Thaleon" and not "the lion" on TV. Nothing leaves the Pi for either step.
"""
import collections
import difflib
import os
import re
import unicodedata

import numpy as np

from . import audio

# How Whisper may write "Thaleon" when it hears it: "Thaleon", "Thalion", "Taleon", "Tally on", ...
FORMS = ("taleon", "talion", "taleyon", "taylion", "talayon", "talleon")


def _plain(word):
    w = word.replace("th", "t").replace("ph", "f").replace("y", "i").replace("ee", "i").replace("ae", "e")
    w = re.sub(r"(.)\1+", r"\1", w)
    return w.replace("ion", "ion")


def heard_wake_word(text):
    """True when the text contains something that sounds like "Thaleon"."""
    t = unicodedata.normalize("NFKD", text.lower())
    words = re.findall(r"[a-z]+", "".join(c for c in t if not unicodedata.combining(c)))
    candidates = set(words)
    for a, b in zip(words, words[1:]):
        candidates.add(a + b)
    for a, b, c in zip(words, words[1:], words[2:]):
        candidates.add(a + b + c)
    forms = {_plain(f) for f in FORMS}
    for c in candidates:
        p = _plain(c)
        if len(p) < 5 or len(p) > 9 or not p.startswith("t") or not p.endswith("n"):
            continue
        if max(difflib.SequenceMatcher(None, p, f).ratio() for f in forms) >= 0.75:
            return True
    return False


class WakeWord:
    def __init__(self, model_path, threshold=0.5, verify=None):
        from openwakeword.model import Model
        if os.path.exists(model_path):
            self.model = Model(wakeword_models=[model_path], inference_framework="onnx")
        else:
            # a built-in name such as "hey_jarvis" (handy for testing before the Thaleon model exists)
            name = os.path.splitext(os.path.basename(model_path))[0]
            self.model = Model(wakeword_models=[name], inference_framework="onnx")
        self.threshold = threshold
        self.verify = verify            # callable(int16 samples) -> bool, or None
        self.recent = collections.deque(maxlen=int(2.0 * audio.RATE / audio.FRAME))
        self.cooldown = 0

    def reset(self):
        self.model.reset()
        self.recent.clear()
        self.cooldown = int(1.0 * audio.RATE / audio.FRAME)

    def feed(self, frame):
        """Returns True when "Thaleon" was said in this frame."""
        self.recent.append(frame)
        scores = self.model.predict(frame)
        if self.cooldown:
            self.cooldown -= 1
            return False
        score = max(scores.values()) if scores else 0.0
        if score < self.threshold:
            return False
        if self.verify is not None:
            clip = np.concatenate(list(self.recent))
            if not self.verify(clip):
                self.reset()
                return False
        self.reset()
        return True
