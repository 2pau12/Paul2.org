"""The stream: one picture after the other. Each scene has a camera, things in the sky and words. live.py runs it without an end, film.py makes a film of one moment."""
import argparse, json, math, os, random, subprocess, sys, threading, time, numpy as np, cv2
from datetime import datetime, timezone
import earth, sky, ink as I
from earth import vec, latlon, unit, slerp, smooth, sun, Cam, Ground, Eye, RAD, R
from ink import YELLOW, WHITE, DIM, BLACK, put, spun, shifted, ink
cv2.setNumThreads(1); cv2.ocl.setUseOpenCL(False)
nf = lambda x, k=1: f'{round(x) * k:,}'  # nf(x / 10, 10): in steps of ten
class Show:
    def __init__(s, W, H, fps, repo, ground):
        s.W, s.H, s.S, s.fps = W, H, H / 1080, fps; s.art = repo + '/art'; s.ground = Ground(ground); s.eye = Eye(W, H, s.S); s.ink = I.Ink(s.S, s.art); s.layer = I.Layer(W, H, s.S); s.layer2 = I.Layer(W, H, s.S); s.below = sky.Below(repo + '/data/below.json'); s.sats = None; s.crew = {}; s.rockets = []; s.chat = False; s.world = None; s.world_at = 0
        s.towns = []
        for l in open(repo + '/data/cities.txt', encoding='utf8'):
            q = l.rstrip('\n').split('|')
            if len(q) > 3 and q[1].isupper(): s.towns.append((q[0], q[1], float(q[2]), float(q[3])))
        s.tp = vec([t[2] for t in s.towns], [t[3] for t in s.towns]); s.brand = {}
    F = property(lambda s: 2200 * s.S)
    def cam(s, lat, lon, h, turn=0., cx=1290, cy=500): return Cam(s.W, s.H, s.F, cx * s.S, cy * s.S).down(lat, lon, h, turn)
    def km(s, h): return h * R / s.F  # kilometres in one point straight below
    def h_for(s, km): return km * s.F / R
    def load(s, t):
        s.sats = sky.Sats(sky.get('/live/sats.gz', True)); s.crew = sky.get('/live/crew.json'); s.rockets = sky.get('/live/launches.json')['list']; s.earth(t)
    def earth(s, t):
        a = s.ground.make(0, 0, 90, 180, 360 / (4096 if s.S <= 1 else 6000), t, .7); b = s.ground.make(0, 0, 90, 180, 360 / 2400, t, .55) if False else None; s.world, s.world_at = a, t
    def centred(s, lon):  # the whole Earth turned so that this side has no seam
        w = s.world; k = round((lon - w.mid) * w.kx) % w.wd
        r = getattr(s, 'rolled', None)  # two threads come here
        if not r or r[0] != (id(w), k // 300): k2 = k // 300 * 300; m = k2 / w.kx + w.mid; r = s.rolled = (id(w), k // 300), earth.Tex(np.roll(w.im, -k2, 1), m - 180, m + 180, -90, 90)
        return r[1]
    # ---- words
    def t(s, x, size, col=WHITE, w=500, wd=100): m, b, wide = s.ink.text(x, size, w, wd); return ink(m, col), b, wide
    def line(s, out, x, y, words, size, col=WHITE, w=500, wd=100, a=1., right=False):  # y: base line; positions in points of a 1080 picture
        p, b, wide = s.t(words, size, col, w, wd); X = x * s.S - (wide if right else 0) - 4; out.append((p, X, y * s.S - b, a)); return wide / s.S
    def tag(s, out, x, y, words, a=1.):
        m, b, wide = s.ink.text(words, 27, 650, 100); out.append((I.plate(s.S, wide / s.S + 32, 44, YELLOW), x * s.S, y * s.S, a)); out.append((ink(m, BLACK), (x + 16) * s.S - 4, (y + 32) * s.S - b, a))
    def fit(s, words, size, wide, w, wd=100):
        while size > 30 and s.ink.text(words, size, w, wd)[2] / s.S > wide: size -= 4
        return size
    def frame(s, out, t, next_, look):
        k = tuple(round(v * 6) for v in unit(np.array([*look, 0.]))[:2])
        if k not in s.brand: s.brand[k] = ink(I.logo(35 * s.S, k if any(k) else (0, -1)), WHITE)
        p = s.brand[k]; out.append((p, 90 * s.S, 62 * s.S, 1.)); s.line(out, 90 + p.shape[1] / s.S + 1, 62 + 735 / 562 * 35, '.com', 49, WHITE, 640, 118)
        s.line(out, 1830, 108, datetime.fromtimestamp(t, timezone.utc).strftime('%H:%M UTC'), 30, WHITE, 560, 100, right=True)
        if next_: s.line(out, 1830, 1006, next_, 28, DIM, 520, right=True)
        s.line(out, 90, 1050, 'Planes: FlyItalyADSB (flyitalyadsb.com), CC BY-SA 4.0, and ADSB.lol, ODbL.  Satellites: CelesTrak.  Rockets: Launch Library 2.  Earth: NASA.  Towns: GeoNames.', 17, DIM, 420, a=.75)
    def facts(s, out, x, y, rows, a=1., step=230):
        for i, (k, v) in enumerate(rows): s.line(out, x, y, k, 24, DIM, 480, a=a); wide = s.line(out, x, y + 48, v, 42, WHITE, 620, a=a); x += max(step if np.isscalar(step) else step[i % len(step)], wide + 36)
    def look_key(s, out): return hash(tuple((id(p), round(x), round(y), round(a, 2)) for p, x, y, a in out))
    # ---- on the picture
    def label(s, f, x, y, words, size=22, col=WHITE, w=560, a=1., mid=False, dark=.75):
        k = 'L', words, size, col, w
        if k not in s.ink.pics:
            m, b, wide = s.ink.text(words, size, w, 100); m = cv2.copyMakeBorder(m, 5, 5, 5, 5, cv2.BORDER_CONSTANT); g = cv2.GaussianBlur(cv2.dilate(m, np.ones((3, 3), np.uint8)), (0, 0), 2.6 * s.S); g = np.minimum(255, g.astype(np.uint16) * 24 // 10 * round(dark * 256) >> 8).astype(np.uint8)
            i = np.maximum(m, g); s.ink.pics[k] = (np.dstack([(m.astype(np.uint16) * c // 255).astype(np.uint8) for c in col] + [i]), b + 5, wide)
            if len(s.ink.pics) > 700: [s.ink.pics.pop(q) for q in list(s.ink.pics)[:300] if q[0] == 'L']
        p, b, wide = s.ink.pics[k]; X = x - (wide / 2 if mid else 0) - 9; Y = y - b; q = shifted(p, X - math.floor(X), Y - math.floor(Y)); put(f, q, math.floor(X) - 1, math.floor(Y) - 1, a)
    def dot(s, f, x, y, r, col): cv2.circle(f, (round(x * 16), round(y * 16)), round(r * s.S * 16), col, -1, cv2.LINE_AA, 4)
    def poly(s, f, cam, pts, col, th, dash=0, only=None):
        x, y, see = cam.to(pts); p = np.stack([x, y], -1); th = max(1, round(th * s.S)); run = []
        if dash:  # dashes of the same length on the screen, wherever the points lie
            d = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; n = int(min(900, d[-1] / (dash * s.S)))
            if n < 1: return
            for i in range(0, n, 2):
                a, b = (i * dash * s.S, min(d[-1], (i + 1) * dash * s.S)); q = [(np.interp(v, d, x), np.interp(v, d, y)) for v in (a, b)]; k = min(len(see) - 1, np.searchsorted(d, a))
                if see[k] and see[max(0, k - 1)] and max(abs(c) for e in q for c in e) < 9e3: cv2.line(f, *[(round(c[0] * 16), round(c[1] * 16)) for c in q], col, th, cv2.LINE_AA, 4)
            return
        for q, ok in [*zip(p, see), (None, False)]:
            if ok and np.abs(q).max() < 3e4: run.append(q)
            elif len(run) > 1: cv2.polylines(f, [np.round(np.array(run) * 16).astype(np.int32)], False, col, th, cv2.LINE_AA, 4); run = []
            else: run = []
    def sprite(s, f, name, x, y, w, deg, shadow=0.):
        p = s.ink.icon(name)
        if shadow:
            k = 'shadow', name
            if k not in s.ink.pics: a = cv2.copyMakeBorder(p[..., 3], 24, 24, 24, 24, cv2.BORDER_CONSTANT); a = cv2.GaussianBlur(a, (0, 0), 5); s.ink.pics[k] = np.dstack([a * 0] * 3 + [a])
            g = s.ink.pics[k]; q, X, Y = spun(k, g, x + shadow * s.S, y + shadow * 1.3 * s.S, w * s.S * g.shape[1] / p.shape[1], deg); put(f, q, X, Y, .5)
        q, X, Y = spun(name, p, x, y, w * s.S, deg); put(f, q, X, Y)
    def pick_towns(s, cam, n=16, free=None, first=None):  # the largest towns on the screen that leave each other room
        x, y, see = cam.to(s.tp); S = s.S; ok = np.nonzero(see & (x > 690 * S) & (x < 1800 * S) & (y > 150 * S) & (y < 930 * S))[0]; out, box = [], list(free or [])
        for i in ok[:600]:
            b = (x[i] / S - 12, y[i] / S - 26, x[i] / S + 20 + len(s.towns[i][0]) * 13, y[i] / S + 16)
            if any(b[0] < q[2] + 26 and b[2] > q[0] - 26 and b[1] < q[3] + 22 and b[3] > q[1] - 22 for q in box): continue
            box.append(b); out.append(int(i))
            if len(out) >= n: break
        return out
    def badge(s, f, x, y, n, a=1.):  # a number on a small yellow sign
        k = 'badge', n
        if k not in s.ink.pics: p = I.plate(s.S, 32, 34, YELLOW, 6); m, b, wide = s.ink.text(n, 26, 760, 100); put(p[..., :3], np.dstack([(m.astype(np.uint16) * c // 255).astype(np.uint8) for c in BLACK] + [m]), p.shape[1] / 2 - wide / 2 - 4, 26 * s.S - b); s.ink.pics[k] = p
        put(f, s.ink.pics[k], x - 16 * s.S, y - 17 * s.S, a)
    def draw_towns(s, f, cam, ids, a):
        if a <= 0 or not ids: return
        x, y, see = cam.to(s.tp[ids])
        for i, X, Y, ok in zip(ids, x, y, see):
            a_ = a * smooth((X / s.S - 640) / 70) * smooth((985 - Y / s.S) / 40)  # not under the words on the left and at the bottom
            if X / s.S + 24 + len(s.towns[i][0]) * 13 > 1670: a_ *= smooth((Y / s.S - 125) / 40)  # nor under the clock
            if ok and a_ > .02 and X < s.W + 50 and -50 < Y < s.H + 50: s.dot(f, X, Y, 4.4, (20, 20, 20)); s.dot(f, X, Y, 3, WHITE); s.label(f, X + 10 * s.S, Y + 8 * s.S, s.towns[i][0], 23, (236, 236, 236), 540, a_)

class Scene:
    secs = 40; cut = False; tex = None; next = ''
    def prepare(s, show, t): pass
    def begin(s, t): s.t0 = t
    def end(s, show): return s.camera(show, s.t0 + s.secs)
    def layers(s, show, cam):  # the whole Earth from afar, the sharp piece from near
        w = [(show.centred(cam.lon), 1.)]
        if s.tex is not None: k = smooth((s.h_far - cam.h) / (s.h_far * .35)); w = [(s.tex, 1.)] if k >= 1 else w + [(s.tex, k)]
        return w
    def sharp(s, show, lat, lon, h, t):  # the piece of the ground around a place that a camera at height h sees
        km = show.km(h); half = 1.32 * 1300 * show.S * km / 111.2; s.tex = show.ground.make(lat, lon, half * .72, min(170, half / math.cos(min(75, abs(lat)) * RAD)), km / 111.2 * 1.02, t, .9); s.h_far = h * 1.05 / .65 * 1.0
    def look(s, show, cam, t): return (1, .4)
    over = lambda s, show, f, cam, t: None

class PlaneScene(Scene):
    name = 'a plane'
    def __init__(s, p, near, secs=42): s.p, s.near, s.secs, s.next = p, near, secs, ''; s.name = 'a plane to ' + p.b['town']
    def prepare(s, show, t):
        p = s.p
        try: p.more()
        except Exception as e: print('no track', e, file=sys.stderr)
        mid = t + s.secs * .6;  q = p.pos(mid); s.h1, s.h0 = show.h_for(.62 / show.S), show.h_for(.36 / show.S); s.sharp(show, *q, s.h1, t)
        a, b = vec(p.a['lat'], p.a['lon']), vec(p.b['lat'], p.b['lon']); m = unit(a + b); w = math.acos(max(-1, min(1, float(a @ b)))); s.mid = [float(v) for v in latlon(m)]; s.wide = max(show.h_for(1.4 / show.S), min(3.6, w * 1.75 if w < 1.1 else 1.9 + w * .75)); s.flown = None
        if p.way: s.flown = np.array([vec(x[0], x[1]) for x in p.way]); s.flown = s.fine(s.flown)
        s.town = None
    def fine(s, pts):
        out = [pts[0]]
        for a, b in zip(pts, pts[1:]):
            w = math.acos(max(-1, min(1, float(a @ b)))); n = max(1, math.ceil(w / .02)); out += [slerp(a, b, i / n) for i in range(1, n + 1)]
        return np.array(out)
    def camera(s, show, t):
        x = t - s.t0; k = smooth((x - 6.5) / 6.5); q = s.p.pos(t); z = math.exp(math.log(s.wide) * (1 - k) + math.log(s.h1) * k); u = max(0, x - 13) / max(1, s.secs - 13); z = z if k < 1 else s.h1 * (s.h0 / s.h1) ** (u ** 1.0 * .8)
        g = min(1, max(0, (math.log(s.wide) - math.log(z)) / (math.log(s.wide) - math.log(s.h1)))) if k < 1 else 1; v = slerp(vec(*s.mid), vec(*q), smooth(g * 1.35)); a, b = latlon(v); return show.cam(float(a), float(b), z)
    def over(s, show, f, cam, t):
        p = s.p; S = show.S; x = t - s.t0; q = p.pos(t); here = vec(*q); goal = vec(p.b['lat'], p.b['lon']); draw = smooth((x + .4) / 2.4); near = cam.h < .5
        s.rest = np.array([slerp(here, goal, i / 60) for i in range(61)]) if not hasattr(s, 'rest') or near else s.rest
        if s.flown is not None:
            n = max(2, round(len(s.flown) * draw)); pts = s.flown[:n]; pts = np.vstack([pts, here]) if draw >= 1 else pts; show.poly(f, cam, pts, (20, 60, 80), 9 if near else 7); show.poly(f, cam, pts, YELLOW, 4)
        elif p.a:  # the way it came isn't known: the straight line, dashed
            s.came = np.array([slerp(vec(p.a['lat'], p.a['lon']), here, i / 60) for i in range(61)]) if not hasattr(s, 'came') or near else s.came; show.poly(f, cam, s.came, YELLOW, 2.6, dash=11)
        if draw >= 1 or s.flown is None: show.poly(f, cam, s.rest, (235, 235, 235), 2.4, dash=11)
        fade = smooth((.42 - cam.h) / .12)
        if fade > 0:
            if s.town is None: c = s.camera(show, s.t0 + 15); X, Y, _ = c.to(here[None]); s.town = show.pick_towns(c, 13, [(X[0] / S - 150, Y[0] / S - 110, X[0] / S + 170, Y[0] / S + 120)])
            o = [e for e in s.near if e.hex != p.hex and e.ft > 3000]; pos = [e.pos(t) for e in o]
            if o:
                X, Y, see = cam.to(vec([e[0] for e in pos], [e[1] for e in pos]))
                for e, a, b, ok in zip(o, X, Y, see):
                    if ok and 700 * S < a < show.W + 30 and -30 < b < show.H + 30: show.sprite(f, e.pic, a, b, 34 * I_big(e.pic), e.track, 5)
            show.draw_towns(f, cam, s.town, fade)
        for place, c in ((p.a, 0), (p.b, 1)):
            X, Y, see = cam.to(vec(place['lat'], place['lon'])[None])
            if see[0] and (not near or X[0] > 700 * S): show.dot(f, X[0], Y[0], 9, BLACK); show.dot(f, X[0], Y[0], 6.5, YELLOW if not c else WHITE); show.label(f, X[0] + 16 * S, Y[0] + 10 * S, place['town'], 30, WHITE, 640, min(1, draw * 1.5) if not c else 1)
        X, Y, _ = cam.to(here[None]); w = (62 + 92 * smooth((1.2 - cam.h) / 1.0)) * I_big(p.pic) / 1.2; show.sprite(f, p.pic, X[0], Y[0], w, p.track, 13 if near else 6)
        s.at = X[0], Y[0]
        if near:  # its lights: red on the left, green on the right, and the white flash
            c = p.track * RAD; r = np.array([math.cos(c), math.sin(c)]); fw = np.array([math.sin(c), -math.cos(c)]); wing = w * S * .46
            for side, col in ((-1, (60, 60, 255)), (1, (90, 230, 60))): e = np.array(s.at) + r * side * wing - fw * w * S * .07; show.dot(f, *e, 2.6, col)
            if (t % 1.2) < .09 or .18 < (t % 1.2) < .26:
                for side in (-1, 1): e = np.array(s.at) + r * side * wing - fw * w * S * .07; show.dot(f, *e, 5.5, WHITE)
    def look(s, show, cam, t): X, Y, _ = cam.to(vec(*s.p.pos(t))[None]); return X[0] - 200 * show.S, Y[0] - 80 * show.S
    def words(s, show, out, t):
        p = s.p; x = t - s.t0; a = smooth(x / .7); y = 560; km = p.left(t); m = p.minutes(km); show.tag(out, 90, y, 'You are following this plane', a)
        show.line(out, 90, y + 106, p.a['town'] + ' to', 46, WHITE, 520, a=a); big = show.fit(p.b['town'], 124, 660, 780); show.line(out, 86, y + 126 + big * .82, p.b['town'], big, WHITE, 780, a=a); y += 126 + big * .82
        who = ' '.join(v for v in (p.line, p.number) if v) or p.call; show.line(out, 90, y + 58, f'{who}, {p.what}', show.fit(f'{who}, {p.what}', 34, 660, 500), WHITE, 500, a=a)
        show.facts(out, 90, y + 116, [('Height', nf(p.height(t) / 10, 10) + ' m'), ('Speed', nf(p.kt * 1.852) + ' km/h'), ('Lands in', 'about ' + sky.roughly(m))], a, 215)
def I_big(n): return {'a320': .95, 'a321': 1.02, 'b737': .95, 'e190': .9, 'crj': .88, 'biz': .72, 'a330': 1.2, 'a340': 1.2, 'a350': 1.22, 'b777': 1.28, 'b787': 1.18, 'b747': 1.28, 'a380': 1.36, 'atr': .82, 'dash8': .88, 'light': .6, 'light_low': .6, 'heli': .62, 'glider': .74, 'balloon': .7}.get(n, 1)

class Rider(Scene):
    """Behind a station or satellite, with the ground passing below at its real speed."""
    cut = True
    def __init__(s, i, pic, secs=36, wide=760): s.i, s.pic, s.secs, s.wide = i, pic, secs, wide
    def path(s, show, t): s.sats = getattr(s, 'sats', None) or show.sats; return s.sats.where(s.i, t)  # the list it was picked from: a newer one counts differently
    def prepare(s, show, t):
        s.sun = vec(*sun(t)); a, _ = s.path(show, t); b, _ = s.path(show, t + s.secs); d = unit(b - a); km = (np.linalg.norm(a) - 1) * R; ahead = min(1900, 700 + km * 1.3) / R
        f = unit(a) * math.cos(ahead) + d * math.sin(ahead); la, lo = latlon(f); half = (min(2300, 900 + km * 1.6) + 7.7 * s.secs / 2) / 111.2; deg = max(.9, km / 480) / min(1, show.S) / 111.2; s.near = show.ground.make(float(la), float(lo), half, half / math.cos(min(70, abs(float(la))) * RAD), deg, t, .8); s.far = show.centred(float(lo))
        s.edge = half * 111.2 / R
    def camera(s, show, t):
        p, v = s.path(show, t); q, _ = s.path(show, t + 5); n = unit(p); d = unit(q - p - n * ((q - p) @ n)); side = np.cross(d, n); x = (t - s.t0) / s.secs; yaw = (-14 + 9 * x) * RAD; d = d * math.cos(yaw) + side * math.sin(yaw); C = p; tilt = s.tilt(np.linalg.norm(p)); return Cam(show.W, show.H, 1250 * show.S, 1150 * show.S, 400 * show.S).look(C, d * math.cos(tilt) - n * math.sin(tilt), n)
    def tilt(s, r): return math.acos(1 / r) + .06
    def layers(s, show, cam):
        c = vec((s.near.n + s.near.s) / 2, s.near.mid)
        return [(s.far, 1.), (s.near, lambda P, t: np.clip((s.edge * .93 - np.arccos(np.clip(P @ c, -1, 1))) / (s.edge * .25), 0, 1))]
    def over(s, show, f, cam, t):
        S = show.S; p = show.ink.pic(s.pic, round(s.wide * S), round(640 * S)); x = t - s.t0; X = (1270 + 14 * math.sin(x / 5.2)) * S - p.shape[1] / 2; Y = (470 + 9 * math.sin(x / 3.7)) * S - p.shape[0] / 2; put(f, shifted(p, X % 1, Y % 1), math.floor(X) - 1, math.floor(Y) - 1)
    def height(s, show, t): p, v = s.path(show, t); return (np.linalg.norm(p) - 1) * R, v * 3600, [float(q) for q in latlon(p)]
class Station(Rider):
    name = 'the space station'
    def prepare(s, show, t):
        super().prepare(show, t); s.turnsat = None
        dark = lambda u: (lambda p, q: p @ q < 0 and np.linalg.norm(p - (p @ q) * q) < 1)(s.path(show, u)[0], vec(*sun(u))); now = dark(t)
        for k in range(0, 5600, 10):
            if dark(t + k) != now: s.turnsat = t + k, now; break
    def words(s, show, out, t):
        a = smooth((t - s.t0) / .7); y = 520; km, v, at = s.height(show, t); where = show.below.at(*at); show.tag(out, 90, y, 'The space station is right now over', a); big = show.fit(sky.cap(where), 112, 720, 780); show.line(out, 87, y + 72 + big * .82, sky.cap(where), big, WHITE, 780, a=a); y += 72 + big * .82
        n = sum(c['at'] == 'ISS' for c in show.crew.get('list', [])); u, _ = s.path(show, t); y += 62
        if s.turnsat and s.turnsat[0] > t: m, sec = divmod(int(s.turnsat[0] - t), 60); show.line(out, 90, y, f"{'Sunrise' if s.turnsat[1] else 'Sunset'} for its crew in {m}:{sec:02}. They get 16 a day.", 34, WHITE, 500, a=a)
        show.facts(out, 90, y + 58, [('People on board', str(n)), ('Speed', nf(v / 10, 10) + ' km/h'), ('Height', nf(km) + ' km')], a, (250, 270))
class Named(Rider):
    """A satellite with a name that somebody gave it for fun."""
    name = 'a satellite with a funny name'
    def __init__(s, i, title, story, pic, secs=26): super().__init__(i, pic, secs, 620); s.title, s.story = title, story
    def words(s, show, out, t):
        a = smooth((t - s.t0) / .7); y = 500; km, v, at = s.height(show, t); show.tag(out, 90, y, getattr(s, 'tag', 'A real satellite with this name'), a); big = show.fit(s.title, 104, 700, 780); show.line(out, 87, y + 74 + big * .82, s.title, big, WHITE, 780, a=a); y += 74 + big * .82 + 56
        for l in s.story: show.line(out, 90, y, l, 32, WHITE, 480, a=a); y += 43
        show.facts(out, 90, y + 22, [('Over', sky.cap(show.below.at(*at))), ('Height', nf(km) + ' km')], a, 420)

class Rocket(Scene):
    name = 'the next rocket'
    def __init__(s, l, secs=24): s.l, s.secs = l, secs
    def prepare(s, show, t):
        l = s.l; s.h1 = show.h_for(.8 / show.S); s.sharp(show, l['lat'], l['lon'], s.h1, t); s.town = None; s.pic = {'Falcon 9': 'falcon', 'Falcon Heavy': 'heavy', 'Starship': 'starship', 'Electron': 'electron', 'Soyuz': 'soyuz', 'Long March': 'march', 'Ariane': 'ariane', 'Vulcan': 'ariane', 'Atlas': 'ariane'}.get(next((k for k in ('Falcon 9', 'Falcon Heavy', 'Starship', 'Electron', 'Soyuz', 'Long March', 'Ariane', 'Vulcan', 'Atlas') if l['n'].startswith(k)), ''), 'small')
    def camera(s, show, t): x = t - s.t0; return show.cam(s.l['lat'], s.l['lon'], s.h1 * (1.12 - .3 * x / s.secs), cy=620)
    def over(s, show, f, cam, t):
        S = show.S; X, Y, _ = cam.to(vec(s.l['lat'], s.l['lon'])[None])
        if s.town is None: c = s.camera(show, s.t0); s.town = show.pick_towns(c, 9, [(X[0] / S - 90, 0, X[0] / S + 520, Y[0] / S + 80)])
        show.draw_towns(f, cam, s.town, smooth((s.h1 * 1.6 - cam.h) / (s.h1 * .4))); r = (t % 2.4) / 2.4; k = f.copy() if False else None
        cv2.circle(f, (round(X[0] * 16), round(Y[0] * 16)), round((10 + 46 * r) * S * 16), tuple(int(c * (1 - r) + 40 * r) for c in YELLOW), max(1, round(3 * S * (1 - r))), cv2.LINE_AA, 4); show.dot(f, X[0], Y[0], 9, BLACK); show.dot(f, X[0], Y[0], 7, YELLOW)
        p = show.ink.pic(s.pic, round(420 * S), round(470 * S)); put(f, p, X[0] + 24 * S, Y[0] - p.shape[0] - 6 * S, smooth((s.h1 * 1.5 - cam.h) / (s.h1 * .3)))
    def look(s, show, cam, t): return 1, .25
    def words(s, show, out, t):
        l = s.l; a = smooth((t - s.t0) / .7); y = 520; w = max(0, l['t'] / 1000 - t); d, w = divmod(int(w), 86400); h, w = divmod(w, 3600); m, sec = divmod(w, 60); show.tag(out, 90, y, 'The next rocket lifts off in', a); clock = (f'{d} d ' if d else '') + f'{h:02}:{m:02}:{sec:02}'
        x = 87; size = 112 if d else 132
        for c in clock: q = show.ink.text('0', size, 780, 100)[2] / show.S if c.isdigit() else show.ink.text(c, size, 780, 100)[2] / show.S if c != ' ' else size * .2; p, b, wide = show.t(c, size, WHITE, 780); out.append((p, x * show.S + (q * show.S - wide) / 2 - 4, (y + 70 + size * .82) * show.S - b, a)); x += q
        y += 70 + size * .82; name = l['n'].split(' | ')[0].replace(' Block 5', ''); where = l['from'].split(', '); where = where[0].replace(' SFB', '').replace(' SFS', '') + ', ' + {"People's Republic of China": 'China', 'Russian Federation': 'Russia'}.get(where[-1], where[-1]); show.line(out, 90, y + 60, f'{name} from {where}', show.fit(f'{name} from {where}', 38, 700, 560), WHITE, 560, a=a); y += 112
        for z in wrap(show, first_sentence(l.get('what') or ''), 30, 640)[:3]: show.line(out, 90, y, z, 30, WHITE, 460, a=a); y += 41
def first_sentence(x): x = x.split(' - ')[0].strip(); i = x.find('. '); x = x[:i] if i > 0 else x.rstrip('.'); return x + '.' if x else ''
def wrap(show, x, size, wide, w=460):
    out, l = [], ''
    for word in x.split():
        if l and show.ink.text(l + ' ' + word, size, w, 100)[2] / show.S > wide: out.append(l); l = word
        else: l = (l + ' ' + word).strip()
    return out + [l] if l else out

class Everything(Scene):
    name = 'everything that circles the Earth'
    def __init__(s, secs=24, at=(25, 10)): s.secs, s.at = secs, at
    def prepare(s, show, t): s.a = s.b = None; s.sats = show.sats
    def camera(s, show, t): x = t - s.t0; return show.cam(s.at[0], s.at[1] + 1.1 * x, 3.4 - .5 * smooth(x / s.secs), cy=540)
    def over(s, show, f, cam, t):
        k = math.floor(t)
        if s.a is None or s.a[0] != k: s.a = s.b if s.b and s.b[0] == k else (k, s.sats.everywhere(k)); s.b = k + 1, s.sats.everywhere(k + 1)
        u = t - k; p = s.a[1] * (1 - u) + s.b[1] * u; x, y, see = cam.to(p); r2 = (p * p).sum(1); a = min(1, smooth((t - s.t0 + .2) / 2.2)); n = round(len(p) * a); ok = see & (r2 > .5) & (x > 2) & (x < show.W - 3) & (y > 2) & (y < show.H - 3); ok[n:] = False
        xi, yi = x[ok].astype(np.int32), y[ok].astype(np.int32); fx, fy = x[ok] - xi, y[ok] - yi; low = r2[ok] < 1.44; col = np.where(low[:, None], np.array([255, 255, 255]), np.array([90, 205, 255])).astype(np.float32); g = f
        for dx, dy, w in ((0, 0, (1 - fx) * (1 - fy)), (1, 0, fx * (1 - fy)), (0, 1, (1 - fx) * fy), (1, 1, fx * fy)): w = np.minimum(1, w * 1.7)[:, None]; g[yi + dy, xi + dx] = np.maximum(g[yi + dy, xi + dx], (g[yi + dy, xi + dx] * (1 - w) + col * w)).astype(np.uint8)
    def words(s, show, out, t):
        a = smooth((t - s.t0) / .7); y = 600; n = round(s.sats.n * min(1, smooth((t - s.t0 + .2) / 2.2))); show.tag(out, 90, y, 'On our map right now', a); show.line(out, 87, y + 72 + 108, nf(n), 132, WHITE, 780, a=a); y += 246
        for l in ('Each dot is a real satellite or an old rocket', 'stage, where it is at this very moment.'): show.line(out, 90, y, l, 32, WHITE, 480, a=a); y += 43

class Town(Scene):
    """A town and what is in the sky over it. Viewers can ask for it in the chat, or the stream picks one."""
    name = 'the sky over a town'
    def __init__(s, town, near, asked=False, secs=30): s.town_, s.near, s.asked, s.secs = town, near, asked, secs
    def prepare(s, show, t):
        n, c, la, lo = s.town_; s.h1 = show.h_for(.19 / show.S); s.sharp(show, la, lo, s.h1, t); s.town = None; s.c = vec(la, lo); at = s.t0_guess = t + s.secs / 2; q = [(earth.apart(p.pos(at), (la, lo)), p) for p in s.near if p.ft > 3000]; q = sorted([x for x in q if x[0] < 75], key=lambda x: x[0] - (25 if x[1].a and x[1].b else 0)); s.list = []
        for _, p in q:  # three that don't cover each other
            if len(s.list) < 3 and all(earth.apart(p.pos(at), o.pos(at)) > 11 for o in s.list): s.list.append(p)
        s.up = 0; e = show.sats.everywhere(t); d = e - s.c; dist = np.linalg.norm(d, axis=1); s.up = int(((d @ s.c) / np.maximum(dist, 1e-9) > math.sin(10 * RAD)).sum())
    def camera(s, show, t): x = t - s.t0; return show.cam(s.town_[2], s.town_[3], s.h1 * (1.1 - .16 * x / s.secs))
    def over(s, show, f, cam, t):
        S = show.S; X, Y, _ = cam.to(s.c[None]); a = smooth((s.h1 * 1.6 - cam.h) / (s.h1 * .4))
        if s.town is None: c = s.camera(show, s.t0); s.town = [i for i in show.pick_towns(c, 12, [(X[0] / S - 130, Y[0] / S - 60, X[0] / S + 250, Y[0] / S + 60), *[(X[0] / S - 40, Y[0] / S + k / show.km(c.h) / S - 8, X[0] / S + 40, Y[0] / S + k / show.km(c.h) / S * 1.18 + 26) for k in (25, 50)]]) if show.towns[i][0] != s.town_[0]]
        for km in (25, 50):
            r = km / show.km(cam.h); cv2.circle(f, (round(X[0] * 16), round(Y[0] * 16)), round(r * 16), (165, 165, 165), max(1, round(1.4 * S)), cv2.LINE_AA, 4); show.label(f, X[0], Y[0] + r + 8 * S, f'{km} km', 20, (225, 225, 225), 560, a, mid=True)
        mine = []
        for p in s.near:
            if p.ft < 800: continue
            x, y, ok = cam.to(vec(*p.pos(t))[None])
            if ok[0] and 640 * S < x[0] < show.W + 60 and -60 < y[0] < show.H + 60:
                n = next((i for i, q in enumerate(s.list[:3]) if q is p), None)
                if n is None: show.sprite(f, p.pic, x[0], y[0], 46 * I_big(p.pic), p.track, 6)
                else: mine.append((n, p, x[0], y[0]))
        show.draw_towns(f, cam, s.town, a * .85); show.dot(f, X[0], Y[0], 11, BLACK); show.dot(f, X[0], Y[0], 8, YELLOW); show.label(f, X[0] + 18 * S, Y[0] + 12 * S, s.town_[0], 34, WHITE, 680)
        for n, p, x, y in mine: show.sprite(f, p.pic, x, y, 88 * I_big(p.pic), p.track, 10); show.badge(f, x + 46 * S, y - 40 * S, str(n + 1), a)
    def words(s, show, out, t):
        a = smooth((t - s.t0) / .7); y = 400; n, c, *_ = s.town_; show.tag(out, 90, y, 'A viewer wants to see the sky around' if s.asked else 'In the sky around this town right now', a); big = show.fit(n, 112, 660, 780); show.line(out, 87, y + 72 + big * .82, n, big, WHITE, 780, a=a); y += 72 + big * .82 + 40
        for i, p in enumerate(s.list[:3]):
            b = smooth((t - s.t0 - .5 - i * .5) / .6); y += 34; out.append((show.ink.pics[('badge', str(i + 1))], 90 * show.S, (y - 27) * show.S, b)) if ('badge', str(i + 1)) in show.ink.pics else None; l = f"{p.a['town']} to {p.b['town']}" if p.a and p.b else sky.cap(' '.join(v for v in (p.line, p.what) if v)); show.line(out, 138, y, l, show.fit(l, 34, 620, 600), WHITE, 600, a=b); y += 36; km = earth.apart(p.pos(t), s.town_[2:4]); show.line(out, 138, y, f"{(p.line + ', ') if p.line and p.a and p.b else ''}{nf(p.height(t) / 100, 100)} m high, {nf(km)} km away", 27, DIM, 460, a=b); y += 14
        if not s.list: y += 34; show.line(out, 90, y, 'No plane near it at this moment.', 34, WHITE, 500, a=a)
        show.line(out, 90, y + 62, f'And {nf(s.up)} satellites above its horizon.', 32, WHITE, 520, a=a); show.chat and show.line(out, 90, y + 108, 'Want yours? Type your town in the chat.', 32, YELLOW, 600, a=a)

class Fly:
    """From the camera of one scene to that of the next, up and down again."""
    def __init__(s, a, b, show): s.a, s.b = a, b; A = a.end(show); B = b.camera(show, b.t0); s.A, s.B = A, B; w = math.acos(max(-1, min(1, float(unit(A.C) @ unit(B.C))))); s.secs = 3.2 + 1.6 * w; s.top = max(A.h, B.h, min(3.4, .25 + 2.2 * w))
    def camera(s, show, x):
        k = smooth(x / s.secs); la, lb, lt = math.log(s.A.h), math.log(s.B.h), math.log(s.top); base = la + (lb - la) * k; h = math.exp(base + (lt - max(la, lb)) * math.sin(math.pi * k) ** 1.0 * 1.0 if lt > max(la, lb) else base); v = slerp(unit(s.A.C), unit(s.B.C), smooth(k)); a, b = latlon(v); c = show.cam(float(a), float(b), h, cy=(s.A.cy + (s.B.cy - s.A.cy) * k) / show.S); return c

class Program:
    """Scenes one after the other. Between two that look straight down the camera flies, the others are faded over."""
    FADE = .9
    def __init__(s, show, scenes, t0):
        s.show, s.parts = show, []; t = t0
        for i, sc in enumerate(scenes):
            sc.t0 = t; sc.next = 'Next: ' + scenes[(i + 1) % len(scenes)].name; s.parts.append([t, t + sc.secs, sc, None]); t += sc.secs
            if i + 1 < len(scenes) and not sc.cut and not scenes[i + 1].cut:  # how long the flight takes is only known when both are ready: a rough guess that both keep to
                t += 5.
        s.end = t; s.ready = set()
    def get(s, i):
        sc = s.parts[i][2]
        if i not in s.ready: sc.begin(s.parts[i][0]); sc.prepare(s.show, s.parts[i][0]); s.ready.add(i)
        return sc
    def which(s, t): return next(k for k in range(len(s.parts) - 1, -1, -1) if s.parts[k][0] <= t + 1e-6)  # from the end: after weeks there are many thousand
    def one(s, sc, t, words=True):
        show = s.show; cam = sc.camera(show, t); f = show.eye.paint(cam, sc.layers(show, cam), vec(*sun(t))); sc.over(show, f, cam, t); out = []
        if not words: return f, None
        sc.words(show, out, t); k = smooth((getattr(sc, 'till', sc.t0 + sc.secs) - t) / .5); out = [(p, x, y, a * k) for p, x, y, a in out] if k < 1 and not sc.cut else out
        look = sc.look(show, cam, t); show.frame(out, t, sc.next, look); return f, out
    def frame(s, t):
        i = s.which(t); a, b, sc, _ = s.parts[i]; show = s.show
        if t < b or i + 1 == len(s.parts):
            sc = s.get(i); before = i and (sc.cut or s.parts[i - 1][2].cut); key = None if t - sc.t0 < 2.5 or b - t < .7 else (i, math.floor(t * 4)); f, out = s.one(sc, t, key is None or key != show.layer.key)
            if out is not None: show.layer.set(out, key)
            u = (t - a) / s.FADE
            if before and u < 1 and out is not None: show.layer.set([(p, x, y, k * (1 if y > 960 * show.S or y < 130 * show.S else smooth(u * 2 - 1))) for p, x, y, k in out], None)  # the old words go before the new ones come
            f = show.layer.over(f)
            if before and u < 1:
                old = s.get(i - 1); g, o2 = s.one(old, t); show.layer2.set([(p, x, y, k * (1 if y > 960 * show.S or y < 130 * show.S else 1 - smooth(u * 2))) for p, x, y, k in o2], None); g = show.layer2.over(g); f = cv2.addWeighted(f, smooth(u), g, 1 - smooth(u), 0)
            return f
        A, B = s.get(i), s.get(i + 1)
        if s.parts[i][3] is None: s.parts[i][3] = Fly(A, B, show)
        fly = s.parts[i][3]; fly.secs = s.parts[i + 1][0] - b; x = t - b; cam = fly.camera(show, x); k = x / fly.secs; L = [(show.centred(cam.lon), 1.)]
        for q in (A, B):
            if q.tex is not None and (q is A) == (k < .5): w = smooth((q.h_far - cam.h) / (q.h_far * .35)); L += [(q.tex, w)] if w > 0 else []
        f = show.eye.paint(cam, L, vec(*sun(t))); m = smooth((k - .40) / .2)
        if m <= 0: A.over(show, f, cam, t)
        elif m >= 1: B.over(show, f, cam, t)
        else: g = f.copy(); A.over(show, f, cam, t); B.over(show, g, cam, t); f = cv2.addWeighted(g, m, f, 1 - m, 0)
        out = []; show.frame(out, t, B.next.replace(B.next, 'Next: ' + B.name), (1, -.2)); show.layer.set(out, None); return show.layer.over(f)
