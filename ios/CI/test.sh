#!/bin/bash
# Runs the tests in Tests/ on a simulator. test.sh "iPhone 17 Pro"
set -uo pipefail
cd "$(dirname "$0")/.."
D=${RUNNER_TEMP:-/tmp}/nefima
xcodebuild -project Nefima.xcodeproj -scheme Nefima -destination "id=$(python3 CI/simulator.py "$1")" \
  -derivedDataPath "$D/build" -clonedSourcePackagesDirPath "$D/packages" -collect-test-diagnostics never test-without-building > "$D/test.log" 2>&1
code=$?
grep -E "^SEALED|Test Case|error: |Executed|TEST (SUCCEEDED|FAILED)" "$D/test.log" | sed "s@$PWD/@@g"
[ $code = 0 ] || tail -25 "$D/test.log"
exit $code
