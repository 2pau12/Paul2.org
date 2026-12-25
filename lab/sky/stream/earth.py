"""The Earth as one sees it from above, drawn by the processor alone: a camera, pictures of the ground, day and night as they are now."""
import json, math, os, numpy as np, cv2
R = 6371.0; RAD = math.pi / 180
def vec(lat, lon):
    lat = np.asarray(lat, float) * RAD; lon = np.asarray(lon, float) * RAD; c = np.cos(lat)
    return np.stack([c * np.cos(lon), c * np.sin(lon), np.sin(lat)], -1)
def latlon(v):
    v = np.asarray(v); return np.arctan2(v[..., 2], np.hypot(v[..., 0], v[..., 1])) / RAD, np.arctan2(v[..., 1], v[..., 0]) / RAD
def unit(v): return v / np.linalg.norm(v)
def slerp(a, b, s):
    w = math.acos(max(-1, min(1, float(a @ b)))); return a if w < 1e-9 else (math.sin((1 - s) * w) * a + math.sin(s * w) * b) / math.sin(w)
def apart(a, b): return R * math.acos(max(-1, min(1, float(vec(*a) @ vec(*b)))))
def arc(a, b, n=64):
    p, q = vec(*a), vec(*b); return np.array([slerp(p, q, i / n) for i in range(n + 1)])
def smooth(x): x = min(1, max(0, x)); return x * x * (3 - 2 * x)

def sun(t):  # t: seconds since 1970 -> the place where the Sun stands straight overhead
    d = t / 86400 - 10957.5; g = (357.529 + .98560028 * d) * RAD; q = 280.459 + .98564736 * d
    l = (q + 1.915 * math.sin(g) + .020 * math.sin(2 * g)) * RAD; e = 23.439 * RAD
    ra = math.atan2(math.cos(e) * math.sin(l), math.cos(l)) / RAD; dec = math.asin(math.sin(e) * math.sin(l)) / RAD
    gmst = (280.46061837 + 360.98564736629 * d) % 360; return dec, (ra - gmst + 540) % 360 - 180

class Cam:
    """C: where it is, in Earth radii. r, u, f: right, up, forward. F: focal length in pixels. cx, cy: where on the screen it looks."""
    def __init__(s, W, H, F, cx, cy): s.W, s.H, s.F, s.cx, s.cy = W, H, F, cx, cy
    def down(s, lat, lon, h, turn=0.):
        n = vec(lat, lon); e = np.array([-math.sin(lon * RAD), math.cos(lon * RAD), 0]); nn = np.cross(n, e); a = turn * RAD
        s.C = n * (1 + h); s.f = -n; s.u = nn * math.cos(a) + e * math.sin(a); s.r = np.cross(s.f, s.u); s.lat, s.lon, s.h = lat, lon, h; return s
    def look(s, C, f, up):
        s.C = C; s.f = unit(f); s.r = unit(np.cross(s.f, up)); s.u = np.cross(s.r, s.f); a, b = latlon(C); s.lat, s.lon, s.h = float(a), float(b), float(np.linalg.norm(C) - 1); return s
    def to(s, v):  # points (n, 3) in Earth radii -> x, y, seen
        d = np.atleast_2d(v) - s.C; z = d @ s.f; zz = np.where(z > 1e-6, z, 1e-6); x = s.cx + s.F * (d @ s.r) / zz; y = s.cy - s.F * (d @ s.u) / zz
        b = -(d @ s.C); a = (d * d).sum(-1); c = s.C @ s.C - 1; disc = b * b - a * c; hid = (disc > 0) & (b > 0) & ((b - np.sqrt(np.maximum(disc, 0))) / a < 1 - 2e-4); return x, y, (z > 1e-6) & ~hid

class Tex:
    """A piece of the Earth as a picture: lon to the right, lat down, both in equal steps."""
    def __init__(s, im, w, e, so, n): s.im, s.w, s.e, s.s, s.n = im, w, e, so, n; s.h, s.wd = im.shape[:2]; s.kx, s.ky = s.wd / (e - w), s.h / (n - so); s.mid = (w + e) / 2; s.km = 111.2 / s.ky
    def px(s, lat, lon): return ((np.asarray(lon) - s.mid + 540) % 360 - 180 + s.mid - s.w) * s.kx, (s.n - np.asarray(lat)) * s.ky

class Ground:
    """Where the pictures come from: folders of squares, or two pictures of the whole Earth."""
    def __init__(s, root):
        s.root = root; s.kept = {}; s.meta = json.load(open(root + '/meta.json')); s.lines = np.load(root + '/lines.npz', allow_pickle=True); s.border = list(s.lines['border']); s.coast = list(s.lines['coast'])
        s.whole = {}
    def take(s, kind, w, e, so, n, deg):  # a rectangle in degrees, one pixel at most deg
        if kind not in s.whole and os.path.exists(f'{s.root}/{kind}.jpg'): s.whole[kind] = cv2.imread(f'{s.root}/{kind}.jpg')
        lv = [l for l in s.meta.get('levels', []) if l['deg'] <= deg * 1.9] ; l = max(lv, key=lambda l: l['deg']) if lv else (min(s.meta['levels'], key=lambda l: l['deg']) if s.meta.get('levels') else None)
        if l is None or l['deg'] > 360 / s.whole[kind].shape[1] * .9:
            im = s.whole[kind]; k = im.shape[1] / 360; return s._cut(lambda x0, x1, y0, y1: np.take(im[y0:y1], range(x0, x1), axis=1, mode='wrap'), k, im.shape[0], w, e, so, n)
        k = 1 / l['deg']; T = l['size']; cols = round(360 * k / T)
        def get(x0, x1, y0, y1):
            out = np.zeros((y1 - y0, x1 - x0, 3), np.uint8)
            for ty in range(y0 // T, (y1 - 1) // T + 1):
                for tx in range(x0 // T, (x1 - 1) // T + 1):
                    p = f"{s.root}/{kind}/{l['name']}/{ty}_{tx % cols}.webp"
                    im = s.kept.get(p)
                    if im is None:
                        im = s.coarse(kind, ty, tx % cols, T) if not os.path.exists(p) else cv2.imread(p); s.kept[p] = im
                        while len(s.kept) > 40: s.kept.pop(next(iter(s.kept)))
                    a, b = max(y0, ty * T), min(y1, ty * T + T); c, d = max(x0, tx * T), min(x1, tx * T + T); out[a - y0:b - y0, c - x0:d - x0] = im[a - ty * T:b - ty * T, c - tx * T:d - tx * T]
            return out
        return s._cut(get, k, round(180 * k), w, e, so, n)
    def coarse(s, kind, ty, tx, T):  # a square of the open sea isn't kept: a quarter of its size is enough
        im = cv2.imread(f"{s.root}/{kind}/m2000/{ty // 4}_{tx // 4}.webp"); q = T // 4; a, b = ty % 4 * q, tx % 4 * q; return cv2.resize(im[a:a + q, b:b + q], (T, T), interpolation=cv2.INTER_CUBIC)
    def _cut(s, get, k, H, w, e, so, n):
        x0, x1 = math.floor((w + 180) * k) - 2, math.ceil((e + 180) * k) + 2; y0, y1 = max(0, math.floor((90 - n) * k) - 2), min(H, math.ceil((90 - so) * k) + 2); return get(x0, x1, y0, y1), (x0 / k - 180, x1 / k - 180, 90 - y1 / k, 90 - y0 / k)
    def make(s, lat, lon, half_lat, half_lon, deg, t, lines=1.):  # deg: degrees of latitude in one pixel
        n, so = min(90, lat + half_lat), max(-90, lat - half_lat); half_lon = min(180, half_lon); w, e = lon - half_lon, lon + half_lon; c = max(.2, math.cos(min(80, abs(lat)) * RAD)) if half_lon < 180 else 1
        wd, h = round((e - w) / deg * c), round((n - so) / deg); im = np.empty((h, wd, 3), np.uint8); step = 512
        for y in range(0, h, step): m = min(h, y + step); im[y:m] = s.strip(w, e, n - m / h * (n - so), n - y / h * (n - so), wd, m - y, deg, t)  # piece by piece, so that it needs little memory
        s.kept.clear(); s.whole.clear(); tex = Tex(im, w, e, so, n)
        if lines: s.draw(tex, lines)
        return tex
    def strip(s, w, e, so, n, wd, h, deg, t):
        out = []
        for kind in ('day', 'night'):
            im, (a, b, d, u) = s.take(kind, w, e, so, n, deg); k = im.shape[1] / (b - a), im.shape[0] / (u - d); zoom = wd / ((e - w) * k[0])
            M = np.float32([[(e - w) / wd * k[0], 0, (w - a) * k[0]], [0, (n - so) / h * k[1], (u - n) * k[1]]]); out.append(cv2.warpAffine(im, M, (wd, h), flags=(cv2.INTER_CUBIC if zoom > 1 else cv2.INTER_LINEAR) | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)); del im
        day, night = out; del out
        g = 16; yy, xx = np.mgrid[0:h + g:g, 0:wd + g:g].astype(np.float32); V = vec(n - yy / h * (n - so), w + xx / wd * (e - w)); q = V @ vec(*sun(t)); alt = np.degrees(np.arcsin(np.clip(q, -1, 1)))
        full = lambda a: cv2.warpAffine(a.astype(np.float32), np.float32([[1 / g, 0, 0], [0, 1 / g, 0]]), (wd, h), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)
        k = np.clip((alt + 7) / 11, 0, 1); k = k * k * (3 - 2 * k); lit = .46 + .54 * np.clip(q, 0, 1) ** .55; noise = np.random.default_rng(1).random((h, wd), np.float32); grey = lambda x: cv2.cvtColor((full(x) * 255 + noise).clip(0, 255).astype(np.uint8), cv2.COLOR_GRAY2BGR)
        day = s.tone(day); nightly = cv2.add(cv2.multiply(day, (.216, .16, .128, 0)), s.glow(night))
        return cv2.add(cv2.multiply(day, grey(k * lit), scale=1 / 255), cv2.multiply(nightly, grey(1 - k), scale=1 / 255))
    def tone(s, im):  # a little more contrast, the sea darker and calmer
        x = np.arange(256) / 255; c = np.clip((x - .02) * 1.12, 0, 1) ** .92; lut = np.stack([np.clip(c * k * 255, 0, 255) for k in (.92, .96, .98)], -1).astype(np.uint8).reshape(1, 256, 3); return cv2.LUT(im, lut)
    def glow(s, im):
        x = np.arange(256) / 255; c = np.clip((x - .09) * 1.25, 0, 1) ** .85; lut = np.stack([np.clip(c * k * 255, 0, 255) for k in (.74, .96, 1.12)], -1).astype(np.uint8).reshape(1, 256, 3); return cv2.LUT(im, lut)
    def draw(s, tex, k):
        over = tex.im.copy(); th = max(1, round(1.5 * k)); w = tex.e - tex.w
        for group, col in ((s.border, (235, 235, 235)),):
            for L in group:
                x = (L[:, 0] - tex.mid + 540) % 360 - 180 + tex.mid; cut = np.nonzero(np.abs(np.diff(x)) > 180)[0] + 1
                for part, y in zip(np.split(x, cut), np.split(L[:, 1], cut)):
                    if len(part) < 2 or part.max() < tex.w or part.min() > tex.e or y.max() < tex.s or y.min() > tex.n: continue
                    p = np.stack([(part - tex.w) * tex.kx, (tex.n - y) * tex.ky], -1); cv2.polylines(over, [np.round(np.clip(p, -2e4, 4e4) * 16).astype(np.int32)], False, col, th, cv2.LINE_AA, 4)
        cv2.addWeighted(over, .34, tex.im, .66, 0, tex.im)

class Eye:
    """Draws what a camera sees of the ground."""
    G = 8
    def __init__(s, W, H, S): s.W, s.H, s.S = W, H, S; g = s.G; s.gx, s.gy = [a.astype(np.float32) for a in np.meshgrid(np.arange(0, W + g + 1, g), np.arange(0, H + g + 1, g))]
    def up(s, a):  # from the coarse grid to every pixel
        g = s.G; b = cv2.warpAffine(a.astype(np.float32), np.float32([[1 / g, 0, 0], [0, 1 / g, 0]]), (s.W, s.H), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE); return b
    def sample(s, tex, x, y, a, b):  # rows a to b
        g = s.G; M = np.float32([[1 / g, 0, 0], [0, 1 / g, a / g]]); u, v = [cv2.warpAffine((c - .5).astype(np.float32), M, (s.W, b - a), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE) for c in (x, y)]; return cv2.remap(tex.im, u, v, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    def blend(s, out, tex, at, w):
        some = np.nonzero((w > 0).any(1))[0]; part = np.nonzero((w < 1).any(1))[0]
        if not len(some): return out
        a = max(0, (int(some[0]) - 1) * s.G); b = min(s.H, (int(part[-1]) + 1) * s.G) if len(part) else 0; m = s.sample(tex, *at, a, s.H)
        if b > a: k = s.up(w)[a:b]; m[:b - a] = cv2.blendLinear(m[:b - a], out[a:b], k, 1 - k)
        out[a:] = m; return out
    def rays(s, cam):
        x = (s.gx - cam.cx) / cam.F; y = -(s.gy - cam.cy) / cam.F; d = cam.f + x[..., None] * cam.r + y[..., None] * cam.u; a = (d * d).sum(-1); b = d @ cam.C; c = cam.C @ cam.C - 1; disc = b * b - a * c
        t = (-b - np.sqrt(np.maximum(disc, 0))) / a; P = cam.C + t[..., None] * d; rho = np.sqrt(np.maximum(cam.C @ cam.C - b * b / a, 0)); rho = np.where(b < 0, rho, 9); P /= np.linalg.norm(P, axis=-1, keepdims=True); return P, rho, t
    def paint(s, cam, layers, sunv=None, haze=None):  # layers: [(texture, weight)], the last one on top
        P, rho, t = s.rays(cam); lat, lon = latlon(P); out = None
        for tex, w in layers:
            if np.isscalar(w) and w <= 0: continue
            if not np.isscalar(w): out = s.blend(out, tex, tex.px(lat, lon), w(P, t)); continue
            top = s.H
            if not np.isscalar(layers[-1][1]) and tex is not layers[-1][0]:  # rows that the picture on top covers anyway aren't drawn
                free = np.nonzero((layers[-1][1](P, t) < 1).any(1))[0]; top = min(s.H, (int(free[-1]) + 1) * s.G) if len(free) else 0
            x, y = tex.px(lat, lon); m = s.sample(tex, x, y, 0, top)
            if top < s.H: m = np.vstack([m, np.zeros((s.H - top, s.W, 3), np.uint8)])
            if out is None: out = m
            else: out = m if w >= 1 else cv2.addWeighted(m, w, out, 1 - w, 0)
        if rho.max() > .985:  # the edge of the Earth and its air
            D = math.sqrt(max(1e-6, cam.C @ cam.C - 1)); px = cam.F / D; sv = sunv if sunv is not None else vec(0, 0); day = np.clip((P @ sv + .12) / .35, 0, 1); e = rho - 1; thick = max(.006, 3 / px)
            hit = np.clip(-e * px + .5, 0, 1); air = np.where(e > 0, np.exp(-np.maximum(e, 0) / thick), np.exp(np.minimum(e, 0) / (thick * 3.2)) * .62 + np.exp(np.minimum(e, 0) / (thick * .4)) * .38) * (.12 + .88 * day)
            H = s.up(np.clip(-e * px + .5, -4, 5)); H = np.clip(H, 0, 1); a8 = cv2.cvtColor((H * 255).astype(np.uint8), cv2.COLOR_GRAY2BGR); out = cv2.multiply(out, a8, scale=1 / 255)
            A = s.up(air); out = cv2.add(out, cv2.merge([(A * k).astype(np.uint8) for k in (205, 138, 74)]))
        return out
