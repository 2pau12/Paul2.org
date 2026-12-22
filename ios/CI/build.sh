#!/bin/bash
# Builds the app and everything that tests it, for the simulator. Needs the project (CI/project.sh). build.sh [schemes, or nothing for all]
set -uo pipefail
cd "$(dirname "$0")/.."
D=${RUNNER_TEMP:-/tmp}/nefima
mkdir -p "$D"
code=0; : > "$D/build.log"
[ $# -gt 0 ] || set -- Nefima CallTest Pictures
for scheme; do
  xcodebuild -project Nefima.xcodeproj -scheme $scheme -configuration Debug -sdk iphonesimulator \
    -destination 'generic/platform=iOS Simulator' -derivedDataPath "$D/build" -clonedSourcePackagesDirPath "$D/packages" \
    ARCHS=$(uname -m) CODE_SIGN_IDENTITY=- CODE_SIGNING_REQUIRED=NO DEVELOPMENT_TEAM= build-for-testing >> "$D/build.log" 2>&1 || { code=$?; break; }
done
# only what matters: every error and warning in our own files once, or the end of the log when something else is wrong
grep -E '(error|warning): ' "$D/build.log" | sed "s@$PWD/@@g" | sort -u | head -150
[ $code = 0 ] || tail -25 "$D/build.log"
exit $code
