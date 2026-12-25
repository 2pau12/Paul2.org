"""Planes from their published sizes. x runs from the nose to the tail, y along the wings, z up."""
import math
import os
import tempfile

from PIL import Image, ImageDraw

from kit import Matrix, Vector, _put, ball, bmesh, box, foil, lathe, painted, plain, rod, rot

SKIN = (0.70, 0.71, 0.72)


def wing_grey():
    return plain('wing', (0.44, 0.46, 0.49), rough=0.42, coat=0.2, noise=0.05, scale=0.4)


def paint():
    return plain('paint', SKIN, rough=0.3, coat=0.5)


def steel():
    return plain('steel', (0.70, 0.71, 0.73), metal=1, rough=0.22)


def black():
    return plain('black', (0.015, 0.016, 0.018), rough=0.35)


# ---------- the body ----------
def smooth(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


class Hull:
    """length, width, height, where the nose and the tail begin; the picture on it is drawn in metres and degrees."""

    def __init__(self, L, w, h, nose, tail, droop=0.12, rise=0.32, end=0.10, sharp=0.52, hump=None, skin=SKIN, belly=None):
        self.L, self.w, self.h, self.nose, self.tail = L, w / 2, h / 2, nose, tail
        self.droop, self.rise, self.end, self.sharp, self.hump = droop, rise, end, sharp, hump
        self.px = 60 if L < 45 else 40
        self.im = Image.new('RGB', (round(L * self.px), 1440), self._c(skin))
        self.d = ImageDraw.Draw(self.im)
        if belly:
            self.band(0, L, 205, 335, belly)

    @staticmethod
    def _c(c):
        return tuple(round(255 * (12.92 * v if v < 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055)) for v in c)

    def size(self, x):
        """half width, half height and middle of the body at x"""
        if x < self.nose:
            t = 1 - x / self.nose
            k = max(0.0, 1 - t ** 2.0) ** self.sharp
        elif x > self.tail:
            t = (x - self.tail) / (self.L - self.tail)
            k = 1 - (1 - self.end) * (t ** 1.55 * 0.72 + t ** 2.6 * 0.28)
        else:
            k = 1
        z = -self.droop * self.h * 2 * (1 - smooth(0, self.nose * 1.05, x)) ** 1.6
        if x > self.tail:
            z += self.rise * self.h * 2 * ((x - self.tail) / (self.L - self.tail)) ** 1.5
        w, h = self.w * k, self.h * k
        if self.hump:
            a, b, c, up = self.hump
            q = smooth(0.4, a, x) * (1 - smooth(b, c, x)) * up
            h += q / 2
            z += q / 2
        return max(w, 0.004), max(h, 0.004), z

    def at(self, x, deg, out=0.0):
        w, h, z = self.size(x)
        a = math.radians(deg)
        return Vector((x, math.cos(a) * (w + out), z + math.sin(a) * (h + out)))

    # drawing on it: deg 0 = straight to one side, 90 = top; everything is mirrored to the other side
    def _p(self, x, deg):
        return x * self.px, (deg % 360) / 360 * self.im.height

    def poly(self, pts, colour, line=None):
        for m in (False, True):
            q = [self._p(x, 180 - a if m else a) for x, a in pts]
            for s in (0, self.im.height, -self.im.height):
                p = [(x, y + s) for x, y in q]
                self.d.polygon(p, fill=self._c(colour) if colour else None, outline=self._c(line) if line else None)

    def band(self, a, b, lo, hi, colour):
        self.poly([(a, lo), (b, lo), (b, hi), (a, hi)], colour)

    def windows(self, a, b, deg, step=0.533, w=0.24, h=0.36, skip=()):
        x = a
        while x < b:
            if not any(p < x < q for p, q in skip):
                t = math.degrees(h / 2 / self.h)
                self.poly([(x + dx * w / 2, deg + dy * t) for dx, dy in ((-1, -.5), (-.6, -1), (.6, -1), (1, -.5), (1, .5), (.6, 1), (-.6, 1), (-1, .5))], (0.012, 0.014, 0.018))
            x += step

    def door(self, x, lo, hi, w=0.85):
        for a, b in (((x, lo), (x + w, lo)), ((x + w, lo), (x + w, hi)), ((x + w, hi), (x, hi)), ((x, hi), (x, lo))):
            for m in (False, True):
                p = [self._p(q[0], 180 - q[1] if m else q[1]) for q in (a, b)]
                self.d.line(p, fill=self._c((0.20, 0.21, 0.22)), width=max(2, self.px // 22))

    def build(self, n=120, xs=None):
        f = os.path.join(tempfile.mkdtemp(), 'skin.png')
        self.im.save(f)
        xs = xs or [self.nose * (i / 34) ** 2 for i in range(34)]
        x = max(xs[-1] + 0.01, self.nose)
        while x < self.L - 0.001:
            xs.append(x)
            x += 0.5
        xs.append(self.L)
        bm = bmesh.new()
        uv = bm.loops.layers.uv.new('UVMap')
        rows = [[bm.verts.new(self.at(x, k / n * 360)) for k in range(n)] for x in xs]
        for i in range(len(xs) - 1):
            for k in range(n):
                q = (k + 1) % n
                fc = bm.faces.new((rows[i][k], rows[i][q], rows[i + 1][q], rows[i + 1][k]))
                for c, (s, t) in zip(fc.loops, ((i, k), (i, k + 1), (i + 1, k + 1), (i + 1, k))):
                    c[uv].uv = (xs[s] / self.L, 1 - t / n)
        bm.faces.new(rows[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return _put('hull', bm, painted('skin', f, rough=0.32, coat=0.45), smooth=True, angle=50)


# ---------- wings ----------
def outline(c, t, n=18, camber=0.018):
    """A wing cut open: chord c, thickness t of the chord. From the back over the top to the front and back below."""
    up, lo = [], []
    for i in range(n + 1):
        x = 0.5 * (1 - math.cos(math.pi * i / n))
        y = 5 * t * (0.2969 * math.sqrt(x) - 0.126 * x - 0.3516 * x ** 2 + 0.2843 * x ** 3 - 0.1036 * x ** 4)
        m = camber * 4 * x * (1 - x)
        up.append((x * c, (m + y) * c))
        lo.append((x * c, (m - y) * c))
    return up[::-1] + lo[1:-1]


def skin(cuts, material, both=True, upright=False):
    """cuts: (y, front edge x, back edge x, z, thickness). upright: a fin, y counts upwards."""
    out = []
    for s in (1, -1) if both and not upright else (1,):
        bm = bmesh.new()
        rows = []
        for y, a, b, z, t in cuts:
            o = outline(b - a, t, camber=0 if upright else 0.018)
            rows.append([bm.verts.new((a + p, q, y) if upright else (a + p, s * y, z + q)) for p, q in o])
        n = len(rows[0])
        for u, v in zip(rows, rows[1:]):
            for k in range(n):
                q = (k + 1) % n
                bm.faces.new((u[k], u[q], v[q], v[k]))
        bm.faces.new(rows[-1])
        bm.faces.new(rows[0])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        out.append(_put('wing', bm, material, smooth=True, angle=32))
    return out


def lines(cuts, parts, material, up=True):
    """Thin dark joints of flaps and rudders. parts: (y from, y to, share of the chord)"""
    def edge(y, f):
        for p, q in zip(cuts, cuts[1:]):
            if p[0] <= y <= q[0]:
                t = (y - p[0]) / (q[0] - p[0])
                a, b, z, h = (p[i] + (q[i] - p[i]) * t for i in (1, 2, 3, 4))
                c = b - a
                thick = 5 * h * (0.2969 * math.sqrt(f) - 0.126 * f - 0.3516 * f * f + 0.2843 * f ** 3 - 0.1036 * f ** 4)
                return Vector((a + c * f, y, z + (0.018 * 4 * f * (1 - f) + (thick if up else -thick)) * c))
        raise ValueError(y)
    for s in (1, -1):
        for a, b, f in parts:
            n = 6
            p = [edge(a + (b - a) * i / n, f) for i in range(n + 1)]
            p = [Vector((v.x, v.y * s, v.z)) for v in p]
            for u, v in zip(p, p[1:]):
                rod(u, v, 0.035, material, n=6)
            for y in (a, b):
                u, v = edge(y, f), edge(y, 0.985)
                rod((u.x, u.y * s, u.z), (v.x, v.y * s, v.z), 0.03, material, n=6)


def fan_engine(at, l, d, cowl=None, lip=None, core=0.52, chevrons=False):
    """A jet engine in its housing."""
    x, y, z = at
    m = Matrix.Translation(at)
    r = d / 2
    cowl = cowl or paint()
    lip = lip or steel()
    lathe([(0.10 * l, r * 0.80), (0.03 * l, r * 0.83), (0.0, r * 0.90), (0.025 * l, r * 0.955), (0.06 * l, r * 0.975)], lip, m)
    lathe([(0.06 * l, r * 0.975), (0.18 * l, r), (0.42 * l, r * 1.0), (0.66 * l, r * 0.93), (0.80 * l, r * 0.83), (0.79 * l, r * 0.79), (0.6 * l, r * 0.80)], cowl, m)
    lathe([(0.10 * l, r * 0.80), (0.2 * l, r * 0.80), (0.201 * l, 0.01)], black(), m)
    lathe([(0.12 * l, 0.005), (0.15 * l, r * 0.13), (0.20 * l, r * 0.24)], plain('spinner', (0.30, 0.31, 0.32), rough=0.4), m)
    blade = plain('blade', (0.16, 0.17, 0.19), metal=0.8, rough=0.3)
    for k in range(22):
        a = k / 22 * math.tau
        rod(m @ Vector((0.185 * l, r * 0.2 * math.cos(a), r * 0.2 * math.sin(a))), m @ Vector((0.175 * l, r * 0.79 * math.cos(a + 0.12), r * 0.79 * math.sin(a + 0.12))), 0.018 * r, blade, 0.05 * r, n=6)
    lathe([(0.55 * l, r * core * 1.25), (0.80 * l, r * core * 1.15), (0.98 * l, r * core * 0.86), (0.97 * l, r * core * 0.80), (0.8 * l, r * core * 0.8)], plain('core', (0.30, 0.28, 0.26), metal=0.9, rough=0.35), m)
    lathe([(0.8 * l, r * core * 0.6), (0.98 * l, r * core * 0.5), (1.12 * l, 0.01)], plain('cone', (0.20, 0.17, 0.15), metal=0.9, rough=0.4), m)
    return x + l


def pylon(at, l, d, wing_z, wing_x, w=0.34):
    x, y, z = at
    from kit import loft
    top = lambda a, b, zz, k: [(a, y - w * k, zz), (a + (b - a) * 0.12, y, zz), (a, y + w * k, zz), (b, y + w * k * 0.4, zz), (b, y - w * k * 0.4, zz)]
    loft([top(x + l * 0.18, x + l * 1.0, z + d * 0.40, 1), top(x + l * 0.42, x + l * 1.25, z + d * 0.62, 1), top(wing_x + 0.2, wing_x + l * 0.75, wing_z, 0.8)], paint(), smooth=False)


def dihedral(y, z0, deg, y0=0):
    return z0 + (y - y0) * math.tan(math.radians(deg))


def airliner(L, w, h, nose, tail, wing, z, dih, engines, stab, fin, rows, doors, cockpit, tip=None, belly=None, hump=None, black_mask=False, rise=0.32, raked=False, engine_colour=None, flaps=True, sweep=1.0):
    """wing: (y, front, back, thickness) from the body to the tip. engines: (y, front x, length, diameter). stab, fin: the same for the tail."""
    H = Hull(L, w, h, nose, tail, hump=hump, rise=rise)
    H.band(0, L, 215, 325, (0.50, 0.52, 0.55))
    for r in rows:
        H.windows(*r[:3], **(r[3] if len(r) > 3 else {}))
    for x, lo, hi, *q in doors:
        H.door(x, lo, hi, *(q or []))
    a, b, lo, hi = cockpit
    glass = (0.010, 0.012, 0.016)
    if black_mask:
        H.poly([(a - 0.25, hi + 2), (a + 0.02, lo - 1), (b * 0.75 + a * 0.25, lo - 8), (b + 0.25, lo - 8), (b + 0.45, lo + 10), (b, hi - 6), (a + 0.4, 91)], glass)
    c = b - a
    H.poly([(a, 88), (a + 0.12 * c, lo + 5), (a + 0.40 * c, lo + 1), (a + 0.52 * c, 88)], glass)
    H.poly([(a + 0.44 * c, lo + 1), (a + 0.70 * c, lo - 2), (a + 0.74 * c, hi - 6), (a + 0.52 * c, hi)], glass)
    H.poly([(a + 0.74 * c, lo - 2), (a + c, lo + 3), (a + 0.95 * c, hi - 12), (a + 0.78 * c, hi - 7)], glass)
    H.build()
    g = wing_grey()
    cuts = [(y, p, q, dihedral(y, z, dih, w / 2), t) for y, p, q, t in wing]
    skin(cuts, g)
    if flaps:
        k = plain('joint', (0.13, 0.14, 0.15), rough=0.6)
        ys = [c[0] for c in cuts]
        inner, end = max(ys[0], w / 2) + 0.3, ys[-2] if raked else ys[-1]
        lines(cuts, [(inner, end * 0.36, 0.74), (end * 0.38, end * 0.72, 0.74), (end * 0.75, end * 0.96, 0.76)], k)
        lines(cuts, [(inner, end * 0.72, 0.74), (end * 0.75, end * 0.96, 0.76)], k, up=False)
        for s in (1, -1): # housings of the flap rails
            for f in (0.30, 0.46, 0.63):
                y = end * f
                e = next((p[2] + (q[2] - p[2]) * (y - p[0]) / (q[0] - p[0]), p[3] + (q[3] - p[3]) * (y - p[0]) / (q[0] - p[0])) for p, q in zip(cuts, cuts[1:]) if p[0] <= y <= q[0])
                n = L / 37.6
                rod((e[0] - 1.6 * n, s * y, e[1] - 0.16 * n), (e[0] + 0.75 * n, s * y, e[1] - 0.24 * n), 0.17 * n, g, 0.03 * n, n=12)
    if tip:
        kind, up = tip
        y, p, q, zz, t = cuts[-1]
        c = q - p
        if kind == 'fin':
            skin([*[(y + up * 0.16 * f, p + c * 0.12 * f + up * 0.62 * f, q + up * 0.36 * f, zz + up * f ** 1.4 * 0.98, 0.10) for f in (0, 0.18, 0.4, 0.7, 1.0)]], g)
        elif kind == 'curve':
            skin([*[(y + up * 0.62 * math.sin(f * 1.25), p + up * 0.75 * f ** 1.3, q + up * (0.62 * f ** 1.3) + 0.1, zz + up * 0.95 * (1 - math.cos(f * 1.35)), 0.10) for f in (0, 0.2, 0.4, 0.6, 0.8, 1.0)]], g)
    # the smooth bulge where the wings go through the body
    m = (wing[0][1] + wing[0][2]) / 2
    if z < 0:
        ball((m + 0.02 * L, 0, -h / 2 + 0.10 * h), 1, plain('belly', (0.50, 0.52, 0.55), rough=0.35, coat=0.3), ((wing[0][2] - wing[0][1]) * 0.86, w * 0.47, h * 0.20))
    skin([(y, p, q, dihedral(y, stab['z'], stab['dih']), t) for y, p, q, t in stab['cuts']], g)
    skin([(y, p, q, 0, t) for y, p, q, t in fin], paint(), upright=True)
    for y, x, l, d, *o in engines:
        ez = o[0] if o else None
        for s in (1, -1):
            zz = ez if ez is not None else dihedral(y, z, dih, w / 2) - d * 0.60
            fan_engine((x, s * y, zz), l, d, engine_colour)
            if ez is None:
                lead = next(p[1] + (q[1] - p[1]) * (y - p[0]) / (q[0] - p[0]) for p, q in zip(cuts, cuts[1:]) if p[0] <= y <= q[0])
                pylon((x, s * y, zz), l, d, dihedral(y, z, dih, w / 2) + 0.05, lead, 0.05 * d)
    return H


def a320(s=0.0, f=0.0):
    """Airbus A320 family: 37.6 m long, 35.8 m wide."""
    airliner(37.57 + s, 3.95, 4.14, 5.0, 24.6 + s,
             [(0, 11.4 + f, 18.75 + f, 0.15), (1.9, 12.2 + f, 18.75 + f, 0.145), (6.4, 14.6 + f, 18.75 + f, 0.12), (16.6, 20.0 + f, 21.6 + f, 0.105)], -1.05, 5.1,
             [(5.75, 10.3 + f, 4.6, 2.35)],
             dict(z=0.75, dih=6, cuts=[(0, 31.0 + s, 35.6 + s, 0.10), (6.15, 34.9 + s, 36.3 + s, 0.09)]),
             [(1.2, 27.0 + s, 36.2 + s, 0.10), (1.95, 29.2 + s, 36.0 + s, 0.10), (7.75, 34.6 + s, 36.7 + s, 0.09)],
             [(6.3, 28.2 + s, 11)],
             [(4.9, -16, 34), (29.6 + s, -14, 34), (15.0 + f, -2, 22, 0.55)], (1.35, 2.95, 26, 62), tip=('fin', 2.1))


def a321():
    a320(6.94, 4.27)


def b737():
    """Boeing 737: 39.5 m, a pointed nose and a long foot at the front of the fin."""
    airliner(39.0, 3.76, 4.01, 4.6, 25.5,
             [(0, 12.6, 21.2, 0.15), (1.85, 13.5, 21.1, 0.145), (5.6, 16.0, 20.7, 0.12), (16.6, 23.0, 24.6, 0.105)], -1.1, 6,
             [(4.85, 11.5, 4.5, 2.2)],
             dict(z=0.7, dih=7, cuts=[(0, 32.6, 37.2, 0.10), (7.1, 37.0, 38.7, 0.09)]),
             [(1.2, 24.6, 37.2, 0.05), (1.95, 26.4, 37.0, 0.07), (2.75, 30.2, 37.3, 0.10), (7.9, 35.2, 38.4, 0.09)],
             [(5.6, 30.5, 11)],
             [(4.0, -16, 34), (32.0, -12, 34), (16.6, -2, 22, 0.5), (17.6, -2, 22, 0.5)], (1.25, 2.7, 27, 63), tip=('curve', 2.3), rise=0.40)


def e190():
    """Embraer E-Jets and the Airbus A220: slim, two seats on each side."""
    airliner(36.2, 3.01, 3.35, 4.6, 24.0,
             [(0, 12.0, 18.8, 0.15), (1.45, 12.8, 18.8, 0.145), (4.7, 14.6, 18.8, 0.12), (13.3, 19.2, 20.7, 0.105)], -0.85, 5.5,
             [(4.3, 10.8, 3.9, 1.95)],
             dict(z=0.6, dih=6, cuts=[(0, 30.2, 34.4, 0.10), (6.0, 34.0, 35.4, 0.09)]),
             [(1.0, 25.8, 34.4, 0.06), (1.6, 27.4, 34.5, 0.09), (7.0, 33.2, 35.6, 0.09)],
             [(5.6, 27.2, 13)],
             [(4.2, -18, 38), (28.0, -14, 38)], (1.15, 2.5, 27, 64), tip=('curve', 1.7), rise=0.42)


def crj():
    """Small jets with the engines at the tail: CRJ, ERJ 145, MD-80."""
    L = 36.0
    airliner(L, 2.69, 2.75, 4.4, 24.5,
             [(0, 14.4, 21.0, 0.14), (1.3, 15.2, 21.0, 0.13), (4.0, 16.9, 20.8, 0.115), (11.7, 21.4, 22.6, 0.10)], -0.95, 3.5,
             [(2.45, 25.3, 4.7, 1.55, 0.75)],
             dict(z=5.0, dih=-2, cuts=[(0, 32.0, 35.4, 0.10), (4.3, 34.6, 36.0, 0.09)]),
             [(0.9, 26.8, 34.2, 0.10), (1.4, 28.2, 34.4, 0.12), (5.1, 32.3, 35.2, 0.11)],
             [(5.2, 24.4, 13)],
             [(4.0, -20, 38), (13.4, -4, 26, 0.5)], (1.1, 2.4, 27, 64), tip=('fin', 1.1), rise=0.22, engine_colour=None)
    from kit import loft
    for s in (1, -1):
        loft([[(26.6, s * 1.1, 0.55), (26.6, s * 1.1, 0.85), (29.0, s * 1.1, 0.85), (29.0, s * 1.1, 0.55)], [(26.8, s * 2.0, 0.60), (26.8, s * 2.0, 0.85), (28.8, s * 2.0, 0.85), (28.8, s * 2.0, 0.60)]], paint(), smooth=False)


def biz():
    """Business jets."""
    airliner(20.6, 2.2, 2.3, 3.9, 12.6,
             [(0, 7.3, 11.9, 0.14), (1.0, 7.9, 11.9, 0.13), (3.6, 9.3, 12.0, 0.115), (9.6, 12.3, 13.2, 0.10)], -0.85, 3.0,
             [(1.95, 12.3, 3.5, 1.2, 0.55)],
             dict(z=4.15, dih=-3, cuts=[(0, 17.4, 19.9, 0.10), (3.6, 19.3, 20.4, 0.09)]),
             [(0.7, 13.9, 19.0, 0.09), (1.15, 15.0, 19.2, 0.12), (4.2, 17.6, 19.8, 0.11)],
             [(4.6, 10.6, 15, dict(step=0.98, w=0.46, h=0.34))],
             [(3.5, -30, 42, 0.8)], (1.7, 3.0, 28, 60), tip=('fin', 1.2), rise=0.24, flaps=False)
    from kit import loft
    for s in (1, -1):
        loft([[(13.2, s * 0.85, 0.40), (13.2, s * 0.85, 0.62), (15.2, s * 0.8, 0.62), (15.2, s * 0.8, 0.40)], [(13.4, s * 1.6, 0.42), (13.4, s * 1.6, 0.62), (15.0, s * 1.6, 0.62), (15.0, s * 1.6, 0.42)]], paint(), smooth=False)


def a330(engines=None):
    airliner(63.7, 5.64, 5.64, 7.0, 42.5,
             [(0, 18.4, 32.0, 0.15), (2.7, 19.9, 32.0, 0.145), (9.4, 24.3, 32.1, 0.12), (28.6, 36.4, 38.9, 0.105)], -1.55, 5.2,
             engines or [(9.4, 18.6, 7.0, 3.05)],
             dict(z=1.1, dih=6, cuts=[(0, 52.6, 60.0, 0.10), (9.7, 59.2, 61.6, 0.09)]),
             [(1.8, 46.4, 60.6, 0.09), (2.7, 49.4, 60.6, 0.10), (11.4, 58.2, 62.4, 0.09)],
             [(8.0, 50.0, 10)],
             [(6.6, -14, 32, 1.1), (17.4, -14, 32, 1.1), (36.6, -14, 32, 1.1), (51.4, -12, 32, 1.1)], (1.9, 4.1, 26, 60), tip=('fin', 1.9))


def a340():
    a330([(9.4, 19.6, 5.2, 2.35), (19.2, 26.2, 5.2, 2.35)])


def a350():
    airliner(66.8, 5.96, 6.09, 7.6, 45.0,
             [(0, 19.4, 33.6, 0.15), (2.9, 21.0, 33.6, 0.145), (10.0, 26.0, 33.8, 0.12), (28.9, 38.6, 41.2, 0.105)], -1.6, 5.8,
             [(10.4, 20.4, 7.2, 3.6)],
             dict(z=1.2, dih=6, cuts=[(0, 55.4, 62.6, 0.10), (9.5, 61.6, 64.0, 0.09)]),
             [(1.9, 49.0, 63.4, 0.09), (2.9, 52.0, 63.4, 0.10), (11.6, 61.0, 65.4, 0.09)],
             [(8.4, 52.6, 10, dict(w=0.28, h=0.42, step=0.6))],
             [(6.8, -14, 32, 1.1), (19.0, -14, 32, 1.1), (40.0, -14, 32, 1.1), (54.0, -12, 32, 1.1)], (2.2, 4.6, 27, 56), tip=('curve', 3.0), black_mask=True)


def b777():
    airliner(73.9, 6.2, 6.2, 7.4, 50.5,
             [(0, 24.6, 40.4, 0.15), (3.0, 26.4, 40.4, 0.145), (11.0, 32.0, 40.6, 0.12), (28.6, 43.9, 47.0, 0.105), (32.4, 47.8, 48.6, 0.09)], -1.6, 6.2,
             [(9.9, 24.8, 7.7, 4.15)],
             dict(z=1.2, dih=7, cuts=[(0, 61.4, 69.6, 0.10), (10.8, 68.8, 71.4, 0.09)]),
             [(2.0, 54.4, 70.2, 0.09), (3.0, 57.4, 70.4, 0.10), (12.4, 67.2, 72.4, 0.09)],
             [(8.2, 58.6, 10)],
             [(6.6, -14, 32, 1.1), (19.6, -14, 32, 1.1), (32.4, -12, 32, 1.1), (45.0, -14, 32, 1.1), (60.2, -12, 32, 1.1)], (1.9, 4.2, 27, 61), raked=True)


def b787():
    airliner(62.8, 5.77, 5.97, 8.0, 41.8,
             [(0, 19.2, 32.6, 0.15), (2.8, 20.8, 32.6, 0.145), (9.8, 25.8, 32.8, 0.12), (26.4, 36.4, 39.2, 0.105), (30.0, 40.2, 41.0, 0.09)], -1.5, 8.2,
             [(9.8, 19.8, 6.8, 3.4)],
             dict(z=1.2, dih=7, cuts=[(0, 51.6, 59.2, 0.10), (9.9, 58.4, 60.6, 0.09)]),
             [(1.9, 46.0, 59.6, 0.09), (2.8, 49.0, 59.8, 0.10), (10.9, 57.2, 61.6, 0.09)],
             [(8.6, 49.4, 10, dict(w=0.30, h=0.52, step=0.62))],
             [(7.0, -14, 32, 1.1), (18.6, -14, 32, 1.1), (36.6, -14, 32, 1.1), (50.6, -12, 32, 1.1)], (2.3, 4.9, 27, 57), raked=True)


def b747():
    airliner(69.6, 6.5, 7.0, 7.6, 46.0,
             [(0, 20.0, 38.4, 0.15), (3.1, 22.2, 38.6, 0.145), (11.6, 29.8, 39.8, 0.12), (30.2, 46.6, 50.6, 0.10)], -1.9, 6.4,
             [(11.7, 22.6, 6.6, 2.9), (20.9, 31.0, 6.6, 2.9)],
             dict(z=1.3, dih=7, cuts=[(0, 56.6, 66.6, 0.10), (11.1, 66.4, 69.6, 0.09)]),
             [(2.3, 49.4, 66.2, 0.09), (3.3, 52.6, 66.4, 0.10), (13.2, 64.8, 69.8, 0.09)],
             [(6.4, 55.6, 4), (6.4, 20.6, 36)],
             [(7.0, -20, 24, 1.1), (18.6, -20, 24, 1.1), (30.6, -20, 24, 1.1), (43.0, -20, 24, 1.1), (56.6, -16, 24, 1.1)], (2.5, 5.2, 48, 74), tip=('fin', 1.9), hump=(6.4, 18.5, 27.0, 1.75))


def a380():
    airliner(72.7, 7.14, 8.41, 8.2, 46.5,
             [(0, 17.8, 41.6, 0.15), (3.5, 20.6, 41.6, 0.145), (14.0, 30.2, 42.0, 0.12), (38.6, 48.8, 52.6, 0.10)], -2.6, 5.6,
             [(14.9, 22.6, 6.8, 3.85), (25.7, 31.4, 6.8, 3.85)],
             dict(z=1.8, dih=6, cuts=[(0, 54.6, 68.4, 0.10), (15.1, 66.6, 70.6, 0.09)]),
             [(2.9, 48.4, 68.6, 0.09), (4.1, 52.0, 68.8, 0.10), (17.2, 65.4, 72.0, 0.09)],
             [(9.0, 57.0, -3), (9.4, 54.0, 30)],
             [(7.4, -20, 8, 1.1), (20.4, -20, 8, 1.1), (46.0, -20, 8, 1.1), (57.4, -18, 8, 1.1), (16.4, 20, 44, 1.1), (44.6, 20, 44, 1.1)], (2.3, 4.7, 14, 40), tip=('fin', 1.4))


class Whale(Hull):
    """The body of the BelugaXL: below an A330 with its cockpit a little lower, on top of it a second tube 8.8 m wide that ends in front in a round forehead."""
    front, wide, deep, up = 2.9, 9.6, 4.4, 7.6  # where the forehead begins, how long it takes to its full size, half the width of the upper tube, its top

    def upper(self, x):
        """half width, half height and middle of the upper tube at x"""
        if x <= self.front:
            return None
        k = math.sqrt(1 - max(0, 1 - (x - self.front) / self.wide) ** 2)
        t = smooth(36, 57, x)
        w, top, low = self.deep * k * (1 - 0.72 * t), 0.7 + (self.up - 0.7) * k - 5.0 * t, -1.2 + 1.9 * t
        return max(w, 0.01), max((top - low) / 2, 0.01), (top + low) / 2

    def at(self, x, deg, out=0.0):
        w, h, z = self.size(x)
        a = math.radians(deg)
        c, s = math.cos(a), math.sin(a)
        far = lambda w, h, up: (lambda p, q, r: (q + math.sqrt(max(0, q * q - p * r))) / p)((c / w) ** 2 + (s / h) ** 2, s * up / h ** 2, (up / h) ** 2 - 1)  # noqa: E731 - from the middle of the lower tube to an ellipse whose middle is up higher
        r, u = 1 / math.sqrt((c / w) ** 2 + (s / h) ** 2), self.upper(x)
        if u and abs(u[2] - z) < u[1]:
            r = max(r, far(u[0], u[1], u[2] - z))
        return Vector((x, c * (r + out), z + s * (r + out)))

    def rows(self):
        return [self.nose * (i / 34) ** 2 for i in range(23)] + [self.front + self.wide * (i / 40) ** 2 for i in range(1, 41)] + [12.5 + 0.5 * i for i in range(1, round((self.L - 12.5) / 0.5))]


def beluga(face=True):
    """Airbus BelugaXL: 63.1 m long, 60.3 m wide, 18.9 m high. Without its face it stands for the older kind, the BelugaST, in small pictures from the side."""
    white, blue, dark = (0.80, 0.81, 0.82), (0.020, 0.055, 0.30), (0.008, 0.012, 0.045)
    H = Whale(63.1, 5.64, 5.64, 7.0, 43.0, rise=0.30, skin=white)
    H.poly([(1.75, 20), (3.2, 12), (3.9, 16), (3.7, 32), (2.7, 46), (2.0, 60), (1.75, 90)], dark)  # the cockpit windows
    if face:
        smile = [(3.0 + 9.6 * i / 24, 15 - 13 * math.sin(math.pi * .5 * i / 24) + 7 * max(0, i / 24 - .72) / .28) for i in range(25)]
        H.poly([(x, d + 4.4 - 2.6 * i / 24) for i, (x, d) in enumerate(smile)] + [(x, d - 4.4 + 2.6 * i / 24) for i, (x, d) in reversed(list(enumerate(smile)))], dark)
        ring = lambda x, d, r: [(x + r * math.cos(i / 24 * math.tau), d + r * 13 * math.sin(i / 24 * math.tau)) for i in range(24)]  # noqa: E731
        for x, d, r, c in ((16.6, 24, 0.98, dark), (16.45, 25, 0.68, (0.25, 0.30, 0.38)), (16.6, 24, 0.50, (0.004, 0.005, 0.010)), (16.25, 29, 0.24, white)):
            H.poly(ring(x, d, r), c)
    H.poly([(52.0, 90), (50.0, 45), (48.0, 0), (63.1, 0), (63.1, 90)], blue)
    H.poly([(48.0, 359.9), (45.5, 315), (43.0, 270), (63.1, 270), (63.1, 359.9)], blue)
    H.build(144, H.rows())
    g, p, b = wing_grey(), plain('white', white, rough=0.3, coat=0.5), plain('blue', blue, rough=0.3, coat=0.5)
    wing = [(y, a, q, dihedral(y, -1.55, 5.2, 2.82), t) for y, a, q, t in [(0, 20.0, 33.6, 0.15), (2.7, 21.5, 33.6, 0.145), (9.4, 25.9, 33.7, 0.12), (28.6, 38.0, 40.5, 0.105)]]
    skin(wing, g)
    joint = plain('joint', (0.13, 0.14, 0.15), rough=0.6)
    lines(wing, [(3.2, 10.3, 0.74), (10.9, 20.6, 0.74), (21.4, 27.4, 0.76)], joint)
    lines(wing, [(3.2, 20.6, 0.74), (21.4, 27.4, 0.76)], joint, up=False)
    y, a, q, z, _ = wing[-1]
    skin([(y + 0.30 * f, a + 0.25 * f + 1.2 * f, q + 0.7 * f, z + 1.9 * f ** 1.4 * 0.98, 0.10) for f in (0, 0.18, 0.4, 0.7, 1.0)], b)
    ball((28.0, 0, -2.25), 1, plain('belly', (0.74, 0.75, 0.77), rough=0.35, coat=0.3), (11.7, 2.65, 1.15))
    for s in (1, -1):
        for f in (8.6, 13.2, 18.0):  # housings of the flap rails
            x = 33.7 + (f - 9.4) / 19.2 * 6.8 if f > 9.4 else 33.65
            rod((x - 2.7, s * f, dihedral(f, -1.55, 5.2, 2.82) - 0.27), (x + 1.27, s * f, dihedral(f, -1.55, 5.2, 2.82) - 0.40), 0.29, g, 0.05, n=12)
        zz = dihedral(9.4, -1.55, 5.2, 2.82) - 3.05 * 0.60
        fan_engine((20.2, s * 9.4, zz), 7.0, 3.05, p)
        pylon((20.2, s * 9.4, zz), 7.0, 3.05, dihedral(9.4, -1.55, 5.2, 2.82) + 0.05, 25.9, 0.15)
    flat = [(0, 51.8, 59.6, 1.1, 0.10), (10.4, 58.4, 61.2, 1.1 + 10.4 * math.tan(math.radians(6)), 0.09)]
    skin(flat, g)
    top = flat[-1][3]
    from kit import loft
    for s in (1, -1):  # fins on the ends of the horizontal tail, and two below it
        def cut(up, x0, x1, y, t):
            return [(x0, s * y, up), (x0 + (x1 - x0) * .3, s * (y + t), up), (x1, s * y, up), (x0 + (x1 - x0) * .3, s * (y - t), up)]
        loft([cut(top - 2.0, 59.6, 62.0, 10.2, .07), cut(top, 58.2, 61.6, 10.45, .14), cut(top + 3.2, 60.8, 63.4, 10.7, .07)], p, angle=30)
        loft([[(x, s * (yy + e * .09), zz) for x, e in ((x0, 0), ((x0 + x1) / 2, 1), (x1, 0), ((x0 + x1) / 2, -1))] for x0, x1, yy, zz in ((48.2, 54.6, .9, -1.25), (50.6, 54.9, 2.0, -2.75))], p, angle=30)
    skin([(2.4, 43.5, 56.0, 0, 0.03), (4.4, 48.6, 57.0, 0, 0.05), (6.6, 52.8, 57.5, 0, 0.06)], p, upright=True)
    skin([(2.0, 50.0, 60.4, 0, 0.07), (6.4, 53.0, 60.8, 0, 0.10), (13.5, 58.6, 62.7, 0, 0.09)], b, upright=True)


# ---------- propellers and small ones ----------
def propeller(at, r, blades, hub, turn=20, wide=0.10):
    x, y, z = at
    b = plain('blades', (0.06, 0.065, 0.07), rough=0.35)
    lathe([(-0.55 * hub, 0.01), (-0.35 * hub, hub * 0.55), (0, hub), (0.5 * hub, hub)], plain('spinner', (0.62, 0.63, 0.64), rough=0.3, coat=0.4), Matrix.Translation(at))
    for k in range(blades):
        a = math.radians(turn + 360 * k / blades)
        m = Matrix.Translation(at) @ rot('X', math.degrees(a))
        from kit import loft
        loft([[m @ Vector(((c - 0.5) * wide * r * q * 0.55 + s * 0.012 * r, (c - 0.5) * wide * r * q * 1.5, f * r)) for c, s in ((0, 0), (0.5, 1), (1, 0), (0.5, -1))] for f, q in ((0.12, 0.7), (0.35, 1.25), (0.75, 1.3), (0.95, 1.0), (1.0, 0.4))], b)


def turboprop(L, w, h, nose, tail, wing, z, nacelle, prop, fin, stab, rows, doors, cockpit, sponson):
    H = Hull(L, w, h, nose, tail, droop=0.10, rise=0.36, end=0.12)
    H.band(0, L, 215, 325, (0.50, 0.52, 0.55))
    for r in rows:
        H.windows(*r[:3], **(r[3] if len(r) > 3 else {}))
    for d in doors:
        H.door(*d)
    a, b, lo, hi = cockpit
    glass, c = (0.010, 0.012, 0.016), b - a
    H.poly([(a, 88), (a + 0.12 * c, lo + 5), (a + 0.42 * c, lo + 1), (a + 0.54 * c, 88)], glass)
    H.poly([(a + 0.48 * c, lo), (a + 0.98 * c, lo + 2), (a + 0.86 * c, hi - 8), (a + 0.56 * c, hi)], glass)
    H.build()
    g = wing_grey()
    cuts = [(y, p, q, z, t) for y, p, q, t in wing]
    skin(cuts, g)
    k, end = plain('joint', (0.13, 0.14, 0.15), rough=0.6), cuts[-1][0]
    lines(cuts, [(w / 2 + 0.2, end * 0.62, 0.74), (end * 0.66, end * 0.97, 0.76)], k)
    y, x, l, d = nacelle
    n, r = prop
    from kit import loft
    for s in (1, -1):
        def ring(px, ry, rz, zc):
            return [(px, s * y + ry * math.cos(i / 24 * math.tau), zc + rz * math.sin(i / 24 * math.tau)) for i in range(24)]
        zc = z - d * 0.42
        loft([ring(x, d * 0.34, d * 0.34, zc), ring(x + 0.25, d * 0.44, d * 0.50, zc - 0.04), ring(x + 1.2, d * 0.5, d * 0.60, zc - 0.05), ring(x + l * 0.62, d * 0.5, d * 0.58, zc), ring(x + l * 0.88, d * 0.30, d * 0.34, zc + 0.10), ring(x + l, d * 0.06, d * 0.08, zc + 0.18)], paint(), angle=50)
        box((x + 0.35, s * y, zc - d * 0.56), (0.35, d * 0.5, d * 0.16), black(), 0.03)
        propeller((x - 0.12, s * y, zc), r, n, d * 0.30, turn=11 if s > 0 else 41)
        rod((x + 1.5, s * (y + d * 0.42), zc + 0.05), (x + 1.95, s * (y + d * 0.66), zc + 0.02), 0.14, plain('pipe', (0.14, 0.12, 0.11), metal=0.8, rough=0.4), n=12)
        if sponson:
            ball((sponson, s * w * 0.40, -h * 0.40), 1, plain('belly', (0.50, 0.52, 0.55), rough=0.35, coat=0.3), (2.3, 0.55, 0.52))
    ball(((wing[0][1] + wing[0][2]) / 2, 0, h / 2 - 0.05), 1, paint(), (2.6, w * 0.42, 0.42))
    skin([(p[0], p[1], p[2], 0, p[3]) for p in fin], paint(), upright=True)
    skin([(p[0], p[1], p[2], stab[0], p[3]) for p in stab[1]], g)


def atr():
    """ATR 42 and 72: 27 m, the wings on top, six blades each."""
    turboprop(27.17, 2.87, 2.87, 3.6, 16.8, [(0, 11.2, 13.9, 0.17), (4.9, 11.2, 13.9, 0.16), (13.5, 12.05, 13.6, 0.13)], 1.42, (4.05, 8.55, 6.2, 1.15), (6, 1.96),
              [(0.9, 17.6, 25.6, 0.07), (1.6, 20.4, 25.8, 0.10), (2.5, 22.3, 26.0, 0.12), (5.35, 24.3, 26.5, 0.11)], (5.3, [(0, 24.2, 26.6, 0.11), (3.65, 24.9, 26.4, 0.10)]),
              [(5.4, 21.6, 13, dict(step=0.76, w=0.28, h=0.40))], [(3.4, -24, 36, 1.2), (21.9, -20, 36, 0.8)], (1.15, 2.6, 27, 62), 13.2)


def dash8():
    turboprop(32.8, 2.69, 2.75, 4.0, 21.5, [(0, 13.9, 16.9, 0.17), (4.4, 13.9, 16.9, 0.16), (14.2, 15.0, 16.5, 0.13)], 1.40, (4.4, 10.6, 8.6, 1.35), (6, 2.05),
              [(0.8, 22.6, 30.6, 0.07), (1.5, 25.4, 30.8, 0.10), (2.5, 27.6, 31.0, 0.12), (5.6, 29.4, 31.8, 0.11)], (5.55, [(0, 29.2, 31.9, 0.11), (4.6, 30.0, 31.7, 0.10)]),
              [(5.6, 25.4, 13, dict(step=0.76, w=0.28, h=0.40))], [(3.9, -24, 36, 0.8), (26.4, -20, 36, 0.8)], (1.2, 2.8, 27, 62), None)


def light(low=False):
    """Small planes with one propeller: Cessna 172 (wings on top) or Piper and Cirrus (wings below)."""
    from kit import loft
    p, g = paint(), wing_grey()

    def ring(x, w, h, z, sq=2.6, n=40):
        out = []
        for i in range(n):
            a = i / n * math.tau
            c, s = math.cos(a), math.sin(a)
            out.append((x, w / 2 * math.copysign(abs(c) ** (2 / sq), c), z + h / 2 * math.copysign(abs(s) ** (2 / sq), s)))
        return out
    top = 0.62 if low else 0.72
    loft([ring(0.24, 0.5, 0.46, -0.02), ring(0.34, 0.80, 0.70, -0.04), ring(1.3, 1.04, 0.98, -0.02), ring(1.9, 1.10, 1.04, -0.02), ring(3.9, 1.10, 1.02, 0.0), ring(5.2, 0.66, 0.66, 0.10), ring(7.9, 0.16, 0.34, 0.22)], p, angle=60)
    glass = plain('glass', (0.012, 0.016, 0.022), rough=0.08, coat=0.6)
    loft([ring(1.75, 0.98, 0.10, 0.44), ring(2.15, 1.02, 0.62, 0.44 + (0.08 if low else 0.10)), ring(2.5, 1.02, 0.94, 0.36), ring(3.7, 0.98, 0.90, 0.34), ring(4.7, 0.70, 0.30, 0.34)], glass, angle=60)
    loft([ring(2.35, 0.9, 0.12, top + 0.09), ring(2.6, 1.0, 0.14, top + 0.12), ring(3.9, 0.96, 0.14, top + 0.08), ring(4.9, 0.5, 0.12, top - 0.12)], p, angle=60)
    for x in (2.55, 3.35):
        for s in (1, -1):
            rod((x, s * 0.52, 0.1), (x + 0.06, s * 0.48, top + 0.06), 0.045, p, n=8)
    z = -0.42 if low else 0.80
    cuts = [(0, 1.95, 3.55, z, 0.14), (2.6, 1.95, 3.55, z + (0.24 if low else 0.05), 0.13), (5.45, 2.15, 3.25, z + (0.52 if low else 0.12), 0.12)]
    skin(cuts, g)
    lines(cuts, [(0.7, 2.6, 0.74), (2.8, 5.2, 0.76)], plain('joint', (0.13, 0.14, 0.15), rough=0.6))
    if not low:
        for s in (1, -1):
            rod((2.25, s * 0.52, -0.40), (2.45, s * 2.65, 0.80), 0.045, p, n=10)
    skin([(0, 6.75, 7.85, 0.26, 0.10), (1.7, 7.0, 7.8, 0.28, 0.09)], g)
    skin([(0.3, 5.7, 7.9, 0, 0.05), (0.55, 6.6, 8.0, 0, 0.09), (1.75, 7.5, 8.3, 0, 0.09)], p, upright=True)
    propeller((0.16, 0, -0.02), 0.95, 2, 0.17, turn=62, wide=0.16)
    t = black()
    for x, y in ((0.95, 0), (2.7, 1.25), (2.7, -1.25)):
        lathe([(-0.09, 0.02), (-0.09, 0.15), (-0.05, 0.19), (0.05, 0.19), (0.09, 0.15), (0.09, 0.02)], t, Matrix.Translation((x, y, -1.12)) @ rot('Z', 90))
        rod((x, y * 0.98, -1.05), (x - (0.05 if y == 0 else 0.0), y * 0.36, -0.45), 0.04, p, n=10)
        ball((x + 0.04, y, -1.06), 1, p, (0.34, 0.12, 0.15))


def light_low():
    light(True)


def heli():
    """A helicopter of the size that rescue services and the police fly."""
    from kit import loft
    p, d, glass = paint(), black(), plain('glass', (0.012, 0.016, 0.022), rough=0.08, coat=0.6)

    def ring(x, w, h, z, n=44, sq=2.3):
        out = []
        for i in range(n):
            a = i / n * math.tau
            c, s = math.cos(a), math.sin(a)
            out.append((x, w / 2 * math.copysign(abs(c) ** (2 / sq), c), z + h / 2 * math.copysign(abs(s) ** (2 / sq), s)))
        return out
    loft([ring(0.0, 0.05, 0.05, -0.35), ring(0.12, 0.7, 0.6, -0.33), ring(0.5, 1.22, 1.10, -0.25), ring(1.2, 1.52, 1.50, -0.10), ring(2.2, 1.62, 1.66, 0.0), ring(3.9, 1.60, 1.62, 0.04), ring(4.9, 1.15, 1.20, 0.22), ring(5.6, 0.62, 0.70, 0.40), ring(6.4, 0.44, 0.46, 0.46), ring(9.4, 0.26, 0.30, 0.60)], p, angle=60)
    loft([ring(0.42, 0.9, 0.30, 0.10), ring(0.8, 1.34, 0.86, 0.10), ring(1.4, 1.56, 1.14, 0.16), ring(2.05, 1.64, 1.16, 0.20)], glass, angle=60)
    for s in (1, -1):
        box((2.72, s * 0.80, 0.30), (0.86, 0.06, 0.62), glass, 0.05)
        box((3.62, s * 0.79, 0.30), (0.66, 0.06, 0.56), glass, 0.05)
        rod((1.2, s * 1.05, -1.42), (4.3, s * 1.05, -1.42), 0.05, d, n=10)
        rod((1.2, s * 1.05, -1.42), (0.85, s * 1.05, -1.26), 0.05, d, n=10)
        for x in (1.75, 3.55):
            rod((x, s * 1.05, -1.42), (x, s * 0.45, -0.72), 0.045, d, n=10)
        box((8.7, s * 0.75, 0.62), (0.42, 1.2, 0.05), p, 0.02)
        box((8.75, s * 1.35, 0.72), (0.60, 0.05, 0.55), p, 0.02)
    loft([ring(1.9, 0.5, 0.10, 0.86), ring(2.4, 1.0, 0.62, 0.98), ring(3.6, 1.06, 0.66, 1.0), ring(4.7, 0.62, 0.34, 0.80)], p, angle=60)
    for s in (1, -1):
        rod((4.0, s * 0.34, 1.12), (4.6, s * 0.46, 1.16), 0.13, plain('pipe', (0.14, 0.12, 0.11), metal=0.8, rough=0.4), n=14)
    rod((2.75, 0, 1.2), (2.75, 0, 1.72), 0.09, d)
    ball((2.75, 0, 1.70), 0.2, d, (1, 1, 0.6))
    for k in range(4):
        a = math.radians(24 + 90 * k)
        q = Vector((math.cos(a), math.sin(a), 0))
        n = Vector((-math.sin(a), math.cos(a), 0))
        o = Vector((2.75, 0, 1.70))
        loft([[o + q * r + n * w * c + Vector((0, 0, 0.02 * e - 0.013 * r * (0.3 + 0.2 * r / 5)))for c, e in ((-0.5, 0), (0, 1), (0.5, 0), (0, -1))] for r, w in ((0.2, 0.10), (0.9, 0.13), (1.2, 0.30), (5.0, 0.30), (5.1, 0.18))], d)
    skin([(0.55, 8.7, 9.7, 0, 0.12), (1.75, 9.55, 10.15, 0, 0.10)], p, upright=True)
    for k in range(5):
        a = math.radians(10 + 72 * k)
        rod((9.35, 0.14, 0.55), (9.35 + 0.72 * math.cos(a), 0.14, 0.55 + 0.72 * math.sin(a)), 0.05, d, n=8)
    lathe([(0, 0.70), (0.0, 0.80), (0.12, 0.80), (0.12, 0.70)], p, Matrix.Translation((9.35, -0.06, 0.55)) @ rot('Z', 90))


def glider():
    from kit import loft
    p = paint()

    def ring(x, w, h, z, n=32):
        return [(x, w / 2 * math.cos(i / n * math.tau), z + h / 2 * math.sin(i / n * math.tau)) for i in range(n)]
    loft([ring(0, 0.03, 0.03, -0.12), ring(0.25, 0.36, 0.42, -0.08), ring(0.9, 0.60, 0.78, 0), ring(1.9, 0.62, 0.84, 0.02), ring(2.9, 0.42, 0.56, 0.06), ring(3.7, 0.20, 0.24, 0.10), ring(6.6, 0.12, 0.14, 0.18)], p, angle=70)
    loft([ring(0.42, 0.20, 0.10, 0.18), ring(0.8, 0.46, 0.44, 0.20), ring(1.5, 0.56, 0.60, 0.20), ring(2.2, 0.44, 0.36, 0.24)], plain('glass', (0.012, 0.016, 0.022), rough=0.08, coat=0.6), angle=70)
    skin([(0, 2.0, 2.95, 0.30, 0.15), (4.5, 2.04, 2.84, 0.46, 0.14), (7.6, 2.18, 2.66, 0.64, 0.13), (8.8, 2.34, 2.62, 0.78, 0.12), (9.0, 2.52, 2.70, 1.10, 0.11)], p)
    skin([(0.1, 5.9, 6.7, 0, 0.12), (1.35, 6.3, 6.85, 0, 0.12)], p, upright=True)
    skin([(0, 6.25, 6.85, 1.36, 0.11), (1.25, 6.4, 6.8, 1.38, 0.10)], p)


def balloon():
    """A hot-air balloon."""
    n, prof = 24, [(0.0, 1.6), (0.8, 2.6), (2.6, 4.5), (4.8, 6.6), (7.2, 8.0), (9.6, 8.7), (12.0, 8.6), (14.2, 7.6), (16.0, 5.8), (17.2, 3.4), (17.7, 0.05)]
    a, b, c = plain('b1', (0.90, 0.55, 0.03), rough=0.6), plain('b2', (0.72, 0.09, 0.05), rough=0.6), plain('b3', (0.86, 0.85, 0.80), rough=0.6)
    fine = []
    for (x0, r0), (x1, r1) in zip(prof, prof[1:]):
        fine += [(x0 + (x1 - x0) * k / 4, r0 + (r1 - r0) * k / 4) for k in range(4)]
    fine.append(prof[-1])
    lathe(fine, [a, b, c], rot('Y', -90), n=n * 5, angle=80, pick=lambda x, k: (0, 1, 0, 2)[int(k * n) % 4] if x < 15.4 else 1)
    w = plain('basket', (0.24, 0.13, 0.05), rough=0.8)
    box((0, 0, -4.4), (1.5, 1.2, 1.1), w, 0.08)
    for x in (1, -1):
        for y in (1, -1):
            rod((x * 0.7, y * 0.55, -3.9), (x * 1.1, y * 1.1, 0.05), 0.025, black(), n=6)
    rod((0.2, 0, -2.6), (0.2, 0, -2.2), 0.16, steel())


MODELS = dict(a320=a320, a321=a321, b737=b737, e190=e190, crj=crj, biz=biz, a330=a330, a340=a340, a350=a350, b777=b777, b787=b787, b747=b747, a380=a380, atr=atr, dash8=dash8, light=light, light_low=light_low, heli=heli, glider=glider, balloon=balloon, beluga=beluga)
