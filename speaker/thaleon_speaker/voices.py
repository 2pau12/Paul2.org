"""Voices Thaleon can speak with.

Only voices whose whole training chain allows commercial use are listed (Piper's own list:
github.com/OHF-Voice/piper1-gpl/blob/main/docs/COMMERCIAL_USE.md). Each voice comes with its
MODEL_CARD, which is kept next to it: it names the recordings it was made from and the credit they ask for.
"""
import os
import urllib.request

from . import config

BASE = "https://huggingface.co/rhasspy/piper-voices/resolve/main/"

# name: (licence of the recordings, what it sounds like)
VOICES = {
    "en_US-joe-medium": ("CC0", "American man"),
    "en_US-mike-medium": ("CC0", "American man"),
    "en_US-sam-medium": ("Apache 2.0", "American, neutral"),
    "en_US-norman-medium": ("public domain", "American man, older"),
    "en_US-john-medium": ("public domain", "American man"),
    "en_US-kristin-medium": ("public domain", "American woman"),
    "en_US-ljspeech-high": ("public domain", "American woman, clear"),
    "en_US-kathleen-medium": ("CC0 + CC BY 4.0 (Hi-Fi TTS)", "American woman"),
    "en_US-libritts-high": ("CC BY 4.0 (LibriTTS)", "904 different voices: pick one with set voice.speaker N"),
    "en_GB-cori-high": ("public domain", "British woman"),
    "en_GB-alba-medium": ("CC BY 4.0", "Scottish woman"),
    "en_GB-northern_english_male-medium": ("CC BY-SA 4.0", "Northern English man"),
    "en_GB-vctk-medium": ("CC BY 4.0", "109 British voices: pick one with set voice.speaker N"),
    "nl_BE-rdh-medium": ("CC0", "Flemish man"),
    "nl_BE-nathalie-medium": ("CC0", "Flemish woman"),
    "nl_NL-pim-medium": ("CC0", "Dutch man"),
    "de_DE-thorsten-medium": ("CC0", "German man"),
    "ro_RO-mihai-medium": ("CC0", "Romanian man"),
    "it_IT-paola-medium": ("CC0", "Italian woman"),
    "fr_FR-siwis-medium": ("CC BY 4.0", "French woman"),
}


def url_dir(name):
    lang, speaker, quality = name.split("-", 2)
    return BASE + "%s/%s/%s/%s/" % (lang.split("_")[0], lang, speaker, quality)


def install(name, folder=None):
    """Downloads a voice (model, settings and MODEL_CARD) into the data folder. Returns the model path."""
    if name not in VOICES:
        raise ValueError("Unknown voice. Choose one of: " + ", ".join(VOICES))
    folder = folder or config.DATA_DIR
    os.makedirs(folder, exist_ok=True)
    base = url_dir(name)
    for remote, local in ((name + ".onnx", name + ".onnx"), (name + ".onnx.json", name + ".onnx.json"),
                          ("MODEL_CARD", name + ".MODEL_CARD")):
        dest = os.path.join(folder, local)
        if os.path.exists(dest) and os.path.getsize(dest) > 0:
            continue
        tmp = dest + ".part"
        urllib.request.urlretrieve(base + remote, tmp)
        os.replace(tmp, dest)
    return os.path.join(folder, name + ".onnx")
