// What is over your head, seen from the side: one strip for each height, with the real things moving through it.
// In a strip the middle is straight up, left is west, right is east; its ends are halfway down to the horizon.
import { SHAPES } from './shapes.js';
import * as E from './engine.js';
import * as W from './words.js';

const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const set = (e, x) => { if (e.textContent !== x) e.textContent = x; };
const PATH = {}, path = (k) => (PATH[k] ||= new Path2D(SHAPES[k]));
// Somebody who looks up, one hand over the eyes.
const PERSON = 'M9.700 3.100C9.500 1.300 10.900 -.1 12.700 -.1C14.500 -.1 15.800 1.300 15.700 3.100C15.600 4.900 14.200 6.200 12.500 6.100C10.900 6.000 9.900 4.800 9.700 3.100ZM8.900 7.300C10.200 6.700 12.200 6.900 13.300 7.600L17.700 5.700L16.200 2.700L17.500 2.000L19.700 6.300L14.300 9.900L14.000 16.500L15.300 26.600L12.900 27.000L10.900 18.300L8.200 27.000L5.900 26.500L7.500 16.500L7.400 11.200L5.600 13.300L6.100 17.300L4.500 17.500L3.500 12.600Z';
const HIGH = [
  { id: 'far', lo: 30000, hi: 1e9, b: '36,000 km', t: 'TV and weather' },
  { id: 'nav', lo: 10000, hi: 30000, b: '20,000 km', t: 'GPS and others' },
  { id: 'mid', lo: 700, hi: 10000, b: 'Over 700 km', t: 'OneWeb, weather' },
  { id: 'low', lo: 100, hi: 700, b: 'Under 700 km', t: 'Starlink, cameras' },
  { id: 'air', lo: 0, hi: 100, b: 'Up to 13 km', t: 'Planes' },
];
export const HEAD = 45; // degrees: higher than halfway up, that is over your head

export function makeLayers({ box, S, satHere, select }) {
  const rows = HIGH.map((l) => {
    const r = el('div', 'lay ' + l.id), x = el('span'), c = el('canvas'), n = el('i'); x.append(el('b', '', l.b), el('span', '', l.t)); r.append(x, c, n); box.append(r);
    const o = { ...l, r, c, n, x: c.getContext('2d'), list: [], at: [] };
    c.onclick = (e) => { const q = c.getBoundingClientRect(), px = e.clientX - q.left, py = e.clientY - q.top; let b = null; for (const [a, d, k] of o.at) { const m = Math.hypot(a - px, d - py); if (m < 24 && (!b || m < b.m)) b = { m, k }; } if (b) select(b.k, true); };
    return o;
  });
  const you = el('div', 'lay you'), yx = el('span'), yc = el('canvas'); yx.append(el('b', '', 'You')); you.append(yx, yc, el('i')); box.append(you); const yk = yc.getContext('2d');
  let ink = '#fff', faint = '#888', sun = '#ffc629', dark = true, shown = 0;
  const colours = () => { const c = getComputedStyle(document.documentElement); ink = c.getPropertyValue('--ink').trim(); faint = c.getPropertyValue('--faint').trim(); sun = c.getPropertyValue('--sun').trim(); dark = document.documentElement.dataset.theme !== 'light'; };
  const fit = (c, x) => { const d = Math.min(3, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); } x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, h); return [w, h]; };
  const spot = (r, w, h) => { const k = Math.tan((90 - r.alt) * E.RAD), a = r.az * E.RAD; return [w / 2 + Math.sin(a) * k * (w / 2 - 7), h / 2 - Math.cos(a) * k * (h / 2 - 6)]; };
  const middle = (x, w, h) => { x.beginPath(); x.setLineDash([2, 3]); x.moveTo(w / 2, 0); x.lineTo(w / 2, h); x.lineWidth = 1; x.strokeStyle = faint; x.stroke(); x.setLineDash([]); };

  return {
    // sats: [{ i, high, yes, st }], planes: [{ hex, r, p, yes }] : everything over your head
    set(sats, planes) {
      for (const o of rows) { o.list = o.id === 'air' ? planes : sats.filter((q) => q.high >= o.lo && q.high < o.hi); set(o.n, o.id === 'air' && S.planes.state !== 'live' ? '' : W.nf(o.list.length)); o.r.classList.toggle('none', !o.list.length); }
      shown = 0;
    },
    tick(t, ts) {
      if (ts - shown < 90 || !box.offsetParent) return; shown = ts; colours();
      for (const o of rows) {
        const x = o.x, [w, h] = fit(o.c, x); if (!w) continue; middle(x, w, h); o.at = [];
        for (const q of o.list) {
          if (o.id === 'air') {
            const p = E.planeLook(q.p, new Date(t), S.spot), n = E.planeLook(q.p, new Date(t + 4000), S.spot), a = spot(p, w, h), b = spot(n, w, h); o.at.push([a[0], a[1], { kind: 'plane', hex: q.p.hex }]);
            x.save(); x.translate(a[0], a[1]); x.rotate(Math.atan2(b[0] - a[0], a[1] - b[1])); x.scale(24, 24); x.fillStyle = ink; x.fill(path(W.planeShape(q.p))); x.restore(); continue;
          }
          const r = satHere(q.i, t), was = satHere(q.i, t - 9000); if (!r) continue; const a = spot(r, w, h), b = was && spot(was, w, h); o.at.push([a[0], a[1], { kind: 'sat', i: q.i }]);
          if (b) { x.beginPath(); x.moveTo(b[0], b[1]); x.lineTo(a[0], a[1]); x.lineWidth = 1.3; x.lineCap = 'round'; x.globalAlpha = .4; x.strokeStyle = ink; x.stroke(); x.globalAlpha = 1; }
          if (q.st) { x.save(); x.translate(a[0], a[1]); x.scale(30, 30); x.fillStyle = q.yes && dark ? sun : ink; x.fill(path(q.st)); x.restore(); continue; }
          x.beginPath(); x.arc(a[0], a[1], q.yes ? 3.6 : 2.3, 0, 7); x.fillStyle = q.yes ? sun : ink; x.fill(); if (q.yes) { x.lineWidth = 1.2; x.strokeStyle = ink; x.stroke(); }
        }
      }
      const [w, h] = fit(yc, yk); yk.save(); yk.translate(w / 2 - 12.700, h - 32); yk.scale(1.06, 1.06); yk.fillStyle = ink; yk.fill(PERSON_P); yk.restore(); yk.font = '560 12.5px Archivo, sans-serif'; yk.fillStyle = faint; yk.textBaseline = 'middle'; yk.textAlign = 'left'; yk.fillText('West', 0, h / 2); yk.textAlign = 'right'; yk.fillText('East', w, h / 2);
    },
  };
}
const PERSON_P = new Path2D(PERSON);
