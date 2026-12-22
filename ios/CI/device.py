"""Prints the id of a simulator on this Mac. device.py "iPad Pro 11-inch (M5)": that one, or else the newest of its kind."""
import json, subprocess, sys

name = sys.argv[1]
systems = json.loads(subprocess.check_output(["xcrun", "simctl", "list", "devices", "available", "-j"]))["devices"]
newest = sorted((s for s in systems if ".iOS-" in s), key=lambda s: [int(n) for n in s.split(".iOS-")[1].split("-")], reverse=True)
devices = [d for s in newest for d in systems[s]]
found = [d for d in devices if d["name"] == name] or [d for d in devices if d["name"].startswith(name.split()[0])]
if found and found[0]["name"] != name:
    print("no " + name + " here, using " + found[0]["name"], file=sys.stderr)
print(found[0]["udid"])
