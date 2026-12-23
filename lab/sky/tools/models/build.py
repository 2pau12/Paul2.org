"""Makes the pictures in lab/sky/art/things/ from the models.

  python -m venv v && v/bin/pip install bpy pillow      (Blender as a Python module, needs Python 3.13)
  v/bin/python build.py render WORK [name ...]          draws; several of these can run side by side with different names
  v/bin/python build.py icons WORK [name ...]           only the small ones for the map
  v/bin/python build.py pack WORK                       puts the drawings together for the website

A satellite or rocket is one picture. A plane is a row of nine: flying away from you, then turning by 22.5 degrees
to the right each time until it comes towards you; the other half is the mirror image. icons.webp has everything
small and from above, for the map, in the order of ICONS."""
import json
import math
import os
import sys

import kit
from kit import Matrix, Vector, bpy, rot

import air
import rockets
import space

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'art', 'things')
FRAME, TURNS, CELL = (400, 216), 9, 144
# from where a satellite is drawn for the map: straight onto its wings
FACE = dict(starlink=(0, 90), starlink1=(90, 6), bluebird=(0, 90), oneweb=(0, 41), navigation=(0, 19), tv=(0, 26), photos=(0, 37), weather=(0, 31), science=(90, 90), phone=(0, 45), military=(0, 30), stage=(90, 90), cube=(0, 6), other=(0, 37), iss=(0, 4), tiangong=(0, 14), ball=(-20, 16), sphere=(-20, 16))
VIEW = dict(heavy=(0, 62))
ICONS = list(space.MODELS) + list(air.MODELS)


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
    for kind, models in (('space', space.MODELS), ('air', air.MODELS), ('rocket', rockets.MODELS)):
        for n, make in models.items():
            if (names and n not in names) or (small and kind == 'rocket'):
                continue
            kit.reset()
            v = make() or {}
            kit.studio()
            if small:
                kit.shoot(os.path.join(work, n + '-icon.png'), *FACE.get(n, (90, 90)), size=CELL * 2, samples=48, ortho=True)
            elif kind == 'space':
                kit.shoot(os.path.join(work, n + '.png'), v['az'], v['el'], 960 if n in ('iss', 'tiangong') else 720, samples=96, roll=v.get('roll', 0))
                kit.shoot(os.path.join(work, n + '-icon.png'), *FACE[n], size=CELL * 2, samples=64, ortho=True)
            elif kind == 'rocket':
                a, e = VIEW.get(n, (0, 8))
                kit.shoot(os.path.join(work, n + '.png'), a, e, 640, samples=64, lens=120, roll=52)
            else:
                kit.shoot(os.path.join(work, n + '-icon.png'), 90, 90, size=CELL * 2, samples=48, ortho=True)
                row(n, work)
            print(n, flush=True)


def pack(work):
    from PIL import Image, ImageEnhance
    os.makedirs(OUT, exist_ok=True)
    book = {'icons': ICONS, 'cell': CELL, 'frame': FRAME, 'turns': TURNS, 'size': {}}
    put = lambda im, name, q=84: im.save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=q, alpha_quality=92, method=6)
    trim = lambda im: im.crop(im.getchannel('A').point(lambda v: 255 if v > 6 else 0).getbbox())

    def tone(im, gamma, colour, light=1):
        """Shadows a little brighter, colours weaker or stronger: small pictures need more contrast to their surroundings."""
        c = ImageEnhance.Color(im.convert('RGB')).enhance(colour).point([min(255, round(255 * (v / 255) ** gamma * light)) for v in range(256)] * 3)
        c.putalpha(im.getchannel('A'))
        return c
    for n in list(space.MODELS) + list(rockets.MODELS):
        im = trim(Image.open(os.path.join(work, n + '.png')).convert('RGBA'))
        if n in rockets.MODELS:
            im = im.transpose(Image.FLIP_LEFT_RIGHT)
        put(im, n)
        book['size'][n] = im.size
    for n in air.MODELS:
        o = Image.new('RGBA', (FRAME[0] * TURNS, FRAME[1]))
        for k in range(TURNS):
            o.paste(Image.open(os.path.join(work, f'{n}-{k}.png')).convert('RGBA'), (k * FRAME[0], 0))
        put(tone(o, .68, .6), n, 82)
    cols = 8
    o = Image.new('RGBA', (CELL * cols, CELL * -(-len(ICONS) // cols)))
    for i, n in enumerate(ICONS):
        im = trim(Image.open(os.path.join(work, n + '-icon.png')).convert('RGBA'))
        k = (CELL - 12) / max(im.size)
        im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
        im = tone(im, 1, 1, 1.2) if n in air.MODELS else tone(im, .8, 1.3)
        o.paste(im, (i % cols * CELL + (CELL - im.width) // 2, i // cols * CELL + (CELL - im.height) // 2))
    put(o, 'icons', 90)
    print(json.dumps(book))


if __name__ == '__main__':
    if sys.argv[1] in ('render', 'icons'):
        render(sys.argv[2], sys.argv[3:], sys.argv[1] == 'icons')
    else:
        pack(sys.argv[2])
