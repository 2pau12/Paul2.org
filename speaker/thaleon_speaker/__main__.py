"""thaleon-speaker: the Thaleon speaker for a Raspberry Pi.

  thaleon-speaker               start listening for "Thaleon" (the service runs this)
  thaleon-speaker signin        sign in with your Paul2 account (email code)
  thaleon-speaker spotify       connect your Spotify account
  thaleon-speaker test          check the microphone and the speaker
  thaleon-speaker say TEXT      say something in Thaleon's voice
  thaleon-speaker ask TEXT      ask something by typing (answer is spoken and printed)
  thaleon-speaker morning       say the morning summary now
  thaleon-speaker set KEY VALUE change a setting, e.g. set city Antwerp, set morning.at 07:00
  thaleon-speaker status        show what is set up
  thaleon-speaker voices        list the voices Thaleon can use
  thaleon-speaker voice NAME    switch to another voice
"""
import getpass
import subprocess
import json
import logging
import os
import sys

from . import config


def _speaker(cfg):
    from . import audio, speech
    from .assistant import Speaker, _data_path
    from .paul2 import Paul2

    class NoMic:
        taps = []
    p = Paul2(cfg["api"])
    from .leds import NoRing
    return Speaker(cfg, mic=NoMic(), paul2=p, ears=speech.Ears(cfg, p, config.data("whisper")),
                   wake=object(), ring=NoRing())


def signin(cfg):
    from .paul2 import NeedsCode, NeedsPassword, Paul2, Paul2Error
    p = Paul2(cfg["api"])
    email = input("Your Paul2 email: ").strip()
    try:
        otp = p.request_code(email, cfg["lang"])
    except Paul2Error as e:
        print("Couldn't send a code:", e)
        return 1
    code = input("Paul2 emailed you a 6-digit code. Type it here: ").strip()
    try:
        user = p.sign_in_with_code(otp, code)
    except NeedsPassword as e:
        pw = getpass.getpass("Your account uses two-step sign-in. Your Paul2 password: ")
        try:
            user = p.sign_in_with_password(email, pw, e.mfa_id)
        except Paul2Error as e2:
            print("Sign-in failed:", e2)
            return 1
    except NeedsCode:
        print("Sign-in failed: Paul2 asked for another code. Try again.")
        return 1
    except Paul2Error as e:
        print("Sign-in failed:", e)
        return 1
    print("Signed in as @%s. Thaleon can now use your Plan, friends and calls." % user.get("username", "?"))
    return 0


def spotify(cfg):
    from . import soloist
    from .spotify import Spotify, SpotifyError, REDIRECT
    print("Step 1 of 2: the player\n")
    if not soloist.has_key() or "--again" in sys.argv:
        print("1. Open https://developer.spotify.com/dashboard and sign in with your Spotify Premium account.")
        print("2. Open the Spotify Soloist API key page (https://developer.spotify.com/documentation/soloist)")
        print("   and create a key.")
        key = input("Soloist API key: ").strip()
        if not key:
            return 1
        soloist.save_key(key)
    print("Downloading Spotify Soloist from Spotify...")
    soloist.install()
    subprocess.call(["systemctl", "--user", "restart", "thaleon-soloist"])
    print("Now open Spotify on your phone (same Wi-Fi), tap the speaker icon and pick '%s'." % cfg["spotify"]["device"])
    input("Press Enter when you've picked it once... ")
    print("\nStep 2 of 2: finding songs and your playlists\n")
    if not cfg["spotify"]["client_id"]:
        print("1. Open https://developer.spotify.com/dashboard and sign in with your Spotify (Premium) account.")
        print("2. Create app. Name: Thaleon speaker. Redirect URI: " + REDIRECT)
        print("   Tick 'Web API', accept the terms and save.")
        print("3. Open the app's Settings and copy the Client ID.")
        cid = input("Client ID: ").strip()
        if not cid:
            return 1
        cfg["spotify"]["client_id"] = cid
        config.save(cfg)
    s = Spotify(cfg)
    print("\nOpen this link on your computer or phone and allow Thaleon speaker:\n")
    print(s.login_url())
    print("\nAfter you allow it, the browser shows an error page (\"can't connect\" / \"site can't be reached\").")
    print("That's expected. Copy the whole address from the browser's address bar and paste it here.")
    try:
        s.finish_login(input("Address: "))
    except SpotifyError as e:
        print(e)
        return 1
    names = [p["name"] for p in s.my_playlists()[:5]]
    print("Spotify connected." + (" Your playlists include: " + ", ".join(names) if names else ""))
    return 0


def test(cfg):
    import time
    import numpy as np
    from . import audio
    sp = audio.Speaker(cfg["audio"]["output"])
    print("Playing a sound...")
    sp.play(audio.sound("listen"), audio.SR)
    mic = audio.Mic(cfg["audio"]["input"], cfg["audio"]["channel"])
    mic.start()
    print("Say something for 4 seconds...")
    frames, t0 = [], time.time()
    while time.time() - t0 < 4:
        frames.append(mic.read())
    clip = np.concatenate(frames)
    level = int(np.abs(clip).mean())
    print("Microphone level:", level, "(quiet room ~50, talking 500+)" if level else "(nothing heard: check the microphone)")
    print("Playing it back...")
    sp.play(clip, audio.RATE)
    return 0


def set_value(cfg, key, value):
    node = cfg
    parts = key.split(".")
    for k in parts[:-1]:
        node = node.setdefault(k, {})
    try:
        value = json.loads(value)
    except ValueError:
        pass
    node[parts[-1]] = value
    config.save(cfg)
    print("Saved. Restart the speaker to use it: systemctl --user restart thaleon-speaker")
    return 0


def status(cfg):
    from .paul2 import Paul2
    from .spotify import Spotify
    p = Paul2(cfg["api"])
    print("Paul2:   ", "signed in as @" + p.user.get("username", "?") if p.signed_in() else "not signed in (run: thaleon-speaker signin)")
    print("Spotify: ", "connected" if Spotify(cfg).ready() else "not connected (run: thaleon-speaker spotify)")
    for k in ("wake", "voice"):
        m = cfg[k]["model"]
        path = m if os.path.isabs(m) else config.data(m)
        print("%-8s " % (k.capitalize() + ":"), m, "" if os.path.exists(path) or k == "wake" else "(MISSING)")
    print("City:    ", cfg["city"], "| Language:", cfg["lang"], "| Thaleon brain:", cfg["tier"] or "server")
    print("Morning: ", ("every day at " + cfg["morning"]["at"]) if cfg["morning"]["at"] else "only when you ask")
    return 0


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s", datefmt="%H:%M:%S")
    cfg = config.load()
    cmd = argv[0] if argv else "run"
    if cmd in ("-h", "--help", "help"):
        print(__doc__)
        return 0
    if cmd == "signin":
        return signin(cfg)
    if cmd == "signout":
        from .paul2 import Paul2
        Paul2(cfg["api"]).sign_out()
        print("Signed out.")
        return 0
    if cmd == "spotify":
        return spotify(cfg)
    if cmd == "voices":
        from .voices import VOICES
        for name, (lic, what) in VOICES.items():
            mark = "*" if cfg["voice"]["model"].startswith(name) else " "
            print("%s %-38s %-26s %s" % (mark, name, what, lic))
        print("\nChange with: thaleon-speaker voice NAME")
        return 0
    if cmd == "voice" and len(argv) == 2:
        from .voices import install
        install(argv[1])
        cfg["voice"]["model"] = argv[1] + ".onnx"
        cfg["voice"]["speaker"] = None
        config.save(cfg)
        _speaker(cfg).say("Hi! I'm Thaleon. This is my new voice.")
        print("Saved. Restart the speaker to use it: systemctl --user restart thaleon-speaker")
        return 0
    if cmd == "soloist":
        from . import soloist
        soloist.run(cfg)
    if cmd == "update-soloist":
        from . import soloist
        soloist.install(force="--force" in argv)
        return 0
    if cmd == "test":
        return test(cfg)
    if cmd == "set" and len(argv) == 3:
        return set_value(cfg, argv[1], argv[2])
    if cmd == "status":
        return status(cfg)
    if cmd == "say" and len(argv) > 1:
        _speaker(cfg).say(" ".join(argv[1:]))
        return 0
    if cmd == "ask" and len(argv) > 1:
        s = _speaker(cfg)
        reply, _ = s.handle(" ".join(argv[1:]))
        print(reply)
        s.say(reply)
        return 0
    if cmd == "morning":
        s = _speaker(cfg)
        text = s.morning()
        print(text)
        s.say(text)
        return 0
    if cmd == "run":
        from .assistant import Speaker
        Speaker(cfg).run()
        return 0
    print(__doc__)
    return 1


if __name__ == "__main__":
    sys.exit(main())
