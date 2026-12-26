// The maths of places, directions and planes. It needs nothing else, so the board can use it without loading the map, the stars and the satellites.
export const RAD = Math.PI / 180, DEG = 180 / Math.PI;
const WGS_A = 6378.137, WGS_E2 = 0.00669437999014;

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const norm360 = (d) => ((d % 360) + 360) % 360;
export const diff180 = (a, b) => ((a - b + 540) % 360 + 360) % 360 - 180;

/* ---------- directions ---------- */
// x = north, y = east, z = up
export function dirOf(az, alt) {
  const c = Math.cos(alt * RAD);
  return [c * Math.cos(az * RAD), c * Math.sin(az * RAD), Math.sin(alt * RAD)];
}
export function azAltOf(v) {
  const h = Math.hypot(v[0], v[1]);
  return { az: norm360(Math.atan2(v[1], v[0]) * DEG), alt: Math.atan2(v[2], h) * DEG };
}
export function apart(a, b) {
  const u = dirOf(a.az, a.alt), v = dirOf(b.az, b.alt);
  return Math.acos(clamp(u[0] * v[0] + u[1] * v[1] + u[2] * v[2], -1, 1)) * DEG;
}
// The air bends light: things near the horizon look a little higher than they are.
export function bend(alt) {
  if (alt < -1) return alt;
  return alt + 1.02 / Math.tan((alt + 10.3 / (alt + 5.11)) * RAD) / 60;
}

/* ---------- the spot ---------- */
export function makeSpot(lat, lon, height = 0) {
  const s = Math.sin(lat * RAD), c = Math.cos(lat * RAD), sl = Math.sin(lon * RAD), cl = Math.cos(lon * RAD);
  const h = height / 1000, n = WGS_A / Math.sqrt(1 - WGS_E2 * s * s);
  return {
    lat, lon, height,
    ecef: [(n + h) * c * cl, (n + h) * c * sl, (n * (1 - WGS_E2) + h) * s],
    s, c, sl, cl,
  };
}
export function ecefOf(lat, lon, km) {
  const s = Math.sin(lat * RAD), c = Math.cos(lat * RAD), n = WGS_A / Math.sqrt(1 - WGS_E2 * s * s);
  return [(n + km) * c * Math.cos(lon * RAD), (n + km) * c * Math.sin(lon * RAD), (n * (1 - WGS_E2) + km) * s];
}
// From the spot, towards a point fixed to the turning Earth (km): direction and distance.
export function lookAt(spot, p) {
  const x = p[0] - spot.ecef[0], y = p[1] - spot.ecef[1], z = p[2] - spot.ecef[2];
  const north = -spot.s * spot.cl * x - spot.s * spot.sl * y + spot.c * z;
  const east = -spot.sl * x + spot.cl * y;
  const up = spot.c * spot.cl * x + spot.c * spot.sl * y + spot.s * z;
  const r = azAltOf([north, east, up]);
  r.km = Math.hypot(x, y, z); r.ground = Math.hypot(north, east); r.up = up;
  return r;
}

/* ---------- planes ---------- */
// p: lat, lon, ft (height), kt (speed over the ground), track (degrees), turn (degrees a second, to the right), fpm (climb), at (ms, when that was true), mine (somebody follows it: it is asked about every few minutes and carried on longer),
// wide (seen on the map from afar) and slow (many people look at once, so everybody gets planes that were heard some minutes ago): moved on for as long as the course can be trusted
// A plane that leans over goes on in its curve, which soon gets wider. Measured with real planes: 20 seconds after their last signal that halves the error, from 326 to 168 metres.
const BEND = 20, course = (p, s) => (p.track || 0) + (p.turn && s > 0 ? p.turn * BEND * (1 - Math.exp(-s / BEND)) : 0);
export function planeNow(p, date) {
  const dt = clamp((+date - p.at) / 1000, -120, p.mine ? 300 : p.wide || p.slow ? life(p) / 1000 : 120), v = (p.kt || 0) * 1.852 / 3600; let d = v * dt / 6371, b = (p.track || 0) * RAD;
  if (p.turn && dt > 0) { let x = 0, y = 0; const n = Math.ceil(dt / 2), h = dt / n; for (let i = 0; i < n; i++) { const a = course(p, (i + .5) * h) * RAD; x += Math.sin(a); y += Math.cos(a); } d = Math.hypot(x, y) * v * h / 6371; b = Math.atan2(x, y); }
  const la = p.lat * RAD, la2 = Math.asin(Math.sin(la) * Math.cos(d) + Math.cos(la) * Math.sin(d) * Math.cos(b));
  const lo2 = p.lon * RAD + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(la), Math.cos(d) - Math.sin(la) * Math.sin(la2));
  return { lat: la2 * DEG, lon: lo2 * DEG, m: Math.max(0, (p.ft + (p.fpm || 0) * Math.min(dt, 60) / 60) * 0.3048), track: norm360(course(p, dt)) };
}
// How long a plane is flown on without a new signal: ten minutes high up on its way, much shorter when it is about to land.
export const life = (p) => (p.fpm < -200 ? clamp((p.ft - 1000) / -p.fpm * 6e4, 7e4, 3e5) : p.ft > 24000 && p.fpm < 500 ? 6e5 : p.ft < 1e4 && p.fpm < 300 ? 15e4 : 3e5);
// And one near you: a minute, longer only when many people look at once. Measured with real planes over New York, Los Angeles and Frankfurt that were moved on along their course: high up on the way half of them were less than 300 metres off after
// three minutes, 800 metres after five and 3 km after nine. Those that climb, sink or fly low: 2.5 km after three minutes, 8 km after five. So these are gone after three, and only the others may still be said to be over somebody, for five.
const steady = (p) => p.ft > 24000 && Math.abs(p.fpm) < 500;
export const shown = (p) => (!p.slow ? 6e4 : steady(p) ? 6e5 : Math.min(life(p), 18e4));
export const sure = (p, t) => t - p.at < (steady(p) ? 3e5 : 75e3);
export function planeLook(p, date, spot) {
  const n = planeNow(p, date), r = lookAt(spot, ecefOf(n.lat, n.lon, n.m / 1000));
  r.m = n.m; r.track = n.track;
  return r;
}

// A plane is over your head when it is closer than it is high (45 degrees up), or closer than 3 km when it flies low.
const ground = (p, date, spot) => { const n = planeNow(p, date), c = 111.195; return { x: ((n.lon - spot.lon + 540) % 360 - 180) * c * Math.cos(spot.lat * RAD), y: (n.lat - spot.lat) * c, reach: Math.max(3, n.m / 1000) }; };
export function overhead(p, date, spot) { const g = ground(p, date, spot); return Math.hypot(g.x, g.y) <= g.reach; }
// When does it get there, if it keeps its course? In seconds from now, or null.
export function planeOver(p, date, spot) {
  const { x, y, reach } = ground(p, date, spot), v = (p.kt || 0) * 1.852 / 3600; if (!v) return null;
  const vx = Math.sin(p.track * RAD) * v, vy = Math.cos(p.track * RAD) * v, t = -(x * vx + y * vy) / (v * v), d = Math.hypot(x + vx * t, y + vy * t);
  return d <= reach && t > 0 ? { t: Math.max(0, t - Math.sqrt(reach * reach - d * d) / v), km: d } : null;
}

export const EARTH_KM = 6371.0088;
/* ---------- the globe's own directions ----------
   x = towards 90 degrees east, y = towards the north pole, z = towards 0 north 0 east; length 1 = sea level */
export function onGlobe(lat, lon, km = 0) {
  const c = Math.cos(lat * RAD), r = 1 + km / EARTH_KM;
  return [Math.sin(lon * RAD) * c * r, Math.sin(lat * RAD) * r, Math.cos(lon * RAD) * c * r];
}
export function offGlobe(v) {
  const r = Math.hypot(v[0], v[1], v[2]);
  return { lat: Math.asin(clamp(v[1] / r, -1, 1)) * DEG, lon: Math.atan2(v[0], v[2]) * DEG, km: (r - 1) * EARTH_KM };
}
