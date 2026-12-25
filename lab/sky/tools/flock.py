"""Makes art/flock1.webp: all planes from above, small, for the small map on other people's websites (small.js).

  python3 lab/sky/tools/flock.py          (needs Pillow)

They come from art/things/icons.webp, which has the satellites too and is seven times as large. The order is the one in things.js,
starting with a320; six in a row, 88 dots each. Browsers keep the file for a week, so after a change it gets the next number, here and in small.js."""
import os
import re

from PIL import Image

HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
CELL, COLS, WAS, WAS_COLS = 88, 6, 144, 8


def names(text, what):
    return re.findall(r"'([^']+)'", re.search(rf"^const {what} = \[(.*?)\];", text, re.S | re.M).group(1))


with open(os.path.join(HERE, 'things.js'), encoding='utf-8') as f:
    text = f.read()
first, planes = len(names(text, 'SATS')), names(text, 'PLANES')
old = Image.open(os.path.join(HERE, 'art', 'things', 'icons.webp')).convert('RGBA')
new = Image.new('RGBA', (COLS * CELL, CELL * -(-len(planes) // COLS)))
for i in range(len(planes)):
    x, y = (first + i) % WAS_COLS * WAS, (first + i) // WAS_COLS * WAS
    new.paste(old.crop((x, y, x + WAS, y + WAS)).resize((CELL, CELL), Image.LANCZOS), (i % COLS * CELL, i // COLS * CELL))
out = os.path.join(HERE, 'art', 'flock1.webp')
new.save(out, 'WEBP', quality=80, alpha_quality=90, method=6)
print(new.size, os.path.getsize(out), 'bytes', len(planes), 'planes')
