"""What flies: planes from Oradaro's own server, satellites from its pack, rockets. The names and sums are the site's (words.js, things.js, flight.js)."""
import gzip, json, math, re, struct, time, urllib.request, numpy as np
from sgp4.api import Satrec, SatrecArray, WGS72
from earth import vec, apart, RAD, R
from ink import T
SITE = 'https://oradaro.com'
def get(path, raw=False):
    b = urllib.request.urlopen(urllib.request.Request(SITE + path, headers={'User-Agent': 'oradaro-stream/1'}), timeout=25).read(); return b if raw else json.loads(b)
cap = lambda x: x[:1].upper() + x[1:]
def first(table, x): return next((q for q in table if re.search(q[0], x)), None)
class Plane:
    def __init__(s, p, ports, turns=None):
        s.hex, s.call, s.reg, s.type, s.cat, s.lat, s.lon, s.ft, s.kt, s.track, s.fpm, s.at = p[:12]; g = lambda i: ports.get(p[i]) if len(p) > i and p[i] else None; s.a, s.b = g(12), g(13); s.kt = s.kt or 0; s.track = s.track or 0; s.ft = s.ft or 0; s.fpm = s.fpm or 0; s.at /= 1000; s.way = []; s.up = 0
        t = first(T['type'], s.type or ''); m = t and re.search(t[0], s.type); n = m and next((g for g in m.groups() if g), '') or ''
        s.kind = not t or len(t) > 2; s.what = t[1].replace('$1', n) if t else {'A7': 'helicopter', 'B1': 'glider', 'B2': 'balloon', 'A1': 'small plane'}.get(s.cat, 'plane'); s.line = T['line'].get((s.call or '')[:3], '')
        m = re.match(r'^([A-Z]{3})(\d{1,4})$', s.call or ''); s.number = T['ticket'][m[1]] + m[2] if m and m[1] in T['ticket'] else ''
        own = {'A7': 'heli', 'B1': 'glider', 'B2': 'balloon'}.get(s.cat); f = first(T['plane'], s.type or ''); s.pic = own or (f[1] if f else {'A1': 'light', 'A2': 'biz', 'A4': 'a321', 'A5': 'b777', 'A6': 'biz'}.get(s.cat, 'a320'))
    def pos(s, t):  # carried on along its course, at most five minutes
        d = s.kt * 1.852 / 3600 * max(-120, min(300, t - s.at)) / R; b = s.track * RAD; la = s.lat * RAD; x = math.asin(math.sin(la) * math.cos(d) + math.cos(la) * math.sin(d) * math.cos(b)); return x / RAD, s.lon + math.atan2(math.sin(b) * math.sin(d) * math.cos(la), math.cos(d) - math.sin(la) * math.sin(x)) / RAD
    def height(s, t): return max(0, s.ft + max(-2500, min(2500, s.fpm * (t - s.at) / 60 if abs(s.fpm) > 300 else 0))) * .3048
    def left(s, t): p = s.pos(t); return apart(p, (s.b['lat'], s.b['lon']))
    def minutes(s, km):  # flight.js, minutes()
        prop = bool(re.match(r'^(AT[47]|DH8|C30|C130|SF34|E120|D328|JS[34]|L410|BE)', s.type or '')); gs = s.kt * 1.852; v = max(gs, s.ft > (13000 if prop else 24000) and 300 or (520 if prop else 830)); end, last = (250, 100) if prop else (290, 200); way = km * 1.08 + 20 * min(1, km / 60); slow = v * .95 - end; x = min(way, last)
        return ((way - last) / v * 60 if way > last else 0) + (last / slow * math.log(1 + slow * x / (last * end)) if slow > 1 else x / end) * 60 + (5 * (1 - s.ft / 30000) if s.ft < 24000 and s.fpm > 300 and km > 150 else 0)
    def more(s):
        j = get('/now/flight?hex=' + s.hex)
        if j.get('call') == s.call: s.way = j.get('way') or []; s.up = (j.get('up') or 0) / 1000; s.about = j.get('about'); s.a = j.get('from') or s.a; s.b = j.get('to') or s.b
def planes(lat, lon):
    j = get(f'/now/planes?lat={round(lat * 2) / 2}&lon={round(lon * 2) / 2}&board=1'); return [Plane(p, j.get('ports') or {}) for p in j['planes']] if j.get('ok') else []
def roughly(m):
    k = 1 if m < 15 else 5 if m < 150 else 10; r = max(1, round(m / k) * k); h = r // 60; return f'{r} min' if not h else f'{h} h {r % 60} min' if r % 60 else f'{h} h'
class Sats:
    def __init__(s, b):
        u = gzip.decompress(b); s.n, s.made, base = struct.unpack('<III', u[4:16]); at = 16; c = []; n = s.n
        for k in range(9): c.append(np.frombuffer(u, np.uint8, 4 * n, at).reshape(4, n).T.copy().view('<f4' if k == 8 else '<u4').ravel()); at += 4 * n
        s.id = c[0]; s.flag = np.frombuffer(u, np.uint8, n, at); s.name = [l.split('\t')[0] for l in u[at + n:].decode().split('\n')]; s.recs = []
        for i in range(n):
            r = Satrec(); ep = base + int(c[1][i]) / 100; r.sgp4init(WGS72, 'i', 1, ep / 86400 + 7306, float(c[8][i]), 0., 0., c[3][i] / 1e8, c[6][i] / 1e4 * RAD, c[4][i] / 1e4 * RAD, c[7][i] / 1e4 * RAD, c[2][i] / 1e8 / (1440 / (2 * math.pi)), c[5][i] / 1e4 * RAD); s.recs.append(r)
        s.all = SatrecArray(s.recs); s.index = {int(i): k for k, i in enumerate(s.id)}
    @staticmethod
    def turn(t): d = t / 86400 - 10957.5; return (280.46061837 + 360.98564736629 * d) % 360 * RAD
    def fixed(s, p, t): a = s.turn(t); c, q = math.cos(a), math.sin(a); return np.stack([c * p[..., 0] + q * p[..., 1], -q * p[..., 0] + c * p[..., 1], p[..., 2]], -1) / R
    def where(s, i, t): e, p, v = s.recs[i].sgp4(t / 86400 + 2440587.5, 0.); return s.fixed(np.array(p), t), math.hypot(*v)
    def everywhere(s, t): e, p, v = s.all.sgp4(np.array([t / 86400 + 2440587.5]), np.zeros(1)); q = s.fixed(p[:, 0], t); q[e[:, 0] != 0] = 0; return np.nan_to_num(q)
THE = {'US', 'GB', 'AE', 'NL', 'PH', 'CZ', 'DO', 'BS', 'MV', 'KM', 'SC', 'SB', 'MH', 'CF', 'CD'}
SIGNS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_'
class Below:
    """What lies below a point: a country or a sea."""
    def __init__(s, path):
        j = json.load(open(path)); s.names = ['the ' + x for x in j['seas']['en']] + [('the ' if c in THE else '') + T['land'].get(c, c) for c in j['lands'].split(' ')]; s.rows = []
        for r in j['rows'].split(' '):
            n = [SIGNS.index(r[i]) * 64 + SIGNS.index(r[i + 1]) for i in range(0, len(r), 2)]; s.rows.append([a for a, k in zip(n[::2], n[1::2]) for _ in range(k)])
    def at(s, lat, lon): return s.names[s.rows[max(0, min(len(s.rows) - 1, math.floor((52.5 - lat) * 2)))][math.floor((lon + 180) * 2) % 720]]
