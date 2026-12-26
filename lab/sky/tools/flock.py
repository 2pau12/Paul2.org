"""Makes two small pictures with all planes from above: art/flock1.webp for the small map on other people's websites (small.js),
and art/things/planes.webp for the first seconds of the large map (earth.js), until icons.webp is there.

  python3 lab/sky/tools/flock.py          (needs Pillow)

They come from art/things/icons.webp, which has the satellites too and is seven times as large. The order is the one in things.js,
starting with a320. In flock1.webp six in a row, 88 dots each. In planes.webp every plane lies where it lies in icons.webp, half as large, and the
places of the satellites are empty. Browsers keep the files for a week, so after a change flock1 gets the next number, here and in small.js, and
planes.webp the next NEW in things.js."""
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
new, half = Image.new('RGBA', (COLS * CELL, CELL * -(-len(planes) // COLS))), Image.new('RGBA', (old.width // 2, old.height // 2))
for i in range(len(planes)):
    x, y = (first + i) % WAS_COLS * WAS, (first + i) // WAS_COLS * WAS
    one = old.crop((x, y, x + WAS, y + WAS))
    new.paste(one.resize((CELL, CELL), Image.LANCZOS), (i % COLS * CELL, i // COLS * CELL))
    half.paste(one.resize((WAS // 2, WAS // 2), Image.LANCZOS), (x // 2, y // 2))
for sheet, name in ((new, 'flock1.webp'), (half, os.path.join('things', 'planes.webp'))):
    out = os.path.join(HERE, 'art', name)
    sheet.save(out, 'WEBP', quality=80, alpha_quality=90, method=6)
    print(name, sheet.size, os.path.getsize(out), 'bytes', len(planes), 'planes')
