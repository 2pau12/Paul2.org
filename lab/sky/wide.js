// The planes of the whole visible map, not only those around you. The Earth is divided into fixed cells. The page names the cells it shows, never the exact spot, and our server sends what flies there.
// From so far away a plane doesn't have to be looked up every few seconds: it is moved on along its course until the next answer. Some minutes without a signal and it is gone.
import { RAD, clamp, planeNow } from './engine.js';
import { onGlobe } from './earth.js';
import { apart, read } from './flight.js';

const ROWS = 28, WIDEST = 6.2, MOST = 80, NEAR = 440; // the first two as in our server (columns in p2sky.py). NEAR: km around the middle of an area whose planes the page has anyway
export const columns = (i) => Math.max(1, Math.ceil(360 * Math.cos(Math.min(Math.abs(i * 180 / ROWS - 90), Math.abs((i + 1) * 180 / ROWS - 90)) * RAD) / WIDEST));
export const cellOf = (lat, lon) => { const i = clamp(Math.floor((lat + 90) * ROWS / 180), 0, ROWS - 1), n = columns(i); return i + '.' + Math.floor((((lon + 180) % 360 + 360) % 360) / 360 * n) % n; };
const rank = (hex) => Math.imul(parseInt(hex.replace('~', ''), 16) || 1, 2654435761) >>> 0; // the same for a plane at every time: when not all have room, always the same ones stay

export function makeWide(h) { // h: { S, earth, free, now, live, shown, wanted, thing: (p) => [number of its picture, size], picked: () => hex, changed, broken: it doesn't work now, missing: (percent of the planes on the screen that are still on their way, null: just asked for) }
  const got = new Map(); let timer = 0, busy = null, again = false, list = [], off = 0; // busy: the question that is on its way
  const self = { all: new Map(), cut: 2 ** 32, rank, ask, draw, crowd, get off() { return Date.now() < off; } };
  const areas = () => (h.S.planes.areas || []).filter((a) => Date.now() - a.t < 60000), inside = (lat, lon) => areas().some((a) => apart(a.lat, a.lon, lat, lon) < NEAR);
  const on = () => h.wanted() && h.shown() > 0 && h.earth().map.getZoom() < 7.6;
  // The cells on the screen, the middle first. Places that lie in an area whose planes are here anyway don't count.
  function cells() {
    const e = h.earth(), f = h.free(), x0 = f.side, x1 = innerWidth, y0 = f.top, y1 = innerHeight - f.low, mx = (x0 + x1) / 2, my = (y0 + y1) / 2, nx = Math.max(6, Math.round((x1 - x0) / 60)), ny = Math.max(6, Math.round((y1 - y0) / 60)), out = new Map();
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) {
      const x = x0 + 3 + (x1 - x0 - 6) * i / nx, y = y0 + 3 + (y1 - y0 - 6) * j / ny, g = e.ground({ x, y }); if (!g || inside(g.lat, g.lon)) continue;
      const k = cellOf(g.lat, g.lon), d = Math.hypot(x - mx, y - my); if (!(out.get(k) <= d)) out.set(k, d);
    }
    return [...out].sort((a, b) => a[1] - b[1]).slice(0, MOST).map((q) => q[0]);
  }
  // While the map is being moved ("look") our server only sends what it has anyway. Where it comes to rest the other planes are asked for too: a place somebody only passes isn't worth one of our few questions.
  const RESTS = 700; let looked = 0, view = '', seen = '', stirred = 0, resting = 0;
  const rest = () => { const left = stirred + RESTS - performance.now(); resting = left > 0 ? setTimeout(rest, left + 5) : 0; if (!resting && on() && cells().some((k) => !got.has(k))) ask(); };
  async function ask() {
    clearTimeout(timer); const look = performance.now() - stirred < RESTS; if (busy && (look || !busy.look)) { again = true; return; } if (busy) { busy.abort(); busy = null; } /* it came to rest: the answer to the last look isn't waited for */ if (!on()) { timer = setTimeout(ask, 2000); if (list.length && !h.shown()) draw(); return; }
    const want = cells(); let wait = 6000; if (!want.length) { h.missing(0); timer = setTimeout(ask, wait); return; } const was = self.off, me = busy = new AbortController(); me.look = look; again = false; if (want.filter((k) => !got.has(k)).length > want.length * .2) h.missing(null);
    try {
      const r = await fetch(`/now/wide?c=${want.map((k) => `${k}.${got.has(k) ? got.get(k).v : 0}`).join(',')}${look ? '&look=1' : ''}`, { signal: me.signal }); if (!r.ok) throw new Error(String(r.status)); const j = await r.json(), lag = Date.now() - j.now + h.S.skew; if (busy !== me) return; // times count from this device's clock
      for (const [a, b, v, c] of j.cells) got.set(`${a}.${b}`, { v, t: Date.now(), src: c.src, list: read(c, c.planes, lag) }); wait = look ? 6000 : clamp(j.wait, 100, 60000); off = j.ok ? 0 : Date.now() + 9e4; if (j.cells.length) gather(); h.missing(j.ok && on() ? j.miss : 0);
    } catch { if (busy !== me) return; wait = 15000; off = Date.now() + 2e4; h.missing(0); }
    busy = null; timer = setTimeout(ask, again ? 50 : wait); if (self.off && !was) h.broken();
  }
  // The map was moved or zoomed: there may be cells nobody has asked for yet. This is done right after a picture was drawn, because what lies under the screen is read from the last picture.
  function moved() {
    const t = performance.now(), m = h.earth().map, c = m.getCenter(), v = [m.getZoom().toFixed(2), c.lat.toFixed(1), c.lng.toFixed(1)].join(); if (v !== view) { view = v; stirred = t; resting ||= setTimeout(rest, RESTS); }
    if (t - looked < 300) return; looked = t; const k = v + Math.round(h.free().low / 40); if (k === seen) return; seen = k; if (cells().some((k) => !got.has(k))) ask();
  }
  function gather() {
    const all = self.all = new Map(), t = Date.now(); for (const [k, c] of got) if (t - c.t > 66e4) got.delete(k); else for (const p of c.list) { const o = all.get(p.hex); if (!o || o.at < p.at) { p.wide = true; all.set(p.hex, p); } }
    draw(); h.changed();
  }
  // How long a plane is flown on without a new signal: ten minutes high up on its way, much shorter when it is about to land.
  const life = (p) => (p.fpm < -200 ? clamp((p.ft - 1000) / -p.fpm * 6e4, 7e4, 3e5) : p.ft > 24000 && p.fpm < 500 ? 6e5 : p.ft < 1e4 && p.fpm < 300 ? 15e4 : 3e5);
  // Too long without a signal. Or it is missing in an area that was just looked up, although it should be there: then it has landed.
  self.gone = (p) => { const t = h.now(); if (t - p.at > life(p)) return true; const q = planeNow(p, new Date(t)); return inside(q.lat, q.lon); };
  // Those the page doesn't have more exactly.
  function draw() {
    const e = h.earth(); if (!e || e.none) return; const t = h.now(), pick = h.picked(), have = new Set(h.S.planes.list.map((p) => p.hex)); list = [];
    if (h.live() && h.shown() > 0 && h.S.planes.state !== 'off') for (const p of self.all.values()) {
      if (have.has(p.hex) || p.hex === pick || self.gone(p)) continue; const [shape, size] = h.thing(p), end = p.at + life(p);
      list.push({ id: p.hex, rank: rank(p.hex), shape, size, at: (t) => { const a = planeNow(p, new Date(t)), b = planeNow(p, new Date(t + 8000)); return [onGlobe(a.lat, a.lon), onGlobe(b.lat, b.lon), clamp((end - t) / 2e4, 0, 1)]; } });
    }
    list.sort((a, b) => a.rank - b.rank); e.setFleet(list); crowd(true);
  }
  // Many planes on the screen: each a little smaller, and when even that isn't enough only every second or third one.
  let counted = 0, goal = 1;
  function crowd(fresh) {
    const e = h.earth(), t = performance.now(); if (!e || e.none || !e.m) return; e.fleetFade = h.shown(); if (!on()) h.missing(0); else if (!fresh) moved();
    if (fresh || t - counted > 300) {
      counted = t; const f = h.free(), at = h.now(), x0 = f.side, y1 = innerHeight - f.low, here = (v) => { const p = v && e.at(v); return p && !p.hidden && p.x > x0 && p.x < innerWidth && p.y > f.top && p.y < y1; }; let n = 0, m = 0;
      if (!e.fleetD || fresh) e.fly(at); for (let i = 0; i < list.length; i++) if (here(e.inFleet(i, at))) n++; for (const q of e.ships) if (!q.sat && here(q.at(at).a)) m++;
      const room = Math.max(1, (innerWidth - x0) * (y1 - f.top)), all = n + m, fit = room / 400, part = Math.min(1, fit / Math.max(1, all)); e.fleetShow = Math.ceil(list.length * part); self.cut = part * 2 ** 32;
      goal = clamp(.56 * Math.sqrt(room / Math.max(1, Math.min(all, fit))) / clamp(15 + e.map.getZoom() * 3, 14, 42), .2, 1);
    }
    e.crowd = Math.abs(goal - e.crowd) < .01 ? goal : e.crowd + (goal - e.crowd) * .2;
  }
  self.under = (pt, reach) => { // the plane under a finger or the mouse
    const e = h.earth(), t = h.now(); let b = null; if (e && h.shown() > 0) for (let i = 0; i < Math.min(list.length, e.fleetShow); i++) { const v = e.inFleet(i, t), p = v && e.at(v); if (!p || p.hidden) continue; const d = Math.hypot(p.x - pt.x, p.y - pt.y); if (d < reach && (!b || d < b.d)) b = { d, hex: list[i].id }; } return b;
  };
  self.from = () => new Set([...got.values()].map((c) => c.src).filter(Boolean)); self.count = () => list.length; timer = setTimeout(ask, 1500); return self;
}
