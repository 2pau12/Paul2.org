#!/bin/bash
# Pictures of the keyboard and of real notifications while Nefima is closed, next to the ones of pictures.py (run that first).
# alerts.sh "iPhone 17 Pro"
set -uo pipefail
cd "$(dirname "$0")/.."
D=${RUNNER_TEMP:-/tmp}/nefima; P=$D/pictures
echo "<!DOCTYPE html><meta name=viewport content=\"width=device-width,viewport-fit=cover\"><script>webkit.messageHandlers.nefima.postMessage({t:'hello'})</script>" > "$P/empty.html"
cp Tests/messages.json "$P/"
python3 CI/pushes.py "$P" || exit 1
id=$(python3 CI/simulator.py "$1")
# a test can't send a notification to its own simulator, so it leaves a note here
( while sleep 0.2; do for f in "$P"/*.want; do [ -e "$f" ] || continue; read -r id name < "$f"; rm "$f"; xcrun simctl push "$id" com.nefima.app "$P/push-$name.json"; done; done ) > "$D/push.log" 2>&1 &
helper=$!
TEST_RUNNER_PICTURES="$P" xcodebuild -project Nefima.xcodeproj -scheme Pictures -destination "id=$id" -derivedDataPath "$D/build" -clonedSourcePackagesDirPath "$D/packages" \
  -collect-test-diagnostics never test-without-building > "$D/alerts.log" 2>&1
code=$?
kill $helper
grep -E "error: |Test Case.*(passed|failed)|TEST (SUCCEEDED|FAILED)" "$D/alerts.log" | sed "s@$PWD/@@g"
[ $code = 0 ] || tail -25 "$D/alerts.log"
grep -v '^Notification sent' "$D/push.log"
exit $code
