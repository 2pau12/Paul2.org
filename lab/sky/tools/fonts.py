#!/usr/bin/env python3
"""Makes the small font files of the pages from the whole ones (Archivo, two parts: the letters of western Europe, and "ext" for the rest).

    pip install fonttools brotli
    python3 tools/fonts.py

The whole files hold every weight from 100 to 900 and every width from 62 to 125 %, 90 and 86 KB. The pages use weights from 440 to 760 and widths
from 100 to 106 %. With only those the letters are the same and the files a little more than half as large. The board needs other widths and keeps the whole ones.
Browsers keep fonts for a week: when something changes here, the new files need a new number (and app.css, page.css, app.js and index.html name it)."""
import os

from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

FONTS, NUMBER = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "fonts"), 2
for name in ("archivo", "archivo-ext"):
    font = instancer.instantiateVariableFont(TTFont(f"{FONTS}/{name}.woff2", recalcTimestamp=False), {"wght": (400, 600, 780), "wdth": (100, 100, 106)})
    font.flavor = "woff2"
    font.save(f"{FONTS}/{name}-{NUMBER}.woff2")
    print(name, os.path.getsize(f"{FONTS}/{name}.woff2"), "->", os.path.getsize(f"{FONTS}/{name}-{NUMBER}.woff2"))
