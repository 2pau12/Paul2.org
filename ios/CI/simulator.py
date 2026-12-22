"""A simulator on this Mac, driven from outside: start Nefima in it, tell it what to do (ios/App/Demo.swift), take pictures.
simulator.py "iPhone 17 Pro" only prints its id. That one, or else the newest of its kind."""
import json, os, pathlib, re, subprocess, sys, time

APP = "com.nefima.app"
WORK = pathlib.Path(os.environ.get("RUNNER_TEMP", "/tmp")) / "nefima"
BEGAN = time.time()


def say(*what):
    print(f"{time.time() - BEGAN:6.0f} s ", *what, flush=True)


def find(name):
    systems = json.loads(subprocess.check_output(["xcrun", "simctl", "list", "devices", "available", "-j"]))["devices"]
    # "…SimRuntime.iOS-27-3", and some devices have a system of their own, like "…SimRuntime.iOS-iPhone19-…": those come last
    newest = sorted((s for s in systems if ".iOS-" in s), key=lambda s: (s.split(".iOS-")[1][0].isdigit(), [int(n) for n in re.findall(r"\d+", s.split(".iOS-")[1])]), reverse=True)
    devices = [d for s in newest for d in systems[s]]
    return ([d for d in devices if d["name"] == name] or [d for d in devices if d["name"].startswith(name.split()[0])])[0]["udid"]


class Simulator:
    def __init__(self, name):
        self.name, self.id = name.replace(" ", ""), find(name)
        # an iPhone Duo has two screens: 1 is the one outside, which is on after starting (nothing in simctl unfolds it)
        self.screen = ["--display=1"] if "Duo" in name else []
        self.folder = WORK / "pictures"
        self.folder.mkdir(parents=True, exist_ok=True)
        self.todo, self.notes = WORK / "todo", WORK / "state.json"
        self.ctl("bootstatus", self.id, "-b")
        # the clock of Apple's own pictures, and nothing that never stops moving
        self.ctl("status_bar", self.id, "override", "--time", "9:41", "--batteryState", "charged", "--batteryLevel", "100", "--cellularBars", "4", "--wifiBars", "3")
        self.ctl("spawn", self.id, "defaults", "write", "com.apple.Accessibility", "ReduceMotionEnabled", "-int", "1")
        say(name, "is on")

    def ctl(self, *what, **env):
        r = subprocess.run(["xcrun", "simctl", *what], capture_output=True, text=True, timeout=600, env={**os.environ, **env})
        if r.returncode:
            raise SystemExit("simctl " + " ".join(what) + ": " + (r.stderr or r.stdout).strip())
        return r.stdout

    def install(self):
        self.ctl("install", self.id, str(WORK / "build/Build/Products/Debug-iphonesimulator/Nefima.app"))
        for what in ("microphone", "camera"):
            self.ctl("privacy", self.id, "grant", what, APP)

    def start(self, **env):
        # first really stop it: otherwise its last notes are still there and look like the new ones
        subprocess.run(["xcrun", "simctl", "terminate", self.id, APP], capture_output=True, timeout=600)
        for f in (self.todo, self.notes):
            f.unlink(missing_ok=True)
        env = {"NEFIMA_LANG": "en", "NEFIMA_DO": self.todo, "NEFIMA_STATE": self.notes, **env}
        self.ctl("launch", "--terminate-running-process", self.id, APP, **{"SIMCTL_CHILD_" + k: str(v) for k, v in env.items()})

    @property
    def state(self):
        try:
            return json.loads(self.notes.read_text())
        except (OSError, ValueError):
            return {}

    def do(self, what):
        new = self.todo.with_suffix(".new")
        new.write_text(what)
        new.rename(self.todo)
        until(lambda: not self.todo.exists(), "the app does: " + what)

    def picture(self, name, tries=6):
        """As soon as the screen stands still (a clock or a video never does: then after a few tries)."""
        file, before = self.folder / f"{self.name}-{name}.png", b""
        for _ in range(tries):
            self.ctl("io", self.id, "screenshot", *self.screen, str(file))
            now = file.read_bytes()
            if now == before:
                break
            before = now
            time.sleep(0.5)
        say("picture", name)

    def lost(self):
        """Something didn't happen: what is on the screen, and what did the app say?"""
        print("--- the app", self.state, flush=True)
        try:
            self.picture("lost", 2)
            said = self.ctl("spawn", self.id, "log", "show", "--last", "4m", "--style", "compact", "--predicate",
                            'process == "Nefima" AND (eventMessage CONTAINS "Nefima" OR messageType == error OR messageType == fault)')
            print("\n".join(line[:300] for line in said.splitlines()[-50:]))
        except (SystemExit, subprocess.TimeoutExpired) as e:       # the first problem counts, not this one
            print("---", e)


def until(true, what, patience=120, must=True):
    end = time.time() + patience
    while not true():
        if time.time() > end:
            if must:
                raise SystemExit("didn't happen: " + what)
            return False
        time.sleep(0.15)
    return True


if __name__ == "__main__":
    print(find(sys.argv[1]))
