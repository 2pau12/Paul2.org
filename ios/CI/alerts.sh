#!/bin/bash
# Pictures of the keyboard and of notifications while Nefima is closed, next to the ones of pictures.py (run that first).
# alerts.sh "iPhone 17 Pro"
set -uo pipefail
cd "$(dirname "$0")/.."
D=${RUNNER_TEMP:-/tmp}/nefima; P=$D/pictures
echo "<!DOCTYPE html><meta name=viewport content=\"width=device-width,viewport-fit=cover\"><script>webkit.messageHandlers.nefima.postMessage({t:'hello'})</script>" > "$P/empty.html"
cp Tests/messages.json "$P/"
python3 CI/pushes.py "$P" || exit 1
TEST_RUNNER_PICTURES="$P" xcodebuild -project Nefima.xcodeproj -scheme Pictures -destination "id=$(python3 CI/simulator.py "$1")" -derivedDataPath "$D/build" \
  -clonedSourcePackagesDirPath "$D/packages" -collect-test-diagnostics never test-without-building > "$D/alerts.log" 2>&1
code=$?
grep -E "error: |Test Case.*(passed|failed)|TEST (SUCCEEDED|FAILED)" "$D/alerts.log" | sed "s@$PWD/@@g"
[ $code = 0 ] || tail -25 "$D/alerts.log"
exit $code
