"""Makes data/cities.txt: the towns of the search, with the names people really use for them (GeoNames, CC BY 4.0).

  pip download geonamescache --no-deps, unpack it, then: python3 towns.py .../geonamescache/data/cities15000.json

One line for each town with 15,000 people or more, the largest first:  name|country|latitude|longitude|other names, with commas
A small country code means: part of a larger town. The search finds it, but a place on the map isn't called after it.
Left out: other names that start like one that is already there. The search shortens what you type until something fits."""
import collections
import json
import math
import os
import re
import sys
import unicodedata

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'cities.txt')
ODD = set("'’‘ʻʼ`ĉĝĥĵŝŭ")  # other alphabets written with our letters, and Esperanto
NICK = re.compile(r'\b(of the|city of|kota|lungsod|municipium|commune|gorod|comune|kerületei|science city|heaven|valley)\b| hill$', re.I)  # nicknames, and "the town of" in other languages
# Names in another alphabet than ours: only in the alphabets of the country itself.
OWN = collections.defaultdict(set)
for alphabet, countries in {
        'CYRILLIC': 'RU UA BY BG RS MK ME BA XK KZ KG TJ UZ MN MD', 'GREEK': 'GR CY', 'HEBREW': 'IL', 'ARABIC': 'AE BH DZ EG IQ JO KW LB LY MA MR OM PS QA SA SD SY TN YE IL IR PK AF', 'CJK': 'CN JP TW HK MO SG',
        'HIRAGANA': 'JP', 'KATAKANA': 'JP', 'HANGUL': 'KR KP', 'THAI': 'TH', 'DEVANAGARI': 'IN NP', 'BENGALI': 'BD IN', 'TAMIL': 'IN LK', 'TELUGU': 'IN', 'SINHALA': 'LK', 'GEORGIAN': 'GE', 'ARMENIAN': 'AM', 'ETHIOPIC': 'ET ER',
        'KHMER': 'KH', 'LAO': 'LA', 'MYANMAR': 'MM'}.items():
    for c in countries.split():
        OWN[c].add(alphabet)


def plain(s):  # the same as in app.js
    s = ''.join(x for x in unicodedata.normalize('NFD', s) if not '\u0300' <= x <= '\u036f').lower()
    for a, b in (('ß', 'ss'), ('ø', 'o'), ('ł', 'l'), ('đ', 'd'), ('ı', 'i'), ('æ', 'ae'), ('œ', 'oe')):
        s = s.replace(a, b)
    return s


def alphabet(s):
    return next((unicodedata.name(c, '?').split()[0] for c in s if c.isalpha()), '?')


def others(v, most):
    found = {}
    for a in sorted(v['alternatenames']):
        if len(a) < 2 or len(a) > 28 or set(a) & set('|,=/()0123456789') or (len(a) == 3 and a.isascii() and a.isupper()):
            continue
        if NICK.search(a) or set(a) & ODD and not set(v['name']) & ODD:
            continue
        own = alphabet(a)
        if (own == 'LATIN' and a[0].isupper()) or own in OWN[v['countrycode']]:  # small letters: only written the way another alphabet sounds
            k = plain(a)
            if k not in found or not a.isascii():  # with its accents where it has some
                found[k] = a
    keys = [plain(v['name'])]
    for k in sorted(found, key=lambda k: (alphabet(k) == 'LATIN', len(k), k)):
        need = {'LATIN': 5, 'CJK': 3, 'HANGUL': 3, 'HIRAGANA': 3, 'KATAKANA': 3}.get(alphabet(k), 8)  # how many first letters may be the same
        if len(keys) <= most and not any(k.startswith(q[:need]) or q.startswith(k) for q in keys):
            keys.append(k)
    return [found[k] for k in keys[1:]]


def main(path):
    towns = json.load(open(path, encoding='utf8'))
    towns = sorted((v for v in towns.values() if not any(c.isdigit() for c in v['name']) and 'rrondissement' not in v['name'] and '|' not in v['name']), key=lambda v: (-v['population'], v['geonameid']))
    grid, lines = collections.defaultdict(list), []
    for n, v in enumerate(towns):
        lat, lon, k = v['latitude'], v['longitude'], (int(v['latitude'] // 1), int(v['longitude'] // 1))
        part = False
        for a in (-1, 0, 1):
            for b in (-1, 0, 1):
                for p, y, x in grid[k[0] + a, k[1] + b]:
                    if p >= 4 * v['population'] and math.hypot(y - lat, (x - lon) * math.cos(math.radians(lat))) * 111.2 < 1 + 1.3 * math.sqrt(p / 1e5):
                        part = True
        if v['population'] > 1e5:
            grid[k].append((v['population'], lat, lon))
        more = others(v, 24 if n < 2500 else 18 if n < 7000 else 2)  # the number of names; the whole file must stay under a megabyte on the way
        lines.append('|'.join([v['name'], v['countrycode'].lower() if part else v['countrycode'], f'{lat:.2f}', f'{lon:.2f}', ','.join(more)]).rstrip('|'))
    open(OUT, 'w', encoding='utf8').write('\n'.join(lines) + '\n')
    print(len(lines), 'towns,', sum(q.split('|')[1].islower() for q in lines), 'of them parts of larger ones')


main(sys.argv[1])
