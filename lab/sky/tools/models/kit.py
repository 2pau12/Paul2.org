"""Small building kit for the pictures of satellites, stations, rockets and planes. Needs Blender as a Python module: pip install bpy
Everything is in metres and in real proportions."""
import math
import random

import bpy  # first: it brings the two others along
import bmesh
from mathutils import Matrix, Vector

MATS = {}
FACING = []  # where the solar cells of the model look, the small pictures are taken from there


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()
    FACING.clear()
    random.seed(4)


# ---------- materials ----------
def _shader(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    return m, t, t.nodes['Principled BSDF']


def plain(name, colour, metal=0.0, rough=0.5, coat=0.0, noise=0.0, scale=1.2):
    """One colour; noise makes it a little uneven, like real paint."""
    if name in MATS:
        return MATS[name]
    m, t, b = _shader(name)
    b.inputs['Base Color'].default_value = (*colour, 1)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = 0.08
    if noise:
        c = t.nodes.new('ShaderNodeTexCoord')
        n = t.nodes.new('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value = scale
        n.inputs['Detail'].default_value = 6
        r = t.nodes.new('ShaderNodeMapRange')
        r.inputs['From Min'].default_value, r.inputs['From Max'].default_value = 0.3, 0.7
        r.inputs['To Min'].default_value, r.inputs['To Max'].default_value = 1 - noise, 1 + noise * 0.4
        x = t.nodes.new('ShaderNodeMix')
        x.data_type, x.blend_type = 'RGBA', 'MULTIPLY'
        x.inputs['Factor'].default_value = 1
        x.inputs[6].default_value = (*colour, 1)
        t.links.new(c.outputs['Object'], n.inputs['Vector'])
        t.links.new(n.outputs['Fac'], r.inputs['Value'])
        t.links.new(r.outputs['Result'], x.inputs[7])
        t.links.new(x.outputs[2], b.inputs['Base Color'])
    MATS[name] = m
    return m


def foil(name, colour, size=3.0, depth=0.55, rough=0.24):
    """Crinkled insulation foil: every facet reflects something else."""
    if name in MATS:
        return MATS[name]
    m, t, b = _shader(name)
    b.inputs['Base Color'].default_value = (*colour, 1)
    b.inputs['Metallic'].default_value = 1
    b.inputs['Roughness'].default_value = rough
    c = t.nodes.new('ShaderNodeTexCoord')
    bend = t.nodes.new('ShaderNodeTexNoise')
    bend.inputs['Scale'].default_value = size * 0.7
    add = t.nodes.new('ShaderNodeVectorMath')
    add.operation = 'MULTIPLY_ADD'
    add.inputs[1].default_value = (0.35, 0.35, 0.35)
    v = t.nodes.new('ShaderNodeTexVoronoi')
    v.inputs['Scale'].default_value = size
    w = t.nodes.new('ShaderNodeTexVoronoi')
    w.inputs['Scale'].default_value = size * 2.7
    s = t.nodes.new('ShaderNodeMath')
    s.operation = 'MULTIPLY_ADD'
    s.inputs[1].default_value = 0.45
    p = t.nodes.new('ShaderNodeBump')
    p.inputs['Strength'].default_value = depth
    p.inputs['Distance'].default_value = 0.09
    t.links.new(c.outputs['Object'], bend.inputs['Vector'])
    t.links.new(bend.outputs['Color'], add.inputs[0])
    t.links.new(c.outputs['Object'], add.inputs[2])
    t.links.new(add.outputs[0], v.inputs['Vector'])
    t.links.new(add.outputs[0], w.inputs['Vector'])
    t.links.new(w.outputs['Distance'], s.inputs[0])
    t.links.new(v.outputs['Distance'], s.inputs[2])
    t.links.new(s.outputs[0], p.inputs['Height'])
    t.links.new(p.outputs['Normal'], b.inputs['Normal'])
    MATS[name] = m
    return m


def cells(name, a, b_, line, cell=(0.4, 0.2), gap=0.02, rough=0.2, metal=0.25):
    """Solar cells: rows of dark glass with thin bright lines. The mesh carries its size in metres as UV."""
    if name in MATS:
        return MATS[name]
    m, t, b = _shader(name)
    u = t.nodes.new('ShaderNodeUVMap')
    k = t.nodes.new('ShaderNodeTexBrick')
    k.offset, k.squash = 0.0, 1.0
    k.inputs['Scale'].default_value = 1
    k.inputs['Brick Width'].default_value, k.inputs['Row Height'].default_value = cell
    k.inputs['Mortar Size'].default_value = gap
    k.inputs['Mortar Smooth'].default_value = 0.1
    k.inputs['Color1'].default_value = (*a, 1)
    k.inputs['Color2'].default_value = (*b_, 1)
    k.inputs['Mortar'].default_value = (*line, 1)
    t.links.new(u.outputs['UV'], k.inputs['Vector'])
    t.links.new(k.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    b.inputs['Coat Weight'].default_value = 0.22
    b.inputs['Coat Roughness'].default_value = 0.08
    MATS[name] = m
    return m


def veil(name, colour, a=0.5, metal=0.7, rough=0.4):
    """Something one can partly see through, like the mesh of a large folding dish."""
    if name in MATS:
        return MATS[name]
    m = plain(name, colour, metal=metal, rough=rough)
    m.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = a
    return m


def painted(name, image, rough=0.35, coat=0.35, metal=0.0):
    """A picture wrapped around a body (windows, doors, joints)."""
    if name in MATS:
        return MATS[name]
    m, t, b = _shader(name)
    i = t.nodes.new('ShaderNodeTexImage')
    i.image = bpy.data.images.load(image)
    i.interpolation = 'Cubic'
    t.links.new(i.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rough
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = 0.1
    b.inputs['Metallic'].default_value = metal
    MATS[name] = m
    return m


# ---------- shapes ----------
def _put(name, bm, material, bevel=0.0, smooth=False, angle=35):
    me = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    for m in material if isinstance(material, (list, tuple)) else [material]:
        me.materials.append(m)
    if bevel:
        b = o.modifiers.new('edge', 'BEVEL')
        b.width, b.segments, b.limit_method = bevel, 2, 'ANGLE'
    if smooth or bevel:
        for p in me.polygons:
            p.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(angle))
    return o


def _uv(bm):
    """UV in metres, seen from the side a face looks to."""
    l = bm.loops.layers.uv.new('UVMap')
    for f in bm.faces:
        n = f.normal
        k = max(range(3), key=lambda i: abs(n[i]))
        a, b = [(1, 2), (0, 2), (0, 1)][k]
        for c in f.loops:
            c[l].uv = (c.vert.co[a], c.vert.co[b])


def box(at, size, material, bevel=0.0, turn=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    bm.normal_update()
    _uv(bm)
    m = Matrix.Translation(at)
    if turn is not None:
        m = m @ turn
    o = _put('box', bm, material, bevel)
    o.matrix_world = m
    return o


def rot(axis, deg):
    return Matrix.Rotation(math.radians(deg), 4, axis)


def between(a, b):
    """Matrix that puts something that stands along z between two points."""
    a, b = Vector(a), Vector(b)
    q = (b - a).to_track_quat('Z', 'Y')
    return Matrix.Translation((a + b) / 2) @ q.to_matrix().to_4x4(), (b - a).length


def rod(a, b, r, material, r2=None, n=20):
    m, l = between(a, b)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=l)
    o = _put('rod', bm, material, smooth=True)
    o.matrix_world = m
    return o


def ball(at, r, material, squash=(1, 1, 1)):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=20, radius=r)
    o = _put('ball', bm, material, smooth=True, angle=80)
    o.matrix_world = Matrix.Translation(at) @ Matrix.Diagonal((*squash, 1))
    return o


def lathe(profile, material, at=None, n=72, angle=30, pick=None):
    """profile: (distance along x, radius). Turned around the x axis. pick(x, k) -> index of the material."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    rings = [[bm.verts.new((x, r * math.cos(k / n * math.tau), r * math.sin(k / n * math.tau))) for k in range(n)] for x, r in profile]
    span = profile[-1][0] - profile[0][0] or 1
    for i in range(len(rings) - 1):
        for k in range(n):
            q = (k + 1) % n
            try:
                f = bm.faces.new((rings[i][k], rings[i][q], rings[i + 1][q], rings[i + 1][k]))
            except ValueError:
                continue
            if pick:
                f.material_index = pick((profile[i][0] + profile[i + 1][0]) / 2, k / n)
            for c, (s, w) in zip(f.loops, ((i, k), (i, k + 1), (i + 1, k + 1), (i + 1, k))):
                c[uv].uv = ((profile[s][0] - profile[0][0]) / span, w / n)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = _put('lathe', bm, material, smooth=True, angle=angle)
    if at is not None:
        o.matrix_world = at
    return o


def loft(loops, material, caps=True, angle=40, smooth=True):
    """Skin over a row of closed outlines with the same number of points."""
    bm = bmesh.new()
    rows = [[bm.verts.new(p) for p in l] for l in loops]
    n = len(rows[0])
    for a, b in zip(rows, rows[1:]):
        for k in range(n):
            q = (k + 1) % n
            try:
                bm.faces.new((a[k], a[q], b[q], b[k]))
            except ValueError:
                pass
    if caps:
        for r in (rows[0], rows[-1]):
            try:
                bm.faces.new(r)
            except ValueError:
                pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    _uv(bm)
    return _put('loft', bm, material, smooth=smooth, angle=angle)


def dish(at, towards, r, depth, front, back, feed=None, struts=3):
    """A round reflector that looks in a direction, with its feed on thin legs."""
    q = Vector(towards).to_track_quat('X', 'Z').to_matrix().to_4x4()
    m = Matrix.Translation(at) @ q
    p = [(depth * (i / 14) ** 2, r * i / 14) for i in range(15)]
    lathe([(x + 0.012 * r, y) for x, y in p], front, m)
    lathe([(x - 0.02 * r, y * 1.0) for x, y in p], back, m)
    lathe([(depth - 0.02 * r, r), (depth + 0.012 * r, r)], back, m)
    if feed:
        f = r * r / (4 * depth) * 0.92
        lathe([(f - 0.12 * r, 0.001), (f - 0.12 * r, 0.10 * r), (f + 0.08 * r, 0.07 * r), (f + 0.08 * r, 0.001)], feed, m)
        for k in range(struts):
            a = k / struts * math.tau + 0.5
            y, z = 0.8 * r * math.cos(a), 0.8 * r * math.sin(a)
            rod(m @ Vector((depth * 0.64, y, z)), m @ Vector((f, y * 0.08, z * 0.08)), 0.012 * r, feed, n=8)
    return m


def wing_of_cells(root, along, n, w, h, front, back, frame, face=(0, 0, 1), gap=0.12, yoke=1.0, thick=0.05):
    """A solar wing: a yoke, then n panels in a row. root = where it leaves the body, along = away from the body, face = where its cells look."""
    a = Vector(along).normalized()
    up = Vector(face)
    up = (up - a * up.dot(a)).normalized()
    FACING.append(up)
    c = up.cross(a)
    turn = Matrix((a, c, up)).transposed().to_4x4()
    r = Vector(root)
    if yoke:
        tip = r + a * yoke
        rod(r, r + a * yoke * 0.45, 0.05, frame, n=10)
        for s in (1, -1):
            rod(r + a * yoke * 0.45, tip + c * s * h * 0.36, 0.04, frame, n=10)
    for k in range(n):
        m = r + a * (yoke + (w + gap) * k + w / 2)
        box(m + up * thick * 0.5, (w, h, thick * 0.6), front, 0, turn)
        box(m - up * thick * 0.2, (w, h, thick * 0.6), back, 0, turn)
        for s in (1, -1):
            box(m + c * s * (h / 2), (w, thick * 0.9, thick * 1.6), frame, 0, turn)
            box(m + a * s * (w / 2), (thick * 0.9, h, thick * 1.6), frame, 0, turn)
        if k:
            for s in (0.32, -0.32):
                box(m - a * (w / 2 + gap / 2) + c * s * h, (gap * 1.2, 0.09, thick), frame, 0, turn)


def beam(a, b, side, bay, r, material, up=(0, 0, 1)):
    """A lattice beam with four long tubes and crossing braces."""
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    u = Vector(up)
    v = d.cross(u).normalized()
    u = v.cross(d).normalized()
    n = max(1, round((b - a).length / bay))
    c = [(u * s + v * t) * side / 2 for s, t in ((1, 1), (1, -1), (-1, -1), (-1, 1))]
    for q in c:
        rod(a + q, b + q, r, material, n=8)
    for k in range(n + 1):
        p = a + (b - a) * k / n
        for i in range(4):
            rod(p + c[i], p + c[(i + 1) % 4], r * 0.7, material, n=6)
            if k < n:
                e = a + (b - a) * (k + 1) / n
                rod(p + c[i], e + c[(i + (1 if k % 2 else 3)) % 4], r * 0.6, material, n=6)


# ---------- the picture ----------
def studio(sun=(48, 0, -58), key=3.3, fill=0.5, rim=1.2):
    """Hard light from the sun, a soft bright side, a bluish glow from below like the Earth's."""
    s = bpy.context.scene
    w = bpy.data.worlds.new('w')
    s.world = w
    w.use_nodes = True
    t = w.node_tree
    bg = t.nodes['Background']
    bg.inputs['Strength'].default_value = fill
    g = t.nodes.new('ShaderNodeTexCoord')
    x = t.nodes.new('ShaderNodeSeparateXYZ')
    r = t.nodes.new('ShaderNodeValToRGB')
    k = t.nodes.new('ShaderNodeMapRange')
    k.inputs['From Min'].default_value, k.inputs['From Max'].default_value = -1, 1
    e = r.color_ramp.elements
    e[0].position, e[0].color = 0.0, (0.20, 0.30, 0.46, 1)
    e[1].position, e[1].color = 1.0, (1.0, 1.0, 1.0, 1)
    for p, c in ((0.42, (0.10, 0.12, 0.16, 1)), (0.52, (0.42, 0.45, 0.50, 1)), (0.7, (0.75, 0.78, 0.82, 1))):
        q = e.new(p)
        q.color = c
    t.links.new(g.outputs['Generated'], x.inputs[0])
    t.links.new(x.outputs[2], k.inputs['Value'])
    t.links.new(k.outputs['Result'], r.inputs['Fac'])
    t.links.new(r.outputs['Color'], bg.inputs['Color'])

    def lamp(kind, name, energy, m, **o):
        l = bpy.data.lights.new(name, kind)
        l.energy = energy
        for a, b in o.items():
            setattr(l, a, b)
        ob = bpy.data.objects.new(name, l)
        ob.matrix_world = m
        s.collection.objects.link(ob)
        return ob
    lamp('SUN', 'sun', key, rot('Z', sun[2]) @ rot('X', sun[0]), angle=math.radians(1.6), color=(1.0, 0.97, 0.92))
    lamp('SUN', 'rim', rim, rot('Z', sun[2] + 165) @ rot('X', 68), angle=math.radians(12), color=(0.82, 0.90, 1.0))


def settings(path, samples):
    s = bpy.context.scene
    r = s.render
    r.engine = 'CYCLES'
    r.film_transparent = True
    r.image_settings.file_format = 'PNG'
    r.image_settings.color_mode = 'RGBA'
    r.filepath = path
    y = s.cycles
    y.samples, y.use_adaptive_sampling, y.adaptive_threshold = samples, True, 0.02
    y.use_denoising = True
    y.max_bounces, y.diffuse_bounces, y.glossy_bounces, y.transparent_max_bounces = 6, 3, 4, 4
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    s.view_settings.exposure = 0.25


def shoot(path, azimuth, elevation, size=900, lens=85, samples=64, objects=None, ortho=False, roll=0, margin=1.03):
    """Looks from a direction (azimuth 0 = from -y, turning to +x) at everything and fills the picture with it."""
    s = bpy.context.scene
    c = bpy.data.cameras.new('c')
    c.lens = lens
    c.clip_end = 1e5
    if ortho:
        c.type = 'ORTHO'
    o = bpy.data.objects.new('c', c)
    s.collection.objects.link(o)
    a, e = math.radians(azimuth), math.radians(elevation)
    d = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
    q = (-d).to_track_quat('-Z', 'Y').to_matrix().to_4x4() if abs(elevation) < 89.9 else Matrix.Rotation(a, 4, 'Z')
    o.matrix_world = q @ rot('Z', roll)
    dg = bpy.context.evaluated_depsgraph_get()
    pts = []
    for b in objects or [x for x in s.objects if x.type == 'MESH']:
        ev = b.evaluated_get(dg)
        me = ev.to_mesh()
        m = b.matrix_world
        pts += [m @ v.co for v in me.vertices]
        ev.to_mesh_clear()
    # width and height of everything as the camera sees it decide the shape of the picture
    i = o.matrix_world.inverted()
    p = [i @ v for v in pts]
    w, h = max(v.x for v in p) - min(v.x for v in p), max(v.y for v in p) - min(v.y for v in p)
    k = size / max(w, h)
    s.render.resolution_x, s.render.resolution_y = max(8, round(w * k * margin)), max(8, round(h * k * margin))
    s.render.resolution_percentage = 100
    s.camera = o
    if ortho:
        c.ortho_scale = max(w, h) * margin
        o.matrix_world = o.matrix_world @ Matrix.Translation(((max(v.x for v in p) + min(v.x for v in p)) / 2, (max(v.y for v in p) + min(v.y for v in p)) / 2, max(v.z for v in p) + max(w, h)))
    else:
        mid = sum(pts, Vector()) / len(pts)
        o.matrix_world = Matrix.Translation(mid) @ o.matrix_world
        bpy.context.view_layer.update()
        loc, _ = o.camera_fit_coords(dg, [x for v in pts for x in v])
        o.matrix_world.translation = loc + (o.matrix_world.to_3x3() @ Vector((0, 0, 1))) * (loc - mid).length * (margin - 1)
    settings(path, samples)
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(o)
    return path
