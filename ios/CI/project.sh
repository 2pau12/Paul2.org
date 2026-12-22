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
# some Macs start with an older Xcode
case $(xcodebuild -version | head -1) in *" 26."*|*" 27."*) ;; *) sudo xcode-select -s "$(ls -d /Applications/Xcode_26*.app | sort -V | tail -1)" ;; esac
xcodebuild -version | tr '\n' ' '; echo
bash CI/web.sh
"$T/xcodegen/bin/xcodegen"
