#!/bin/bash
# Puts today's page in the app and makes the Xcode project from project.yml.
set -euo pipefail
cd "$(dirname "$0")/.."
T=${RUNNER_TEMP:-/tmp}
# not from Homebrew: that has it ready-made for Apple chips only
if [ ! -x "$T/xcodegen/bin/xcodegen" ]; then
  curl -fsSL --retry 3 -o "$T/xcodegen.zip" https://github.com/yonaskolb/XcodeGen/releases/download/2.49.1/xcodegen.zip
  echo "85a9fc411a8d0c1679093b9cd56f6cc4d6b360758eb8a0819cc730e10730f63b  $T/xcodegen.zip" | shasum -a 256 -c -
  unzip -q "$T/xcodegen.zip" -d "$T"
fi
# The newest Xcode on this Mac that isn't a test version: only with 27.1 or later Nefima fills the whole screen of an iPhone Duo
newest=$(ls -d /Applications/Xcode_[0-9]*.app 2> /dev/null | grep -viE 'beta|candidate' | sort -V | tail -1 || true)
[ -z "$newest" ] || sudo xcode-select -s "$newest"
xcodebuild -version | tr '\n' ' '; echo
bash CI/web.sh
"$T/xcodegen/bin/xcodegen"
