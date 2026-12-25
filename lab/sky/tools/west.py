# data/west.json for beluga.html: outlines of the countries of western Europe out of Natural Earth 1:50m (public domain), from the npm package world-atlas
import json, math, sys
src, dst = sys.argv[1:3]; j = json.load(open(src)); (sx, sy), (tx, ty) = j['transform']['scale'], j['transform']['translate']
arcs = []
for a in j['arcs']:
    x = y = 0; o = []
    for dx, dy in a: x += dx; y += dy; o.append((x*sx+tx, y*sy+ty))
    arcs.append(o)
def ring(r):
    o = []
    for i in r:
        a = arcs[i] if i >= 0 else arcs[~i][::-1]; o += a if not o else a[1:]
    return o
BOX = (-26., 32., 34., 62.5)
def cut(p):
    for ax, lim, keep in ((0, BOX[0], 1), (1, BOX[1], 1), (0, BOX[2], -1), (1, BOX[3], -1)):
        o = []
        for a, b in zip(p, p[1:] + p[:1]):
            ia, ib = (a[ax]-lim)*keep >= 0, (b[ax]-lim)*keep >= 0
            if ia: o.append(a)
            if ia != ib: t = (lim-a[ax])/(b[ax]-a[ax]); o.append((a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t))
        p = o
        if not p: return p
    return p
def dp(p, tol):
    keep = {0, len(p)-1}; todo = [(0, len(p)-1)]; k = .68
    while todo:
        a, b = todo.pop(); (x0, y0), (x1, y1) = p[a], p[b]; dx, dy = (x1-x0)*k, y1-y0; n = dx*dx+dy*dy; far = at = 0
        for i in range(a+1, b):
            px, py = (p[i][0]-x0)*k, p[i][1]-y0; f = max(0, min(1, (px*dx+py*dy)/n)) if n else 0; d = math.hypot(px-f*dx, py-f*dy)
            if d > far: far, at = d, i
        if far > tol: keep.add(at); todo += [(a, at), (at, b)]
    return [p[i] for i in sorted(keep)]
out = []; names = []
for g in j['objects']['countries']['geometries']:
    if not g.get('arcs'): continue
    for poly in (g['arcs'] if g['type'] == 'MultiPolygon' else [g['arcs']]):
        for r in poly[:1]:
            p = cut(ring(r)[:-1])
            if len(p) < 3: continue
            area = abs(sum(a[0]*b[1]-b[0]*a[1] for a, b in zip(p, p[1:]+p[:1])))/2
            if area < .012: continue
            m = max(range(len(p)), key=lambda i: math.hypot(p[i][0]-p[0][0], p[i][1]-p[0][1])); q = dp(p[:m+1], .022)[:-1] + dp(p[m:]+p[:1], .022)[:-1]
            i = [(round(x*100), round(y*100)) for x, y in q]; i = [a for a, b in zip(i, i[1:]+i[:1]) if a != b]
            if len(i) > 2: out.append([i[0][0], i[0][1]] + [v for a, b in zip(i, i[1:]) for v in (b[0]-a[0], b[1]-a[1])]); names.append(g['properties']['name'])
json.dump({"about": "Outlines of the countries of western Europe in hundredths of a degree: longitude and latitude of the first point, then the steps to the next ones. Natural Earth 1:50m, public domain. Made by tools/west.py", "rings": out}, open(dst, 'w'), separators=(',', ':'))
print(len(out), 'rings', sum(len(r)//2 for r in out), 'points', len(json.dumps(out, separators=(',', ':'))), sorted(set(names))[:80])
