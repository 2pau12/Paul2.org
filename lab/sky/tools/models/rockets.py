"""Rockets on their way up, from their published sizes. x runs from the tip to the engines."""
import math

from kit import Matrix, Vector, ball, box, lathe, loft, plain, rod, rot


def white():
    return plain('white', (0.66, 0.67, 0.68), rough=0.42, noise=0.08, scale=0.4)


def black():
    return plain('black', (0.030, 0.031, 0.034), rough=0.45)


def steel():
    return plain('steel', (0.62, 0.63, 0.65), metal=1, rough=0.30, noise=0.12, scale=0.5)


def nozzle():
    return plain('nozzle', (0.14, 0.12, 0.11), metal=0.8, rough=0.4)


def tip(l, r, r0, n=22, back=0.0):
    """A pointed cover: length l, radius r; back = length of the cone down to the body with radius r0."""
    p = [(l * 0.62 * (1 - math.cos(math.pi / 2 * k / n)), r * math.sin(math.pi / 2 * k / n) ** 0.92) for k in range(n + 1)]
    p[0] = (0, 0.001)
    return p + [(l, r)] + ([(l + back, r0)] if back else [])


def bell(at, r, l):
    lathe([(0, r * 0.35), (l * 0.3, r * 0.62), (l * 0.65, r * 0.88), (l, r), (l, r * 0.94), (l * 0.3, r * 0.5), (0, r * 0.25)], nozzle(), Matrix.Translation(at), n=32)


def falcon(heavy=False):
    """Falcon 9: 70 m high, 3.7 m thick."""
    w, k = white(), black()
    for c in (0, 1, -1) if heavy else (0,):
        m = Matrix.Translation((0, c * 4.1, 0))
        if c == 0:
            lathe(tip(13.1, 2.6, 1.83, back=1.6), w, m)
            lathe([(14.6, 1.83), (22.0, 1.83)], w, m)
        else:
            lathe([(24.4, 0.001), (24.9, 0.7), (26.2, 1.35), (28.0, 1.75), (29.0, 1.83)], w, m)
        lathe([(22.0, 1.83), (22.02, 1.86), (28.6, 1.86), (28.62, 1.83)] if c == 0 else [(29.0, 1.84), (30.0, 1.84)], k, m)
        lathe([(28.6, 1.83), (43.6, 1.83), (43.62, 1.85), (43.9, 1.85), (43.92, 1.83), (66.4, 1.83)], w, m)
        lathe([(66.4, 1.84), (69.0, 1.9), (69.0, 0.01)], k, m)
        rod(m @ Vector((29, 0.0, 1.88)), m @ Vector((66, 0.0, 1.88)), 0.10, w, n=8)
        for a in (45, 135, 225, 315):
            t = m @ rot('X', a)
            box(t @ Vector((30.6, 0, 1.95)), (1.6, 1.2, 0.16), plain('fin', (0.32, 0.30, 0.28), metal=0.7, rough=0.5), 0.03, rot('X', a))
            loft([[t @ Vector((x, y, z)) for x, y, z in ((56.6, 0, 1.86), (58.2, 0.62, 1.80), (66.8, 1.10, 1.62), (68.2, 0, 1.98), (66.8, -1.10, 1.62), (58.2, -0.62, 1.80))], [t @ Vector((x, y, z)) for x, y, z in ((57.0, 0, 2.02), (58.4, 0.5, 2.02), (66.6, 0.86, 2.14), (67.6, 0, 2.28), (66.6, -0.86, 2.14), (58.4, -0.5, 2.02))]], k, smooth=False)
        bell(m @ Vector((68.9, 0, 0)), 0.50, 1.3)
        for q in range(8):
            a = q / 8 * math.tau
            bell(m @ Vector((68.9, 1.32 * math.cos(a), 1.32 * math.sin(a))), 0.48, 1.3)


def heavy():
    falcon(True)


def starship():
    """Starship on its booster: 123 m of steel, 9 m thick, one side dark with heat tiles."""
    s, k = steel(), plain('tiles', (0.022, 0.022, 0.025), rough=0.65)
    prof = [(0, 0.05), (0.8, 1.05), (2.4, 2.0), (5.0, 3.05), (8.5, 3.95), (12.5, 4.42), (15.5, 4.5)] + [(x, 4.5) for x in range(18, 52, 3)]
    lathe(prof, [s, k], n=96, pick=lambda x, q: 1 if 0.30 < q < 0.70 else 0)
    for x in range(18, 121, 6):
        lathe([(x - 0.05, 4.5), (x, 4.53), (x + 0.05, 4.5)], s)
    lathe([(51, 4.5), (51.5, 4.5), (52, 4.4), (53.2, 4.4), (53.7, 4.5)], plain('ring', (0.10, 0.10, 0.11), metal=0.6, rough=0.5))
    lathe([(53.7, 4.5), (122, 4.5), (122, 0.05)], s)
    for y in (1, -1):
        loft([[(8.5, y * 3.6, -0.5), (15.2, y * 4.3, -0.5), (15.2, y * 4.3, -1.1), (8.5, y * 3.6, -1.1)], [(12.2, y * 6.9, -0.9), (14.8, y * 7.2, -0.9), (14.8, y * 7.2, -1.2), (12.2, y * 6.9, -1.2)]], k, smooth=False)
        loft([[(38.0, y * 4.3, -0.4), (50.8, y * 4.3, -0.4), (50.8, y * 4.3, -1.2), (38.0, y * 4.3, -1.2)], [(43.6, y * 8.4, -0.8), (50.6, y * 8.6, -0.8), (50.6, y * 8.6, -1.2), (43.6, y * 8.4, -1.2)]], k, smooth=False)
    for a in (30, 150, 270):
        t = rot('X', a)
        box(t @ Vector((57.5, 0, 6.1)), (0.7, 4.0, 3.2), plain('grid', (0.24, 0.24, 0.25), metal=0.7, rough=0.5), 0.06, t)
    for r, n in ((0.9, 3), (2.4, 10), (3.9, 20)):
        for q in range(n):
            a = q / n * math.tau
            bell((121.7, r * math.cos(a), r * math.sin(a)), 0.60, 1.9)


def electron():
    """Electron: 18 m high, black carbon."""
    k, w = plain('carbon', (0.020, 0.021, 0.024), rough=0.3, coat=0.4), white()
    lathe(tip(2.5, 0.6, 0.6), k)
    lathe([(2.5, 0.6), (4.9, 0.6), (4.92, 0.61), (5.0, 0.61), (5.02, 0.6), (17.2, 0.6), (17.3, 0.55), (17.3, 0.02)], k)
    for x in (2.5, 5.6, 11.0, 16.4):
        lathe([(x, 0.603), (x + 0.07, 0.605), (x + 0.14, 0.603)], plain('line', (0.62, 0.63, 0.65), metal=0.8, rough=0.35))
    box((8.2, 0, 0.605), (2.6, 0.5, 0.02), w, 0.005)
    bell((17.2, 0, 0), 0.13, 0.42)
    for q in range(8):
        a = q / 8 * math.tau
        bell((17.2, 0.38 * math.cos(a), 0.38 * math.sin(a)), 0.13, 0.42)


def side(n, r, l, x, m, cone=2.6, engine=0.8, radius=None, band=None):
    """n smaller rockets around the big one."""
    for q in range(n):
        a = (q + 0.5) / n * 360 if n != 2 else 90 + 180 * q
        t = rot('X', a)
        lathe([(0, 0.02), (cone * 0.25, r * 0.42), (cone * 0.6, r * 0.80), (cone, r), (l, r), (l, 0.02)], m, Matrix.Translation(t @ Vector((x, 0, radius))) @ t)
        if band:
            lathe([(l - band, r + 0.01), (l, r + 0.06)], black(), Matrix.Translation(t @ Vector((x, 0, radius))) @ t)
        bell(t @ Vector((x + l, 0, radius)), engine, engine * 1.7)


def march():
    """Chinese rockets of the Long March family: 57 m, four boosters."""
    w = white()
    lathe(tip(11.5, 2.1, 1.68, back=1.4), w)
    lathe([(12.9, 1.68), (24.0, 1.68), (24.02, 1.71), (24.4, 1.71), (24.42, 1.68), (54.8, 1.68), (54.8, 0.02)], w)
    for x in (24.6, 33.0, 44.0):
        lathe([(x, 1.69), (x + 0.5, 1.69)], black())
    side(4, 1.13, 26.0, 29.6, w, cone=4.2, engine=0.62, radius=2.85)
    for a in (45, 135, 225, 315):
        bell(rot('X', a) @ Vector((54.8, 0, 0.75)), 0.62, 1.6)


def ariane():
    """Large rockets with solid boosters: Ariane 6, Vulcan, H3, Atlas."""
    w = white()
    lathe(tip(18.0, 2.7, 2.7), w)
    lathe([(18.0, 2.7), (18.02, 2.73), (18.3, 2.73), (18.32, 2.7), (27.0, 2.7), (27.02, 2.73), (27.5, 2.73), (27.52, 2.7), (57.0, 2.7), (57.8, 2.4), (57.8, 0.02)], w)
    lathe([(18.4, 2.71), (19.4, 2.71)], black())
    lathe([(46.0, 2.71), (46.5, 2.71)], black())
    side(4, 1.7, 21.5, 36.5, w, cone=4.6, engine=1.2, radius=4.55, band=1.4)
    bell((57.6, 0, 0), 1.05, 3.0)


def soyuz():
    """Soyuz: 46 m, four cone-shaped boosters."""
    w, g, o = white(), plain('green', (0.20, 0.23, 0.20), rough=0.55), plain('orange', (0.50, 0.17, 0.03), rough=0.55)
    lathe(tip(9.5, 1.9, 1.33, back=1.2), w)
    lathe([(10.7, 1.33), (17.6, 1.33)], g)
    beam_ = plain('beam', (0.35, 0.36, 0.37), metal=0.6, rough=0.5)
    for q in range(12):
        a, b = q / 12 * math.tau, (q + 1) / 12 * math.tau
        rod((17.6, 1.3 * math.cos(a), 1.3 * math.sin(a)), (18.8, 1.3 * math.cos(b), 1.3 * math.sin(b)), 0.05, beam_, n=6)
        rod((17.6, 1.3 * math.cos(b), 1.3 * math.sin(b)), (18.8, 1.3 * math.cos(a), 1.3 * math.sin(a)), 0.05, beam_, n=6)
    lathe([(18.8, 1.33), (24.0, 1.47), (26.0, 1.47), (30.0, 1.05), (45.0, 1.05), (45.0, 0.02)], g)
    for q in range(4):
        t = rot('X', 90 * q + 45)
        m = Matrix.Translation(t @ Vector((25.8, 0, 1.05))) @ t @ rot('Y', -4.4)
        lathe([(0, 0.02), (0.6, 0.22), (13.0, 1.18), (14.6, 1.34), (14.62, 1.34)], w, m)
        lathe([(14.6, 1.34), (19.2, 1.34), (19.2, 0.02)], o, m)
        for y in (0.45, -0.45):
            for z in (0.45, -0.45):
                bell(m @ Vector((19.1, y, z)), 0.36, 1.0)


def small():
    """Small solid rockets: Vega, Ceres, Kuaizhou."""
    w = white()
    lathe(tip(7.8, 1.3, 1.0, back=0.9), w)
    lathe([(8.7, 1.0), (13.0, 1.0), (14.0, 1.5), (14.02, 1.53), (14.4, 1.53), (14.42, 1.5), (30.0, 1.5), (30.0, 0.02)], w)
    for x in (13.9, 18.6, 29.0):
        lathe([(x, 1.51), (x + 0.6, 1.51)], black())
    bell((30.0, 0, 0), 1.0, 1.7)


MODELS = dict(falcon=falcon, heavy=heavy, starship=starship, electron=electron, march=march, ariane=ariane, soyuz=soyuz, small=small)
