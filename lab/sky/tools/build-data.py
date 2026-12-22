#!/usr/bin/env python3
"""Builds the fixed star data of Sky: data/stars.json, data/zones.json and art/milkyway.png.

Sources (put them in one folder and give it as the first argument):
  stars.6.json starnames.json constellations.json constellations.lines.json mw.json   npm package d3-celestial 0.7.35 (BSD-3)
  hygdata_v41.csv                                                                      HYG database (CC BY-SA 4.0), distances only
Usage: build-data.py <folder> <output folder of the site>
"""
import csv, json, math, sys
import cv2
import numpy as np

src, site = sys.argv[1], sys.argv[2]
load = lambda n: json.load(open(f'{src}/{n}', encoding='utf8'))

# ---------------------------------------------------------------- stars
stars, names = load('stars.6.json')['features'], load('starnames.json')
dist = {}
for r in csv.DictReader(open(f'{src}/hygdata_v41.csv')):
    if r['hip'] and float(r['dist']) < 99999:
        dist[r['hip']] = float(r['dist']) * 3.26156
stars.sort(key=lambda f: f['properties']['mag'])
flat, named = [], {}
WANT = 3.05
EXTRA = {'Alcor', 'Albireo', 'Megrez', 'Mizar', 'Thuban', 'Alcyone', 'Merope', 'Electra', 'Maia', 'Atlas', 'Sadalmelik', 'Vindemiatrix', 'Sulafat', 'Sheliak'}
for i, f in enumerate(stars):
    ra, dec = f['geometry']['coordinates']
    flat += [round((ra % 360) * 100), round(dec * 100), round(f['properties']['mag'] * 10)]
    n = names.get(str(f['id']), {})
    if n.get('name') and (f['properties']['mag'] < WANT or n['name'] in EXTRA):
        d = dist.get(str(f['id']))
        named[i] = [n['name'], round(d, 1) if d and d < 20 else round(d) if d else None, n.get('c', '')]

# ---------------------------------------------------------------- constellations
ENGLISH = {
 'And': 'Andromeda', 'Aqr': 'Water Carrier', 'Boo': 'Herdsman', 'Cae': 'Chisel', 'Cap': 'Sea Goat', 'Cir': 'Drawing Compass', 'Col': 'Dove',
 'CMa': 'Great Dog', 'CMi': 'Little Dog', 'Cru': 'Southern Cross', 'Dor': 'Swordfish', 'Equ': 'Little Horse', 'Eri': 'River', 'Hya': 'Sea Serpent', 'Hyi': 'Water Snake',
 'Lib': 'Scales', 'Men': 'Table Mountain', 'Nor': "Carpenter's Square", 'Oph': 'Serpent Bearer', 'Ori': 'Hunter', 'Peg': 'Winged Horse', 'Per': 'Hero', 'Pic': "Painter's Easel",
 'Psc': 'Fishes', 'Pup': 'Stern of the Ship', 'Car': 'Keel of the Ship', 'Vel': 'Sails of the Ship', 'Pyx': "Ship's Compass", 'Scl': "Sculptor's Workshop", 'Sco': 'Scorpion',
 'UMa': 'Great Bear', 'UMi': 'Little Bear', 'Cas': 'Queen Cassiopeia', 'Cep': 'King Cepheus', 'Her': 'Hercules', 'Phe': 'Phoenix', 'Vir': 'Maiden', 'CrB': 'Northern Crown', 'CrA': 'Southern Crown',
}
cons = {}
for f in load('constellations.json')['features']:
    p = f['properties']; k = f['id']; x, y = f['geometry']['coordinates']
    if k in cons:
        cons[k]['at'].append([round(x % 360, 1), round(y, 1)]); continue
    cons[k] = dict(la=p['name'].replace(' Caput', ''), en=ENGLISH.get(k, p['en']), r=int(p['rank']), at=[[round(x % 360, 1), round(y, 1)]], l=[])
for f in load('constellations.lines.json')['features']:
    for line in f['geometry']['coordinates']:
        cons[f['id']]['l'].append([v for x, y in line for v in (round((x % 360) * 10), round(y * 10))])
json.dump(dict(s=flat, n=named, c=cons), open(f'{site}/data/stars.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print('stars', len(flat) // 3, 'named', len(named), 'constellations', len(cons))

# ---------------------------------------------------------------- Milky Way, as a small brightness map (RA 0..360 left to right, Dec 90..-90 top to bottom)
# The band is drawn around the pole of the galaxy, where its edges are closed curves.
A = np.array([[-0.0548755604, -0.8734370902, -0.4838350155], [0.4941094279, -0.4448296300, 0.7469822445], [-0.8676661490, -0.1980763734, 0.4559837762]])
S = 1440
def polar(ra, dec):
    ra, dec = np.radians(ra), np.radians(dec)
    v = A @ np.array([np.cos(dec) * np.cos(ra), np.cos(dec) * np.sin(ra), np.sin(dec)])
    l, b = np.arctan2(v[1], v[0]), np.degrees(np.arcsin(np.clip(v[2], -1, 1)))
    r = (90 - b) * S / 360
    return S / 2 + r * np.cos(l), S / 2 + r * np.sin(l)
disc = np.zeros((S, S), np.float32)
for f, w in zip(load('mw.json')['features'], (.16, .2, .22, .22, .2)):
    rings = []
    for poly in f['geometry']['coordinates']:
        for ring in poly:
            a = np.array(ring); x, y = polar(a[:, 0], a[:, 1]); rings.append(np.stack([x, y], 1).round().astype(np.int32))
    m = np.zeros((S, S), np.uint8); cv2.fillPoly(m, rings, 1); disc += m * w
W, H = 720, 360
ra, dec = np.meshgrid((np.arange(W) + .5) * 360 / W, 90 - (np.arange(H) + .5) * 180 / H)
x, y = polar(ra.ravel(), dec.ravel())
out = cv2.remap(cv2.GaussianBlur(disc, (0, 0), 3), x.reshape(H, W).astype(np.float32), y.reshape(H, W).astype(np.float32), cv2.INTER_LINEAR)
cv2.imwrite(f'{site}/art/milkyway.png', np.clip(out * 255, 0, 255).astype(np.uint8), [cv2.IMWRITE_PNG_COMPRESSION, 9])

# ---------------------------------------------------------------- where the clock's time zone is, for a first look before the location is known
zones = {}
for line in open('/usr/share/zoneinfo/zone.tab'):
    if line.startswith('#'): continue
    c = line.rstrip('\n').split('\t'); p = c[1]
    cut = max(p.rfind('+'), p.rfind('-'))
    def deg(s):
        sign = -1 if s[0] == '-' else 1; s = s[1:]
        d = {4: (2, 2, 0), 5: (3, 2, 0), 6: (2, 2, 2), 7: (3, 2, 2)}[len(s)]
        a, b, e = int(s[:d[0]]), int(s[d[0]:d[0] + 2]), int(s[d[0] + 2:] or 0)
        return round(sign * (a + b / 60 + e / 3600), 2)
    zones[c[2]] = [deg(p[:cut]), deg(p[cut:])]
json.dump(zones, open(f'{site}/data/zones.json', 'w'), separators=(',', ':'))
print('time zones', len(zones))
