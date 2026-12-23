"""The large families and the famous ones, each built after photos of the real one (ESA, NASA, makers, museums), in their published sizes.
Same directions as in space.py: x = along the wings, -z = towards the Earth."""
import math

from kit import Matrix, Vector, ball, beam, box, cells, dish, foil, lathe, loft, plain, rod, rot, veil, wing_of_cells
from space import black_foil, blue, dark, gold, grey, metal, silver, white

UP, DOWN = rot('Y', -90), rot('Y', 90)  # turn something that was made along x


def night():
    return cells('night', (0.010, 0.012, 0.030), (0.016, 0.021, 0.048), (0.24, 0.26, 0.31), cell=(0.40, 0.28), gap=0.010)


def violet():
    return cells('violet', (0.045, 0.040, 0.24), (0.060, 0.055, 0.31), (0.62, 0.64, 0.80), cell=(0.36, 0.30), gap=0.016)


def bright():
    return cells('bright', (0.035, 0.085, 0.36), (0.050, 0.120, 0.46), (0.55, 0.62, 0.78), cell=(0.40, 0.30), gap=0.014)


def steel_blue():
    return cells('steel blue', (0.060, 0.110, 0.180), (0.085, 0.145, 0.225), (0.42, 0.50, 0.58), cell=(0.42, 0.21), gap=0.010)


def brown():
    return cells('brown', (0.20, 0.115, 0.035), (0.26, 0.150, 0.048), (0.50, 0.36, 0.16), cell=(0.45, 0.20), gap=0.012, rough=0.35)


def bronze():
    return foil('bronze', (0.62, 0.37, 0.16), size=2.6)


def light():
    return plain('back', (0.55, 0.55, 0.54), rough=0.5)


def black():
    return plain('back dark', (0.10, 0.10, 0.11), rough=0.5)


def copper():
    return plain('copper', (0.72, 0.38, 0.20), metal=0.55, rough=0.42, noise=0.12, scale=3)


def wings(at, n, w, h, front=None, back=None, face=(0, -0.8, 0.6), gap=0.08, yoke=0.8, thick=0.05, sides=(1, -1)):
    for s in sides:
        wing_of_cells((s * at[0], at[1], at[2]), (s, 0, 0), n, w, h, front or blue(), back or light(), metal(), face=face, gap=gap, yoke=yoke, thick=thick)


def helix(x, y, z, l, r, m, r2=None):
    rod((x, y, z), (x, y, z - l), r, m, r * 0.72 if r2 is None else r2, n=14)


def cone(at, m, l, r1, r2, t=DOWN, cap=True):
    """A horn or a baffle that opens downwards."""
    lathe([(0, 0.01), (0, r1), (l, r2)] + ([(l * 0.92, r2 * 0.9), (l * 0.3, 0.01)] if cap else []), m, Matrix.Translation(at) @ t, n=32)


def net(at, towards, r, depth, ribs=18, colour=(0.80, 0.60, 0.28), a=0.5, line=None, hub=0.06):
    """A reflector of fine golden mesh that opened like an umbrella."""
    q = Matrix.Translation(at) @ Vector(towards).to_track_quat('X', 'Z').to_matrix().to_4x4()
    lathe([(depth * (i / 12) ** 2, max(0.02, r * i / 12)) for i in range(13)], veil('net %.2f %.2f' % (a, colour[2]), colour, a, metal=0.25, rough=0.6), q, n=ribs * 3, angle=60)
    e = line or metal()
    for k in range(ribs):
        t = k / ribs * math.tau
        p = [q @ Vector((depth * (i / 6) ** 2 - 0.02, r * i / 6 * math.cos(t), r * i / 6 * math.sin(t))) for i in range(7)]
        for u, v in zip(p, p[1:]):
            rod(u, v, r * 0.009, e, n=6)
    for i in (0.36, 0.68, 1.0):
        p = [q @ Vector((depth * i * i - 0.01, r * i * math.cos(k / ribs * math.tau), r * i * math.sin(k / ribs * math.tau))) for k in range(ribs + 1)]
        for u, v in zip(p, p[1:]):
            rod(u, v, r * (0.010 if i == 1.0 else 0.004), e, n=5)
    lathe([(-0.06 * r, 0.01), (-0.06 * r, hub * r), (0.04 * r, hub * r), (0.04 * r, 0.01)], e, q)
    return q


# ---------- navigation ----------
def gps2r():
    """GPS II R: an orange cube with two violet wings, a cluster of long antennas below and two lattices."""
    box((0, 0, 0), (1.9, 1.9, 1.9), foil('orange', (0.93, 0.50, 0.14), size=2.8), 0.04)
    for x, z, w, h in ((-0.45, 0.35, 0.7, 0.8), (0.5, 0.1, 0.55, 1.2)):
        box((x, -0.96, z), (w, 0.05, h), silver(), 0.02)
    box((0, 0, -1.0), (1.95, 1.95, 0.12), metal(), 0.02)
    m, b = plain('tube', (0.72, 0.76, 0.86), metal=0.6, rough=0.3), plain('tube blue', (0.20, 0.26, 0.52), metal=0.5, rough=0.35)
    for r, n, l in ((0.30, 4, 0.85), (0.72, 8, 0.62)):
        for k in range(n):
            a = (k + 0.5) / n * math.tau
            helix(r * math.cos(a), r * math.sin(a), -1.05, l, 0.13, m if k % 2 else b, 0.12)
    wings((0.95, 0, 0.1), 2, 1.75, 2.15, violet(), black(), face=(0, -1, 0.28), gap=0.10, yoke=0.45)
    e = plain('lattice', (0.66, 0.68, 0.74), metal=0.7, rough=0.4)
    for s in (1, -1):
        c = Vector((s * 0.95 - 0.35, -1.95, -s * 1.15 + 0.2))
        rod((s * 0.6 - 0.2, -0.95, -s * 0.8), c, 0.04, bronze(), n=8)
        for k in range(-2, 3):
            for d in ((1, 0.35), (0.35, 1)):
                u = Vector((d[0], 0.3 * d[0], d[1])).normalized()
                o = Vector((d[1], 0, -d[0])) * k * 0.24
                rod(c + o - u * 0.62, c + o + u * 0.62, 0.020, e, n=6)
    rod((0.4, 0.95, 0.9), (0.9, 1.3, 1.7), 0.03, white(), n=8)
    return dict(az=-34, el=-16, roll=-20)


def gps2f():
    """GPS II F: a bronze box between two long wings of three panels, a crowd of thick antennas below."""
    box((0, 0, 0), (2.1, 2.0, 2.2), foil('bronze box', (0.86, 0.56, 0.26), size=2.4), 0.05)
    w = plain('strip', (0.86, 0.84, 0.78), rough=0.4)
    for z in (-0.95, 0.95):
        box((0, -1.02, z), (2.12, 0.04, 0.09), w)
    for x in (-1.0, 0.1, 1.0):
        box((x, -1.02, 0), (0.07, 0.04, 2.0), w)
    lathe([(0, 0.01), (0, 1.22), (0.16, 1.22), (0.16, 0.01)], grey(), Matrix.Translation((0, 0, -1.08)) @ DOWN, n=8, angle=20)
    m = plain('pot', (0.62, 0.65, 0.68), metal=0.5, rough=0.35)
    for r, n in ((0.36, 4), (0.90, 8)):
        for k in range(n):
            a = (k + 0.5) / n * math.tau
            x, y = r * math.cos(a), r * math.sin(a)
            lathe([(0, 0.01), (0, 0.20), (0.10, 0.20), (0.12, 0.155), (0.52, 0.145), (0.60, 0.05), (0.60, 0.01)], m, Matrix.Translation((x, y, -1.24)) @ DOWN, n=20)
    rod((1.0, 0.85, -1.0), (2.0, 1.0, -1.35), 0.05, metal(), n=8)
    rod((2.0, 1.0, -1.35), (1.8, 1.0, -2.15), 0.14, white(), n=14)
    wings((1.05, 0, 0.35), 3, 1.95, 2.15, steel_blue(), light(), face=(0, -0.95, 0.4), gap=0.06, yoke=1.15)
    return dict(az=-32, el=-18, roll=-22)


def gps3():
    """GPS III: a tall grey-brown body, four large blue panels on forked arms."""
    b = foil('taupe', (0.42, 0.33, 0.27), size=2.0, depth=0.35, rough=0.32)
    box((0, 0, 0.2), (1.9, 1.8, 3.3), b, 0.04)
    box((0, -0.92, 0.45), (1.2, 0.05, 2.5), plain('panel', (0.60, 0.61, 0.63), rough=0.35, metal=0.3), 0.02)
    lathe([(0, 0.01), (0, 0.26), (0.9, 0.26), (0.9, 0.01)], white(), Matrix.Translation((-0.1, -1.0, 0.0)) @ UP, n=24)
    box((0, 0, -1.5), (2.0, 1.9, 0.12), white(), 0.02)
    m = plain('spike', (0.70, 0.70, 0.70), metal=0.4, rough=0.4)
    for r, n in ((0.32, 4), (0.78, 8)):
        for k in range(n):
            a = (k + 0.5) / n * math.tau
            x, y = r * math.cos(a), r * math.sin(a)
            lathe([(0, 0.01), (0, 0.17), (0.06, 0.17), (0.07, 0.07), (0.62, 0.05), (0.62, 0.01)], m, Matrix.Translation((x, y, -1.56)) @ DOWN, n=16)
    rod((0.9, 0.8, -1.4), (2.9, 1.0, -3.0), 0.03, metal(), n=8)
    for d in ((0.5, 0, 0.12), (0, 0.4, 0.3)):
        rod(Vector((2.9, 1.0, -3.0)) - Vector(d), Vector((2.9, 1.0, -3.0)) + Vector(d), 0.025, metal(), n=8)
    wings((0.95, 0, 0.7), 2, 2.05, 3.5, bright(), light(), face=(0, -1, 0.25), gap=0.09, yoke=1.9)
    return dict(az=-33, el=-14, roll=-16)


def galileo():
    """Galileo: a black and white box with a flat copper disc that sends the time, two narrow wings."""
    box((0, 0, 0), (1.15, 2.5, 1.1), black_foil(), 0.03)
    w = plain('radiator', (0.80, 0.81, 0.82), rough=0.35)
    for s in (1, -1):
        for y, h in ((-0.75, 0.8), (0.1, 0.7), (0.85, 0.6)):
            box((s * 0.585, y, 0.02), (0.03, h, 0.86), w, 0.01)
    box((0.05, -1.265, 0), (0.85, 0.03, 0.8), w, 0.01)
    lathe([(0, 0.01), (0, 0.72), (0.09, 0.72), (0.09, 0.01)], copper(), Matrix.Translation((0, -0.35, -0.56)) @ DOWN, n=6, angle=20)
    for y in (0.62, 0.86, 1.10):
        for x in (-0.3, 0.0, 0.3):
            helix(x, y, -0.55, 0.34, 0.075, plain('sar', (0.80, 0.77, 0.66), rough=0.45), 0.055)
    cone((-0.4, -1.12, -0.55), dark(), 0.22, 0.08, 0.13)
    ball((0.4, -1.1, -0.62), 0.11, metal())
    wings((0.6, 0, 0.05), 2, 2.55, 1.25, night(), black(), face=(0, -0.72, -0.7), gap=0.06, yoke=1.15, thick=0.04)
    return dict(az=-34, el=-46, roll=-14)


def glonassm():
    """GLONASS-M: a black drum behind a golden plate full of dark horns, eight violet panels."""
    lathe([(0, 0.05), (0, 0.55), (0.12, 0.66), (1.9, 0.66), (2.05, 0.4), (2.05, 0.05)], dark(), Matrix.Translation((0, 0, -0.65)) @ UP)
    s_ = plain('hoop', (0.72, 0.73, 0.75), metal=0.8, rough=0.35)
    for z in (-0.4, 0.05, 0.5, 0.95):
        lathe([(-0.05, 0.67), (-0.05, 0.70), (0.05, 0.70), (0.05, 0.67)], s_, Matrix.Translation((0, 0, z)) @ UP)
    for a in (0, 90, 180, 270):
        t = rot('Z', a + 45)
        box((t @ Vector((0.86, 0, 0.1))), (0.03, 0.75, 1.5), dark(), 0.0, t)
    g = plain('gold plate', (0.70, 0.50, 0.20), metal=0.7, rough=0.38, noise=0.12, scale=3)
    box((0, 0, -0.95), (1.5, 1.7, 0.42), g, 0.03)
    for x in (-0.48, 0, 0.48):
        for y in (-0.6, -0.2, 0.2, 0.6):
            lathe([(0, 0.01), (0, 0.15), (0.12, 0.13), (0.34, 0.05), (0.34, 0.01)], dark(), Matrix.Translation((x, y, -1.16)) @ DOWN, n=18)
    c = cells('deep violet', (0.050, 0.030, 0.30), (0.066, 0.042, 0.38), (0.55, 0.52, 0.80), cell=(0.36, 0.30), gap=0.014)
    for s in (1, -1):
        rod((s * 0.6, 0, 0.35), (s * 4.75, 0, 0.35), 0.055, metal(), n=10)
        for i in (0, 1):
            for u in (1, -1):
                t = rot('X', 24)
                at = Vector((s * (1.95 + i * 1.86), 0, 0.35)) + (t @ Vector((0, 0, u * 0.86)))
                box(at, (1.74, 0.05, 1.5), c, 0, t)
                box(at + Vector((0, 0.05, 0)), (1.78, 0.04, 1.54), black(), 0, t)
    return dict(az=-32, el=-8, roll=-10)


def glonassk():
    """GLONASS-K: a golden box on a long copper plate with rings and pots, dark wings on crossed struts."""
    box((0, 0, 0.35), (1.1, 1.5, 1.7), gold(), 0.04)
    p = plain('plate', (0.62, 0.42, 0.20), metal=0.65, rough=0.4, noise=0.12, scale=3)
    box((0, 0, -0.62), (1.05, 2.9, 0.22), p, 0.02)
    lathe([(0, 0.01), (0, 0.44), (0.10, 0.44), (0.10, 0.01)], plain('array', (0.80, 0.72, 0.56), metal=0.3, rough=0.45), Matrix.Translation((0, 0, -0.73)) @ DOWN, n=40)
    for k in range(12):
        a = k / 12 * math.tau
        rod((0.33 * math.cos(a), 0.33 * math.sin(a), -0.80), (0.33 * math.cos(a), 0.33 * math.sin(a), -0.98), 0.06, metal(), n=12)
    for y in (-1.25, -0.95, -0.65, 0.65, 0.95, 1.25):
        for x in (-0.3, 0.3):
            lathe([(0, 0.01), (0, 0.13), (0.24, 0.10), (0.24, 0.01)], dark(), Matrix.Translation((x, y, -0.73)) @ DOWN, n=18)
    lathe([(0, 0.18), (0.45, 0.18), (0.45, 0.01)], dark(), Matrix.Translation((0.2, 1.0, 0.7)) @ rot('Y', -60))
    rod((-0.2, 0.75, 1.2), (-0.9, 1.0, 2.2), 0.06, p, n=8)
    for s in (1, -1):
        for u, v in ((0.65, 1.1), (-0.65, 1.1), (0.65, -0.4), (-0.65, -0.4)):
            rod((s * 0.55, u * 0.5, 0.35 + v * 0.6), (s * 1.55, -u * 0.4, 0.35 + v * 0.35), 0.03, white(), n=8)
    wings((0.55, 0, 0.45), 2, 1.55, 2.75, night(), black(), face=(0, -1, 0.25), gap=0.08, yoke=1.0)
    return dict(az=-36, el=-34, roll=-14)


def gonets():
    """Gonets: a blue drum with a golden belt and three arms that carry silver cones."""
    c = cells('drum blue', (0.012, 0.055, 0.22), (0.018, 0.075, 0.29), (0.45, 0.52, 0.62), cell=(0.1, 0.035), gap=0.004)
    d = [(0, 0.03), (0, 0.40), (0.55, 0.40), (0.60, 0.36), (0.80, 0.36), (0.85, 0.40), (1.55, 0.40), (1.55, 0.03)]
    lathe(d, [c, gold(), dark()], Matrix.Translation((0, 0, -0.75)) @ UP, pick=lambda x, k: 1 if 0.56 < x < 0.84 else 2 if x < 0.001 or x > 1.549 else 0)
    for x, y in ((0.16, 0.1), (-0.16, 0.1), (0, -0.18)):
        cone((x, y, -0.75), dark(), 0.2, 0.05, 0.11)
    s_ = foil('cone', (0.80, 0.81, 0.84), size=3.4, depth=0.3, rough=0.25)
    for k in range(3):
        a = math.radians(-92 + 120 * k)
        u = Vector((math.cos(a), math.sin(a), -0.12)).normalized()
        v = Vector((-math.sin(a), math.cos(a), 0))
        t = Matrix((u, v, u.cross(v))).transposed().to_4x4()
        q = Vector((0, 0, -0.62)) + u * 0.38
        rod(q, q + u * 2.05, 0.022, metal(), n=8)
        for i in (0.42, 1.12):
            box(q + u * (i + 0.28), (0.60, 0.34, 0.025), night(), 0, t)
        e = q + u * 2.05
        lathe([(0, 0.02), (0, 0.14), (0.06, 0.18), (0.90, 0.33), (0.93, 0.33), (1.0, 0.25), (1.0, 0.02)], s_, Matrix.Translation(e + Vector((0, 0, 0.18))) @ rot('Z', math.degrees(a)) @ rot('Y', 62), n=36)
    rod((0, 0, 0.8), (0, 0, 2.9), 0.022, metal(), n=8)
    ball((0, 0, 2.95), 0.07, white())
    rod((0.36, 0, -0.5), (1.3, 0.9, 1.5), 0.012, metal(), n=6)
    return dict(az=-28, el=-24, roll=34)


# ---------- weather ----------
def goes(boom=True, front=None):
    """GOES: one amber wing of five panels, a black body full of instruments, a boom that measures the magnetic field."""
    b = black_foil()
    box((-0.4, 0, 0), (2.1, 2.2, 2.3), b, 0.05)
    box((-0.4, -0.55, -1.5), (1.0, 1.0, 1.0), plain('abi', (0.58, 0.59, 0.61), rough=0.45), 0.04)  # the camera
    cone((-0.4, -0.55, -1.95), dark(), 0.28, 0.20, 0.36)
    lathe([(0, 0.05), (0, 0.34), (0.8, 0.34), (0.8, 0.26), (0.3, 0.05)], black_foil(), Matrix.Translation((-0.9, 0.55, -1.15)) @ DOWN, n=32)  # it counts lightning
    dish((0.35, 0.65, -1.35), (0.15, 0.1, -1), 0.42, 0.12, white(), metal(), metal())
    for x, y, z, w in ((-1.2, -1.15, 0.3, 0.6), (-0.3, -1.15, 0.5, 0.8), (0.4, -1.15, -0.3, 0.45)):
        box((x, y, z), (w, 0.10, w * 1.1), silver(), 0.02)
    box((1.05, 0, 0.45), (0.65, 1.3, 1.2), silver(), 0.04)  # it looks at the sun
    for y in (-0.35, 0.05, 0.4):
        lathe([(0, 0.02), (0, 0.10), (0.5, 0.10), (0.5, 0.02)], white(), Matrix.Translation((1.0, y - 0.6, 0.65)) @ rot('Z', -90), n=20)
    wing_of_cells((1.3, 0, 0.35), (1, 0, 0), 5, 1.34, 3.9, front or brown(), light(), metal(), face=(0, -1, 0.15), gap=0.09, yoke=0.75, thick=0.06)
    if boom:
        a = Vector((-1.2, 0.9, 0.7))
        e = a + Vector((-0.86, 0.36, 0.36)).normalized() * 6.2
        beam(a, e, 0.20, 0.30, 0.014, metal())
        for k in (0.72, 1.0):
            q = a + (e - a) * k
            lathe([(-0.16, 0.02), (-0.16, 0.15), (0.16, 0.15), (0.16, 0.02)], white(), Matrix.Translation(q), n=24)
    return dict(az=-26, el=8, roll=-34)


def himawari():
    """Himawari and its relatives: the same idea with a blue wing and without the boom."""
    v = goes(False, blue())
    return dict(v, roll=-24)


def msg():
    """Meteosat: a drum of dark solar cells that turns a hundred times a minute."""
    c = cells('drum', (0.012, 0.013, 0.020), (0.018, 0.020, 0.030), (0.17, 0.18, 0.21), cell=(0.016, 0.0062), gap=0.0016, rough=0.28)
    g = gold()
    lathe([(0, 0.62), (0, 1.60), (0.05, 1.62), (2.35, 1.62), (2.40, 1.60), (2.40, 0.62)], [c, g], Matrix.Translation((-1.2, 0, 0)), n=96, pick=lambda x, k: 0 if 0.04 < x < 2.36 else 1)
    lathe([(0.02, 0.62), (0.5, 0.52), (0.5, 0.02)], dark(), Matrix.Translation((-1.2, 0, 0)))
    o, w = plain('frame', (0.66, 0.27, 0.10), metal=0.4, rough=0.45), white()
    for a, x, k in ((-62, 0.35, 0), (-28, -0.35, 1), (-96, -0.2, 1), (12, 0.45, 0)):
        t = rot('X', a + 90)
        q = t @ Vector((x, 0, 1.60))
        box(q, (0.80, 0.80, 0.07), o, 0, t)
        box(t @ Vector((x + 0.06, 0, 1.635)), (0.46, 0.46, 0.05), w if k else dark(), 0, t)
    for a in (-80, -5):
        t = rot('X', a + 90)
        box(t @ Vector((0.75, 0, 1.61)), (0.3, 0.5, 0.05), g, 0, t)
    lathe([(0, 1.15), (0.1, 1.15), (0.12, 0.66), (0.75, 0.66), (0.78, 0.40), (1.35, 0.40), (1.38, 0.10), (1.75, 0.08), (1.75, 0.01)], [plain('aerial', (0.30, 0.31, 0.33), metal=0.5, rough=0.4), w], Matrix.Translation((1.2, 0, 0)), n=64, pick=lambda x, k: 1 if 0.12 < x < 0.7 and int(k * 32) % 2 else 0)
    return dict(az=38, el=12, roll=14)


def mtg():
    """Meteosat of the third generation: a black tower with a silver hood and two short wings."""
    b = black_foil()
    box((0, 0, -0.1), (1.9, 2.0, 2.9), b, 0.06)
    box((-0.35, -0.2, 1.75), (1.0, 1.3, 1.0), b, 0.05)
    lathe([(0, 0.05), (0, 0.50), (0.55, 0.56), (0.55, 0.50), (0.1, 0.05)], silver(), Matrix.Translation((0.35, -0.1, 1.3)) @ UP, n=40)
    w = plain('radiator', (0.80, 0.81, 0.82), rough=0.35)
    for x, z, a, h in ((-0.45, 0.7, 0.7, 0.55), (0.5, 0.55, 0.55, 0.8), (0.25, -0.55, 1.0, 0.5)):
        box((x, -1.02, z), (a, 0.05, h), w, 0.01)
    box((0.2, -0.75, 1.72), (0.7, 0.06, 0.8), w, 0.01)
    dish((-0.4, -0.5, -1.85), (0, -0.25, -1), 0.62, 0.16, white(), metal(), metal())
    wings((0.95, 0, 0.0), 2, 1.55, 2.6, night(), plain('gold back', (0.60, 0.42, 0.14), metal=0.4, rough=0.45), face=(0, -1, 0.1), gap=0.05, yoke=1.35, thick=0.07)
    return dict(az=-30, el=-6, roll=-8)


def metop():
    """MetOp: the size of a bus, copper foil, white aerials like planks and one wing of eight panels."""
    c = foil('copper foil', (0.74, 0.36, 0.13), size=1.6)
    box((0, 0, 0), (6.0, 2.3, 2.5), c, 0.08)
    box((3.5, 0, 0.2), (1.5, 2.0, 2.0), silver(), 0.06)
    for x, w in ((-2.2, 1.1), (-0.7, 1.3), (1.1, 1.4)):
        box((x, -1.17, 0.35), (w, 0.08, 1.4), silver(), 0.03)
    for x in (-2.4, -1.1, 0.3, 1.7):
        box((x, -0.2, -1.55), (0.85, 1.1, 0.7), white() if int(x * 10) % 2 else dark(), 0.04)
    p = plain('plank', (0.78, 0.79, 0.80), rough=0.4)
    for s, z in ((1, -0.95), (-1, -0.95)):
        for d in ((-0.95, s * 0.62, -0.25), (0, s * 1.0, -0.25), (0.95, s * 0.62, -0.25)):
            v = Vector(d).normalized()
            at = Vector((-1.6, s * 1.25, z))
            u = v.cross(Vector((0, 0, 1))).normalized()
            t = Matrix((v, u, v.cross(u))).transposed().to_4x4()
            box(at + v * 1.75, (3.0, 0.32, 0.07), p, 0.02, t)
    dish((2.6, -0.3, -1.65), (0.1, -0.2, -1), 0.55, 0.15, white(), metal(), metal())
    for x, y in ((-2.8, 0.5), (-1.6, 0.7), (0.8, 0.7)):
        rod((x, y, 1.25), (x - 0.2, y, 2.5), 0.05, white(), n=10)
    rod((4.2, 0, 0.6), (6.0, 0, 1.5), 0.09, metal(), n=10)
    wing_of_cells((5.8, 0, 1.4), (0.9, 0, 0.42), 8, 1.0, 4.6, night(), light(), metal(), face=(-0.1, -1, 0.3), gap=0.06, yoke=0.3, thick=0.05)
    return dict(az=-24, el=-8, roll=4)


def jpss():
    """NOAA 20 and 21: a grey block, a copper box with open doors, a small dish on an arm and one long wing."""
    g = plain('jpss', (0.46, 0.47, 0.49), rough=0.45, noise=0.12, scale=1.5)
    c = foil('dark copper', (0.55, 0.30, 0.10), size=2.2)
    box((0, 0, 0), (3.6, 1.7, 1.7), g, 0.05)
    box((-2.3, 0, -0.1), (1.3, 1.8, 1.7), c, 0.04)
    box((-2.95, 0, -0.1), (0.05, 1.3, 1.1), dark())
    for z, a in ((0.85, -40), (-1.05, 40)):
        box((-3.3, 0, z), (0.9, 1.7, 0.05), c, 0.01, rot('Y', a))
    box((-0.8, 0, 0.95), (2.0, 1.75, 0.3), plain('radiator', (0.80, 0.81, 0.82), rough=0.35), 0.03)
    for x, w, h, m in ((-1.0, 0.9, 0.7, c), (0.15, 0.8, 0.55, g), (1.2, 0.9, 0.8, c)):
        box((x, -0.1, -0.85 - h / 2), (w, 1.1, h), m, 0.03)
        cone((x, -0.1, -0.85 - h), dark(), 0.16, 0.20, 0.27)
    dish((0.5, -0.85, -1.4), (-0.2, -0.6, -1), 0.42, 0.11, white(), metal(), metal())
    rod((-1.4, 0.3, 1.0), (-1.2, 0.3, 2.0), 0.05, metal(), n=10)
    dish((-1.2, 0.3, 2.05), (0.2, -0.3, 1), 0.36, 0.10, white(), metal(), metal())
    v = cells('grey violet', (0.10, 0.10, 0.19), (0.135, 0.135, 0.24), (0.46, 0.46, 0.55), cell=(0.32, 0.20), gap=0.010)
    wing_of_cells((1.8, 0.2, 0.1), (1, 0, 0.16), 3, 2.75, 1.9, v, light(), metal(), face=(0.1, -0.9, 0.45), gap=0.08, yoke=0.5, thick=0.05)
    return dict(az=-28, el=-12, roll=-6)


# ---------- watching the Earth ----------
def sentinel1():
    """Sentinel-1: a golden tower on a white radar aerial of twelve metres, a long blue wing on each side."""
    g = gold()
    box((0, 0, 1.55), (1.4, 1.5, 2.7), g, 0.05)
    t = plain('truss', (0.80, 0.80, 0.78), metal=0.5, rough=0.4)
    for s in (1, -1):
        for a, b in (((-0.7, 0.2), (0.7, 1.5)), ((0.7, 0.2), (-0.7, 1.5)), ((-0.7, 1.5), (0.7, 2.8)), ((0.7, 1.5), (-0.7, 2.8))):
            rod((a[0], s * 0.79, a[1]), (b[0], s * 0.79, b[1]), 0.05, t, n=8)
        for x in (-0.7, 0.7):
            rod((x, s * 0.78, 0.1), (x, s * 0.78, 2.9), 0.05, t, n=8)
    w = plain('sar face', (0.82, 0.82, 0.80), rough=0.5)
    for k in range(5):
        y = (k - 2) * 2.46
        box((0, y, 0), (0.86, 2.42, 0.10), g, 0.02)
        box((0, y, -0.08), (0.88, 2.44, 0.07), w, 0.01)
        if k != 2:
            rod((0.3, y * 0.95, 0.05), (0.3, y * 0.2, 0.6), 0.035, t, n=8)
    ball((0.3, 0.3, 3.0), 0.2, dark())
    rod((-0.4, 0, 2.9), (-0.4, 0, 3.4), 0.05, white())
    wings((0.7, 0, 1.9), 5, 1.75, 2.1, blue(), light(), face=(0, -0.8, 0.6), gap=0.05, yoke=0.75)
    return dict(az=-40, el=-14, roll=-10)


def sentinel2():
    """Sentinel-2: a dark golden block with its camera in front and one wing of three panels."""
    g = foil('s2', (0.62, 0.43, 0.16), size=2.2)
    box((0, 0, 0), (1.8, 3.0, 1.8), black_foil(), 0.05)
    box((0, -1.15, 0.1), (1.86, 0.9, 1.95), g, 0.05)
    box((-0.1, 1.2, 0.2), (1.7, 0.8, 2.2), g, 0.05)
    cone((0, -1.0, -0.88), dark(), 0.35, 0.35, 0.5)
    w = plain('radiator', (0.80, 0.81, 0.82), rough=0.35)
    box((-0.92, 0.2, 0.1), (0.04, 1.4, 1.1), w, 0.01)
    box((-0.94, -1.1, 0.2), (0.04, 0.6, 0.9), w, 0.01)
    dish((0.4, 0.9, -1.15), (0.1, 0.1, -1), 0.3, 0.08, white(), metal(), metal())
    rod((-0.4, 1.0, 1.3), (-0.4, 1.0, 1.8), 0.05, white(), n=10)
    wing_of_cells((0.9, 0.3, 0.2), (1, 0, 0), 3, 1.75, 2.0, night(), black(), metal(), face=(0, -0.75, 0.66), gap=0.06, yoke=0.9, thick=0.05)
    return dict(az=-36, el=10, roll=-14)


def sentinel3():
    """Sentinel-3: a tall black body with a gold and a silver dish, one brown wing with bright lines."""
    b = black_foil()
    box((0, 0, 0), (1.9, 2.0, 3.6), b, 0.06)
    lathe([(0, 0.03), (0, 0.62), (0.06, 0.66), (0.06, 0.03)], black_foil(), Matrix.Translation((0.1, -1.03, 0.55)) @ rot('Z', -90), n=44)
    dish((0.05, -1.1, -1.05), (0, -1, 0.05), 0.66, 0.15, foil('mirror', (0.82, 0.84, 0.87), size=1.8, depth=0.2, rough=0.2), metal())
    dish((0.55, -1.08, -0.15), (0, -1, 0.1), 0.26, 0.06, white(), metal())
    rod((-0.8, -0.7, 1.4), (-1.35, -1.0, 1.65), 0.05, metal(), n=8)
    dish((-1.4, -1.05, 1.65), (-0.1, -1, 0.1), 0.42, 0.06, gold(), gold())
    w = plain('radiator', (0.80, 0.81, 0.82), rough=0.35)
    for z, h in ((1.2, 0.8), (0.1, 0.9), (-1.0, 0.8)):
        box((0.97, 0.1, z), (0.05, 1.3, h), w, 0.01)
    p = cells('s3', (0.055, 0.030, 0.026), (0.070, 0.040, 0.034), (0.62, 0.52, 0.44), cell=(0.86, 0.62), gap=0.018, rough=0.35)
    wing_of_cells((-0.95, 0.2, -0.4), (-1, 0, 0), 3, 1.75, 2.5, p, light(), metal(), face=(0, -1, 0.1), gap=0.06, yoke=1.1, thick=0.05)
    return dict(az=-20, el=6, roll=8)


def sentinel6():
    """Sentinel-6: a golden house in space. Its roof is made of solar cells, below hangs the radar that measures the sea."""
    g = gold()
    sec = lambda y, k=1.0: [Vector((x * k, y, z)) for x, z in ((-1.0, -0.75), (1.0, -0.75), (1.0, 0.1), (0.12, 1.15), (-0.12, 1.15), (-1.0, 0.1))]
    loft([sec(-2.3), sec(2.3)], g, smooth=False)
    c = cells('roof', (0.020, 0.020, 0.032), (0.028, 0.028, 0.044), (0.20, 0.20, 0.25), cell=(0.30, 0.42), gap=0.010)
    o = plain('rim', (0.60, 0.34, 0.10), rough=0.5)
    for s in (1, -1):
        t = rot('Y', s * 48)
        at = Vector((s * 1.02, 0.25, 0.30))
        box(at + (t @ Vector((0, 0, 0.06))), (2.3, 5.3, 0.03), c, 0, t)
        box(at, (2.36, 5.36, 0.05), o, 0, t)
        t2 = rot('Y', s * 68)
        box(Vector((s * 1.95, 0.25, -1.25)) + (t2 @ Vector((0, 0, 0.05))), (1.1, 5.1, 0.03), c, 0, t2)
        box(Vector((s * 1.95, 0.25, -1.25)), (1.14, 5.14, 0.05), o, 0, t2)
    lathe([(0, 0.03), (0, 0.70), (0.10, 0.74), (0.42, 0.30), (0.46, 0.05)], silver(), Matrix.Translation((0, -0.6, -0.78)) @ DOWN, n=48)
    for x, z in ((-0.45, 0.1), (0.1, 0.35), (0.45, -0.25), (-0.2, -0.4)):
        box((x, -2.34, z), (0.38, 0.08, 0.34), white() if x < 0.3 else silver(), 0.02)
    dish((0.35, 1.5, -0.95), (0, 0.1, -1), 0.24, 0.07, white(), metal(), metal())
    return dict(az=-44, el=-4, roll=-10)


def aqua():
    """Aqua and Aura: silver boxes in a row and one long olive wing."""
    f = silver()
    for y, w, h, m in ((-2.0, 2.0, 1.9, f), (0.1, 2.2, 2.1, white()), (2.1, 2.0, 1.9, f)):
        box((0, y, 0), (w, 2.0, h), m, 0.05)
    for y, h, m in ((-2.4, 0.8, white()), (-0.9, 0.6, gold()), (0.6, 0.9, white()), (2.2, 0.7, f)):
        box((0.1, y, -1.0 - h / 2), (1.2, 1.0, h), m, 0.04)
        cone((0.1, y, -1.0 - h), dark(), 0.18, 0.18, 0.28)
    lathe([(0, 0.02), (0, 0.8), (0.12, 0.82), (0.12, 0.02)], white(), Matrix.Translation((0, -3.02, 0.1)) @ rot('Z', -90), n=40)
    dish((-0.5, 1.4, -1.6), (-0.2, 0.2, -1), 0.4, 0.1, white(), metal(), metal())
    o = cells('olive', (0.19, 0.17, 0.075), (0.24, 0.215, 0.095), (0.44, 0.40, 0.22), cell=(0.46, 0.26), gap=0.012, rough=0.35)
    wing_of_cells((1.0, 1.6, 0.4), (1, 0.05, 0.1), 7, 1.75, 4.4, o, light(), metal(), face=(0, -0.72, 0.7), gap=0.06, yoke=1.3, thick=0.05)
    return dict(az=-40, el=14, roll=-16)


def swot():
    """SWOT: a golden body between two wings, and a mast of ten metres with a radar aerial at each end."""
    g = gold()
    box((0, 0.3, 0), (1.5, 3.8, 1.5), g, 0.05)
    lathe([(0, 0.05), (0, 0.98), (0.08, 1.0), (0.08, 0.05)], g, Matrix.Translation((0, -1.62, 0)) @ rot('Z', -90), n=40)
    lathe([(0.09, 0.01), (0.09, 0.16), (0.2, 0.12), (0.2, 0.01)], dark(), Matrix.Translation((0, -1.62, 0)) @ rot('Z', -90), n=24)
    dish((0.15, 1.0, -1.0), (0, 0, -1), 0.55, 0.14, white(), metal(), metal())
    m = plain('mast', (0.12, 0.12, 0.13), rough=0.5)
    rod((-0.3, 2.35, -0.6), (-0.3, -2.8, -3.0), 0.045, m, n=10)
    for s in (1, -1):
        a = Vector((0, 1.9, -0.9))
        e = Vector((0, 1.9 + s * 4.6, -1.25))
        rod(a, e, 0.05, m, n=10)
        box(e + Vector((0, 0, 0.1)), (4.6, 0.10, 0.32), plain('ka', (0.70, 0.58, 0.32), metal=0.3, rough=0.4), 0.01, rot('X', s * 14))
    c = cells('swot', (0.050, 0.060, 0.115), (0.068, 0.080, 0.150), (0.40, 0.42, 0.52), cell=(0.32, 0.22), gap=0.010)
    wings((0.75, -0.1, 0.35), 3, 2.0, 3.2, c, light(), face=(0, -1, 0.35), gap=0.10, yoke=1.1)
    return dict(az=-30, el=14, roll=-12)


def grace():
    """GRACE-FO: two of these fly behind each other and measure how strongly the Earth pulls. A flat bar of solar cells."""
    c = cells('grace', (0.030, 0.022, 0.028), (0.042, 0.030, 0.038), (0.58, 0.27, 0.12), cell=(0.36, 0.17), gap=0.012, rough=0.3)
    sec = lambda y: [Vector((x, y, z)) for x, z in ((-0.97, -0.36), (0.97, -0.36), (0.36, 0.36), (-0.36, 0.36))]
    loft([sec(-1.55), sec(1.55)], c, smooth=False)
    e = plain('end', (0.80, 0.78, 0.72), rough=0.4)
    for y in (-1.57, 1.57):
        loft([[v * 1.02 for v in sec(y / 1.02)], [v * 1.02 for v in sec((y + 0.05) / 1.02)]], e, smooth=False)
    lathe([(0, 0.02), (0, 0.17), (0.05, 0.19), (0.05, 0.02)], dark(), Matrix.Translation((0, -1.60, -0.05)) @ rot('Z', -90), n=36)
    for x, z in ((-0.55, -0.22), (0.55, -0.22), (-0.3, 0.16), (0.3, 0.16)):
        box((x, -1.60, z), (0.16, 0.05, 0.10), gold(), 0.01)
    box((0, 0, -0.38), (1.8, 3.0, 0.04), silver(), 0.01)
    ball((0, 0.6, 0.42), 0.09, white())
    return dict(az=-34, el=20, roll=-12)


def nisar():
    """NISAR: a mesh dish of twelve metres on a long arm, far larger than the satellite itself."""
    g = gold()
    box((0, 0, 0), (1.5, 1.6, 1.8), g, 0.04)
    lathe([(0, 0.05), (0, 0.80), (1.5, 0.80), (1.5, 0.05)], [g, silver()], Matrix.Translation((0, 0.75, 0.1)) @ rot('Z', 90), n=8, angle=20, pick=lambda x, k: int(k * 8) % 2)
    m = plain('mast', (0.12, 0.12, 0.13), rough=0.5)
    a, b, c = Vector((0, -0.7, -0.6)), Vector((0, -4.4, -0.2)), Vector((0, -7.6, 3.2))
    for p, q in ((a, b), (b, c)):
        rod(p, q, 0.10, m, n=12)
    ball(b, 0.2, metal())
    net((0, -4.6, 6.6), (0, 0.42, -0.9), 6.0, 1.5, ribs=24, colour=(0.60, 0.42, 0.16), a=0.62)
    wings((0.75, 0.2, 0.5), 3, 1.65, 1.9, night(), light(), face=(0, -0.6, 0.8), gap=0.06, yoke=0.8)
    return dict(az=52, el=8, roll=-14)


def smap():
    """SMAP: a golden mesh dish of six metres that spins fourteen times a minute above a small body."""
    box((0, 0, 0), (1.4, 1.4, 1.7), gold(), 0.04)
    lathe([(0, 0.05), (0, 0.55), (0.9, 0.42), (0.9, 0.05)], silver(), Matrix.Translation((0, 0, 0.85)) @ UP, n=36)
    m = plain('mast', (0.12, 0.12, 0.13), rough=0.5)
    rod((0.35, 0, 1.6), (2.4, 0, 2.6), 0.07, m, n=10)
    rod((2.4, 0, 2.6), (2.9, 0, 5.0), 0.07, m, n=10)
    net((0.35, 0, 6.2), (0.10, 0, -1), 3.0, 0.75, ribs=20, colour=(0.62, 0.40, 0.12), a=0.62)
    cone((0, 0, 1.75), white(), 0.7, 0.16, 0.36, UP)
    for k, (d, n) in enumerate((((1, 0.2, 0), 1), ((-1, 0.2, 0), 1), ((0, 1, 0), 1))):
        wing_of_cells(Vector(d) * 0.7 + Vector((0, 0, -0.5)), d, n, 1.9, 1.5, blue(), light(), metal(), face=(0, -0.7, -0.7) if k < 2 else (0, 0.3, -1), gap=0.05, yoke=0.25, thick=0.04)
    return dict(az=-30, el=10, roll=-4)


MODELS = dict(gps2r=gps2r, gps2f=gps2f, gps3=gps3, galileo=galileo, glonassm=glonassm, glonassk=glonassk, gonets=gonets, goes=goes, himawari=himawari, msg=msg, mtg=mtg, metop=metop, jpss=jpss,
              sentinel1=sentinel1, sentinel2=sentinel2, sentinel3=sentinel3, sentinel6=sentinel6, aqua=aqua, swot=swot, grace=grace, nisar=nisar, smap=smap)
