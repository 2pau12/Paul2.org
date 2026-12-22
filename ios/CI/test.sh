#!/bin/bash
# Runs the tests in Tests/ on an iPhone simulator.
set -uo pipefail
cd "$(dirname "$0")/.."
D=${RUNNER_TEMP:-/tmp}/nefima
xcodebuild -project Nefima.xcodeproj -scheme Nefima -destination "platform=iOS Simulator,name=${1:-iPhone 17}" \
  -derivedDataPath "$D/build" -clonedSourcePackagesDirPath "$D/packages" CODE_SIGN_IDENTITY=- CODE_SIGNING_REQUIRED=NO DEVELOPMENT_TEAM= test > "$D/test.log" 2>&1
code=$?
grep -E "^SEALED|Test Case|error: |Executed|TEST (SUCCEEDED|FAILED)" "$D/test.log" | sed "s@$PWD/@@g"
[ $code = 0 ] || tail -25 "$D/test.log"
exit $code
