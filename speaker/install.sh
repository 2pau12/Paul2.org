#!/usr/bin/env bash
# Installs the Thaleon speaker on a Raspberry Pi (Raspberry Pi OS, 64-bit, Bookworm or newer).
#
#   curl -fsSL https://raw.githubusercontent.com/2pau12/Paul2.org/main/speaker/install.sh | bash
#
# Run it again any time to update. It asks for your password once (sudo) to install system packages.
set -euo pipefail

REPO="https://github.com/2pau12/Paul2.org.git"
BRANCH="${THALEON_BRANCH:-main}"
DATA="$HOME/.local/share/thaleon-speaker"
SRC="$DATA/src"
VENV="$DATA/venv"
BIN="$HOME/.local/bin"

say() { printf '\n\033[1;34m==>\033[0m %s\n' "$*"; }

if [ "$(id -u)" = 0 ]; then
  echo "Run this as your normal user (not with sudo). It asks for sudo itself when needed."
  exit 1
fi
if [ "$(uname -m)" != "aarch64" ]; then
  echo "This needs the 64-bit Raspberry Pi OS (uname -m says $(uname -m))."
  echo "Put the 64-bit version on the card with Raspberry Pi Imager and try again."
  exit 1
fi

say "Installing system packages"
sudo apt-get update -qq
sudo apt-get install -y -qq git python3-venv python3-dev libportaudio2 libusb-1.0-0 \
  pipewire pipewire-pulse pipewire-alsa wireplumber ca-certificates curl >/dev/null

say "Letting the speaker use the light ring (USB)"
echo 'SUBSYSTEM=="usb", ATTR{idVendor}=="2886", MODE="0660", GROUP="plugdev"' | sudo tee /etc/udev/rules.d/99-thaleon-respeaker.rules >/dev/null
sudo usermod -aG plugdev,audio "$USER"
sudo udevadm control --reload-rules && sudo udevadm trigger || true

say "Keeping the speaker running without anyone logged in"
sudo loginctl enable-linger "$USER"
systemctl --user enable --now pipewire pipewire-pulse wireplumber >/dev/null 2>&1 || true

say "Getting the Thaleon speaker program"
mkdir -p "$DATA" "$BIN"
if [ -d "$SRC/.git" ]; then
  git -C "$SRC" fetch -q --depth 1 origin "$BRANCH"
  git -C "$SRC" checkout -q -f FETCH_HEAD
else
  rm -rf "$SRC"
  git clone -q --depth 1 --branch "$BRANCH" --filter=blob:none --sparse "$REPO" "$SRC"
  git -C "$SRC" sparse-checkout set speaker
fi

say "Installing Python parts (this takes a few minutes the first time)"
[ -x "$VENV/bin/python" ] || python3 -m venv "$VENV"
"$VENV/bin/pip" install -q --upgrade pip wheel
"$VENV/bin/pip" install -q "$SRC/speaker" pyusb
# openWakeWord's package asks for tflite-runtime, which isn't needed: the speaker uses its ONNX models.
"$VENV/bin/pip" install -q --no-deps "openwakeword==0.6.0"
ln -sf "$VENV/bin/thaleon-speaker" "$BIN/thaleon-speaker"

say "Downloading the wake word, speech and voice models"
cp "$SRC/speaker/models/thaleon.onnx" "$DATA/thaleon.onnx"
"$VENV/bin/python" - <<'PY'
import openwakeword.utils as u
u.download_models([])          # openWakeWord's feature models (melspectrogram + speech embedding)
from thaleon_speaker import config, voices
cfg = config.load()
name = cfg["voice"]["model"].rsplit(".onnx", 1)[0]
if name in voices.VOICES:
    voices.install(name)
from faster_whisper import WhisperModel
lang = cfg["lang"]
for size in ("tiny", cfg["stt"]["model"]):
    WhisperModel(size + ".en" if lang == "en" else size, device="cpu", compute_type="int8",
                 download_root=config.data("whisper"))
print("models ready")
PY

say "Setting up the services"
mkdir -p "$HOME/.config/systemd/user"
cat > "$HOME/.config/systemd/user/thaleon-speaker.service" <<EOF
[Unit]
Description=Thaleon speaker
After=pipewire.service wireplumber.service network-online.target
Wants=pipewire.service wireplumber.service

[Service]
ExecStartPre=$VENV/bin/python -m thaleon_speaker.devices
ExecStart=$VENV/bin/thaleon-speaker run
Restart=always
RestartSec=3
Nice=-5

[Install]
WantedBy=default.target
EOF
cat > "$HOME/.config/systemd/user/thaleon-soloist.service" <<EOF
[Unit]
Description=Spotify Soloist for the Thaleon speaker
After=pipewire.service wireplumber.service network-online.target
Wants=pipewire.service

[Service]
ExecStart=$VENV/bin/thaleon-speaker soloist
Restart=always
RestartSec=10

[Install]
WantedBy=default.target
EOF
cat > "$HOME/.config/systemd/user/thaleon-update.service" <<EOF
[Unit]
Description=Fresh Spotify Soloist build (they expire after 90 days)

[Service]
Type=oneshot
ExecStart=$VENV/bin/thaleon-speaker update-soloist
ExecStartPost=/usr/bin/systemctl --user try-restart thaleon-soloist
EOF
cat > "$HOME/.config/systemd/user/thaleon-update.timer" <<EOF
[Unit]
Description=Check for a fresh Spotify Soloist build every week

[Timer]
OnBootSec=10min
OnUnitActiveSec=7d
Persistent=true

[Install]
WantedBy=timers.target
EOF
systemctl --user daemon-reload
systemctl --user enable -q thaleon-speaker thaleon-soloist thaleon-update.timer
systemctl --user restart thaleon-speaker
"$VENV/bin/thaleon-speaker" status || true

say "Done!"
cat <<'TXT'
Next steps (once):
  thaleon-speaker signin     sign in with your Paul2 account
  thaleon-speaker spotify    connect Spotify
  thaleon-speaker test       check the microphone and speaker

Then just say "Thaleon" and ask something.
Logs: journalctl --user -u thaleon-speaker -f
TXT
