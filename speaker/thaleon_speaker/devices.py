"""Makes the ReSpeaker board the Pi's default microphone and speaker (run before the speaker starts).

Music (Spotify), Thaleon's voice and calls then all go out through the board, which is what lets
its echo cancelling hear you over the music.
"""
import json
import re
import shutil
import subprocess
import sys
import time

MATCH = re.compile(r"xvf|respeaker|seeed", re.I)


def board_nodes():
    if not shutil.which("pw-dump"):
        return {}
    try:
        nodes = json.loads(subprocess.run(["pw-dump"], capture_output=True, text=True, timeout=10).stdout or "[]")
    except (ValueError, subprocess.TimeoutExpired):
        return {}
    found = {}
    for n in nodes:
        props = ((n.get("info") or {}).get("props") or {})
        cls = props.get("media.class", "")
        name = " ".join(str(props.get(k, "")) for k in ("node.description", "node.name", "node.nick"))
        if cls in ("Audio/Sink", "Audio/Source") and MATCH.search(name):
            found.setdefault(cls, n["id"])
    return found


def main():
    for _ in range(15):          # USB audio can take a few seconds to appear after boot
        found = board_nodes()
        if len(found) == 2:
            break
        time.sleep(2)
    for cls, node in found.items():
        subprocess.run(["wpctl", "set-default", str(node)], check=False)
        print("default", cls, "->", node)
    if not found:
        print("ReSpeaker board not found: using the Pi's default sound devices")
    return 0


if __name__ == "__main__":
    sys.exit(main())
