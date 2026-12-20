"""Turning speech into text (Whisper) and text into Thaleon's voice (Piper)."""
import os
import re
import threading

import numpy as np

from . import audio

LANG_NAMES = {"en": "English", "nl": "Dutch", "fr": "French", "de": "German", "ro": "Romanian", "it": "Italian"}


class Ears:
    """Speech to text. On the Pi with faster-whisper, or on Paul2's server as a fallback."""

    def __init__(self, cfg, paul2, model_dir):
        self.cfg, self.paul2, self.model_dir = cfg, paul2, model_dir
        self.models = {}
        self.lock = threading.Lock()
        self.names = []         # friends' names, so Whisper spells them right

    def _model(self, name):
        with self.lock:
            if name not in self.models:
                from faster_whisper import WhisperModel
                self.models[name] = WhisperModel(name, device="cpu", compute_type="int8",
                                                 cpu_threads=4, download_root=self.model_dir)
            return self.models[name]

    def _name(self, size):
        lang = self.cfg["lang"]
        return size + ".en" if lang == "en" and size in ("tiny", "base", "small", "medium") else size

    def text(self, samples):
        """int16 16 kHz samples -> text."""
        if self.cfg["stt"]["where"] == "server":
            return self.paul2.stt(audio.to_wav(samples), self.cfg["lang"]).strip()
        lang = self.cfg["lang"]
        prompt = "Thaleon, Spotify, Paul2" + (", " + ", ".join(self.names[:30]) if self.names else "") + "."
        try:
            model = self._model(self._name(self.cfg["stt"]["model"]))
        except Exception:
            return self.paul2.stt(audio.to_wav(samples), lang).strip()
        segs, _ = model.transcribe(samples.astype(np.float32) / 32768.0, language=lang, beam_size=1,
                                   initial_prompt=prompt, vad_filter=False, condition_on_previous_text=False)
        return " ".join(s.text.strip() for s in segs).strip()

    def wake_check(self, samples):
        """Did the last 2 seconds contain "Thaleon"? Uses the tiny model: about half a second on a Pi 4."""
        from .wake import heard_wake_word
        try:
            model = self._model(self._name("tiny"))
            segs, _ = model.transcribe(samples.astype(np.float32) / 32768.0, language=self.cfg["lang"], beam_size=1,
                                       initial_prompt="Thaleon.", vad_filter=False, without_timestamps=True,
                                       condition_on_previous_text=False)
            heard = " ".join(s.text for s in segs)
        except Exception:
            return True     # if the check itself breaks, trust the wake word model
        return heard_wake_word(heard)


def speakable(text):
    """Makes Thaleon's written answer sound right out loud: no markdown, links, emoji or lists."""
    t = re.sub(r"```.*?```", " ", text, flags=re.S)
    t = re.sub(r"https?://\S+", "", t)
    t = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", t)
    t = re.sub(r"[*_#`>|]", "", t)
    t = re.sub(r"(?m)^\s*(?:[-•]|\d+[.)])\s+", "", t)
    t = re.sub(r"[\U0001F000-\U0001FAFF\u2600-\u27BF\uFE0F]", "", t)
    t = t.replace("°C", " degrees").replace("°", " degrees").replace("km/h", "kilometres per hour")
    t = t.replace("&", " and ").replace("%", " percent")
    t = re.sub(r"\s*\n+\s*", ". ", t)
    t = re.sub(r"\.\s*\.", ".", t)
    t = re.sub(r"\s{2,}", " ", t).strip()
    return t


def short(text, limit=420):
    """Long answers are cut at a sentence end: a speaker shouldn't read out an essay."""
    if len(text) <= limit:
        return text
    cut = text[:limit]
    end = max(cut.rfind(". "), cut.rfind("? "), cut.rfind("! "))
    return cut[:end + 1] if end > 80 else cut.rsplit(" ", 1)[0] + "."


class Voice:
    """Thaleon's voice: Piper, running on the Pi."""

    def __init__(self, cfg, model_path):
        try:
            from piper_tts import PiperVoice, SynthesisConfig
        except ImportError:
            from piper import PiperVoice, SynthesisConfig
        self.SynthesisConfig = SynthesisConfig
        self.voice = PiperVoice.load(model_path)
        self.cfg = cfg
        self.rate = self.voice.config.sample_rate

    def render(self, text):
        v = self.cfg["voice"]
        sc = self.SynthesisConfig(speaker_id=v.get("speaker"), length_scale=float(v.get("speed") or 1.0))
        chunks = [c.audio_float_array for c in self.voice.synthesize(text, syn_config=sc)]
        if not chunks:
            return np.zeros(1, np.float32)
        return np.concatenate(chunks).astype(np.float32)
