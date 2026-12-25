#!/bin/bash
# On one of GitHub's Macs: does somebody with an older page open get the new one with ONE reload? Version 1 is the page of December 25, 10:21, when
# all programs still lay at the same address and an iPhone went on using them; 2 and 3 are the page of now, put online like the server does it.
set -e
git fetch -q --depth 1 origin ea7c15b0d5a5d983ad6d3e4642fbab2add30bdb1
T=$(mktemp -d); mkdir $T/1 $T/2
git archive ea7c15b0d5a5d983ad6d3e4642fbab2add30bdb1 lab/sky | tar -x -C $T/1
git archive HEAD lab/sky | tar -x -C $T/2
cp -R $T/2 $T/3
for v in 2 3; do echo "export const VERSION = $v;" >> $T/$v/lab/sky/share.js; done
python3 -B - lab/sky/server $T/2/lab/sky $T/3/lab/sky <<'P'
import sys
sys.path.insert(0, sys.argv[1])
import p2sky
print(p2sky.own_address(sys.argv[2]), p2sky.own_address(sys.argv[3]))
p2sky.keep_addresses(sys.argv[2], sys.argv[3])
P
python3 lab/sky/tools/stale_server.py $T/1/lab/sky $T/2/lab/sky $T/3/lab/sky & sleep 1
[ -n "$SERVER_ONLY" ] && wait
swiftc -o $T/stale lab/sky/tools/stale.swift && $T/stale
