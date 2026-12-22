#!/bin/bash
# Starts the helper of the page that shows what is flying over you (systemd: paul2-sky).
# The helper brings its own new versions (renew() in p2sky.py puts them in own/). When a new one stops with an
# error in its first minute, this goes back to the version of the last p2update and leaves that one alone.
set -u
D="${P2SKY_DIR:-/opt/paul2/sky}"; BASE="$(cd "$(dirname "$0")" && pwd)/p2sky.py"; NEW="$D/own/p2sky.py"
RUN="$BASE"; [ -s "$NEW" ] && RUN="$NEW"
T=$SECONDS
"${P2SKY_PYTHON:-/usr/local/lib/p2sky/bin/python}" -I "$RUN" & P=$!
trap 'kill -TERM $P 2>/dev/null; wait $P; exit 0' TERM INT
wait $P; R=$?
if [ "$RUN" = "$NEW" ] && [ $R -ne 0 ] && [ $((SECONDS - T)) -lt 60 ]; then
  echo "the new helper stopped after $((SECONDS - T)) s (code $R), back to the one before"
  mv -f "$NEW" "$D/own/bad.py"
fi
exit $R
