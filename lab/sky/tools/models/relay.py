"""Internet, telephone and television satellites, small camera and radar satellites, telescopes, empty rocket stages.
Built after photos and drawings of the makers and space agencies, in their published sizes where they are known.
Same directions as in space.py: x = along the wings, -z = towards the Earth."""
import math

from kit import Matrix, Vector, ball, beam, box, cells, dish, foil, lathe, loft, plain, rod, rot, wing_of_cells
from space import black_foil, blue, dark, gold, grey, metal, silver, white
from fleet import DOWN, UP, black, bright, bronze, brown, cone, light, net, night, violet, wings


def cream():
    return plain('cream', (0.70, 0.67, 0.60), rough=0.55, noise=0.14, scale=2.5)


def pale():
    return plain('radiator', (0.80, 0.81, 0.82), rough=0.35)


def carbon():
    return plain('carbon', (0.060, 0.062, 0.070), rough=0.38, metal=0.2)


def prism(a, y, m):
    """A body with the same outline all along y. a = points (x, z)."""
    return loft([[Vector((x, s * y / 2, z)) for x, z in a] for s in (-1, 1)], m, smooth=False)


# ---------- internet ----------
def pack(w, l, ribs):
    """The inside of a Starlink: a flat pan, stiff ribs across, boxes and cables between them."""
    c, r = cream(), plain('rib', (0.80, 0.78, 0.72), rough=0.5)
    box((0, 0, 0), (w, l, 0.14), c, 0.02)
    for k in range(ribs + 1):
        y = (k / ribs - 0.5) * (l - 0.08)
        box((0, y, 0.09), (w, 0.05, 0.07), r, 0.01)
    for s in (1, -1):
        box((s * (w / 2 - 0.03), 0, 0.09), (0.05, l, 0.08), r, 0.01)
    box((0.02, 0.05, 0.11), (0.42, 0.46, 0.08), plain('chip', (0.13, 0.14, 0.15), rough=0.45), 0.01)
    for k, (x, y, a, b) in enumerate(((-0.35, -0.36, 0.3, 0.26), (0.30, 0.33, 0.26, 0.3), (-0.30, 0.22, 0.24, 0.24), (0.32, -0.30, 0.34, 0.2), (-0.1, -0.16, 0.3, 0.2), (0.05, 0.40, 0.2, 0.3))):
        box((x * w, y * l, 0.10), (a * w * 0.7, b, 0.08), r if k % 2 else plain('box grey', (0.44, 0.44, 0.43), rough=0.5), 0.01)


def starlink1():
    """First generation, 300 kg: a flat pack with one wing that stands up behind it like a sail."""
    pack(1.4, 2.9, 7)
    t = plain('sl tile', (0.78, 0.79, 0.80), rough=0.5)
    for y in (-0.95, -0.32, 0.32, 0.95):
        box((0.02, y, -0.10), (0.62, 0.58, 0.06), t, 0.02)
    for s in (1, -1):
        rod((0.35, s * 1.42, 0.0), (0.42, s * 1.74, -0.06), 0.035, metal(), n=8)
        dish((0.42, s * 1.80, -0.04), (0.1, s * 0.25, -1), 0.25, 0.08, silver(), metal(), metal())
        lathe([(0, 0.02), (0, 0.12), (0.2, 0.12), (0.2, 0.02)], dark(), Matrix.Translation((-0.45, s * 1.56, -0.12)) @ UP, n=24)
    c = cells('sl cells', (0.014, 0.020, 0.055), (0.022, 0.034, 0.085), (0.30, 0.33, 0.40), cell=(0.33, 0.40), gap=0.012)
    for y in (0.9, -0.9):
        rod((-0.68, y, 0.02), (-0.78, y, 0.5), 0.035, metal(), n=8)
    wing_of_cells((-0.76, 0, 0.40), (-0.16, 0, 1), 12, 0.64, 2.8, c, plain('sl back', (0.60, 0.60, 0.58), rough=0.5), metal(), face=(1, 0, 0.16), gap=0.03, yoke=0.16, thick=0.04)
    return dict(az=48, el=16, roll=-16)


def starlink():
    """Second generation, 800 kg: a flat pack of four metres between two wings, thirty metres from tip to tip."""
    pack(2.7, 4.1, 8)
    t = plain('sl tile', (0.78, 0.79, 0.80), rough=0.5)
    for x in (-0.68, 0.68):
        for y in (-1.3, 0, 1.3):
            box((x, y, -0.10), (1.2, 1.16, 0.07), t, 0.02)
    for x in (-0.9, 0.9):
        for s in (1, -1):
            rod((x, s * 1.95, 0), (x, s * 2.22, 0.0), 0.05, metal(), n=8)
            dish((x, s * 2.34, 0.03), (0, s * 0.3, -1), 0.27, 0.09, silver(), metal(), metal())
    c = cells('sl cells', (0.014, 0.020, 0.055), (0.022, 0.034, 0.085), (0.30, 0.33, 0.40), cell=(0.36, 0.52), gap=0.014)
    for s in (1, -1):
        wing_of_cells((s * 1.35, 0, 0.05), (s, 0, 0), 11, 1.12, 4.1, c, plain('sl back', (0.60, 0.60, 0.58), rough=0.5), metal(), gap=0.05, yoke=0.9, thick=0.05)
    return dict(az=-34, el=34, roll=-14)


def flat():
    """A flat internet satellite as Amazon and the Chinese networks build them. Their makers show very little, so this is a typical one."""
    box((0, 0, 0), (1.9, 3.0, 0.34), silver(), 0.03)
    box((0, 0, 0.19), (1.7, 2.8, 0.05), pale(), 0.02)
    t, d = plain('sl tile', (0.78, 0.79, 0.80), rough=0.5), plain('patch dark', (0.16, 0.17, 0.19), rough=0.4)
    for y in (-0.95, 0, 0.95):
        box((-0.42, y, -0.20), (0.72, 0.82, 0.07), t, 0.02)
        box((0.42, y, -0.20), (0.72, 0.82, 0.07), d if y else t, 0.02)
    for s in (1, -1):
        rod((0.5, s * 1.45, -0.1), (0.5, s * 1.75, -0.22), 0.04, metal(), n=8)
        dish((0.5, s * 1.85, -0.2), (0.1, s * 0.2, -1), 0.28, 0.09, white(), metal(), metal())
    wings((0.95, 0, 0.05), 4, 1.25, 2.7, blue(), light(), face=(0, -0.35, 0.94), gap=0.06, yoke=0.8)
    return dict(az=-34, el=30, roll=-12)


def oneweb():
    """OneWeb, 150 kg: a silver box, below it the slats of the antenna for the users and two that turn towards the ground stations."""
    f, w = silver(), white()
    prism(((-0.50, 0.62), (0.50, 0.62), (0.50, -0.30), (0.36, -0.62), (-0.36, -0.62), (-0.50, -0.30)), 1.0, f)
    box((0, -0.52, 0.12), (0.74, 0.03, 0.70), pale(), 0.01)
    box((0, 0.52, 0.12), (0.74, 0.03, 0.70), pale(), 0.01)
    box((0, 0, -0.68), (0.98, 1.24, 0.06), w, 0.01)
    for k in range(16):
        box((0, (k - 7.5) * 0.076, -0.75), (0.94, 0.030, 0.09), pale(), 0, rot('X', (k - 7.5) * 3.2))
    for s in (1, -1):
        rod((s * 0.34, s * -0.52, -0.45), (s * 0.52, s * -0.82, -0.72), 0.035, metal(), n=10)
        lathe([(0, 0.02), (0, 0.17), (0.06, 0.20), (0.26, 0.20), (0.26, 0.17), (0.08, 0.02)], w, Matrix.Translation((s * 0.54, s * -0.86, -0.66)) @ rot('X', s * 10) @ DOWN, n=36)
    rod((0.25, -0.3, 0.62), (0.25, -0.3, 0.92), 0.05, gold(), n=12)
    box((-0.2, 0.1, 0.68), (0.34, 0.3, 0.12), dark(), 0.01)
    wings((0.5, 0, 0.20), 2, 1.02, 1.62, blue(), light(), face=(0, -0.75, 0.66), gap=0.05, yoke=0.72, thick=0.035)
    return dict(az=-32, el=-14, roll=-10)


def elite():
    """The body that Globalstar and O3b share: narrow towards the Earth, like a trapezoid."""
    prism(((-0.80, 1.05), (0.80, 1.05), (0.62, -0.95), (-0.62, -0.95)), 1.7, gold())
    for s in (1, -1):
        box((0, s * 0.87, 0.15), (1.0, 0.04, 1.5), pale(), 0.02)
    rod((0.3, 0.3, 1.05), (0.3, 0.3, 1.45), 0.07, white(), n=14)


def globalstar():
    """Globalstar: the satellite behind emergency calls of iPhones. A golden trapezoid, below it flat round antennas."""
    elite()
    box((0, 0, -1.02), (1.35, 1.9, 0.12), pale(), 0.02)
    m, d = plain('patch', (0.75, 0.76, 0.76), rough=0.5), plain('patch dark', (0.16, 0.17, 0.19), rough=0.4)
    for y, r, c in ((-0.44, 0.44, m), (0.48, 0.36, d)):
        lathe([(0, 0.01), (0, r), (0.12, r), (0.12, 0.01)], c, Matrix.Translation((0, y, -1.08)) @ DOWN, n=6, angle=20)
        for k in range(6):
            a = (k + 0.5) / 6 * math.tau
            lathe([(0.12, 0.01), (0.12, r * 0.22), (0.16, r * 0.20), (0.16, 0.01)], d if c is m else m, Matrix.Translation((r * 0.55 * math.cos(a), y + r * 0.55 * math.sin(a), -1.08)) @ DOWN, n=16)
    for x in (-0.5, 0.5):
        cone((x, -0.86, -1.0), white(), 0.24, 0.07, 0.13)
    wings((0.72, 0, 0.35), 3, 1.15, 1.75, blue(), light(), face=(0, -0.9, -0.44), gap=0.06, yoke=0.85, thick=0.04)
    return dict(az=-34, el=-38, roll=-14)


def o3b():
    """O3b: twelve small dishes that turn by themselves and follow ships, islands and towns."""
    elite()
    box((0, 0, -0.98), (1.45, 2.3, 0.10), white(), 0.02)
    for x in (-0.46, 0.46):
        for k in range(6):
            y = (k - 2.5) * 0.40
            rod((x, y, -1.02), (x, y, -1.22), 0.045, metal(), n=10)
            dish((x * 1.12, y, -1.26), (x * 0.35, (k - 2.5) * 0.09, -1), 0.17, 0.05, white(), metal(), metal())
    wings((0.72, 0, 0.35), 3, 1.25, 1.75, blue(), light(), face=(0, -0.9, -0.44), gap=0.06, yoke=0.85, thick=0.04)
    return dict(az=-34, el=-40, roll=-14)


# ---------- television and telephone, 36,000 km up ----------
def tv():
    """The big ones: white cooling plates at both sides, four dishes that unfold, forty metres from tip to tip."""
    box((0, 0, 0), (2.2, 2.5, 4.3), black_foil(), 0.05)
    for s in (1, -1):
        box((s * 1.14, 0, 0.0), (0.08, 2.9, 4.2), pale(), 0.02)
    box((0, 0, -2.18), (2.1, 2.4, 0.10), gold(), 0.02)
    g = plain('dish grey', (0.62, 0.63, 0.65), rough=0.4)
    for s in (1, -1):
        for x, z, r in ((0.0, 0.9, 1.28), (0.0, -1.1, 1.05)):
            j = Vector((x, s * 1.26, z - 1.0))
            c = Vector((x, s * (1.9 + r * 0.75), z - 0.2 * r))
            rod(j, c - Vector((0, s * r * 0.5, 0.2)), 0.06, metal(), n=10)
            dish(c, (0, -s * 0.55, -1), r, r * 0.24, g, carbon())
    # the tower with its horns
    prism(((-0.65, -2.2), (0.65, -2.2), (0.42, -3.5), (-0.42, -3.5)), 1.0, gold())
    for x, y, a in ((-0.35, -0.55, -30), (0.35, -0.55, -30), (-0.35, 0.55, 30), (0.35, 0.55, 30)):
        lathe([(0, 0.05), (0, 0.10), (0.5, 0.20), (0.5, 0.17), (0.1, 0.03)], metal(), Matrix.Translation((x, y, -2.9)) @ rot('X', -a * 2.2) @ DOWN, n=24)
    dish((0.0, 0.0, -3.6), (0.1, 0, -1), 0.40, 0.11, white(), metal(), metal())
    rod((-0.7, 0, -2.2), (-0.7, 0, -3.3), 0.09, white(), 0.15)
    lathe([(0, 0.12), (0.2, 0.16), (0.6, 0.42)], plain('nozzle', (0.12, 0.10, 0.09), metal=0.8, rough=0.35), Matrix.Translation((0, 0, 2.15)) @ UP)
    wings((1.18, 0, 0.1), 4, 3.1, 2.5, blue(), black(), face=(0, -0.9, 0.44), gap=0.12, yoke=1.9, thick=0.06)
    return dict(az=-36, el=8, roll=-14)


def bigdish():
    """Calls straight from a hand phone 36,000 km up need a huge ear: a golden mesh of twelve metres on an arm."""
    box((0, 0, 0), (2.2, 2.4, 4.6), gold(), 0.05)
    for s in (1, -1):
        box((s * 1.14, 0, 0.0), (0.08, 2.7, 4.4), pale(), 0.02)
    m = plain('mast', (0.12, 0.12, 0.13), rough=0.5)
    a, b, c = Vector((0, 1.2, 1.6)), Vector((0, 3.4, 2.8)), Vector((0, 7.4, -0.6))
    for p, q in ((a, b), (b, c)):
        rod(p, q, 0.12, m, n=12)
    ball(b, 0.22, metal())
    net((0, 7.9, 1.6), (0, -0.62, -1), 6.1, 1.35, ribs=24, colour=(0.62, 0.40, 0.12), a=0.66)
    box((0, 0.2, -2.6), (1.7, 1.7, 0.5), white(), 0.03)
    h = plain('helix', (0.86, 0.86, 0.84), rough=0.45)
    for x in range(5):
        for y in range(5):
            rod((-0.64 + x * 0.32, -0.44 + y * 0.32, -2.85), (-0.64 + x * 0.32, -0.44 + y * 0.32, -3.3), 0.07, h, 0.05, n=12)
    dish((0.5, -1.5, -2.2), (0.1, -0.4, -1), 0.6, 0.16, white(), metal(), metal())
    wings((1.18, 0, 0.4), 4, 2.9, 2.6, blue(), black(), face=(0, -0.9, 0.44), gap=0.12, yoke=1.9, thick=0.06)
    return dict(az=-66, el=-10, roll=-8)


def tdrs():
    """TDRS: it passes on what the space station and Hubble say. Two umbrellas of golden mesh, two long wings."""
    g = gold()
    lathe([(0, 0.05), (0, 1.15), (1.5, 1.15), (1.5, 0.05)], g, Matrix.Translation((0, 0, -0.75)) @ UP, n=6, angle=20)
    lathe([(0, 0.05), (0, 0.95), (0.16, 0.95), (0.16, 0.05)], pale(), Matrix.Translation((0, 0, -0.75)) @ DOWN, n=6, angle=20)
    h = plain('helix', (0.86, 0.86, 0.84), rough=0.45)
    for r, n in ((0.0, 1), (0.34, 6), (0.68, 12)):
        for k in range(n):
            a = k / n * math.tau
            rod((r * math.cos(a), r * math.sin(a), -0.9), (r * math.cos(a), r * math.sin(a), -1.35), 0.06, h, 0.045, n=10)
    for s in (1, -1):
        rod((0, s * 1.0, 0.1), (0, s * 2.7, 0.75), 0.09, metal(), n=10)
        rod((0.5, s * 0.95, 0.4), (0, s * 2.7, 0.75), 0.05, metal(), n=8)
        net((0, s * 3.45, 0.70), (0, s * 0.10, -1), 2.45, 0.75, ribs=18, colour=(0.80, 0.52, 0.30), a=0.42, line=plain('rib copper', (0.80, 0.50, 0.32), metal=0.8, rough=0.35), hub=0.12)
        q = Vector((0, s * 3.45, 0.7))
        for k in range(3):
            a = k / 3 * math.tau + 0.4
            rod(q + Vector((0.5 * math.cos(a), 0.5 * math.sin(a), -0.1)), q + Vector((0, 0, -1.9)), 0.025, metal(), n=6)
        lathe([(0, 0.05), (0, 0.22), (0.5, 0.17), (0.5, 0.05)], g, Matrix.Translation(q + Vector((0, 0, -2.2))) @ UP, n=20)
    dish((0.9, 0.9, -0.9), (0.4, 0.3, -1), 0.5, 0.13, white(), metal(), metal())
    wings((1.1, 0, 0.2), 3, 1.75, 2.7, night(), light(), face=(0, -0.8, 0.6), gap=0.08, yoke=1.5, thick=0.05)
    return dict(az=-24, el=-34, roll=28)


def beidou():
    """BeiDou-3, the Chinese GPS: a golden box with a round white field of small antennas and two blue wings."""
    box((0, 0, 0.1), (1.7, 2.2, 2.1), gold(), 0.05)
    for y in (-1.12, 1.12):
        box((0, y, 0.15), (1.3, 0.04, 1.6), pale(), 0.02)
    box((0, 0, -0.98), (1.75, 2.25, 0.10), white(), 0.02)
    lathe([(0, 0.01), (0, 0.74), (0.12, 0.74), (0.12, 0.01)], pale(), Matrix.Translation((0.0, -0.22, -1.03)) @ DOWN, n=60)
    p = plain('pot gold', (0.72, 0.55, 0.26), metal=0.6, rough=0.4)
    for r, n in ((0.0, 1), (0.29, 6), (0.56, 12)):
        for k in range(n):
            a = k / n * math.tau
            lathe([(0.12, 0.01), (0.12, 0.115), (0.20, 0.115), (0.30, 0.05), (0.30, 0.01)], p, Matrix.Translation((r * math.cos(a), -0.22 + r * math.sin(a), -1.03)) @ DOWN, n=18)
    dish((-0.45, 0.82, -1.08), (-0.1, 0.1, -1), 0.26, 0.07, white(), metal(), metal())
    box((0.42, 0.80, -1.10), (0.42, 0.34, 0.14), plain('mirrors', (0.10, 0.13, 0.20), metal=0.6, rough=0.12, coat=1), 0.02)
    cone((0.72, 0.35, -1.0), white(), 0.34, 0.06, 0.12)
    wings((0.85, 0, 0.2), 3, 1.65, 2.05, blue(), light(), face=(0, -0.95, -0.3), gap=0.07, yoke=1.0)
    return dict(az=-34, el=-30, roll=-14)


# ---------- small ones that take pictures ----------
def dove():
    """A Dove: a camera the size of a loaf of bread. About a hundred of them photograph the whole Earth every day. Drawn ten times its size."""
    g = plain('rail', (0.62, 0.64, 0.66), metal=0.9, rough=0.35)
    c = cells('cube cells', (0.008, 0.020, 0.085), (0.012, 0.030, 0.12), (0.42, 0.42, 0.38), cell=(0.46, 0.78), gap=0.014)
    b = plain('board', (0.55, 0.54, 0.50), rough=0.45)
    box((0, 0, 0), (1.0, 1.0, 3.3), plain('dove', (0.20, 0.21, 0.23), rough=0.4), 0.03)
    for x in (1, -1):
        for y in (1, -1):
            box((x * 0.47, y * 0.47, 0), (0.10, 0.10, 3.4), g, 0.01)
    box((0, -0.51, 0.1), (0.72, 0.03, 2.5), silver(), 0.01)
    lathe([(0, 0.05), (0, 0.42), (0.10, 0.46), (0.10, 0.40), (0.02, 0.10)], metal(), Matrix.Translation((0, 0, -1.66)) @ DOWN, n=40)
    lathe([(0.03, 0.001), (0.03, 0.37)], plain('lens', (0.02, 0.03, 0.06), rough=0.05, coat=1), Matrix.Translation((0, 0, -1.66)) @ DOWN, n=40)
    t = rot('X', 28)
    at = Vector((0, 0.56, -1.66)) + (t @ Vector((0, 0, -0.52)))
    box(at, (1.0, 0.05, 1.04), g, 0.01, t)
    box(at + (t @ Vector((0, -0.05, 0))), (0.82, 0.04, 0.84), gold(), 0.01, t)
    for s in (1, -1):
        for k in range(2):
            x = s * (1.04 + k * 1.02)
            box((x, 0.40, 0.0), (0.97, 0.04, 3.3), c)
            box((x, 0.45, 0.0), (1.0, 0.04, 3.34), b)
        for z in (-1.1, 1.1):
            rod((s * 0.5, 0.42, z), (s * 0.58, 0.42, z), 0.05, g, n=8)
    return dict(az=-36, el=-18, roll=22)


def lemur():
    """A Lemur: it listens to ships, planes and the weather. A narrow box with two wings at one end. Drawn ten times its size."""
    g = plain('rail', (0.62, 0.64, 0.66), metal=0.9, rough=0.35)
    c = cells('cube cells', (0.008, 0.020, 0.085), (0.012, 0.030, 0.12), (0.42, 0.42, 0.38), cell=(0.46, 0.78), gap=0.014)
    box((0, 0, 0), (1.0, 1.0, 3.3), plain('lemur', (0.14, 0.15, 0.16), rough=0.4), 0.03)
    for x in (1, -1):
        for y in (1, -1):
            box((x * 0.47, y * 0.47, 0), (0.10, 0.10, 3.4), g, 0.01)
    for z in (-1.1, 0, 1.1):
        box((0, -0.51, z), (0.78, 0.03, 0.96), c)
        box((0.51, 0, z), (0.03, 0.78, 0.96), c)
    box((0, 0, -1.70), (0.96, 0.96, 0.06), plain('board green', (0.02, 0.22, 0.10), rough=0.35, coat=0.4), 0.01)
    lathe([(0, 0.02), (0, 0.17), (0.12, 0.17), (0.12, 0.02)], dark(), Matrix.Translation((0.18, -0.12, -1.72)) @ DOWN, n=28)
    lathe([(0, 0.02), (0, 0.09), (0.1, 0.09), (0.1, 0.02)], metal(), Matrix.Translation((-0.25, 0.22, -1.72)) @ DOWN, n=20)
    for s in (1, -1):
        t = rot('Y', s * -78)
        at = Vector((s * 0.52, 0, 1.62)) + (t @ Vector((0, 0, 1.68)))
        box(at + (t @ Vector((s * 0.03, 0, 0))), (0.04, 0.98, 3.3), plain('board', (0.55, 0.54, 0.50), rough=0.45), 0, t)
        box(at + (t @ Vector((-s * 0.02, 0, 0))), (0.04, 0.92, 3.24), cells('lemur cells', (0.008, 0.020, 0.085), (0.012, 0.030, 0.12), (0.42, 0.42, 0.38), cell=(0.46, 0.78), gap=0.014), 0, t)
    y = plain('tape', (0.80, 0.62, 0.10), rough=0.4)
    for a in (35, 145, 215, 325):
        d = Vector((math.cos(math.radians(a)), math.sin(math.radians(a)), -0.25))
        rod(Vector((0, 0, -1.6)) + d * 0.5, Vector((0, 0, -1.6)) + d * 2.4, 0.022, y, n=6)
    return dict(az=-34, el=-14, roll=16)


def camera():
    """A small satellite with a telescope, 100 kg: SkySat, BlackSky, Jilin and many others look about like this."""
    box((0, 0, 0.1), (0.62, 0.62, 0.90), silver(), 0.02)
    box((0, -0.32, 0.12), (0.46, 0.02, 0.66), pale(), 0.01)
    lathe([(0, 0.02), (0, 0.22), (0.06, 0.25), (0.42, 0.25), (0.42, 0.22), (0.05, 0.05)], black_foil(), Matrix.Translation((0, 0, -0.34)) @ DOWN, n=44)
    ball((0.2, -0.16, 0.6), 0.07, dark())
    dish((-0.14, 0.05, 0.66), (-0.3, -0.4, 1), 0.13, 0.04, white(), metal(), metal())
    b = plain('board', (0.55, 0.54, 0.50), rough=0.45)
    for d in ((1, 0, 0), (-1, 0, 0)):
        wing_of_cells(Vector(d) * 0.31 + Vector((0, 0, 0.45)), d, 2, 0.60, 0.88, blue(), b, metal(), face=(0, -0.72, 0.70), gap=0.03, yoke=0.12, thick=0.02)
    return dict(az=-32, el=-12, roll=-12)


def iceye():
    """ICEYE: a radar the size of a small car. It sees through clouds and at night. The long plate is the antenna."""
    w = plain('sar face', (0.82, 0.82, 0.80), rough=0.5)
    for k in range(4):
        y = (k - 1.5) * 0.81
        box((0, y, 0), (0.42, 0.79, 0.05), plain('board', (0.55, 0.54, 0.50), rough=0.45), 0.005)
        box((0, y, -0.035), (0.42, 0.79, 0.03), w, 0.005)
        for x in (-0.12, 0.0, 0.12):
            box((x, y, -0.055), (0.05, 0.74, 0.012), grey(), 0)
    box((0, 0, 0.36), (0.56, 0.70, 0.62), black_foil(), 0.02)
    box((0, -0.36, 0.36), (0.40, 0.02, 0.44), silver(), 0.01)
    ball((0.15, 0.1, 0.72), 0.06, dark())
    rod((-0.15, 0.15, 0.67), (-0.15, 0.15, 0.9), 0.02, white(), n=10)
    for y in (-0.9, 0.9):
        rod((0, y, 0.03), (0, y * 0.35, 0.2), 0.02, metal(), n=8)
    wings((0.28, 0, 0.50), 2, 0.62, 1.35, night(), light(), face=(0, -0.95, -0.3), gap=0.03, yoke=0.16, thick=0.025)
    return dict(az=-48, el=-30, roll=-14)


def umbra():
    """A radar satellite with a folding dish, like those of Umbra, Capella and iQPS: a small box, a mesh of three and a half metres."""
    box((0, 0, 0.9), (0.62, 0.66, 0.95), gold(), 0.02)
    box((0, -0.34, 0.9), (0.46, 0.02, 0.7), pale(), 0.01)
    m = plain('mast', (0.12, 0.12, 0.13), rough=0.5)
    net((0, 0, -0.25), (0, 0, -1), 1.8, 0.48, ribs=24, colour=(0.52, 0.40, 0.20), a=0.70)
    rod((0, 0, 0.45), (0, 0, -0.2), 0.09, metal(), n=14)
    for k in range(3):
        a = k / 3 * math.tau + 0.3
        rod((0.6 * math.cos(a), 0.6 * math.sin(a), -0.35), (0, 0, -1.65), 0.018, m, n=8)
    lathe([(0, 0.02), (0, 0.14), (0.2, 0.10), (0.2, 0.02)], white(), Matrix.Translation((0, 0, -1.60)) @ DOWN, n=24)
    wings((0.31, 0, 1.1), 2, 0.80, 1.0, night(), light(), face=(0, -0.75, 0.66), gap=0.03, yoke=0.2, thick=0.025)
    return dict(az=-34, el=-10, roll=-12)


def landsat():
    """Landsat 8 and 9: copper foil, a white hood for the camera and one long blue wing."""
    c = foil('copper foil', (0.74, 0.36, 0.13), size=2.0)
    lathe([(0, 0.05), (0, 1.22), (2.6, 1.22), (2.6, 0.05)], c, Matrix.Translation((0, -1.5, 0)) @ rot('Z', 90), n=8, angle=20)
    for a, y, w, h in ((-90, -0.6, 0.62, 0.7), (-90, 0.4, 0.66, 0.8), (-45, -0.2, 0.60, 1.2), (-135, 0.1, 0.60, 0.9)):
        t = rot('Y', -a - 90)
        box(t @ Vector((0, y, -1.15)), (w, h, 0.06), pale() if a != -45 else silver(), 0.01, t)
    w = plain('hood', (0.86, 0.84, 0.80), rough=0.5)
    prism(((-0.75, -0.6), (0.65, -0.6), (0.85, -1.55), (0.45, -2.0), (-0.55, -2.0)), 1.3, w).location.y = -2.1
    box((-0.15, -1.75, -2.02), (0.8, 0.5, 0.06), dark(), 0.02)
    box((0.1, -3.15, -0.6), (1.2, 0.7, 1.5), pale(), 0.03)
    t = rot('X', 24)
    box((0.1, -3.72, -1.0), (1.5, 0.05, 2.0), silver(), 0.01, t)
    lathe([(0, 0.02), (0, 0.18), (0.3, 0.18), (0.3, 0.02)], dark(), Matrix.Translation((0.2, -3.2, -1.35)) @ DOWN, n=24)
    lathe([(0, 0.05), (0, 0.55), (0.25, 0.65), (0.3, 0.05)], metal(), Matrix.Translation((0, 1.1, 0)) @ rot('Z', 90), n=40)
    ball((-0.5, 0.6, 1.25), 0.14, dark())
    wing_of_cells((1.05, 0.2, 0.2), (1, 0, 0.1), 4, 2.15, 2.75, bright(), light(), metal(), face=(-0.15, -0.7, 0.7), gap=0.10, yoke=1.1, thick=0.05)
    return dict(az=-26, el=34, roll=-22)


def terra():
    """Terra: the big one that started this family in 1999. A silver frame full of cameras and one wing like a blind."""
    f = silver()
    box((0, 0.3, 0.2), (1.9, 5.6, 1.9), f, 0.05)
    for y in (-1.8, -0.2, 1.4):
        box((-0.97, y, 0.25), (0.05, 1.2, 1.3), pale(), 0.01)
        box((0.1, y + 0.4, 1.18), (1.5, 0.9, 0.05), pale(), 0.01)
    for x, y, w, l, h, m in ((-0.4, -2.2, 0.8, 0.9, 0.8, gold()), (0.45, -2.0, 0.7, 1.1, 0.6, white()), (-0.3, -0.7, 1.1, 1.2, 0.7, gold()), (0.2, 0.8, 1.2, 1.1, 0.9, white()), (-0.2, 2.2, 1.3, 1.0, 0.7, f)):
        box((x, y, -0.75 - h / 2), (w, l, h), m, 0.03)
        cone((x, y, -0.75 - h), dark(), 0.18, 0.18, 0.27)
    for x in (-0.5, 0.5):
        lathe([(0, 0.02), (0, 0.32), (0.3, 0.32), (0.36, 0.2), (0.5, 0.2), (0.5, 0.02)], white(), Matrix.Translation((x, -2.75, -0.7)) @ DOWN, n=30)
    rod((0, 1.6, 1.1), (0.2, 1.9, 3.2), 0.06, metal(), n=10)
    dish((0.2, 1.95, 3.25), (0.2, -0.3, 1), 0.65, 0.17, white(), metal(), metal())
    o = cells('blind', (0.030, 0.028, 0.040), (0.042, 0.040, 0.056), (0.52, 0.40, 0.22), cell=(0.36, 0.60), gap=0.022, rough=0.32)
    wing_of_cells((0.95, 2.2, 0.5), (1, 0.05, 0.06), 12, 0.70, 4.9, o, plain('gold back', (0.60, 0.42, 0.14), metal=0.4, rough=0.45), metal(), face=(0, -0.75, 0.66), gap=0.02, yoke=1.2, thick=0.04)
    return dict(az=-40, el=10, roll=-14)


# ---------- telescopes ----------
def chandra():
    """Chandra: it sees X-rays from black holes. A tube of fourteen metres, a third of the way to the Moon."""
    f = foil('chandra', (0.66, 0.62, 0.56), size=1.8, depth=0.35, rough=0.28)
    b = black_foil()
    lathe([(0, 0.05), (0, 1.35), (0.15, 1.42), (2.6, 1.42), (2.6, 1.2)], b, Matrix.Translation((-6.6, 0, 0)), n=8, angle=20)
    lathe([(2.6, 1.05), (3.0, 1.05), (9.8, 0.72), (10.2, 0.72)], f, Matrix.Translation((-6.6, 0, 0)), n=64)
    for x in (4.2, 5.8, 7.4, 9.0):
        r = 1.05 - (x - 3.0) / 6.8 * 0.33
        lathe([(x - 0.05, r), (x - 0.02, r + 0.04), (x + 0.02, r + 0.04), (x + 0.05, r)], metal(), Matrix.Translation((-6.6, 0, 0)), n=64)
    box((4.25, 0, 0.1), (1.3, 1.9, 1.7), silver(), 0.04)
    box((4.3, 0, 1.2), (1.0, 1.4, 0.5), gold(), 0.03)
    for y in (-0.7, 0.7):
        box((4.95, y, -0.1), (0.12, 0.5, 1.2), pale(), 0.01)
    t = rot('Y', 62)
    box(Vector((-6.65, 0, 1.45)) + (t @ Vector((-1.25, 0, 0))), (2.5, 2.7, 0.07), silver(), 0.02, t)
    lathe([(0.02, 0.05), (0.02, 1.25)], plain('inside', (0.006, 0.006, 0.008), rough=0.7), Matrix.Translation((-6.62, 0, 0)), n=48)
    for x, y in ((-5.4, -1.2), (-5.4, 1.2)):
        rod((x, y, -0.7), (x, y, -1.6), 0.03, white(), n=8)
    c = night()
    for s in (1, -1):
        wing_of_cells((-5.2, s * 1.35, 0), (0, s, 0), 3, 2.05, 2.2, c, light(), metal(), face=(0.25, 0, 1), gap=0.08, yoke=1.5, thick=0.05)
    return dict(az=-34, el=26, roll=10)


def xmm():
    """XMM-Newton: Europe's X-ray telescope. Ten metres of black tube, three mirrors in front, two folded wings."""
    b = foil('xmm', (0.045, 0.047, 0.055), size=1.6, depth=0.4, rough=0.3)
    lathe([(0, 0.70), (6.6, 0.70)], b, Matrix.Translation((-2.4, 0, 0)), n=48)
    for x in (-1.0, 0.6, 2.2):
        lathe([(x - 0.04, 0.70), (x, 0.74), (x + 0.04, 0.70)], grey(), n=48)
    box((-3.3, 0, 0), (1.9, 2.1, 2.1), b, 0.06)
    lathe([(0, 0.05), (0, 1.35), (0.5, 1.45), (0.5, 1.30), (0.1, 0.05)], dark(), Matrix.Translation((-4.2, 0, 0)) @ rot('Z', 180), n=48)
    m = plain('mirror', (0.50, 0.42, 0.24), metal=1, rough=0.2)
    for k in range(3):
        a = k / 3 * math.tau + 0.5
        for r in (0.44, 0.30, 0.16):
            lathe([(0, r), (0.12, r), (0.12, r - 0.05), (0, r - 0.05)], m, Matrix.Translation((-4.34, 0.62 * math.cos(a), 0.62 * math.sin(a))) @ rot('Z', 180), n=36)
    t = rot('Y', 58)
    box(Vector((-4.5, 0, 1.25)) + (t @ Vector((-0.95, 0, 0))), (1.9, 2.5, 0.06), b, 0.01, t)
    box((4.6, 0, 0.1), (1.3, 1.9, 1.7), b, 0.05)
    box((5.0, 0, 1.1), (0.7, 1.5, 0.5), silver(), 0.03)
    for y in (-0.5, 0.5):
        rod((4.6, y, 0.9), (5.2, y, 1.9), 0.18, b, 0.3, n=20)
    dish((-2.9, 0, -1.35), (0, -0.3, -1), 0.4, 0.1, white(), metal(), metal())
    for s in (1, -1):
        wing_of_cells((-3.2, s * 1.05, 0.2), (0, s, 0), 3, 1.95, 1.95, steel(), light(), metal(), face=(0.15, 0, 1), gap=0.07, yoke=0.85, thick=0.05)
    return dict(az=-36, el=30, roll=12)


def steel():
    from fleet import steel_blue
    return steel_blue()


def fermi():
    """Fermi: it catches the strongest rays there are. A silver cube with the detector on top, two wings."""
    s_ = silver()
    box((0, 0, 0.95), (1.9, 1.9, 0.95), s_, 0.05)
    box((0, 0, 1.46), (1.8, 1.8, 0.08), foil('fermi top', (0.88, 0.89, 0.92), size=1.4, depth=0.35, rough=0.18), 0.02)
    for x in (-1.05, 1.05):
        box((x, 0, -0.1), (0.06, 1.7, 1.4), pale(), 0.01)
    lathe([(0, 0.05), (0, 1.05), (1.4, 1.05), (1.4, 0.05)], white(), Matrix.Translation((0, 0, -1.0)) @ UP, n=8, angle=20)
    g = plain('nai', (0.76, 0.72, 0.60), metal=0.5, rough=0.35)
    for x, y in ((-0.6, -1.06), (0.0, -1.08), (0.6, -1.06), (0.5, 1.05), (-0.5, 1.05)):
        lathe([(0, 0.02), (0, 0.17), (0.12, 0.17), (0.12, 0.02)], g, Matrix.Translation((x, y * 1.02, -0.2)) @ rot('Z', -90 if y < 0 else 90), n=24)
    rod((0.5, -0.6, -1.0), (0.7, -1.2, -1.7), 0.04, metal(), n=8)
    dish((0.7, -1.25, -1.75), (0.2, -0.5, -1), 0.36, 0.10, white(), metal(), metal())
    wings((1.05, 0, -0.3), 4, 1.45, 2.2, blue(), light(), face=(0, -0.8, 0.6), gap=0.07, yoke=1.0)
    return dict(az=-34, el=20, roll=-12)


def swift():
    """Swift: it turns by itself within a minute towards an exploding star. A dark body, a flat shield on top."""
    b = foil('olive foil', (0.22, 0.20, 0.15), size=2.2, depth=0.5, rough=0.28)
    lathe([(0, 0.05), (0, 0.95), (2.6, 0.95), (2.9, 1.15), (2.9, 0.05)], b, Matrix.Translation((-1.5, 0, 0)), n=6, angle=20)
    lathe([(0, 0.05), (0, 1.35), (0.25, 1.42), (0.7, 1.42), (0.7, 0.05)], silver(), Matrix.Translation((1.4, 0, 0.25)), n=8, angle=20)
    d = [(1.32 * math.cos(math.radians(a)), 0.25 + 1.32 * math.sin(math.radians(a))) for a in range(-8, 189, 14)]
    loft([[Vector((x, y, z)) for y, z in d] for x in (2.12, 2.24)], plain('mask', (0.62, 0.60, 0.55), rough=0.5), smooth=False)
    for y, r in ((-0.42, 0.30), (0.42, 0.24)):
        lathe([(0, 0.05), (0, r), (1.0, r), (1.0, r - 0.04), (0.2, 0.05)], b, Matrix.Translation((1.9, y, -0.45)), n=36)
    lathe([(0, 0.05), (0, 0.7), (0.35, 0.8), (0.35, 0.05)], metal(), Matrix.Translation((-1.85, 0, 0)), n=40)
    dish((-1.0, -0.9, -0.8), (0, -0.6, -1), 0.22, 0.06, white(), metal(), metal())
    for s in (1, -1):
        wing_of_cells((-0.7, s * 0.9, 0.1), (0, s, 0), 3, 1.0, 1.75, night(), light(), metal(), face=(-0.45, 0, 1), gap=0.05, yoke=0.6, thick=0.04)
    return dict(az=-32, el=24, roll=12)


def tess():
    """TESS: it looks for planets of other stars. A cone of crinkled silver foil shades four cameras, two short dark wings."""
    f = silver()
    lathe([(0, 0.05), (0, 0.60), (0.95, 0.60), (0.95, 0.05)], f, Matrix.Translation((0, 0, -0.95)) @ UP, n=6, angle=20)
    lathe([(0, 0.05), (0, 0.42), (0.18, 0.44), (0.30, 0.52), (1.02, 0.86), (1.02, 0.82), (0.45, 0.50), (0.40, 0.05)], f, Matrix.Translation((0, 0, 0.0)) @ UP, n=56)
    lathe([(0, 0.82), (0, 0.88), (0.05, 0.88), (0.05, 0.82)], gold(), Matrix.Translation((0, 0, 0.99)) @ UP, n=56)
    for x in (-0.26, 0.26):
        for y in (-0.26, 0.26):
            lathe([(0, 0.02), (0, 0.17), (0.42, 0.17), (0.5, 0.21), (0.5, 0.17), (0.3, 0.02)], dark(), Matrix.Translation((x, y, 0.45)) @ rot('X', -y * 40) @ rot('Y', x * 40) @ UP, n=30)
    dish((0.15, -0.62, -0.5), (0.1, -1, -0.2), 0.34, 0.09, white(), metal(), metal())
    wings((0.55, 0, -0.5), 2, 0.72, 1.10, night(), light(), face=(0, -0.9, 0.4), gap=0.04, yoke=0.35, thick=0.03)
    return dict(az=-30, el=26, roll=-10)


def integral():
    """INTEGRAL: a tower of five metres with four instruments that see gamma rays, wings of sixteen metres."""
    b = black_foil()
    box((0, 0, -1.6), (2.4, 2.4, 1.4), b, 0.05)
    lathe([(0, 0.05), (0, 0.9), (1.4, 0.9), (1.5, 0.75), (2.4, 0.75), (2.4, 0.05)], silver(), Matrix.Translation((0.55, 0.3, -0.9)) @ UP, n=48)
    box((-0.6, 0.0, 0.8), (1.1, 1.8, 3.4), b, 0.04)
    for y in (-0.5, 0.5):
        rod((-0.6, y, 2.5), (-0.6, y, 2.85), 0.36, white(), n=32)
        lathe([(0, 0.02), (0, 0.32)], dark(), Matrix.Translation((-0.6, y, 2.87)) @ UP, n=32)
    box((0.1, -0.95, 0.6), (0.7, 0.4, 2.6), gold(), 0.03)
    box((-0.6, -0.92, 0.8), (0.9, 0.05, 2.4), pale(), 0.01)
    box((0, -1.22, -1.6), (1.6, 0.05, 1.0), pale(), 0.01)
    dish((0.6, -1.3, -2.4), (0, -0.4, -1), 0.3, 0.08, white(), metal(), metal())
    wings((1.2, 0, -1.5), 3, 1.95, 1.9, steel(), light(), face=(0, -0.95, 0.3), gap=0.07, yoke=0.8)
    return dict(az=-34, el=14, roll=-8)


# ---------- the magnetic field and the ice ----------
def swarm():
    """Swarm: three of them measure the magnetic field of the Earth, far away from their own electronics on an arm."""
    c = cells('swarm', (0.030, 0.022, 0.028), (0.042, 0.030, 0.038), (0.50, 0.34, 0.18), cell=(0.36, 0.20), gap=0.012, rough=0.3)
    sec = lambda y, w, h: [Vector((x * w, y, z * h)) for x, z in ((-0.80, -0.42), (0.80, -0.42), (0.28, 0.42), (-0.28, 0.42))]
    loft([sec(-2.5, 0.72, 0.9), sec(-1.0, 1, 1), sec(1.9, 1, 1), sec(2.4, 0.8, 0.8)], c, smooth=False)
    loft([[v + Vector((0, 0, -0.03)) for v in sec(-2.52, 0.74, 0.92)], [v + Vector((0, 0, -0.03)) for v in sec(-2.46, 0.74, 0.92)]], gold(), smooth=False)
    for x in (-0.24, 0.24):
        lathe([(0, 0.02), (0, 0.13), (0.10, 0.13), (0.10, 0.02)], white(), Matrix.Translation((x, -2.55, -0.05)) @ rot('Z', -90), n=24)
    a, e = Vector((0, 2.3, 0.05)), Vector((0, 6.7, 0.05))
    rod(a, e, 0.06, white(), n=14)
    box((0, 4.6, 0.12), (0.36, 0.6, 0.22), gold(), 0.02)
    for s in (1, -1):
        rod((0, 4.5, 0.2), (s * 0.24, 4.4, 0.52), 0.07, dark(), 0.10, n=16)
    rod(e, e + Vector((0, 0.45, 0)), 0.10, white(), n=16)
    box((0, 0, -0.40), (1.5, 3.4, 0.05), silver(), 0.01)
    return dict(az=-40, el=26, roll=-10)


def cryosat():
    """CryoSat: it measures how thick the ice is. A roof of solar cells and two round radar antennas side by side in front."""
    g = gold()
    sec = lambda y: [Vector((x, y, z)) for x, z in ((-0.95, -0.75), (0.95, -0.75), (1.05, -0.1), (0.12, 1.05), (-0.12, 1.05), (-1.05, -0.1))]
    loft([sec(-1.4), sec(2.3)], g, smooth=False)
    c = cells('roof', (0.020, 0.020, 0.032), (0.028, 0.028, 0.044), (0.20, 0.20, 0.25), cell=(0.30, 0.42), gap=0.010)
    for s in (1, -1):
        t = rot('Y', s * 51)
        at = Vector((s * 0.78, 0.5, 0.42))
        box(at + (t @ Vector((0, 0, 0.05))), (1.9, 3.9, 0.03), c, 0, t)
        box(at, (1.96, 3.96, 0.05), plain('rim', (0.60, 0.34, 0.10), rough=0.5), 0, t)
    box((0, -1.75, -0.35), (2.3, 0.7, 0.8), g, 0.04)
    w = plain('sar face', (0.82, 0.82, 0.80), rough=0.5)
    for s in (1, -1):
        dish((s * 0.60, -1.80, -0.78), (0, -0.06, -1), 0.58, 0.13, w, w, metal())
        lathe([(0, 0.02), (0, 0.14), (0.2, 0.14), (0.2, 0.02)], dark(), Matrix.Translation((s * 0.5, -2.1, 0.2)) @ rot('Z', -90), n=20)
    lathe([(0, 0.02), (0, 0.2), (0.25, 0.1), (0.25, 0.02)], white(), Matrix.Translation((0.3, 1.6, -0.8)) @ DOWN, n=24)
    return dict(az=-40, el=-14, roll=-8)


# ---------- what nobody shows, and what is left over ----------
def military():
    """Armies don't show what theirs look like. This is an ordinary one: a black box, two wings, a few antennas."""
    box((0, 0, 0.2), (1.8, 1.9, 2.8), black_foil(), 0.05)
    box((0, -0.97, 0.5), (1.3, 0.04, 1.7), pale(), 0.02)
    box((0, 0, -1.25), (1.7, 1.8, 0.12), foil('dark gold', (0.62, 0.45, 0.22), size=2.6), 0.02)
    dish((-0.45, 0.2, -1.45), (-0.1, 0, -1), 0.55, 0.15, carbon(), carbon(), metal())
    dish((0.55, -0.45, -1.4), (0.2, -0.2, -1), 0.32, 0.09, carbon(), carbon(), metal())
    rod((0.5, 0.6, -1.3), (0.5, 0.6, -2.1), 0.10, grey(), 0.07, n=14)
    rod((-0.5, 0.5, 1.6), (-0.7, 0.5, 2.8), 0.03, metal(), n=8)
    rod((0.5, 0.5, 1.6), (0.8, 0.5, 2.7), 0.03, metal(), n=8)
    wings((0.9, 0, 0.6), 3, 1.7, 1.9, night(), black(), face=(0, -0.85, 0.5), gap=0.08, yoke=1.0)
    return dict(az=-32, el=-10, roll=-12)


def nozzle(x, l, r0, r1, m, t):
    lathe([(x, r0 * 0.9), (x + l * 0.12, r0), (x + l * 0.45, r0 + (r1 - r0) * 0.62), (x + l, r1), (x + l + 0.01, r1 - 0.03), (x + l * 0.45, r0 + (r1 - r0) * 0.52), (x + l * 0.12, r0 * 0.8)], m, t, n=48)


def stub():
    """The last stage of a Soviet rocket of the 1970s and 80s: a short drum with a ring of tanks and a small nozzle."""
    w, k = plain('tank green', (0.40, 0.43, 0.39), rough=0.5, noise=0.22, scale=1.0), plain('band', (0.05, 0.05, 0.055), rough=0.5)
    a = plain('alu', (0.62, 0.62, 0.61), metal=0.5, rough=0.4, noise=0.1)
    lathe([(0, 0.05), (0, 0.95), (0.12, 1.05), (0.5, 1.05), (0.5, 1.12), (0.62, 1.12), (0.62, 1.2), (2.2, 1.2), (2.2, 1.12), (2.32, 1.12), (2.6, 0.9), (2.6, 0.05)], [w, a, k], Matrix.Translation((-1.4, 0, 0)), pick=lambda x, q: 1 if x < 0.62 else 2 if 2.18 < x < 2.34 else 0)
    for x in (0.9, 1.4, 1.9):
        lathe([(x - 0.03, 1.2), (x, 1.225), (x + 0.03, 1.2)], a, Matrix.Translation((-1.4, 0, 0)))
    for q in range(8):
        t = q / 8 * math.tau
        ball((1.15, 0.78 * math.cos(t), 0.78 * math.sin(t)), 0.22, a if q % 2 else grey())
    n = plain('nozzle', (0.16, 0.13, 0.12), metal=0.85, rough=0.36, noise=0.2, scale=1)
    nozzle(1.1, 1.15, 0.16, 0.48, n, None)
    for q in range(4):
        t = (q + 0.5) / 4 * math.tau
        nozzle(1.2, 0.45, 0.05, 0.13, n, Matrix.Translation((0, 0.92 * math.cos(t), 0.92 * math.sin(t))))
    rod((-1.35, 0, 1.12), (1.0, 0, 1.24), 0.05, k, n=8)
    return dict(az=30, el=16, roll=-22)


MODELS = dict(starlink=starlink, starlink1=starlink1, flat=flat, oneweb=oneweb, globalstar=globalstar, o3b=o3b, tv=tv, bigdish=bigdish, tdrs=tdrs, beidou=beidou, dove=dove, lemur=lemur, camera=camera, iceye=iceye, umbra=umbra, landsat=landsat, terra=terra,
              chandra=chandra, xmm=xmm, fermi=fermi, swift=swift, tess=tess, integral=integral, swarm=swarm, cryosat=cryosat, military=military, stub=stub)
