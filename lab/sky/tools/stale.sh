#!/bin/bash
# On one of GitHub's Macs: two versions of the page, and Apple's engine
set -e
git fetch -q --depth 1 origin ea7c15b0d5a5d983ad6d3e4642fbab2add30bdb1
T=$(mktemp -d); mkdir $T/1 $T/2
git archive ea7c15b0d5a5d983ad6d3e4642fbab2add30bdb1 lab/sky | tar -x -C $T/1
git archive HEAD lab/sky | tar -x -C $T/2
python3 lab/sky/tools/stale_server.py $T/1/lab/sky $T/2/lab/sky & sleep 1
swiftc -o $T/stale lab/sky/tools/stale.swift && $T/stale
