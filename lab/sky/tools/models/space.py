"""Satellites and stations, built from their published sizes. Every function builds one thing at 0,0,0; x = along the wings, -z = towards the Earth."""
import math

from kit import Matrix, Vector, ball, beam, box, cells, dish, foil, lathe, plain, rod, rot, wing_of_cells

X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)


def white():
    return plain('white', (0.66, 0.67, 0.68), rough=0.45, noise=0.12, scale=1.6)


def grey():
    return plain('grey', (0.34, 0.36, 0.39), rough=0.5, noise=0.15, scale=2)


def dark():
    return plain('dark', (0.035, 0.038, 0.045), rough=0.42)


def metal():
    return plain('metal', (0.72, 0.74, 0.77), metal=1, rough=0.32)


def gold():
    return foil('gold', (0.93, 0.62, 0.20))


def silver():
    return foil('silver', (0.80, 0.82, 0.86), size=2.4, rough=0.22)


def black_foil():
    return foil('black foil', (0.055, 0.058, 0.07), size=2.6, rough=0.3)


def blue():
    return cells('blue', (0.006, 0.020, 0.100), (0.010, 0.032, 0.150), (0.30, 0.36, 0.48), cell=(0.40, 0.24), gap=0.012)


def bluebird():
    """BlueBird: one huge flat antenna, 64 square metres, that talks to ordinary phones."""
    t = cells('bb tiles', (0.012, 0.013, 0.018), (0.020, 0.022, 0.030), (0.30, 0.31, 0.33), cell=(0.5, 0.5), gap=0.012)
    w = plain('bb face', (0.62, 0.63, 0.64), rough=0.45)
    m = plain('bb patch', (0.36, 0.37, 0.39), metal=0.6, rough=0.4)
    for i in range(6):
        for k in range(6):
            at = Vector(((i - 2.5) * 1.36, (k - 2.5) * 1.36, 0))
            box(at + Vector((0, 0, 0.05)), (1.31, 1.31, 0.05), t)
            box(at, (1.31, 1.31, 0.05), w, 0.01)
            for x in (-0.33, 0.33):
                for y in (-0.33, 0.33):
                    box(at + Vector((x, y, -0.04)), (0.5, 0.5, 0.03), m, 0.01)
    box((0, 0, 0.75), (1.5, 1.5, 1.3), silver(), 0.04)
    box((0, -0.77, 0.8), (1.0, 0.04, 0.9), white(), 0.02)
    ball((0.5, 0.4, 1.45), 0.16, dark())
    dish((-0.35, -0.2, 1.6), (-0.3, -0.4, 1), 0.34, 0.09, white(), metal(), metal())
    return dict(az=-34, el=27, roll=-12)


def iss():
    """The International Space Station, 109 m wide."""
    al = plain('truss', (0.50, 0.50, 0.49), metal=0.35, rough=0.45)
    w = plain('module', (0.60, 0.60, 0.59), rough=0.5, noise=0.2, scale=0.6)
    r_ = plain('radiator', (0.74, 0.75, 0.76), rough=0.4)
    front = cells('iss cells', (0.060, 0.030, 0.012), (0.085, 0.045, 0.018), (0.40, 0.30, 0.16), cell=(0.55, 0.42), gap=0.03, rough=0.3)
    back = plain('iss back', (0.55, 0.30, 0.10), rough=0.5, noise=0.1, scale=0.5)
    new = cells('iss new', (0.010, 0.014, 0.05), (0.014, 0.022, 0.07), (0.28, 0.30, 0.36), cell=(0.6, 0.6), gap=0.03)
    # the beam across, with its narrow outer parts
    beam((-14, 0, 0), (14, 0, 0), 4.2, 3.5, 0.13, al)
    for s in (1, -1):
        beam((s * 14, 0, 0), (s * 48, 0, 0), 3.0, 3.4, 0.11, al)
        for x in (17, 32, 46):
            box((s * x, 0, 0), (2.6, 2.6, 2.6), grey(), 0.1)
        rod((s * 14.6, 0, 0), (s * 16, 0, 0), 2.1, al, n=40)
    box((0, 0, 0), (12, 3.2, 3.0), white(), 0.1)
    # eight wings, each with two blankets and a mast
    for s in (1, -1):
        for x in (18.5, 45):
            for u in (1, -1):
                c = s * x + s * (3.0 if x < 30 else -0.5)
                rod((c, 0, u * 1.2), (c, 0, u * 38.5), 0.28, al, n=10)
                box((c, 0, u * 3.6), (11.4, 0.5, 0.7), al, 0.05)
                box((c, 0, u * 38.4), (11.4, 0.4, 0.6), al, 0.05)
                for b in (1, -1):
                    box((c + b * 3.15, -0.03, u * 21), (4.6, 0.05, 34), front)
                    box((c + b * 3.15, 0.03, u * 21), (4.6, 0.05, 34), back)
                if x == 45 or (x < 30 and u == 1):
                    for b in (1, -1):
                        box((c + b * 2.6, -0.9, u * 14.5), (3.6, 0.05, 17), new)
        # the large white radiators stand up behind the beam
        up = Matrix.Translation((s * 9.6, 2.0, 0.6)) @ rot('X', 42)
        for k in (-1, 0, 1):
            for q in range(7):
                m = up @ Vector((k * 3.6, 2.2 + q * 2.95, 0))
                box(m, (3.3, 2.85, 0.12), r_, 0.02, rot('X', 42 + (5 if q % 2 else -5)))
            rod(up @ Vector((k * 3.6, 0, -0.2)), up @ Vector((k * 3.6, 21.5, -0.2)), 0.10, al, n=8)
        for z in (1, -1):
            box((s * 24, 3.4, z * 4.6), (3.2, 0.1, 8.0), r_, 0.02)

    def module(a, b, r, m=w, cone=0.8):
        a, b = Vector(a), Vector(b)
        l = (b - a).length
        t = Matrix.Translation(a) @ (b - a).to_track_quat('X', 'Z').to_matrix().to_4x4()
        p = [(0, r * 0.55), (cone * 0.6, r * 0.97), (cone, r)]
        n = max(1, round(l / 2.4))
        for k in range(1, n):
            x = cone + (l - 2 * cone) * k / n
            p += [(x - 0.12, r), (x - 0.06, r * 1.03), (x + 0.06, r * 1.03), (x + 0.12, r)]
        p += [(l - cone, r), (l - cone * 0.6, r * 0.97), (l, r * 0.55)]
        lathe(p, m, t, n=48)
    z = -4.6
    module((0, -4.0, z), (0, 4.6, z), 2.2)            # Destiny
    module((0, -11.2, z), (0, -4.2, z), 2.2)          # Harmony
    module((-2.0, -8.6, z), (-9.0, -8.6, z), 2.25)    # Kibo's side
    module((2.0, -8.6, z), (8.8, -8.6, z), 2.25)      # Columbus
    module((-9.0, -8.6, z), (-14.0, -8.6, z), 2.2)
    box((-16.6, -8.6, z - 0.5), (5.0, 5.0, 1.2), white(), 0.1)
    module((-5.4, -8.6, z + 2.0), (-5.4, -8.6, z + 5.6), 2.15)
    module((0, 4.8, z), (0, 10.2, z), 2.2)            # Unity
    module((2.0, 7.6, z), (6.4, 7.6, z), 1.9)         # Quest
    module((-2.0, 7.6, z), (-8.6, 7.6, z), 2.2)       # Tranquility
    module((-6.4, 7.6, z - 2.0), (-6.4, 7.6, z - 3.7), 1.4, dark(), 0.4)  # the Cupola
    g2 = plain('ru', (0.62, 0.63, 0.60), rough=0.6, noise=0.2, scale=0.7)
    module((0, 10.6, z), (0, 23.0, z), 2.05, g2)      # Zarya
    module((0, 23.4, z), (0, 36.0, z), 2.05, g2)      # Zvezda
    module((0, 25.0, z - 2.0), (0, 25.0, z - 15.0), 2.1, white())  # Nauka
    module((0, 12.5, z - 2.0), (0, 12.5, z - 8.0), 1.2, g2)
    for y, x, l in ((31, 2, 11.5), (17, 2, 10.0)):
        for s in (1, -1):
            box((s * (x + l / 2), y, z), (l, 3.0, 0.08), new)
    for s in (1, -1):
        box((s * 9.6, 25.0, z - 11), (12.5, 0.08, 2.8), new)
    # ships
    for at, to, r in (((0, -11.4, z), (0, -17.6, z), 1.95), ((0, -8.6, z + 2.0), (0, -8.6, z + 8.0), 1.95), ((0, 36.2, z), (0, 43.0, z), 1.3), ((0, 12.5, z - 8.2), (0, 12.5, z - 15.0), 1.3)):
        module(at, to, r, w if r > 1.5 else g2, 1.2)
    for s in (1, -1):
        box((s * 4.0, 41.5, z), (4.4, 1.6, 0.06), new)
        box((s * 4.0, 12.5, z - 13.4), (4.4, 0.06, 1.6), new)
    # Canadarm2
    a, b, c = Vector((3, -3, z + 3)), Vector((7, -8, z + 9)), Vector((12, -5, z + 4))
    for p, q in ((a, b), (b, c)):
        rod(p, q, 0.24, white(), n=12)
    ball(b, 0.45, white())
    return dict(az=-28, el=24, roll=-6)


def tiangong():
    """The Chinese station: three modules in a T, two pairs of large wings at its ends."""
    w = plain('module', (0.62, 0.62, 0.61), rough=0.5, noise=0.18, scale=0.6)
    c = cells('cs cells', (0.035, 0.016, 0.030), (0.050, 0.024, 0.040), (0.30, 0.24, 0.26), cell=(0.5, 0.4), gap=0.025, rough=0.3)
    back = plain('cs back', (0.50, 0.34, 0.16), rough=0.5)

    def body(a, b, parts):
        a, b = Vector(a), Vector(b)
        lathe(parts, w, Matrix.Translation(a) @ (b - a).to_track_quat('X', 'Z').to_matrix().to_4x4(), n=56)
    ring = lambda x, r: [(x - 0.1, r), (x - 0.05, r * 1.03), (x + 0.05, r * 1.03), (x + 0.1, r)]
    # the core with its ball at the front, along y
    ball((0, 0, 0), 1.65, w)
    body((0, 1.2, 0), (0, 17, 0), [(0, 1.1), (0.4, 1.4), *ring(2.2, 1.4), (4.6, 1.4), (5.6, 2.1), *ring(8, 2.1), *ring(10.6, 2.1), (13.6, 2.1), (14.4, 1.7), (15.8, 1.7), (15.8, 1.0)])
    for s in (1, -1): # both laboratories
        body((s * 1.4, 0, 0), (s * 19, 0, 0), [(0, 0.9), (0.5, 1.5), (1.0, 2.1), *ring(3.4, 2.1), *ring(6.0, 2.1), (8.4, 2.1), (9.2, 1.4), (13.4, 1.4), (13.9, 1.75), (15.6, 1.75), (15.9, 0.9), (17.4, 0.7), (17.4, 0.1)])
        for u in (1, -1):
            b = Vector((s * 18.2, 0, u * 0.6))
            rod(b, b + Vector((0, 0, u * 27.2)), 0.16, metal(), n=10)
            for x in (1.3, -1.3):
                box((s * 18.2 + x, -0.03, u * 15.0), (2.35, 0.05, 25), c)
                box((s * 18.2 + x, 0.03, u * 15.0), (2.35, 0.05, 25), back)
            for z in (2.3, 27.7):
                box((s * 18.2, 0, u * z), (5.2, 0.3, 0.4), metal(), 0.04)
        box((s * 6.6, 8.6, 0), (9.0, 2.6, 0.06), c, 0, rot('X', 52))
        rod((s * 1.4, 8.6, 0), (s * 3, 8.6, 0), 0.1, metal(), n=8)
    # a crew ship in front, a cargo ship behind
    body((0, -1.4, 0), (0, -10.4, 0), [(0, 0.6), (0.3, 1.1), (2.6, 1.13), (2.9, 0.8), (3.2, 0.8), (5.4, 1.3), (8.2, 1.4), (8.6, 1.2), (8.9, 0.6)])
    body((0, 17.2, 0), (0, 27.4, 0), [(0, 0.7), (0.6, 1.5), (1.2, 1.67), *ring(3.6, 1.67), (6.8, 1.67), (7.2, 1.4), (10.0, 1.4), (10.2, 0.9)])
    for s in (1, -1):
        box((s * 4.6, -8.2, 0), (6.4, 1.7, 0.06), c, 0, rot('X', 52))
        box((s * 5.4, 25.6, 0), (7.6, 2.1, 0.06), c, 0, rot('X', 52))
        rod((0, -8.2, 0), (s * 2, -8.2, 0), 0.07, metal(), n=8)
        rod((0, 25.6, 0), (s * 2, 25.6, 0), 0.07, metal(), n=8)
    dish((0, 6.8, 2.7), (0.3, -0.5, 1), 0.9, 0.24, white(), metal(), metal())
    rod((1.2, 3.4, 1.8), (6.4, 6.4, 3.2), 0.16, white(), n=12)
    return dict(az=-30, el=30, roll=-7)


def hubble():
    """The Hubble telescope: a silver tube with an open lid, two wings, two small dishes on arms."""
    f = foil('hst', (0.78, 0.80, 0.84), size=2.0, depth=0.42, rough=0.22)
    lathe([(0, 1.30), (0, 1.52), (5.2, 1.52), (5.25, 1.60), (5.45, 1.60), (5.5, 1.56), (8.4, 1.56), (8.45, 2.05), (8.6, 2.14), (12.2, 2.14), (12.6, 1.9), (13.1, 1.0), (13.1, 0.05)], f, Matrix.Translation((-6.4, 0, 0)))
    lathe([(0.02, 1.30), (2.6, 1.28), (2.6, 0.02)], plain('inside', (0.006, 0.006, 0.008), rough=0.7), Matrix.Translation((-6.4, 0, 0)))
    for x in (1.2, 2.6, 4.0, 6.6, 7.8):
        lathe([(x - 0.03, 1.55), (x, 1.60), (x + 0.03, 1.55)] if x < 5.3 else [(x - 0.03, 1.58), (x, 1.63), (x + 0.03, 1.58)], metal(), Matrix.Translation((-6.4, 0, 0)))
    lathe([(0, 0.01), (0, 1.5), (0.09, 1.5), (0.09, 0.01)], f, Matrix.Translation((-7.86, 0, 2.02)) @ rot('Y', -72))  # the lid, open at the top edge
    for y in (0.5, -0.5):
        rod((-6.45, y, 1.5), (-6.7, y, 1.72), 0.07, metal(), n=8)
    c = cells('hst cells', (0.010, 0.014, 0.05), (0.016, 0.024, 0.075), (0.42, 0.42, 0.40), cell=(0.35, 0.26), gap=0.015)
    for s in (1, -1):
        rod((-0.6, s * 1.5, 0), (-0.6, s * 2.5, 0), 0.10, metal())
        t = rot('Y', -38)
        at = Matrix.Translation((-0.6, s * 3.85, 0)) @ t
        box(at @ Vector((0, 0, 0)), (6.9, 2.5, 0.05), c, 0, t)
        box(at @ Vector((0, 0, -0.05)), (6.9, 2.5, 0.05), plain('back', (0.45, 0.45, 0.44), rough=0.5), 0, t)
        for k in (-1, 0, 1):
            box(at @ Vector((k * 3.45, 0, 0)), (0.1, 2.6, 0.13), metal(), 0, t)
        for k in (-1, 1):
            box(at @ Vector((0, k * 1.27, 0)), (7.0, 0.09, 0.13), metal(), 0, t)
        rod((-0.3, 0, s * 1.5), (-0.9, 0, s * 4.4), 0.06, metal(), n=10)
        dish((-0.9, 0, s * 4.5), (-0.5, -0.6, s * 0.7), 0.62, 0.16, white(), metal(), metal())
    for y in (0.6, -0.6):
        rod((2.4, y, 2.1), (4.2, y, 2.22), 0.03, gold(), n=8)
    return dict(az=-38, el=20, roll=20)


def photos():
    """A camera that looks down at the Earth, like WorldView: a barrel in a six-sided body with short wings."""
    g = gold()
    hexa = lambda r, z: [Vector((r * math.cos(k / 6 * math.tau + 0.5236), r * math.sin(k / 6 * math.tau + 0.5236), z)) for k in range(6)]
    from kit import loft
    loft([hexa(1.22, 0.1), hexa(1.22, 2.7)], g, smooth=False)
    loft([hexa(1.28, -0.05), hexa(1.28, 0.12)], white(), smooth=False)
    lathe([(0, 0.86), (0, 1.0), (0.18, 1.02), (0.22, 0.98), (2.7, 0.98), (3.0, 1.1)], black_foil(), Matrix.Translation((0, 0, -3.0)) @ rot('Y', -90))
    lathe([(0.01, 0.86), (1.5, 0.84), (1.5, 0.01)], plain('inside', (0.006, 0.006, 0.008), rough=0.7), Matrix.Translation((0, 0, -3.0)) @ rot('Y', -90))
    for k in (0.55, 1.5, 2.4):
        lathe([(k - 0.03, 0.98), (k, 1.02), (k + 0.03, 0.98)], metal(), Matrix.Translation((0, 0, -3.0)) @ rot('Y', -90))
    ball((0.55, -0.4, 2.8), 0.26, dark())
    ball((-0.55, -0.4, 2.8), 0.26, dark())
    dish((0.0, 0.7, 2.95), (0.3, 0.2, 1), 0.42, 0.11, white(), metal(), metal())
    for a in (40, 140, 220, 320):
        m = Vector((1.3 * math.cos(math.radians(a)), 1.3 * math.sin(math.radians(a)), 0.4))
        box(m, (0.35, 0.35, 0.45), dark(), 0.03)
    for s in (1, -1):
        wing_of_cells((s * 1.1, 0, 1.6), (s, 0, 0), 2, 1.5, 2.3, blue(), plain('back', (0.55, 0.55, 0.54), rough=0.5), metal(), face=(0, -0.8, 0.6), gap=0.07, yoke=0.6, thick=0.04)
    return dict(az=-30, el=-16, roll=-16)


def weather():
    """A weather satellite in a low orbit: a long body full of instruments and one big wing."""
    box((0, 0, 0), (4.6, 1.9, 1.9), silver(), 0.05)
    box((2.0, 0, -0.2), (1.2, 2.1, 2.4), gold(), 0.05)
    for x, y, w, h in ((-1.6, -0.4, 0.9, 0.8), (-0.4, 0.3, 1.0, 0.6), (0.7, -0.35, 0.8, 0.95)):
        box((x, y, -0.95 - h / 2), (w, 0.9, h), white() if x < 0.5 else gold(), 0.04)
        lathe([(0, 0.02), (0, 0.24), (0.2, 0.26)], dark(), Matrix.Translation((x, y, -0.96 - h)) @ rot('Y', -90))
    dish((-2.0, 0.2, -1.75), (-0.25, -0.3, -1), 0.62, 0.17, white(), metal(), metal())
    rod((-2.0, 0.2, -0.95), (-2.0, 0.2, -1.7), 0.06, metal())
    for x in (-1.7, -0.9, 0.2):
        rod((x, 0.7, 0.95), (x, 0.7, 1.75), 0.025, metal(), n=8)
    box((-0.9, -0.96, 0.1), (2.2, 0.05, 1.4), white(), 0.02)
    wing_of_cells((2.6, 0, 0.3), (1, 0, 0.12), 5, 1.75, 2.7, blue(), plain('back', (0.55, 0.55, 0.54), rough=0.5), metal(), face=(0.05, -0.85, 0.52), gap=0.07, yoke=1.3, thick=0.05)
    return dict(az=-26, el=-10, roll=-12)


def iridium():
    """Iridium, for calls from anywhere: a flat antenna that looks down, a body and two wings."""
    box((0, 0, 0.3), (1.5, 1.7, 2.2), gold(), 0.04)
    box((0, 0, -1.0), (2.1, 2.3, 0.22), plain('panel', (0.62, 0.63, 0.65), rough=0.4), 0.03)
    t = plain('patch', (0.75, 0.76, 0.76), rough=0.5)
    for i in range(5):
        for k in range(6):
            box(((i - 2) * 0.39, (k - 2.5) * 0.36, -1.13), (0.31, 0.29, 0.04), t, 0.01)
    for x, y in ((0.55, 0.9), (-0.55, 0.9), (0.55, -0.9), (-0.55, -0.9)):
        lathe([(0, 0.02), (0, 0.17), (0.3, 0.19), (0.3, 0.02)], white(), Matrix.Translation((x, y * 1.05, -0.55)) @ rot('Y', 90))
    box((0, -0.87, 0.45), (1.1, 0.04, 1.5), white(), 0.02)
    rod((0.3, 0.3, 1.4), (0.3, 0.3, 1.9), 0.09, white(), 0.05)
    for s in (1, -1):
        wing_of_cells((s * 0.75, 0, 0.8), (s, 0, 0), 2, 1.65, 1.75, blue(), plain('back', (0.55, 0.55, 0.54), rough=0.5), metal(), face=(0, -0.7, 0.7), gap=0.07, yoke=0.75, thick=0.04)
    return dict(az=-32, el=-20, roll=-8)


def stage():
    """What is left of a rocket: the empty upper part with its large nozzle."""
    w = plain('tank', (0.68, 0.68, 0.67), rough=0.42, noise=0.16, scale=0.7)
    k = plain('band', (0.05, 0.05, 0.055), rough=0.5)
    lathe([(0, 0.05), (0, 1.62), (0.25, 1.83), (2.2, 1.83)], k)
    lathe([(2.2, 1.83), (2.22, 1.85), (2.4, 1.85), (2.42, 1.83), (5.2, 1.83), (5.22, 1.85), (5.34, 1.85), (5.36, 1.83), (8.6, 1.83), (8.62, 1.86), (8.9, 1.86), (8.92, 1.83), (9.2, 1.83)], w)
    lathe([(9.2, 1.83), (9.5, 1.6), (9.6, 0.5)], k)
    n = plain('nozzle', (0.16, 0.13, 0.12), metal=0.85, rough=0.36, noise=0.2, scale=1)
    lathe([(9.4, 0.34), (9.7, 0.30), (10.1, 0.34), (10.9, 0.80), (12.0, 1.22), (13.4, 1.55), (13.42, 1.53), (12.0, 1.19), (10.9, 0.76), (10.1, 0.30)], n)
    for x in (10.9, 11.9, 12.8):
        r = 0.80 if x < 11 else 1.19 if x < 12 else 1.43
        lathe([(x - 0.03, r), (x, r + 0.06), (x + 0.03, r + 0.01)], n)
    for a in range(0, 360, 60):
        t = math.radians(a)
        rod((9.3, 1.3 * math.cos(t), 1.3 * math.sin(t)), (10.0, 0.4 * math.cos(t), 0.4 * math.sin(t)), 0.05, metal(), n=8)
    rod((1.8, 0, 1.86), (9.0, 0, 1.86), 0.06, k, n=10)
    return dict(az=26, el=16, roll=-24)


def cube():
    """A satellite the size of a shoe box: most small tests and student projects fly like this. Drawn ten times its size."""
    g = plain('rail', (0.62, 0.64, 0.66), metal=0.9, rough=0.35)
    c = cells('cube cells', (0.008, 0.020, 0.085), (0.012, 0.030, 0.12), (0.42, 0.42, 0.38), cell=(0.40, 0.75), gap=0.012)
    b = plain('board', (0.02, 0.05, 0.035), rough=0.4)
    box((0, 0, 0), (0.94, 0.94, 3.3), b, 0.02)
    for x in (1, -1):
        for y in (1, -1):
            box((x * 0.46, y * 0.46, 0), (0.12, 0.12, 3.44), g, 0.015)
    for z in (-1.66, -0.55, 0.55, 1.66):
        box((0, 0, z), (1.02, 1.02, 0.09), g, 0.015)
    for y in (1, -1):
        for z in (-1.1, 0, 1.1):
            box((0, y * 0.485, z), (0.78, 0.03, 0.92), c)
            box((y * 0.485, 0, z), (0.03, 0.78, 0.92), c)
    lathe([(0, 0.02), (0, 0.24), (0.1, 0.26)], dark(), Matrix.Translation((0, 0, -1.79)) @ rot('Y', -90))
    for s in (1, -1):
        t = rot('Y', 0)
        for k in range(2):
            x = s * (1.05 + k * 1.02)
            box((x, -0.42, 1.62 - 1.6), (0.96, 0.05, 3.3), c, 0, t)
            box((x, -0.38, 1.62 - 1.6), (1.0, 0.04, 3.36), b, 0, t)
        rod((s * 0.5, -0.4, 1.2), (s * 0.6, -0.4, 1.2), 0.05, g, n=8)
    y = plain('tape', (0.80, 0.62, 0.10), rough=0.4)
    for a in (45, 135, 225, 315):
        d = Vector((math.cos(math.radians(a)), math.sin(math.radians(a)), 0.12))
        rod(Vector((0, 0, 1.72)) + d * 0.4, Vector((0, 0, 1.72)) + d * 2.0, 0.022, y, n=6)
    return dict(az=-34, el=22, roll=14)


def other():
    """Any other satellite: a box of about a metre and two small wings."""
    box((0, 0, 0), (1.5, 1.4, 1.6), gold(), 0.04)
    box((0, 0, -0.84), (1.55, 1.45, 0.10), white(), 0.02)
    box((0, -0.72, 0.05), (1.0, 0.04, 1.1), white(), 0.02)
    lathe([(0, 0.02), (0, 0.34), (0.06, 0.40), (0.5, 0.40)], dark(), Matrix.Translation((0.2, 0.1, -1.36)) @ rot('Y', -90))
    dish((-0.42, -0.2, 1.12), (-0.4, -0.5, 1), 0.40, 0.11, white(), metal(), metal())
    rod((-0.42, -0.2, 0.8), (-0.42, -0.2, 1.1), 0.05, metal(), n=10)
    for x, y in ((0.5, 0.5), (0.5, -0.5)):
        rod((x, y, 0.8), (x + 0.12, y, 1.6), 0.02, metal(), n=8)
    for s in (1, -1):
        wing_of_cells((s * 0.75, 0, 0.2), (s, 0, 0), 2, 1.3, 1.5, blue(), plain('back', (0.55, 0.55, 0.54), rough=0.5), metal(), face=(0, -0.8, 0.6), gap=0.06, yoke=0.6, thick=0.04)
    return dict(az=-32, el=12, roll=-9)


def mirrors():
    """LAGEOS and the others like it: a metal ball of 60 centimetres with 426 mirrors that throw laser light straight back."""
    r, skin = 1.5, plain('shell', (0.60, 0.58, 0.54), metal=0.85, rough=0.42, noise=0.10, scale=2.2)
    glass, edge = plain('mirror', (0.05, 0.07, 0.10), metal=0.4, rough=0.06, coat=1), plain('edge', (0.80, 0.80, 0.80), metal=1, rough=0.22)
    lathe([(-r * math.cos(k / 64 * math.pi), r * math.sin(k / 64 * math.pi)) for k in range(65)], skin, rot('Y', -90), n=128, angle=80)
    rows = 20
    for k in range(rows):
        up = (k + 0.5) / rows * math.pi - math.pi / 2
        n = max(1, round(33.4 * math.cos(up)))
        for q in range(n):
            a = (q + (k % 2) / 2) / n * math.tau
            d = Vector((math.cos(up) * math.cos(a), math.cos(up) * math.sin(a), math.sin(up)))
            rod(d * (r - 0.05), d * (r + 0.006), 0.100, edge, n=20)
            rod(d * (r - 0.05), d * (r + 0.012), 0.078, glass, n=20)
    return dict(az=-20, el=16, roll=12)


def sphere():
    """LCS-1 and the Calspheres: a smooth metal ball, only there so that radars can be measured with it."""
    r = 1.5
    lathe([(-r * math.cos(k / 64 * math.pi), r * math.sin(k / 64 * math.pi)) for k in range(65)], plain('ball', (0.70, 0.71, 0.73), metal=1, rough=0.24, noise=0.05, scale=1.4), rot('Y', -90), n=128, angle=80)
    return dict(az=-20, el=16)


MODELS = dict(bluebird=bluebird, photos=photos, weather=weather, hubble=hubble, iridium=iridium, stage=stage, cube=cube, other=other, iss=iss, tiangong=tiangong, ball=mirrors, sphere=sphere)
