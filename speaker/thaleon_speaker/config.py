"""Settings for the Thaleon speaker.

Everything a person may want to change lives in one JSON file (config.json in the config folder).
Secrets (the Paul2 sign-in and the Spotify sign-in) live in the data folder, readable only by the
speaker's own user.
"""
import copy
import json
import os

HOME = os.path.expanduser("~")
CONFIG_DIR = os.environ.get("THALEON_CONFIG", os.path.join(HOME, ".config", "thaleon-speaker"))
DATA_DIR = os.environ.get("THALEON_DATA", os.path.join(HOME, ".local", "share", "thaleon-speaker"))

DEFAULTS = {
    "api": "https://api.paul2.org",
    # Language Thaleon answers in and understands best: en, nl, fr, de, ro or it.
    "lang": "en",
    # Which of Thaleon's brains on Paul2's PC to use: medium (fastest), smart or deep. "" = server only.
    "tier": "medium",
    # Home town for "what's the weather" without a place, and for the morning summary.
    "city": "Brussels",
    "wake": {
        "model": "thaleon.onnx",        # in the data folder; "hey_jarvis" etc. also work for testing
        "threshold": 0.5,
        # After the wake word model fires, a short Whisper check makes sure "Thaleon" was really said.
        "verify": True,
    },
    "stt": {
        # "pi" = speech is turned into text on the Pi itself; "server" = sent to api.paul2.org.
        "where": "pi",
        "model": "base",                # tiny / base / small (small is slow on a Pi 4)
    },
    "voice": {
        "model": "en_US-joe-medium.onnx",  # in the data folder (see: thaleon-speaker voices)
        "speaker": None,                # for voices with many speakers
        "speed": 1.0,                   # 1.2 = slower, 0.9 = faster
    },
    "volume": 70,                       # speaker volume when Thaleon starts (0-100)
    "duck": 15,                         # music volume while Thaleon listens or talks (0-100)
    "follow_up": True,                  # when Thaleon asks a question, listen again without the wake word
    "morning": {
        "at": "",                       # e.g. "07:00": say the morning summary by itself at that time
        "days": [0, 1, 2, 3, 4],        # 0 = Monday ... 6 = Sunday
    },
    "spotify": {
        "client_id": "",                # from developer.spotify.com (Personal tier app)
        "device": "Thaleon",            # name shown in the Spotify app
        "soloist": "",                  # path to the Spotify Soloist program ("" = the one the speaker downloads)
    },
    "calls": {
        "on": True,
        "ring_here": True,              # ring on the speaker when someone calls you on Paul2
    },
    "audio": {
        "input": None,                  # microphone (name or number); None = default
        "output": None,                 # speaker (name or number); None = default
        "channel": None,                # microphone channel; None = pick by itself
    },
    "leds": True,                       # use the light ring (ReSpeaker XVF3800)
}


def _merge(base, extra):
    out = copy.deepcopy(base)
    for k, v in (extra or {}).items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = _merge(out[k], v)
        else:
            out[k] = v
    return out


def path(name):
    return os.path.join(CONFIG_DIR, name)


def data(name):
    return os.path.join(DATA_DIR, name)


def load():
    try:
        with open(path("config.json"), encoding="utf-8") as f:
            user = json.load(f)
    except FileNotFoundError:
        user = {}
    cfg = _merge(DEFAULTS, user)
    if cfg["lang"] not in ("en", "nl", "fr", "de", "ro", "it"):
        cfg["lang"] = "en"
    return cfg


def save(cfg):
    """Write only the values that differ from the defaults, so new defaults reach old installs."""
    def diff(c, d):
        out = {}
        for k, v in c.items():
            if isinstance(v, dict) and isinstance(d.get(k), dict):
                sub = diff(v, d[k])
                if sub:
                    out[k] = sub
            elif d.get(k, object()) != v:
                out[k] = v
        return out
    os.makedirs(CONFIG_DIR, exist_ok=True)
    tmp = path("config.json.tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(diff(cfg, DEFAULTS), f, indent=2)
    os.replace(tmp, path("config.json"))


def read_secret(name):
    try:
        with open(data(name), encoding="utf-8") as f:
            return json.load(f)
    except (FileNotFoundError, ValueError):
        return {}


def write_secret(name, value):
    os.makedirs(DATA_DIR, exist_ok=True)
    p = data(name)
    tmp = p + ".tmp"
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(value, f)
    os.replace(tmp, p)
