#!/usr/bin/env python3
"""The still sky for the ceiling (ceiling.js): data/stars.json and art/milkyway.webp, made from the data of d3-celestial (BSD licence):
  npm pack d3-celestial@0.7.35 && tar -xzf d3-celestial-0.7.35.tgz && python3 tools/stars.py package/data
stars: right ascension and declination in hundredths of a degree, brightness (magnitude) and colour (B-V) in hundredths, one after the other, the brightest first. lines: the figures of the constellations.
Everything is turned to the year 2027, so that the page needn't know that the Earth's axis wanders. milkyway: the whole sky, 0 to 360 degrees from left to right, north at the top."""
import json, math, os, sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter

SRC, HERE = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
FAINTEST, YEAR, W, H = 5.0, 2027.0, 720, 360
load = lambda f: json.load(open(os.path.join(SRC, f)))['features']

# the wandering of the Earth's axis since the year 2000 (IAU 1976)
T = (YEAR - 2000) / 100
ZETA, Z, THETA = (math.radians((a * T + b * T * T + c * T ** 3) / 3600) for a, b, c in ((2306.2181, .30188, .017998), (2306.2181, 1.09468, .018203), (2004.3109, -.42665, -.041833)))
def today(ra, dec):
    a, d = math.radians(ra) + ZETA, math.radians(dec)
    x, y, z = math.cos(d) * math.sin(a), math.cos(THETA) * math.cos(d) * math.cos(a) - math.sin(THETA) * math.sin(d), math.sin(THETA) * math.cos(d) * math.cos(a) + math.cos(THETA) * math.sin(d)
    return math.degrees(math.atan2(x, y) + Z) % 360, math.degrees(math.asin(max(-1, min(1, z))))
whole = lambda ra, dec: [round(v * 100) for v in today(ra, dec)]

stars = sorted((f['properties']['mag'], *f['geometry']['coordinates'], float(f['properties']['bv'] or .6)) for f in load('stars.6.json') if f['properties']['mag'] <= FAINTEST)
flat = [v for m, ra, dec, bv in stars for v in (*whole(ra, dec), round(m * 100), round(bv * 100))]
lines = [[v for ra, dec in line for v in whole(ra, dec)] for f in load('constellations.lines.json') for line in f['geometry']['coordinates']]
with open(os.path.join(HERE, 'data/stars.json'), 'w') as o: json.dump({'stars': flat, 'lines': lines}, o, separators=(',', ':'))

# The Milky Way comes as five outlines, one inside the other. An outline that goes once around the whole sky has no inside of its own: what lies south of it is filled, and the next one takes that away again.
def ring(points):
    run, last, out = 0, None, []
    for ra, dec in points:
        ra, dec = today(ra, dec)
        if last is not None: run += 360 if ra - last < -180 else -360 if ra - last > 180 else 0
        last = ra; out.append((ra + run, dec))
    if abs(out[-1][0] - out[0][0]) > 180: out += [(out[-1][0], -91), (out[0][0], -91)]
    m = Image.new('1', (W, H)); d = ImageDraw.Draw(m)
    for by in (-720, -360, 0, 360, 720): d.polygon([((ra + by) / 360 * W, (90 - dec) / 180 * H) for ra, dec in out], fill=1)
    return m
sky = Image.new('L', (W * 3, H)) # three times the same next to each other: so its two ends still fit together after the blur
for f, light, soft in zip(sorted(load('milkyway.json'), key=lambda f: f['id']), (52, 44, 48, 52, 56), (9, 6, 4, 3, 2.5)): # the faint outside runs out slowly
    level, wide = Image.new('1', (W, H)), Image.new('L', (W * 3, H))
    for points in f['geometry']['coordinates']: level = ImageChops.logical_xor(level, ring(points))
    for i in range(3): wide.paste(light, (W * i, 0), level)
    sky = ImageChops.add(sky, wide.filter(ImageFilter.GaussianBlur(soft)))
sky.crop((W, 0, W * 2, H)).save(os.path.join(HERE, 'art/milkyway.webp'), quality=90, method=6)
print(len(flat) // 4, 'stars,', len(lines), 'lines,', *(f'{f}: {os.path.getsize(os.path.join(HERE, f))} bytes' for f in ('data/stars.json', 'art/milkyway.webp')))
