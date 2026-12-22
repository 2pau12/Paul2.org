#!/bin/bash
# Pictures of the app on simulators, in $RUNNER_TEMP/nefima/pictures. pictures.sh "iPhone 17 Pro" "iPad Pro 13-inch (M5)" …
set -uo pipefail
cd "$(dirname "$0")/.."
D=${RUNNER_TEMP:-/tmp}/nefima; P=$D/pictures; mkdir -p "$P"
python3 CI/testpage.py "$P/page.html"
sed 's@/?as=paul2@/?as=nobody@' "$P/page.html" > "$P/login.html"
echo "<!DOCTYPE html><meta name=viewport content=\"width=device-width,viewport-fit=cover\"><script>webkit.messageHandlers.nefima.postMessage({t:'hello'})</script>" > "$P/empty.html"
cp Tests/messages.json Pictures/*.jpg "$P/"
python3 CI/pushes.py "$P"
to=()
for name in "$@"; do
  id=$(xcrun simctl list devices available -j | python3 -c "import json,sys;print(next(d['udid'] for v in json.load(sys.stdin)['devices'].values() for d in v if d['name']==sys.argv[1]))" "$name")
  xcrun simctl bootstatus "$id" -b > /dev/null
  xcrun simctl status_bar "$id" override --time 9:41 --batteryState charged --batteryLevel 100 --cellularBars 4 --wifiBars 3
  to+=(-destination "id=$id")
done
# a test can't send a notification to its own simulator, so it leaves a note here
( while sleep 0.2; do for f in "$P"/*.want; do [ -e "$f" ] || continue; read -r id name < "$f"; rm "$f"; xcrun simctl push "$id" com.nefima.app "$P/push-$name.json"; done; done ) > "$D/push.log" 2>&1 &
helper=$!
TEST_RUNNER_PICTURES="$P" xcodebuild -project Nefima.xcodeproj -scheme Pictures "${to[@]}" -derivedDataPath "$D/build" -clonedSourcePackagesDirPath "$D/packages" \
  test-without-building > "$D/pictures.log" 2>&1
code=$?
kill $helper
grep -E "error: |Test Case.*(passed|failed)|TEST (SUCCEEDED|FAILED)" "$D/pictures.log" | sed "s@$PWD/@@g"
[ $code = 0 ] || tail -25 "$D/pictures.log"
grep -v '^Notification sent' "$D/push.log"
ls -la "$P"/*.png
