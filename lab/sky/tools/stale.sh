#!/bin/bash
# On one of GitHub's Macs: does somebody with an older page open get the new one with ONE reload? Version 1 is the page of December 25, 10:21, when
# all programs still lay at the same address and an iPhone went on using them; 2 to 9 are the page of now, put online like the server does it.
set -e
git fetch -q --depth 1 origin ea7c15b0d5a5d983ad6d3e4642fbab2add30bdb1
T=$(mktemp -d); mkdir $T/1 $T/new
git archive ea7c15b0d5a5d983ad6d3e4642fbab2add30bdb1 lab/sky | tar -x -C $T/1
git archive HEAD lab/sky | tar -x -C $T/new
python3 -B - $T <<'P'
import os, shutil, sys
sys.path.insert(0, "lab/sky/server")
import p2sky
last = ""
for v in range(2, 10):
    to = f"{sys.argv[1]}/{v}/lab/sky"
    shutil.copytree(f"{sys.argv[1]}/new/lab/sky", to, copy_function=os.link)
    with open(to + "/share.js", encoding="utf-8") as f:
        text = f.read()
    p2sky.put(to + "/share.js", f"{text}\nexport const VERSION = {v};\n".encode())
    with open(to + "/theme.js", encoding="utf-8") as f:
        theme = f.read()
    was = "    location.reload();\n"
    assert theme.count(was) == 1
    how = {4: "location.reload()", 5: "location.reload()", 6: "", 7: "", 8: "location.replace(location.href)", 9: "location.replace(location.href)"}.get(v)
    if how:
        theme = theme.replace(was, f"    const go = () => setTimeout(() => {how}, 100); if (document.readyState === 'complete') go(); else addEventListener('load', go);\n")
    elif how == "":
        theme = theme.replace(was, "    location.replace(location.href);\n")
    p2sky.put(to + "/theme.js", theme.encode())
    p2sky.own_address(to)
    if last:
        p2sky.keep_addresses(last, to)
    last = to
P
python3 lab/sky/tools/stale_server.py $(for v in 1 2 3 4 5 6 7 8 9; do echo $T/$v/lab/sky; done) & sleep 1
swiftc -o $T/stale lab/sky/tools/stale.swift && $T/stale
