// Moves every satellite, away from the page so that nothing stutters.
import * as S from './vendor/satellite.js';
import { makeSpot, satLook, satLit, passes, sunAlt } from './engine.js';
import { unzip, readPack, recOf, epochOf } from './pack.js';

let P = null, recs = null, spot = null;
const jdOf = (ms) => ms / 86400000 + 2440587.5;

self.onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.do === 'load') {
      P = readPack(await unzip(m.data));
      recs = new Array(P.n);
      for (let i = 0; i < P.n; i++) recs[i] = recOf(P, i);
      self.postMessage({ is: 'loaded', n: P.n, made: P.made });
    } else if (m.do === 'move') {
      self.postMessage(move(m), m.keep ? [] : undefined);
    } else if (m.do === 'kinds') {
      self.postMessage({ is: 'kinds', v: P.flag.slice(), names: P.name, cospar: P.cospar, ids: P.id.slice() });
    } else if (m.do === 'all') {
      const r = all(m); self.postMessage(r, [r.v.buffer, r.e.buffer]);
    } else if (m.do === 'track') {
      self.postMessage(track(m));
    } else if (m.do === 'about') {
      self.postMessage({ is: 'about', key: m.key, list: m.ids.map(about) });
    } else if (m.do === 'passes') {
      spot = makeSpot(m.lat, m.lon, m.h);
      const list = [];
      for (const i of pick(m)) {
        const ps = passes(recs[i], spot, new Date(m.from), m.hours, m.minAlt || 12);
        for (const p of ps) if (p.seen) list.push({ i, name: P.name[i], id: P.id[i], start: p.seen.start, end: p.seen.end, top: p.seen.top, rise: p.start.t, path: m.path ? p.path.filter((x, k) => k % 5 === 0) : null });
      }
      self.postMessage({ is: 'passes', key: m.key, list });
    }
  } catch (err) { self.postMessage({ is: 'error', of: m.do, key: m.key, text: String(err && err.message || err) }); }
};

function pick(m) {
  if (m.ids) return m.ids.map((id) => P.id.indexOf(id)).filter((i) => i >= 0);
  if (m.launch) { const out = []; for (let i = 0; i < P.n; i++) if (P.cospar[i].startsWith(m.launch) && !/ R\/B|DEB/.test(P.name[i])) out.push(i); return out.slice(0, m.max || 1); }
  const out = []; for (let i = 0; i < P.n; i++) if (P.flag[i] & 128) out.push(i); return out;
}

// Where is each one now, and where will it be a few seconds later? The page draws the movement in between.
function move(m) {
  spot = makeSpot(m.lat, m.lon, m.h);
  const t0 = new Date(m.t), t1 = new Date(m.t + m.step), g0 = S.gstime(t0), g1 = S.gstime(t1);
  const E = spot.ecef, { s, c, sl, cl } = spot;
  const enu = (p, g) => {
    const cg = Math.cos(g), sg = Math.sin(g), X = p.x * cg + p.y * sg - E[0], Y = -p.x * sg + p.y * cg - E[1], Z = p.z - E[2];
    return [-s * cl * X - s * sl * Y + c * Z, -sl * X + cl * Y, c * cl * X + c * sl * Y + s * Z];
  };
  const idx = [], a = [], lit = [];
  let old = 0;
  for (let i = 0; i < P.n; i++) {
    if (Math.abs(m.t - epochOf(P, i)) > 14 * 864e5) { old++; continue; } // too far from its last measurement: not shown
    const r = recs[i], pv = S.propagate(r, t0);
    if (!pv || !pv.position || !(pv.position.x === pv.position.x)) continue;
    const v0 = enu(pv.position, g0), d0 = Math.hypot(v0[0], v0[1], v0[2]);
    if (v0[2] / d0 < -0.05) continue;
    const pw = S.propagate(r, t1);
    if (!pw || !pw.position) continue;
    const v1 = enu(pw.position, g1);
    if (v0[2] < 0 && v1[2] < 0) continue;
    idx.push(i); a.push(v0[0], v0[1], v0[2], v1[0], v1[1], v1[2]);
    lit.push(satLit(pv.position, t0) ? 1 : 0);
  }
  return { is: 'moved', key: m.key, t: m.t, step: m.step, idx: Uint32Array.from(idx), v: Float32Array.from(a), lit: Uint8Array.from(lit), old, flag: Uint8Array.from(idx, (i) => P.flag[i]) };
}

// Every satellite on the turning Earth's own axes.
// e: exact position in km (for "where do I look?"). v: the same place on the globe we draw: direction of the spot below it, times 1 + height / Earth's radius.
function all(m) {
  const v = new Float32Array(P.n * 3), e = new Float32Array(P.n * 3), date = new Date(m.t), g = S.gstime(date);
  let shown = 0;
  for (let i = 0; i < P.n; i++) {
    if (Math.abs(m.t - epochOf(P, i)) > 14 * 864e5) continue; // too far from its last measurement: not shown
    const pv = S.propagate(recs[i], date), p = pv && pv.position;
    if (!p || !(p.x === p.x)) continue;
    put(fixed(p, g), v, e, i * 3); shown++;
  }
  return { is: 'all', key: m.key, t: m.t, v, e, shown };
}
const fixed = (p, g) => { const c = Math.cos(g), s = Math.sin(g); return [p.x * c + p.y * s, -p.x * s + p.y * c, p.z]; };
function put([x, y, z], v, e, k) {
  const q = Math.hypot(x, y), r = Math.hypot(q, z), f = Math.atan2(z, q); // the Earth is a little flat: from its centre's view to real latitude and height
  const lat = f + 0.0033528 * Math.sin(2 * f) * 6378.137 / r, km = r - 6378.137 * (1 - 0.0033528 * Math.sin(f) ** 2), h = 1 + km / 6371.0088, c = Math.cos(lat) * h;
  v[k] = y / q * c; v[k + 1] = Math.sin(lat) * h; v[k + 2] = x / q * c; if (e) { e[k] = x; e[k + 1] = y; e[k + 2] = z; }
}
// The way one satellite takes over the ground, from some minutes ago to some minutes ahead.
function track(m) {
  const n = m.n || 180, v = new Float32Array((n + 1) * 3);
  for (let j = 0; j <= n; j++) {
    const date = new Date(m.t + (m.from + (m.to - m.from) * j / n) * 60000), pv = S.propagate(recs[m.i], date);
    if (pv && pv.position) put(fixed(pv.position, S.gstime(date)), v, null, j * 3);
  }
  return { is: 'track', key: m.key, i: m.i, t: m.t, from: m.from, to: m.to, v };
}

function about(i) {
  const r = recs[i], now = new Date(), pv = S.propagate(r, now), v = pv && pv.velocity;
  return {
    i, id: P.id[i], name: P.name[i], cospar: P.cospar[i], flag: P.flag[i], epoch: epochOf(P, i),
    kms: v ? Math.hypot(v.x, v.y, v.z) : null, height: pv && pv.position ? Math.hypot(pv.position.x, pv.position.y, pv.position.z) - 6371 : null,
    minutes: 1440 / (P.mm[i] / 1e8), tilt: P.inc[i] / 1e4,
  };
}
