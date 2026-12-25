"""Letters, signs and pictures, and the layer that lies over the Earth."""
import json, math, os, re, unicodedata, numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont
HERE = os.path.dirname(os.path.abspath(__file__)); T = json.load(open(HERE + '/tables.json'))
YELLOW, WHITE, DIM, BLACK = (41, 198, 255), (255, 255, 255), (214, 208, 202), (14, 12, 11)  # blue, green, red
class Ink:
    def __init__(s, S, art): s.S, s.art, s.fonts, s.words, s.pics = S, art, {}, {}, {}
    def font(s, size, w, wd, ext):
        k = size, w, wd, ext
        if k not in s.fonts: f = ImageFont.truetype(f"{HERE}/archivo{'-ext' if ext else ''}.ttf", size); f.set_variation_by_axes([w, wd]); s.fonts[k] = f
        return s.fonts[k]
    def text(s, x, size, w=500, wd=100):  # -> how much ink there is at each point; its base line; how wide it is
        size = max(8, round(size * s.S)); k = x, size, w, wd
        if k in s.words: return s.words[k]
        if not hasattr(s, 'has'):
            from fontTools.ttLib import TTFont; s.has = set(TTFont(HERE + '/archivo.ttf').getBestCmap()); s.also = set(TTFont(HERE + '/archivo-ext.ttf').getBestCmap())
        x = ''.join(c if ord(c) in s.has or ord(c) in s.also else ''.join(q for q in unicodedata.normalize('NFKD', c) if ord(q) in s.has and not unicodedata.combining(q)) for c in x)  # a letter that the font lacks loses its dot, no empty box
        runs = []
        for c in x:
            e = ord(c) not in s.has
            if runs and runs[-1][0] == e: runs[-1][1] += c
            else: runs.append([e, c])
        wide = sum(s.font(size, w, wd, e).getlength(r) for e, r in runs); im = Image.new('L', (math.ceil(wide) + 8, round(size * 1.35) + 4), 0); d = ImageDraw.Draw(im); at = 4
        for e, r in runs: f = s.font(size, w, wd, e); d.text((at, size + 2), r, 255, f, anchor='ls'); at += f.getlength(r)
        if len(s.words) > 900: s.words.clear()
        s.words[k] = np.asarray(im).copy(), size + 2, wide; return s.words[k]
    def pic(s, name, w=None, h=None):  # one of the site's pictures, as (colour times ink, ink)
        k = name, w, h
        if k in s.pics: return s.pics[k]
        im = cv2.imread(f'{s.art}/things/{name}.webp', cv2.IMREAD_UNCHANGED); f = min((w or 1e9) / im.shape[1], (h or 1e9) / im.shape[0]); f = f if f < 1e5 else 1
        im = im.astype(np.float32); im[..., :3] *= im[..., 3:] / 255; im = cv2.resize(im, None, fx=f, fy=f, interpolation=cv2.INTER_AREA if f < 1 else cv2.INTER_CUBIC).clip(0, 255).astype(np.uint8); s.pics[k] = im; return im
    def icon(s, name):  # from above, nose up
        k = 'icon', name
        if k in s.pics: return s.pics[k]
        if 'icons' not in s.pics: s.pics['icons'] = s.pic('icons')
        all_ = T['sats'] + T['planes']; i = all_.index(name); im = s.pics['icons']; c = im.shape[1] // 8; s.pics[k] = im[i // 8 * c:(i // 8 + 1) * c, i % 8 * c:(i % 8 + 1) * c].copy(); return s.pics[k]
def put(f, p, x, y, a=1.):  # a picture (colour times ink, ink) with its corner at x, y, whole points
    x, y = round(x), round(y); h, w = p.shape[:2]; x0, y0, x1, y1 = max(0, x), max(0, y), min(f.shape[1], x + w), min(f.shape[0], y + h)
    if x0 >= x1 or y0 >= y1 or a <= .002: return
    q = p[y0 - y:y1 - y, x0 - x:x1 - x]
    if a < .998: q = cv2.convertScaleAbs(q, alpha=a)
    r = f[y0:y1, x0:x1]; k = cv2.bitwise_not(cv2.cvtColor(cv2.extractChannel(q, 3), cv2.COLOR_GRAY2BGR)); r[:] = cv2.add(cv2.multiply(r, k, scale=1 / 255), cv2.cvtColor(q, cv2.COLOR_BGRA2BGR))
def turned(p, x, y, w, deg):  # a picture w points wide around x, y (not rounded), turned to the right -> picture, corner
    n = math.ceil(w * 1.45) + 4; x0, y0 = math.floor(x - n / 2), math.floor(y - n / 2); k = w / p.shape[1]; a = math.radians(deg); c, si = math.cos(a) / k, math.sin(a) / k; cx, cy = x - x0, y - y0; px, py = p.shape[1] / 2, p.shape[0] / 2
    src, half = p, 0
    while k < .5 and min(src.shape[:2]) > 8:
        half += 1; q = SMALL.get((id(p), half))
        if q is None or q[0] is not p:  # kept: the same few pictures are wanted all the time
            if len(SMALL) > 120: SMALL.clear()
            q = SMALL[id(p), half] = p, cv2.resize(src, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA)
        src = q[1]; k *= 2; c, si, px, py = c / 2, si / 2, px / 2, py / 2
    return cv2.warpAffine(src, np.float32([[c, si, px - c * cx - si * cy], [-si, c, py + si * cx - c * cy]]), (n, n), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP), x0, y0
KEPT = {}; SMALL = {}
def spun(name, p, x, y, w, deg):  # the same, kept for the next time: a quarter of a point and three degrees are fine enough
    fx, fy = round((x % 1) * 4) / 4, round((y % 1) * 4) / 4; d = round(deg / 3) * 3 if w < 90 else round(deg * 2) / 2; W = round(w) if w < 90 else round(w * 2) / 2; k = name, W, d, fx, fy
    if k not in KEPT:
        if len(KEPT) > 2500: KEPT.clear()
        KEPT[k] = turned(p, 500 + fx, 500 + fy, W, d)
    q, a, b = KEPT[k]; return q, a - 500 + math.floor(x), b - 500 + math.floor(y)
def ink(mask, col):  # letters in a colour as a picture
    m = mask.astype(np.uint16)[..., None]; return np.concatenate([(m * np.array(col, np.uint16) // 255).astype(np.uint8), mask[..., None]], -1)
def shifted(p, fx, fy): return cv2.warpAffine(cv2.copyMakeBorder(p, 1, 1, 1, 1, cv2.BORDER_CONSTANT), np.float32([[1, 0, fx], [0, 1, fy]]), (p.shape[1] + 2, p.shape[0] + 2))
def logo(size, look=(0, -1), tail=True, ink_=None):  # the word with its two eyes, size: height of the o in points
    k = size / 562; w = round(4230 * k) + 4; h = round(760 * k) + 4; q = 4; m = np.zeros((h * q, w * q), np.uint8); at = lambda x, y: ((x + 4) * k * q, (y + 735) * k * q); polys = []
    for sub in T['logo'].replace('Z', '|').split('|'):
        pts = []; nums = [(c, [float(n) for n in re.findall(r'-?\d+\.?\d*', a)]) for c, a in re.findall(r'([MLC])([^MLC]*)', sub)]
        for c, n in nums:
            if c != 'C': pts += [(n[i], n[i + 1]) for i in range(0, len(n), 2)]
            else:
                for i in range(0, len(n), 6):
                    p0 = pts[-1]; a, b, d = n[i:i + 2], n[i + 2:i + 4], n[i + 4:i + 6]
                    for j in range(1, 13): u = j / 12; v = 1 - u; pts.append(tuple(v**3 * p0[z] + 3 * v * v * u * a[z] + 3 * v * u * u * b[z] + u**3 * d[z] for z in (0, 1)))
        if pts: polys.append(np.round([at(*p) for p in pts]).astype(np.int32))
    cv2.fillPoly(m, polys, 255); R = 281; P = R * .46; far = R - P - R * .19; l = math.hypot(*look) or 1
    for x, y in ((281, -263), (3924, -263)): cv2.circle(m, tuple(round(v) for v in at(x, y)), round(R * k * q), 255, -1); cv2.circle(m, tuple(round(v) for v in at(x + look[0] / l * far, y + look[1] / l * far)), round(P * k * q), 0, -1)
    return cv2.resize(m, (w, h), interpolation=cv2.INTER_AREA)
class Layer:
    """What stands still over the picture: how much of the picture is left at each point, and what is added."""
    def __init__(s, W, H, S):
        s.W, s.H, s.S = W, H, S; y, x = np.mgrid[0:H, 0:W].astype(np.float32); x /= S; y /= S; a = np.clip(1 - x / 1000, 0, 1) ** 1.3 * .80; b = np.clip((y - 640) / 440, 0, 1) ** 1.5 * .62; c = np.clip(1 - y / 190, 0, 1) ** 1.4 * .55; keep = (1 - a) * (1 - b) * (1 - c)
        s.shade = cv2.cvtColor((keep * 255).astype(np.uint8), cv2.COLOR_GRAY2BGR); s.key = None
    def set(s, items, key):  # items: (picture, x, y, how strong)
        if key is not None and key == s.key: return
        s.key = key; s.keep = s.shade.copy(); s.add = np.zeros_like(s.keep)
        for p, x, y, a in items:
            if a <= 0: continue
            put(s.add, p, x, y, a); q = p.copy(); q[..., :3] = 0; put(s.keep, q, x, y, a)
    def over(s, f): return cv2.add(cv2.multiply(f, s.keep, scale=1 / 255), s.add)
def plate(S, w, h, col, r=6):  # a sign with round corners
    q = 4; W, H = round(w * S), round(h * S); m = np.zeros((H * q, W * q), np.uint8); r = round(r * S * q); cv2.rectangle(m, (r, 0), (W * q - r - 1, H * q), 255, -1); cv2.rectangle(m, (0, r), (W * q, H * q - r - 1), 255, -1)
    for x in (r, W * q - r - 1):
        for y in (r, H * q - r - 1): cv2.circle(m, (x, y), r, 255, -1)
    return ink(cv2.resize(m, (W, H), interpolation=cv2.INTER_AREA), col)
