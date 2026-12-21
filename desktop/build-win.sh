#!/bin/sh
# Builds dist/Paul2-Setup.exe. On Windows "npm run dist" (electron-builder's own installer) works too.
# On Linux: the app with electron-builder (needs wine for the icon), then this folder's installer.nsi with NSIS.
set -e
cd "$(dirname "$0")"
npx electron-builder --win dir --x64
N=$(ls -d "$HOME"/.cache/electron-builder/nsis-3*/nsis-3*/ 2>/dev/null | head -1)
M=${MAKENSIS:-$N/linux/makensis}
NSISDIR="$N" "$M" -DVERSION="$(node -p "require('./package.json').version")" installer.nsi
ls -la dist/Paul2-Setup.exe
