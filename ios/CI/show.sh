#!/bin/bash
# Prints the pictures small in the log of the job, as text: base64 -d turns a block back into a picture.
cd "${RUNNER_TEMP:-/tmp}/nefima/pictures" || exit 0
for f in *.png; do
  [ -e "$f" ] || continue
  sips -s format jpeg -s formatOptions 62 -Z "${1:-1100}" "$f" --out small.jpg > /dev/null 2>&1 || continue
  echo "PICTURE ${f%.png}"
  base64 -i small.jpg | fold -w 3000
  echo "END"
done
rm -f small.jpg
