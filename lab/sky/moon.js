// When does a satellite fly exactly in front of the Moon, and from where does one see it?
// The Moon is so far away that this works like a shadow: if the Moon were a lamp, the satellite's shadow would race over the ground at several kilometres a second. Whoever stands in it
// sees the satellite cross the Moon. So the line from the Moon through the satellite is made longer down to the ground, second by second, and where it comes close to the visitor is a strip.
// No page code in here, so the same file runs in the browser and in the tests.
import * as A from './lib/astronomy.js';
import * as S from './lib/satellite.js';
import { RAD, DEG, lookAt } from './ground.js';
import { makeSpot, moonLook, moonPole, mul, starMatrix } from './engine.js';

const AU = 149597870.7, MOON = 1737.4, ZERO = new A.Observer(0, 0, 0), WA = 6378.137, WB = 6356.7523142, MIN = 60000;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(a[0], a[1], a[2]), mix = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f);

// The middle of the Moon and of the Sun on the turning Earth's own axes, in km
export function fixed(name, date) {
  const v = A.RotateVector(A.Rotation_EQJ_HOR(date, ZERO), A.GeoVector(name, date, true)); // seen from latitude 0, longitude 0: x points north, y west, z up
  return [v.z * AU, -v.y * AU, v.x * AU];
}
export function satFixed(rec, t) {
  const d = new Date(t), pv = S.propagate(rec, d), p = pv && pv.position; if (!p || !(p.x === p.x)) return null;
  const f = (t - d) / 1000, v = pv.velocity, g = S.gstime(d) + f * 7.292115e-5, c = Math.cos(g), s = Math.sin(g), x = p.x + v.x * f, y = p.y + v.y * f; // a Date only knows whole milliseconds, and in one of them it flies 8 metres
  return [x * c + y * s, -x * s + y * c, p.z + v.z * f];
}
// Where does the line from the Moon (m) through the satellite (p) meet the ground? km: how high the land is there
export function shadow(m, p, km = 0) {
  const d = sub(p, m), l = len(d), u = d.map((v) => v / l), a = WA + km, b = WB + km, q = [1 / a, 1 / a, 1 / b], x = p.map((v, i) => v * q[i]), y = u.map((v, i) => v * q[i]);
  const aa = dot(y, y), bb = dot(x, y), cc = dot(x, x) - 1, w = bb * bb - aa * cc; if (w <= 0 || bb >= 0) return null; // it goes past the Earth
  const h = (-bb - Math.sqrt(w)) / aa; return { e: p.map((v, i) => v + u[i] * h), km: h };
}
// Latitude and longitude of a point near the ground
export function placeOf(e) {
  const r = Math.hypot(e[0], e[1]), E2 = 0.00669437999014; let f = Math.atan2(e[2], r * (1 - E2)); for (let i = 0; i < 3; i++) { const s = Math.sin(f), n = WA / Math.sqrt(1 - E2 * s * s); f = Math.atan2(e[2] + E2 * n * s, r); }
  return { lat: f * DEG, lon: Math.atan2(e[1], e[0]) * DEG };
}

// How it looks from one place at one moment: how far beside the middle of the Moon it is (in radii of the Moon: under 1 it is in front of it), and on which side
export function seen(rec, m, spot, t) {
  const p = satFixed(rec, t); if (!p) return null; const s = lookAt(spot, p), o = lookAt(spot, m), r = Math.asin(MOON / o.km) * DEG;
  const x = (((s.az - o.az + 540) % 360) - 180) * Math.cos(o.alt * RAD) / r, a = s.alt * RAD, b = o.alt * RAD, da = (s.az - o.az) * RAD;
  const y = (Math.sin(a) * Math.cos(b) - Math.cos(a) * Math.sin(b) * Math.cos(da)) / Math.sin(r * RAD); // flat, as on a photo: right and up from the middle of the Moon
  return { x: Math.cos(a) * Math.sin(da) / Math.sin(r * RAD), y, off: Math.hypot(x, y), km: s.km, moon: o, r };
}

const km2 = (a, b) => len(sub(a, b));
// All crossings within `far` km of the spot, the nearest point of each strip first worked out roughly (every 20 seconds, then every second), then to a fiftieth of a second.
// o: { hours, far, high (how high the Moon stands at least), dark (how low the Sun), lit (how much of the Moon shines at least) }
export function crossings(rec, spot, from, o = {}) {
  const { hours = 72, far = 100, high = 12, dark = -4, lit = .3 } = o, land = (spot.height || 0) / 1000, out = [], end = +from + hours * 36e5, Z = spot.ecef; let cur = null;
  const at = new Map(), minute = (n) => { let v = at.get(n); if (!v) { if (at.size > 30) at.clear(); at.set(n, v = fixed('Moon', new Date(n * MIN))); } return v; }, moon = (t) => { const n = Math.floor(t / MIN); return mix(minute(n), minute(n + 1), t / MIN - n); }; // in a minute it only turns by a quarter of a degree
  const point = (t) => { const p = satFixed(rec, t), m = moon(t), g = p && shadow(m, p, land); return g && { t, ...g, p, m, d: km2(g.e, Z) }; };
  const done = () => { if (cur && cur.d < far + 12) { const c = fine(cur); if (c) out.push(c); } cur = null; };
  for (let t = Math.ceil(+from / 20000) * 20000; t <= end; t += 20000) {
    const p = satFixed(rec, t); if (!p) break; const r = lookAt(spot, p); if (r.alt < 4) { done(); if (r.alt < -25) t += 60000; continue; }
    if (lookAt(spot, moon(t)).alt < high - 2) continue;
    for (let k = 0; k < 20; k++) { const q = point(t + k * 1000); if (q && (!cur || q.d < cur.d)) cur = q; }
  }
  done(); return out;

  function fine(c) {
    let a = c.t - 1500, b = c.t + 1500; const f = (t) => { const q = point(t); return q ? q.d : 1e9; };
    while (b - a > .5) { const u = a + (b - a) / 3, v = b - (b - a) / 3; if (f(u) < f(v)) b = v; else a = u; }
    const q = point((a + b) / 2), place = q && placeOf(q.e); if (!q || q.d > far) return null;
    const here = makeSpot(place.lat, place.lon, spot.height || 0), look = lookAt(here, q.m), sun = lookAt(here, fixed('Sun', new Date(q.t))), date = new Date(q.t);
    if (look.alt < high || sun.alt > dark) return null; const face = moonLook(date, here); if (face.lit < lit) return null;
    // how fast the shadow runs over the ground, and how wide it is across its way: it is round, and longer the lower the Moon stands
    const n = point(q.t + 500), l = point(q.t - 500); if (!n || !l) return null; const w = sub(n.e, l.e), v = len(w), to = lookAt(here, n.e), way = to.az;
    const r = Math.asin(MOON / look.km), side = Math.sin((look.az - way) * RAD), half = q.km * r * Math.sqrt(side * side / Math.sin(look.alt * RAD) ** 2 + 1 - side * side);
    const e1 = seen(rec, l.m, here, l.t), e2 = seen(rec, n.m, here, n.t), secs = e1 && e2 ? 2 / Math.hypot(e2.x - e1.x, e2.y - e1.y) : 0; // through the middle of the Moon, from edge to edge
    const own = lookAt(spot, q.e), line = []; for (let k = -40; k <= 40; k += 2) { const g = point(q.t + k * 1000); if (g) { const z = placeOf(g.e); line.push([z.lat, z.lon]); } }
    return { t: q.t, lat: place.lat, lon: place.lon, km: own.ground, az: own.az, way, half, secs, moon: { az: look.az, alt: look.alt, lit: face.lit, tilt: face.tilt, north: north(date, here, look), r: r * DEG }, sun: sun.alt, sat: q.km, speed: v, inside: own.ground < half, shine: S.shadowFraction(S.sunPos(q.t / 864e5 + 2440587.5).rsun, S.propagate(rec, date).position) < .5, line, path: [e1.x, e1.y, e2.x, e2.y] };
  }
}
// Which way the Moon's own north points in the sky, from straight up, clockwise: that is how its face is turned
export function north(date, spot, m) {
  const n = mul(starMatrix(date, spot), moonPole(date)), a = m.az * RAD, b = m.alt * RAD;
  return Math.atan2(n[1] * Math.cos(a) - n[0] * Math.sin(a), n[2] * Math.cos(b) - (n[0] * Math.cos(a) + n[1] * Math.sin(a)) * Math.sin(b)) * DEG;
}

// Over which of these towns does the strip run next? list: [[name, lat, lon], ...]. o: { hours, close: how near its middle has to come, in km }
export function towns(rec, list, from, o = {}) {
  const { hours = 72, close = 6, dark = -4 } = o, end = +from + hours * 36e5, out = [], done = new Map(), cells = new Map(), cell = (lat, lon) => Math.floor(lat) * 1000 + Math.floor(lon);
  for (const q of list) { const k = cell(q[1], q[2]); if (cells.has(k)) cells.get(k).push(q); else cells.set(k, [q]); }
  let at = 0, m0, m1, sun; for (let t = +from; t <= end; t += 5000) { // in five seconds the shadow runs less than 50 km
    const n = Math.floor(t / MIN) * MIN; if (n !== at) { m0 = at === n - MIN ? m1 : fixed('Moon', new Date(n)); m1 = fixed('Moon', new Date(n + MIN)); sun = fixed('Sun', new Date(n)); at = n; }
    const p = satFixed(rec, t), m = p && mix(m0, m1, (t - n) / MIN), g = p && shadow(m, p); if (!g) continue; const e = g.e, r = len(e), z = placeOf(e);
    if (dot(e, sub(m, e)) / r / len(m) < .3 || dot(e, sun) / r / len(sun) > Math.sin(dark * RAD)) continue; // the Moon at least 17 degrees up, in a dark sky
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const q of cells.get(cell(z.lat + i, z.lon + j)) || []) {
      const dy = (q[1] - z.lat) * 111, dx = (q[2] - z.lon) * 111 * Math.cos(z.lat * RAD); if (Math.hypot(dx, dy) > 60 || t - done.get(q) < 6e5) continue; done.set(q, t);
      for (const c of crossings(rec, makeSpot(q[1], q[2], q[3] || 0), t - 40000, { hours: 1 / 45, far: close })) out.push({ ...c, town: q[0] });
    }
  }
  return out;
}
