"""Makes the pictures in lab/sky/art/things/ from the models.

  python -m venv v && v/bin/pip install bpy pillow      (Blender as a Python module, needs Python 3.13)
  v/bin/python build.py render WORK [name ...]          draws; several of these can run side by side with different names
  v/bin/python build.py icons WORK [name ...]           only the small ones for the map
  v/bin/python build.py under WORK [name ...]           planes from straight below, goes right to the website
  v/bin/python build.py pack WORK                       puts the drawings together for the website
  v/bin/python build.py add WORK name                   one new plane, the last one in air.MODELS: the pictures of all others stay as they are

A satellite or rocket is one picture. A plane is a row of nine: flying away from you, then turning by 22.5 degrees
to the right each time until it comes towards you; the other half is the mirror image. icons.webp has everything
small and from above, for the map, in the order of ICONS. under-<plane>.webp is what you see when it flies over you."""
import json
import math
import os
import sys

import kit
from kit import Matrix, Vector, bpy, rot

import air
import fleet
import relay
import rockets
import ships
import space

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'art', 'things')
FRAME, TURNS, CELL, BELLY = (400, 216), 9, 144, 384
# from where a satellite is drawn for the map: straight onto its wings, except for these
FACE = dict(dove=(0, -4), glonassm=(0, -24), bluebird=(0, 90), hubble=(90, 90), stage=(90, 90), stub=(90, 90), cube=(0, 6), iss=(0, 4), tiangong=(0, 14), ball=(-20, 16), sphere=(-20, 16), gonets=(0, -62), msg=(0, 12), grace=(0, 62), cryosat=(0, 62), sentinel6=(0, 62), swarm=(0, 62),
            nisar=(52, 8), smap=(-30, 10), swot=(0, 50), sentinel1=(0, 60), tdrs=(0, -84), bigdish=(0, -52), iceye=(0, -46), lemur=(0, -20), starlink1=(90, 6), dragon=(90, 64), cygnus=(90, -74))
SATS = {**relay.MODELS, **fleet.MODELS, **space.MODELS, **ships.MODELS}
VIEW = dict(heavy=(0, 62))
ICONS = list(SATS) + list(air.MODELS)


def facing():
    """Azimuth and elevation of the side the solar cells look to."""
    v = kit.FACING[0]
    return math.degrees(math.atan2(v.x, -v.y)), math.degrees(math.asin(max(-1, min(1, v.z))))


def meshes():
    return [o for o in bpy.context.scene.objects if o.type == 'MESH']


def turn(m):
    for o in meshes():
        o.matrix_world = m @ o.matrix_world


def middle():
    p = [o.matrix_world @ Vector(c) for o in meshes() for c in o.bound_box]
    lo, hi = Vector(map(min, zip(*p))), Vector(map(max, zip(*p)))
    return (lo + hi) / 2, hi - lo


def row(name, work):
    """Nine views of a plane from a little below, all at the same scale."""
    s = bpy.context.scene
    c, size = middle()
    turn(Matrix.Translation(-c))
    wide = max(size.x, size.y)
    cam = bpy.data.cameras.new('row')
    cam.lens, cam.clip_end = 260, 1e5
    o = bpy.data.objects.new('row', cam)
    s.collection.objects.link(o)
    e = math.radians(-12)
    d = Vector((0, -math.cos(e), math.sin(e)))
    far = wide * 1.10 * cam.lens / cam.sensor_width
    low = size.z * 1.0 + wide * math.sin(-e)
    o.matrix_world = Matrix.Translation(d * max(far, low * 1.12 * cam.lens / (cam.sensor_width * FRAME[1] / FRAME[0]))) @ (-d).to_track_quat('-Z', 'Y').to_matrix().to_4x4()
    s.camera = o
    start = {q: q.matrix_world.copy() for q in meshes()}
    for k in range(TURNS):
        m = rot('Z', -90 - k * 180 / (TURNS - 1))
        for q, w in start.items():
            q.matrix_world = m @ w
        kit.settings(os.path.join(work, f'{name}-{k}.png'), 40)
        s.render.resolution_x, s.render.resolution_y = FRAME
        bpy.ops.render.render(write_still=True)


def render(work, names, small=False):
    os.makedirs(work, exist_ok=True)
    for kind, models in (('space', SATS), ('air', air.MODELS), ('rocket', rockets.MODELS)):
        for n, make in models.items():
            if (names and n not in names) or (small and kind == 'rocket'):
                continue
            kit.reset()
            v = make() or {}
            kit.studio(sun=(48, 0, -58) if v.get('el', 0) > -20 else (102, 0, -48))  # what is drawn from below gets its light from there too
            if small:
                kit.shoot(os.path.join(work, n + '-icon.png'), *(FACE.get(n) or facing() if kind == 'space' else (90, 90)), size=CELL * 2, samples=48, ortho=True)
            elif kind == 'space':
                kit.shoot(os.path.join(work, n + '.png'), v['az'], v['el'], 960 if n in ('iss', 'tiangong') else 720, samples=48, roll=v.get('roll', 0))
                kit.shoot(os.path.join(work, n + '-icon.png'), *(FACE.get(n) or facing()), size=CELL * 2, samples=40, ortho=True)
            elif kind == 'rocket':
                a, e = VIEW.get(n, (0, 8))
                kit.shoot(os.path.join(work, n + '.png'), a, e, 640, samples=64, lens=120, roll=52)
            else:
                kit.shoot(os.path.join(work, n + '-icon.png'), 90, 90, size=CELL * 2, samples=48, ortho=True)
                row(n, work)
            print(n, flush=True)


def under(work, names):
    """Planes from straight below, the nose points up."""
    from PIL import Image
    os.makedirs(work, exist_ok=True)
    for n in names or air.MODELS:
        kit.reset()
        air.MODELS[n]()
        kit.studio(sun=(102, 0, -48))
        im = trim(Image.open(kit.shoot(os.path.join(work, n + '-under.png'), -90, -89.8, size=BELLY * 2, samples=48, ortho=True)).convert('RGBA'))
        k = (BELLY - 8) / max(im.size)
        im = tone(im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS), .74, .7)
        o = Image.new('RGBA', (BELLY, BELLY))
        o.paste(im, ((BELLY - im.width) // 2, (BELLY - im.height) // 2))
        o.save(os.path.join(OUT, 'under-' + n + '.webp'), 'WEBP', quality=82, alpha_quality=92, method=6)
        print(n, flush=True)


def trim(im):
    return im.crop(im.getchannel('A').point(lambda v: 255 if v > 6 else 0).getbbox())


def tone(im, gamma, colour, light=1):
    """Shadows a little brighter, colours weaker or stronger: small pictures need more contrast to their surroundings."""
    from PIL import ImageEnhance
    c = ImageEnhance.Color(im.convert('RGB')).enhance(colour).point([min(255, round(255 * (v / 255) ** gamma * light)) for v in range(256)] * 3)
    c.putalpha(im.getchannel('A'))
    return c


def turning(name, work):
    """The nine views of a plane in one row."""
    from PIL import Image
    o = Image.new('RGBA', (FRAME[0] * TURNS, FRAME[1]))
    for k in range(TURNS):
        o.paste(Image.open(os.path.join(work, f'{name}-{k}.png')).convert('RGBA'), (k * FRAME[0], 0))
    return tone(o, .68, .9 if name == 'beluga' else .6)


def on_sheet(o, name, work):
    """Puts the small picture for the map where it belongs on the sheet."""
    from PIL import Image
    i, cols = ICONS.index(name), o.width // CELL
    im = trim(Image.open(os.path.join(work, name + '-icon.png')).convert('RGBA'))
    k = (CELL - 12) / max(im.size)
    im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
    im = tone(im, 1, 1, 1.2) if name in air.MODELS else tone(im, .8, 1.3)
    o.paste((0, 0, 0, 0), (i % cols * CELL, i // cols * CELL, (i % cols + 1) * CELL, (i // cols + 1) * CELL))
    o.paste(im, (i % cols * CELL + (CELL - im.width) // 2, i // cols * CELL + (CELL - im.height) // 2))


def add(work, name):
    """One new plane for the website."""
    from PIL import Image
    turning(name, work).save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=82, alpha_quality=92, method=6)
    f = os.path.join(OUT, 'icons.webp')
    was = Image.open(f).convert('RGBA')
    o = Image.new('RGBA', (was.width, CELL * -(-len(ICONS) // (was.width // CELL))))
    o.paste(was, (0, 0))
    on_sheet(o, name, work)
    o.save(f, 'WEBP', quality=90, alpha_quality=95, method=6)
    print(o.size, os.path.getsize(f))


def pack(work):
    from PIL import Image
    os.makedirs(OUT, exist_ok=True)
    book = {'icons': ICONS, 'cell': CELL, 'frame': FRAME, 'turns': TURNS, 'size': {}}
    put = lambda im, name, q=84: im.save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=q, alpha_quality=92, method=6)
    for n in list(SATS) + list(rockets.MODELS):
        im = trim(Image.open(os.path.join(work, n + '.png')).convert('RGBA'))
        if n in rockets.MODELS:
            im = im.transpose(Image.FLIP_LEFT_RIGHT)
        put(im, n)
        book['size'][n] = im.size
    for n in air.MODELS:
        put(turning(n, work), n, 82)
    cols = 8
    o = Image.new('RGBA', (CELL * cols, CELL * -(-len(ICONS) // cols)))
    for n in ICONS:
        on_sheet(o, n, work)
    put(o, 'icons', 80)
    print(json.dumps(book))


if __name__ == '__main__':
    if sys.argv[1] in ('render', 'icons'):
        render(sys.argv[2], sys.argv[3:], sys.argv[1] == 'icons')
    elif sys.argv[1] == 'under':
        under(sys.argv[2], sys.argv[3:])
    elif sys.argv[1] == 'add':
        add(sys.argv[2], sys.argv[3])
    else:
        pack(sys.argv[2])
