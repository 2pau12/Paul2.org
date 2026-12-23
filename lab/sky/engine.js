// The maths of the sky: where everything stands for one exact spot and one exact moment.
// No page code in here, so the same file runs in the browser and in the tests.
import * as A from './vendor/astronomy.js';
import * as S from './vendor/satellite.js';

export const RAD = Math.PI / 180, DEG = 180 / Math.PI;
export const AU_KM = 149597870.7;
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
    obs: new A.Observer(lat, lon, height),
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

/* ---------- stars ---------- */
// A 3x3 matrix that turns catalogue directions (year 2000) into directions at this spot, now.
export function starMatrix(date, spot) {
  const r = A.Rotation_EQJ_HOR(date, spot.obs).rot; // column vectors; y points west in this library
  return [
    [r[0][0], r[1][0], r[2][0]],
    [-r[0][1], -r[1][1], -r[2][1]],
    [r[0][2], r[1][2], r[2][2]],
  ];
}
export const mul = (m, v) => [
  m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
  m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
  m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
];
export const mulT = (m, v) => [
  m[0][0] * v[0] + m[1][0] * v[1] + m[2][0] * v[2],
  m[0][1] * v[0] + m[1][1] * v[1] + m[2][1] * v[2],
  m[0][2] * v[0] + m[1][2] * v[1] + m[2][2] * v[2],
];
export function radecDir(raDeg, decDeg) {
  const c = Math.cos(decDeg * RAD);
  return [c * Math.cos(raDeg * RAD), c * Math.sin(raDeg * RAD), Math.sin(decDeg * RAD)];
}
// Which constellation is a direction in?
export function constellationAt(date, spot, az, alt) {
  const v = mulT(starMatrix(date, spot), dirOf(az, alt));
  let ra = Math.atan2(v[1], v[0]) * DEG / 15; if (ra < 0) ra += 24;
  return A.Constellation(ra, Math.asin(clamp(v[2], -1, 1)) * DEG).symbol;
}

/* ---------- Sun, Moon, planets ---------- */
export const PLANETS = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];
export function body(name, date, spot) {
  const e = A.Equator(name, date, spot.obs, true, true);
  const h = A.Horizon(date, spot.obs, e.ra, e.dec, 'normal');
  return { name, az: h.azimuth, alt: h.altitude, ra: e.ra, dec: e.dec, km: e.dist * AU_KM };
}
export function sunAlt(date, spot) { return body('Sun', date, spot).alt; }
export function brightness(name, date) { return A.Illumination(name, date); }
export function moonLook(date, spot) {
  const m = body('Moon', date, spot), s = body('Sun', date, spot);
  const phase = A.MoonPhase(date), lit = A.Illumination('Moon', date).phase_fraction;
  // direction of the bright side as seen in the sky: angle from "up" (towards the point overhead), clockwise
  const da = (s.az - m.az) * RAD;
  const y = Math.sin(da) * Math.cos(s.alt * RAD);
  const x = Math.sin(s.alt * RAD) * Math.cos(m.alt * RAD) - Math.cos(s.alt * RAD) * Math.sin(m.alt * RAD) * Math.cos(da);
  return Object.assign(m, { phase, lit, tilt: norm360(Math.atan2(y, x) * DEG) });
}
// Where the Moon's own north pole points (year 2000 directions), to turn its face the right way.
export function moonPole(date) { const n = A.RotationAxis('Moon', date).north; return [n.x, n.y, n.z]; }

/* ---------- can you really see it? ---------- */
// The faintest star the eye can make out: the lower the Sun and the darker the place, the more there are.
// place: 'city', 'town' or 'dark'. moon: { alt, lit }.
export const PLACES = { city: 3.3, town: 4.7, dark: 6.1 };
export function faintest(sun, place = 'town', moon = null) {
  const best = PLACES[place] || PLACES.town;
  const T = [[0, -4.6], [-2, -3.6], [-4, -1.6], [-6, 0.2], [-8, 1.8], [-10, 3], [-12, 4.1], [-15, 5.3], [-18, 6.3]];
  let m = 6.3;
  if (sun >= 0) m = -4.6; else if (sun > -18) { let i = 0; while (sun < T[i + 1][0]) i++; const f = (sun - T[i][0]) / (T[i + 1][0] - T[i][0]); m = T[i][1] + f * (T[i + 1][1] - T[i][1]); }
  if (moon && moon.alt > 0) m = Math.min(m, 6.2 - 1.9 * Math.pow(moon.lit, 2) * Math.min(1, Math.sin(moon.alt * RAD) * 2 + .25));
  return Math.min(m, best);
}
// The air near the horizon swallows light.
export const dimmed = (alt) => (alt > 40 ? 0 : 0.22 * (1 / Math.max(.05, Math.sin((Math.max(alt, .5) + 2) * RAD)) - 1.5));

export function moonWord(phase) {
  if (phase < 8 || phase > 352) return 'New Moon';
  if (phase < 82) return 'Waxing crescent';
  if (phase <= 98) return 'First quarter';
  if (phase < 172) return 'Waxing, almost full';
  if (phase <= 188) return 'Full Moon';
  if (phase < 262) return 'Waning, still bright';
  if (phase <= 278) return 'Last quarter';
  return 'Waning crescent';
}
// Next time a body rises (+1) or sets (-1); null when it doesn't within the days given.
export function riseSet(name, date, spot, dir, days = 1.2) {
  const t = A.SearchRiseSet(name, spot.obs, dir, date, days);
  return t ? t.date : null;
}
export function sunReaches(date, spot, dir, altitude, days = 1.2) {
  const t = A.SearchAltitude('Sun', spot.obs, dir, date, days, altitude);
  return t ? t.date : null;
}

/* ---------- satellites ---------- */
export function satOf(o) { return o.TLE1 ? S.twoline2satrec(o.TLE1, o.TLE2) : S.json2satrec(o); }
const jd = (date) => date.getTime() / 86400000 + 2440587.5;
export function satLook(rec, date, spot) {
  const pv = S.propagate(rec, date);
  if (!pv || !pv.position || !Number.isFinite(pv.position.x)) return null;
  const e = S.eciToEcf(pv.position, S.gstime(date));
  const r = lookAt(spot, [e.x, e.y, e.z]);
  r.eci = pv.position;
  r.height = Math.hypot(e.x, e.y, e.z) - 6371;
  return r;
}
let sunCache = { t: 0, v: null };
export function satLit(eci, date) {
  if (!sunCache.v || Math.abs(date - sunCache.t) > 60000) sunCache = { t: +date, v: S.sunPos(jd(date)).rsun };
  return S.shadowFraction(sunCache.v, eci) < 0.5;
}
// How bright: smaller is brighter. std is the brightness at 1000 km with half of it lit.
export function satMag(std, r, date, spot, s = body('Sun', date, spot)) {
  const a = Math.PI - apart(s, r) * RAD; // angle Sun - satellite - you, the Sun is far away
  const f = Math.sin(a) + (Math.PI - a) * Math.cos(a);
  return std - 15 + 5 * Math.log10(r.km) - 2.5 * Math.log10(Math.max(f, 1e-4));
}
// All passes of a satellite over the spot that you can really see: it is in sunlight while you stand in the dark.
export function passes(rec, spot, from, hours, minAlt = 10, sees = null) { // sees: is it bright enough at this point?
  const out = [], step = 20000, end = +from + hours * 3600000;
  let cur = null;
  for (let t = Math.floor(+from / step) * step; t <= end; t += step) { // on the same steps whenever it is asked, so that a list and a card never differ by a minute
    const d = new Date(t), r = satLook(rec, d, spot);
    if (!r) return out;
    if (r.alt < 0) { if (cur) { out.push(cur); cur = null; } if (r.alt < -20) t += step * 4; continue; }
    if (!cur) cur = { pts: [] };
    cur.pts.push({ t, az: r.az, alt: r.alt, km: r.km, eci: r.eci });
  }
  if (cur) out.push(cur);
  const res = [];
  for (const p of out) {
    const max = p.pts.reduce((a, b) => (b.alt > a.alt ? b : a));
    if (max.alt < minAlt) continue;
    // go over the pass second by second, so start and end are exact
    const fine = [];
    for (let t = p.pts[0].t - 20000; t <= p.pts[p.pts.length - 1].t + 20000; t += 2000) {
      const d = new Date(t), r = satLook(rec, d, spot);
      if (r && r.alt >= minAlt) fine.push({ t, az: r.az, alt: r.alt, km: r.km, lit: satLit(r.eci, d) });
    }
    if (!fine.length) continue;
    const top = fine.reduce((a, b) => (b.alt > a.alt ? b : a));
    const dark = sunAlt(new Date(top.t), spot) < -5;
    const lit = dark ? fine.filter((x) => x.lit && (!sees || sees(x))) : [];
    const o = { start: fine[0], end: fine[fine.length - 1], top, dark, seen: null, path: fine };
    if (dark && lit.length > 5) {
      const best = lit.reduce((a, b) => (b.alt > a.alt ? b : a));
      if (best.alt >= minAlt) o.seen = { start: lit[0], end: lit[lit.length - 1], top: best };
    }
    res.push(o);
  }
  return res;
}

/* ---------- planes ---------- */
// p: lat, lon, ft (height), kt (speed over the ground), track (degrees), turn (degrees a second, to the right), fpm (climb), at (ms, when that was true), mine (somebody follows it: it is asked about every few minutes and carried on longer)
// A plane that leans over goes on in its curve, which soon gets wider. Measured with real planes: 20 seconds after their last signal that halves the error, from 326 to 168 metres.
const BEND = 20, course = (p, s) => (p.track || 0) + (p.turn && s > 0 ? p.turn * BEND * (1 - Math.exp(-s / BEND)) : 0);
export function planeNow(p, date) {
  const dt = clamp((+date - p.at) / 1000, -120, p.mine ? 300 : 120), v = (p.kt || 0) * 1.852 / 3600; let d = v * dt / 6371, b = (p.track || 0) * RAD;
  if (p.turn && dt > 0) { let x = 0, y = 0; const n = Math.ceil(dt / 2), h = dt / n; for (let i = 0; i < n; i++) { const a = course(p, (i + .5) * h) * RAD; x += Math.sin(a); y += Math.cos(a); } d = Math.hypot(x, y) * v * h / 6371; b = Math.atan2(x, y); }
  const la = p.lat * RAD, la2 = Math.asin(Math.sin(la) * Math.cos(d) + Math.cos(la) * Math.sin(d) * Math.cos(b));
  const lo2 = p.lon * RAD + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(la), Math.cos(d) - Math.sin(la) * Math.sin(la2));
  return { lat: la2 * DEG, lon: lo2 * DEG, m: Math.max(0, (p.ft + (p.fpm || 0) * Math.min(dt, 60) / 60) * 0.3048), track: norm360(course(p, dt)) };
}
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

/* ---------- words ---------- */
const WIND = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
export const wind = (az) => WIND[Math.round(norm360(az) / 45) % 8];
// A fist held out at arm's length covers about 10 degrees of sky.
export function howHigh(alt) {
  if (alt >= 80) return 'straight up';
  if (alt >= 65) return 'almost straight up';
  const f = Math.max(1, Math.round(alt / 10));
  return f === 1 ? 'one fist above the horizon' : ['', '', 'two', 'three', 'four', 'five', 'six', 'seven'][f] + ' fists above the horizon';
}
export function whereWords(r) {
  if (r.alt >= 80) return 'Look straight up';
  return `Face ${wind(r.az)}, look ${howHigh(r.alt)}`;
}
