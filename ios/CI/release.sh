#!/bin/bash
# Makes the version for TestFlight and the App Store and sends it to Apple. Without Apple's key it only builds.
# TEAM: the Team ID · KEY_ID, ISSUER, KEY: an App Store Connect API key (KEY = the text of the .p8 file) · BUILD: a number that goes up
set -uo pipefail
cd "$(dirname "$0")/.."
D=${RUNNER_TEMP:-/tmp}/nefima; R=$D/release; rm -rf "$R"; mkdir -p "$R"
xcodebuild -project Nefima.xcodeproj -scheme Nefima -configuration Release -destination 'generic/platform=iOS' -archivePath "$R/Nefima.xcarchive" \
  -derivedDataPath "$D/release-build" -clonedSourcePackagesDirPath "$D/packages" CODE_SIGNING_ALLOWED=NO CURRENT_PROJECT_VERSION="${BUILD:-1}" archive > "$R/archive.log" 2>&1
code=$?
grep -E '(error|warning): ' "$R/archive.log" | sed "s@$PWD/@@g" | sort -u | head -60
[ $code = 0 ] || { tail -25 "$R/archive.log"; exit $code; }
set -e
# There is no certificate on this Mac: note down what the app may do, Apple's own certificate comes in the last step
A=$R/Nefima.xcarchive/Products/Applications/Nefima.app
for f in "$A"/Frameworks/*; do codesign -f -s - "$f"; done
codesign -f -s - --entitlements Notify/Notify.entitlements "$A/PlugIns/NefimaNotify.appex"
codesign -f -s - --entitlements App/Nefima.entitlements "$A"
echo "Built: $(du -sh "$A" | cut -f1), $(plutil -extract CFBundleShortVersionString raw "$A/Info.plist") ($(plutil -extract CFBundleVersion raw "$A/Info.plist")), $(lipo -archs "$A/Nefima"), iOS $(plutil -extract MinimumOSVersion raw "$A/Info.plist") and up, SDK $(plutil -extract DTSDKName raw "$A/Info.plist")"
codesign -d --entitlements - --xml "$A" 2> /dev/null | plutil -p - 2> /dev/null || true
find "$A" -name '*.xcprivacy' | sed "s@$A/@@"
[ -n "${KEY:-}" ] || { echo "No key from Apple yet: built, not sent."; exit 0; }
printf '%s\n' "$KEY" > "$R/key.p8"
trap 'rm -f "$R/key.p8"' EXIT
cat > "$R/options.plist" <<XML
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>method</key><string>app-store-connect</string>
<key>destination</key><string>upload</string>
<key>signingStyle</key><string>automatic</string>
<key>teamID</key><string>$TEAM</string>
<key>manageAppVersionAndBuildNumber</key><false/>
<key>uploadSymbols</key><true/>
</dict></plist>
XML
xcodebuild -exportArchive -archivePath "$R/Nefima.xcarchive" -exportOptionsPlist "$R/options.plist" -exportPath "$R/out" -allowProvisioningUpdates \
  -authenticationKeyPath "$R/key.p8" -authenticationKeyID "$KEY_ID" -authenticationKeyIssuerID "$ISSUER"
