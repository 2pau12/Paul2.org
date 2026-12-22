#!/bin/bash
# Puts Nefima's page (messenger-src) into the app, in ios/Web. Run it before xcodegen.
set -euo pipefail
cd "$(dirname "$0")/../.."
mkdir -p ios/Web
python3 messenger-src/build.py "$PWD/ios/Web/index.html"
# the app only uses a newer page from nefima.com when it was made after this moment
git log -1 --format=%ct > ios/Web/made.txt
