"""A film of the stream from real data. film.py catch DATA ; film.py cut DATA OUT.mp4 W H FPS [from to]"""
import sys, pickle, time, os, subprocess
from show import *
HERE = os.path.dirname(os.path.abspath(__file__)); REPO, GROUND = os.path.dirname(HERE), os.environ.get('GROUND', '/opt/paul2/stream/ground/g2')
FUNNY = {'LEMUR-2-TOMATOKECHUP': 'Tomatokechup', 'LEMUR-2-MYNAMEISJEFF': 'Mynameisjeff', 'LEMUR-2-SQUIRRELCOMM': 'Squirrelcomm', 'LEMUR-2-TARTIFLETTE': 'Tartiflette', 'LEMUR-2-THERMORAPTOR': 'Thermoraptor', 'LEMUR-2-NEUROSPICY': 'Neurospicy', 'LEMUR-2-WOBLER': 'Wobler', 'LEMUR-2-VALHALLA': 'Valhalla', 'LEMUR-2-STAR-FOX': 'Star-Fox'}
SPIRE = ['So it stands in the satellite catalogue. The', 'company Spire follows ships and planes with', 'it and measures the weather.']
def far(p): return earth.apart((p.a['lat'], p.a['lon']), (p.b['lat'], p.b['lon']))
def light(t, la, lo): return math.degrees(math.asin(float(vec(la, lo) @ vec(*sun(t)))))
def long_one(P, t, not_=()):
    L = [p for p in P if p.a and p.b and p.cat == 'A5' and p.line and p.ft > 30000 and p.line not in not_ and abs(p.fpm) < 400 and p.left(t) > 450]; return max(L, key=lambda p: min(far(p), 9000) + 2.0 * (250 - min(250, earth.apart((p.lat, p.lon), P.mid)))) if L else None
class L(list): mid = None
def catch(path, t0=None):
    t = t0 or time.time(); d = {'t': t, 'sats': sky.get('/live/sats.gz', True), 'crew': sky.get('/live/crew.json'), 'rockets': sky.get('/live/launches.json')['list'], 'areas': {}}
    for name, (a, b) in {'europe': (50.5, 6), 'gulf': (26, 54), 'japan': (35, 138), 'india': (19.5, 73), 'singapore': (2, 103), 'turkey': (39.5, 33), 'town': (41.4, 2.2), 'town2': (48.9, 2.3), 'town3': (44.4, 26.1)}.items():
        P = L(sky.planes(a, b)); P.mid = (a, b); d['areas'][name] = P; print(name, len(P), round(light(t, a, b)), (lambda p: p and (p.call, p.a['town'], p.b['town'], p.type, round(p.left(t))))(long_one(P, t)), flush=True); time.sleep(1.5)
    for k in ('europe', 'gulf', 'japan', 'india', 'singapore', 'turkey'):
        p = long_one(d['areas'][k], t)
        if p: p.more(); d.setdefault('more', {})[k] = p
    pickle.dump(d, open(path, 'wb'))
def program(show, d, plan=None):
    show.chat = True; t = d['t']; show.sats = sky.Sats(d['sats']); show.crew = d['crew']; show.rockets = d['rockets']; show.earth(t); A = d['areas']; M = d['more']; sky.Plane.more = lambda s: None
    a, b = d.get('pick', ('europe', 'gulf')); town = d.get('town', ('Barcelona', 'town')); n = next(x for x in show.towns if x[0] == town[0]); l = next(l for l in sorted(show.rockets, key=lambda l: l['t']) if l['t'] / 1000 > t + 600 and l['exact'] in ('SEC', 'MIN'))
    def good(i, t): p, v = show.sats.where(i, t); la, lo = [float(q) for q in latlon(p)]; w = show.below.at(la, lo); return light(t, la, lo) + (0 if 'Ocean' in w else 60)
    f = d.get('funny') or max((k for k in FUNNY if k in show.sats.name), key=lambda k: min(good(show.sats.name.index(k), t + 125), 95)); print('named', f)
    S = [Everything(13, (30, 5)), PlaneScene(M[a], A[a], 33), Station(show.sats.index[25544], 'iss', 26), PlaneScene(M[b], A[b], 31), Named(show.sats.name.index(f), FUNNY[f], SPIRE, 'lemur', 17), Town(n, A[town[1]], False, 22), Rocket(l, 17)]
    return Program(show, S, t)
def cut(path, out, W, H, fps, a=0., b=None, still=False):
    d = pickle.load(open(path, 'rb')); show = Show(W, H, fps, REPO, GROUND); P = program(show, d); n = round((P.end - d['t']) * fps); i0, i1 = round(a * n), round((b if b is not None else 1.) * n)
    ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(fps), '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-threads', '1', '-pix_fmt', 'yuv420p', '-g', str(fps * 2), out], stdin=subprocess.PIPE)
    for i in range(i0, i1): ff.stdin.write(P.frame(d['t'] + i / fps).tobytes())
    ff.stdin.close(); ff.wait()
if __name__ == '__main__':
    if sys.argv[1] == 'catch': catch(sys.argv[2])
    elif sys.argv[1] == 'stills':
        d = pickle.load(open(sys.argv[2], 'rb')); show = Show(1920, 1080, 30, REPO, GROUND); P = program(show, d); print([(round(a - d['t'], 1), round(b - d['t'], 1), type(s).__name__) for a, b, s, _ in P.parts])
        for x in sys.argv[3].split(','): c = time.process_time(); f = P.frame(d['t'] + float(x)); print(x, round((time.process_time() - c) * 1000), flush=True); cv2.imwrite(f's_{x}.jpg', f)
    else: cut(sys.argv[2], sys.argv[3], *map(int, sys.argv[4:7]), *map(float, sys.argv[7:9]))
