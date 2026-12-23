"""The spaceships that bring people and food to the two space stations, in their real sizes. The nose looks along +x."""
import math

from kit import Matrix, Vector, box, cells, foil, lathe, plain, rod, rot, wing_of_cells
from space import dark, grey, metal, silver, white
from fleet import light


def ring(x, r, h=0.03):
    return [(x - 0.05, r), (x - 0.02, r + h), (x + 0.02, r + h), (x + 0.05, r)]


def dragon():
    """Crew Dragon: a white capsule with black windows, behind it a trunk that is half covered with solar cells."""
    w, k = plain('dragon', (0.82, 0.82, 0.81), rough=0.35, coat=0.2), plain('black', (0.02, 0.02, 0.024), rough=0.25, coat=0.5)
    lathe([(-0.75, 0.05), (-0.75, 1.70), (-0.60, 1.93), (-0.40, 1.97), (0.2, 1.86), (1.9, 1.30), (2.55, 1.05), (2.9, 0.95)], [w, k], pick=lambda x, q: 1 if x < -0.55 else 0, n=96)
    lathe([(2.9, 0.95), (3.3, 0.80), (3.7, 0.45), (3.85, 0.05)], w, n=72)
    for a in (-74, -52, -20, 2):  # windows
        t = rot('X', a + 90) @ Matrix.Translation((1.0, 0, 0))
        m = t @ Matrix.Translation((0, 0, 1.60)) @ rot('Y', 18.5)
        box((0, 0, 0), (0.42, 0.34, 0.05), k, 0.02).matrix_world = m
    for a in (30, 60, 120, 150, 210, 240, 300, 330):  # the pods with the engines
        t = rot('X', a)
        o = lathe([(-0.35, 0.02), (-0.30, 0.26), (0.55, 0.24), (1.05, 0.05)], w, n=24)
        o.matrix_world = t @ Matrix.Translation((0.0, 0, 1.80)) @ rot('Y', 17) @ Matrix.Diagonal((1, 1, 0.75, 1))
    c = cells('trunk', (0.010, 0.012, 0.030), (0.014, 0.018, 0.042), (0.12, 0.13, 0.17), cell=(0.055, 0.030), gap=0.003)
    lathe([(-4.35, 1.80), (-4.35, 1.85), (-0.80, 1.85), (-0.80, 1.75)], [w, c], pick=lambda x, q: 1 if -4.3 < x < -0.85 and q < 0.5 else 0, n=120)
    lathe([(-4.34, 1.79), (-1.2, 1.79), (-1.2, 0.05)], dark(), n=64)
    for a in (0, 90, 180, 270):
        t = rot('X', a + 45)
        box((0, 0, 0), (1.7, 0.06, 0.62), w, 0.02).matrix_world = t @ Matrix.Translation((-3.4, 0, 2.12))
    return dict(az=46, el=12, roll=-24)


def soyuz(crew=True, long=False):
    """Soyuz: the ship that has flown people since 1967. A ball, a bell and a drum with two wings."""
    g = plain('soyuz cloth', (0.066, 0.068, 0.066), rough=0.58, noise=0.30, scale=1.6)
    lathe([(0, 0.05), (0, 1.36), (0.06, 1.39), (0.14, 1.36), (0.95, 1.13), (1.0, 1.10), (2.4, 1.08), (2.5, 1.05)], [g, white()], Matrix.Translation((-3.6, 0, 0)), pick=lambda x, q: 1 if x < 0.97 else 0, n=64)
    lathe(ring(-2.58, 1.12), metal(), n=48)
    for a in (35, 150, 260):  # boxes and cables on the cloth
        box((0, 0, 0), (0.55, 0.30, 0.10), grey(), 0.03).matrix_world = rot('X', a) @ Matrix.Translation((-1.9, 0, 1.11))
    if crew:
        lathe([(-1.1, 1.05), (-1.0, 1.09), (-0.6, 1.08), (0.4, 0.86), (0.9, 0.52), (1.0, 0.40)], g, n=64)
        lathe([(1.0, 0.42), (1.1, 0.50), (1.35, 0.95), (1.8, 1.12), (2.5, 1.12), (2.9, 0.95), (3.15, 0.55), (3.2, 0.36)], g, n=64)
    else:
        lathe([(-1.1, 1.05), (-0.9, 1.08), (0.9, 1.08), (1.0, 0.85), (1.12, 0.85), (1.25, 1.08), (2.5, 1.10), (2.95, 0.85), (3.2, 0.36)], g, n=64)
    for x in (1.9, 2.3):
        lathe([(x - 0.03, 1.12), (x, 1.15), (x + 0.03, 1.12)], metal(), n=48)
    lathe([(3.2, 0.66), (3.2, 0.72), (3.4, 0.72), (3.4, 0.50), (3.3, 0.05)], metal(), n=48)
    rod((3.3, 0, 0), (3.95, 0, 0), 0.05, metal(), 0.03)
    for a in (-50, 230):
        t = rot('X', a)
        q = t @ Vector((2.2, 0, 1.1))
        rod(q, t @ Vector((2.5, 0, 1.75)), 0.03, metal(), n=8)
        lathe([(0, 0.02), (0, 0.22), (0.05, 0.24), (0.05, 0.02)], white(), Matrix.Translation(t @ Vector((2.5, 0, 1.78))) @ rot('X', a) @ rot('Y', -90), n=24)
    lathe([(0, 0.15), (-0.25, 0.32)], dark(), Matrix.Translation((-3.6, 0, 0)), n=32)
    c = cells('ship cells', (0.012, 0.018, 0.060), (0.018, 0.028, 0.085), (0.26, 0.30, 0.38), cell=(0.24, 0.20), gap=0.010)
    for s in (1, -1):
        wing_of_cells((-2.6, s * 1.08, 0), (0, s, 0), 4, 0.86, 1.35, c, light(), metal(), face=(0.1, 0, 1), gap=0.05, yoke=0.35, thick=0.04)
    return dict(az=-40, el=24, roll=22)


def progress():
    """Progress: the same ship without a crew. It brings food, water and fuel and burns up afterwards."""
    return soyuz(False)


def shenzhou():
    """Shenzhou: China's crew ship. It looks like a larger Soyuz."""
    g = plain('sz', (0.60, 0.61, 0.60), rough=0.5, noise=0.16, scale=1.2)
    lathe([(-4.3, 0.05), (-4.3, 1.40), (-4.0, 1.42), (-3.6, 1.26), (-1.4, 1.26), (-1.3, 1.22)], [g, white()], pick=lambda x, q: 1 if -3.4 < x < -2.0 else 0, n=64)
    lathe([(-1.3, 1.22), (-1.1, 1.27), (-0.7, 1.24), (0.5, 0.98), (0.95, 0.62), (1.05, 0.55)], grey(), n=64)
    lathe([(1.05, 0.6), (1.2, 0.95), (1.35, 1.13), (3.4, 1.13), (3.6, 1.0), (3.75, 0.7)], g, n=64)
    for x in (1.7, 2.4, 3.1):
        lathe(ring(x, 1.13), metal(), n=48)
    lathe([(3.75, 0.55), (3.75, 0.66), (4.1, 0.66), (4.1, 0.05)], metal(), n=48)
    lathe([(-4.3, 0.15), (-4.65, 0.34)], dark(), n=32)
    c = cells('sz cells', (0.030, 0.016, 0.040), (0.044, 0.024, 0.056), (0.34, 0.28, 0.32), cell=(0.24, 0.20), gap=0.010)
    for s in (1, -1):
        wing_of_cells((-2.8, s * 1.26, 0), (0, s, 0), 4, 1.70, 1.95, c, light(), metal(), face=(0.1, 0, 1), gap=0.06, yoke=0.5, thick=0.04)
    return dict(az=-40, el=24, roll=22)


def tianzhou():
    """Tianzhou: it brings food, fuel and experiments to the Chinese station."""
    g = plain('sz', (0.60, 0.61, 0.60), rough=0.5, noise=0.16, scale=1.2)
    lathe([(-5.2, 0.05), (-5.2, 1.40), (-2.4, 1.40), (-1.9, 1.67), *ring(-0.6, 1.67), *ring(1.0, 1.67), *ring(2.6, 1.67), (3.9, 1.67), (4.6, 1.2), (4.9, 0.75)], [g, white()], pick=lambda x, q: 1 if -4.9 < x < -2.6 else 0, n=80)
    lathe([(4.9, 0.55), (4.9, 0.66), (5.3, 0.66), (5.3, 0.05)], metal(), n=48)
    for q in range(4):
        t = q / 4 * math.tau + 0.4
        lathe([(0, 0.10), (-0.4, 0.26)], dark(), Matrix.Translation((-5.2, 0.7 * math.cos(t), 0.7 * math.sin(t))), n=24)
    c = cells('sz cells', (0.030, 0.016, 0.040), (0.044, 0.024, 0.056), (0.34, 0.28, 0.32), cell=(0.24, 0.20), gap=0.010)
    for s in (1, -1):
        wing_of_cells((-3.6, s * 1.40, 0), (0, s, 0), 3, 2.05, 2.1, c, light(), metal(), face=(0.1, 0, 1), gap=0.06, yoke=0.6, thick=0.04)
    return dict(az=-40, el=24, roll=22)


def cygnus():
    """Cygnus: a silver drum full of supplies with two round fans of solar cells, brown with rays of copper."""
    f, m, k = plain('cygnus', (0.60, 0.61, 0.62), metal=0.55, rough=0.36, noise=0.10, scale=2.2), metal(), dark()
    lathe([(-1.6, 0.05), (-1.6, 1.45), (-1.3, 1.53), (3.0, 1.53), (3.4, 1.30), (3.6, 0.85)], f, n=80)
    for x in (-1.25, -0.2, 0.85, 1.9, 2.9):
        lathe([(x - 0.07, 1.52), (x - 0.05, 1.56), (x + 0.05, 1.56), (x + 0.07, 1.52)], k if x < 2.5 else m, n=80)
    lathe([(3.6, 0.65), (3.6, 0.85), (3.95, 0.85), (3.95, 0.05)], m, n=48)
    lathe([(-3.0, 0.05), (-3.0, 1.30), (-2.9, 1.42), (-1.70, 1.42), (-1.6, 1.0)], foil('cygnus back', (0.10, 0.10, 0.105), size=5, depth=0.5, rough=0.3), n=12, angle=20)
    for q in range(6):
        t = rot('X', q * 60 + 20)
        box((0, 0, 0), (0.7, 0.55, 0.12), silver() if q % 2 else white(), 0.02).matrix_world = t @ Matrix.Translation((-2.3, 0, 1.40))
    lathe([(-3.0, 0.12), (-3.5, 0.42)], m, n=32)
    c, r = plain('fan', (0.115, 0.045, 0.014), rough=0.42, metal=0.25, coat=0.3), plain('fan rays', (0.62, 0.27, 0.05), rough=0.4, metal=0.5)
    for s in (1, -1):
        rod((-2.5, s * 1.3, 0), (-2.5, s * 2.1, 0), 0.07, m, n=10)
        q = Matrix.Translation((-2.5, s * 3.75, 0)) @ rot('Y', 62)
        lathe([(0, 0.12), (0, 1.80), (0.03, 1.80), (0.03, 0.12)], c, q, n=10, angle=20)
        for i in range(30):
            a = i / 30 * math.tau
            for x in (-0.01, 0.04):
                rod(q @ Vector((x, 0.16 * math.cos(a), 0.16 * math.sin(a))), q @ Vector((x, (1.76 if i % 3 else 1.79) * math.cos(a), (1.76 if i % 3 else 1.79) * math.sin(a))), 0.012 if i % 3 else 0.03, r, n=5)
        lathe([(-0.05, 0.02), (-0.05, 0.17), (0.08, 0.17), (0.08, 0.02)], m, q, n=20)
    return dict(az=-40, el=24, roll=22)


MODELS = dict(dragon=dragon, soyuz_ship=soyuz, progress=progress, shenzhou=shenzhou, tianzhou=tianzhou, cygnus=cygnus)
