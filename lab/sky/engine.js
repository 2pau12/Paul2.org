// The maths of the sky: where everything stands for one exact spot and one exact moment.
// No page code in here, so the same file runs in the browser and in the tests.
import * as A from './vendor/astronomy.js';
import * as S from './vendor/satellite.js';
import { RAD, DEG, clamp, norm360, dirOf, apart, lookAt, makeSpot as spotOf } from './ground.js';
export * from './ground.js';

export const AU_KM = 149597870.7;
// a spot for everything here: ground.js knows where it is, the library for Sun and Moon wants it its own way
export const makeSpot = (lat, lon, height = 0) => ({ ...spotOf(lat, lon, height), obs: new A.Observer(lat, lon, height) });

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
export function passes(rec, spot, from, hours, minAlt = 10, sees = null, high = minAlt) { // sees: is it bright enough at this point? high: only passes where one sees it at least this high. They still begin at minAlt, as on the card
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
    if (max.alt < high) continue;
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
      if (best.alt >= high) o.seen = { start: lit[0], end: lit[lit.length - 1], top: best };
    }
    res.push(o);
  }
  return res;
}
