#!/bin/bash
# A real call between the app (on a simulator) and the website (in Chrome), over a Nefima server on this Mac.
# Pictures end up with the others, see pictures.sh. calltest.sh ["iPhone 17"]
set -uo pipefail
cd "$(dirname "$0")/.."
D=${RUNNER_TEMP:-/tmp}/nefima; C=$D/call; P=$D/pictures; rm -rf "$C"; mkdir -p "$C" "$P"
export GOBIN=$C/bin
go install github.com/pocketbase/pocketbase/examples/base@v0.40.6 || exit 1
npm install --prefix "$C" --no-audit --no-fund playwright-core@1.63.0 > /dev/null || exit 1
# the page in the app only talks to https: a certificate for this Mac alone, which the simulator is told to trust
cat > "$C/tls.cnf" <<CNF
[req]
distinguished_name=n
[n]
[ca]
basicConstraints=critical,CA:TRUE
keyUsage=critical,keyCertSign,cRLSign
subjectKeyIdentifier=hash
[site]
subjectAltName=DNS:localhost
extendedKeyUsage=serverAuth
CNF
openssl req -x509 -newkey rsa:2048 -nodes -keyout "$C/ca.key" -out "$C/ca.pem" -days 30 -subj "/CN=Nefima call test" -config "$C/tls.cnf" -extensions ca 2> /dev/null &&
openssl req -newkey rsa:2048 -nodes -keyout "$C/tls.key" -out "$C/tls.csr" -subj "/CN=localhost" -config "$C/tls.cnf" 2> /dev/null &&
openssl x509 -req -in "$C/tls.csr" -CA "$C/ca.pem" -CAkey "$C/ca.key" -CAcreateserial -days 30 -extfile "$C/tls.cnf" -extensions site -out "$C/tls.pem" 2> /dev/null || exit 1
python3 CI/callserver.py "$C" "$C/bin/base" > "$C/server.log" 2>&1 & server=$!
for i in {1..60}; do grep -q "server ready" "$C/server.log" && break; sleep 1; done
NODE_PATH=$C/node_modules node CI/browser.cjs "$C" > "$C/browser.log" 2>&1 & browser=$!
for i in {1..60}; do grep -q "browser ready" "$C/browser.log" && break; sleep 1; done
id=$(xcrun simctl list devices available -j | python3 -c "import json,sys;print(next(d['udid'] for v in json.load(sys.stdin)['devices'].values() for d in v if d['name']==sys.argv[1]))" "${1:-iPhone 17}")
xcrun simctl bootstatus "$id" -b > /dev/null
xcrun simctl keychain "$id" add-root-cert "$C/ca.pem"
xcrun simctl uninstall "$id" com.nefima.app
xcrun simctl install "$id" "$D/build/Build/Products/Debug-iphonesimulator/Nefima.app"
for what in microphone camera; do xcrun simctl privacy "$id" grant $what com.nefima.app; done
TEST_RUNNER_CALLTEST="$C" TEST_RUNNER_PICTURES="$P" xcodebuild -project Nefima.xcodeproj -scheme CallTest -destination "id=$id" -derivedDataPath "$D/build" \
  -clonedSourcePackagesDirPath "$D/packages" CODE_SIGN_IDENTITY=- CODE_SIGNING_REQUIRED=NO DEVELOPMENT_TEAM= test > "$D/call.log" 2>&1
code=$?
grep -E "CALL |error: |Test Case.*(passed|failed)|TEST (SUCCEEDED|FAILED)" "$D/call.log" | sed "s@$PWD/@@g"
[ $code = 0 ] || tail -25 "$D/call.log"
echo "--- the browser"; tail -60 "$C/browser.log"
[ $code = 0 ] || { echo "--- the server"; tail -20 "$C/server.log"; tail -40 "$C/server/pb.log"; xcrun simctl spawn "$id" log show --last 6m --style compact --predicate 'process == "Nefima" AND eventMessage CONTAINS "Nefima"' 2> /dev/null | tail -40; }
kill $browser $server
exit $code
