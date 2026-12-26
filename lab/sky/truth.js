// Can you really see it? Every claim the page makes about what is visible comes from here.
import * as S from './lib/satellite.js';
import { body, faintest, dimmed, satMag, sunAlt, moonLook, clamp, RAD, DEG, norm360 } from './engine.js';
import { satStd, howBright } from './words.js';
import { tr } from './tongue.js';

/* ---------- the light at your spot ---------- */
export function light(date, spot, place) {
  const sun = body('Sun', date, spot), moon = moonLook(date, spot);
  return { sun, moon, limit: faintest(sun.alt, place, moon) };
}
/* ---------- clouds: hourly forecast [time, percent, fog percent, percent of thin high cloud] ---------- */
export function cloudAt(list, t) {
  if (!list || !list.length || t < list[0][0] - 54e5 || t > list[list.length - 1][0] + 36e5) return null;
  let b = list[0]; for (const q of list) if (Math.abs(q[0] - t) < Math.abs(b[0] - t)) b = q;
  return { c: b[1], fog: b[2] >= 70, thin: b[1] >= 60 && b[3] >= b[1] - 5 };
}
// '' = open sky or nothing known, 'some' = gaps, 'clouds' or 'fog' = closed
export const veil = (c) => (!c ? '' : c.fog ? 'fog' : c.c >= 88 ? 'clouds' : c.c >= 55 ? 'some' : '');
export const cloudWords = (c) => (!c ? '' : c.fog ? tr('Fog expected') : c.c < 25 ? tr('Clear sky expected') : c.c < 60 ? tr('Some clouds expected') : c.c < 88 ? tr('Mostly cloudy') : tr('Cloudy, so probably hidden'));

/* ---------- sunlight on a satellite, on the turning Earth's axes ---------- */
export function sunFixed(date) { // where the Sun is, in the form the shadow formula wants
  const jd = date.getTime() / 864e5 + 2440587.5, s = S.sunPos(jd).rsun, g = S.gstime(date), c = Math.cos(g), n = Math.sin(g), x = Array.isArray(s) ? s : [s.x, s.y, s.z];
  const v = [x[0] * c + x[1] * n, -x[0] * n + x[1] * c, x[2]];
  return Array.isArray(s) ? v : { x: v[0], y: v[1], z: v[2] };
}
export const lit = (sun, p) => S.shadowFraction(sun, { x: p[0], y: p[1], z: p[2] }) < 0.5;

/* ---------- the answers: { yes, why } ---------- */
const NO = (why) => ({ yes: false, why }), YES = (why) => ({ yes: true, why });
const gap = (v) => (v === 'some' ? tr(', when a gap in the clouds opens') : '');
const shut = { fog: tr('Fog is in the way'), clouds: tr('Clouds are in the way') };
// o: { name, alt, km, lit, bright (one of the bright ones) }   L: light()   v: veil()
export function seeSat(o, L, v, date, spot) {
  if (o.alt < 0) return NO(tr('Below your horizon'));
  if (!o.lit) return NO(tr("Dark: it's in the Earth's shadow"));
  if (L.sun.alt > -4) return NO(tr('The sky is too bright to see it'));
  if (!o.bright) return NO(o.km > 9000 ? tr('Too far away to see') : tr('Too small to see with your eyes'));
  const mag = satMag(satStd(o.name), o, date, spot, L.sun);
  if (mag + dimmed(o.alt) > L.limit + .15) return NO(o.alt < 9 ? tr('Too low to see') : tr('Too faint from here'));
  if (v === 'fog' || v === 'clouds') return Object.assign(NO(shut[v]), { mag });
  const how = howBright(mag) + gap(v); return Object.assign(YES(tr('Look now: {0}', how)), { mag, how });
}
// o: { alt, km, m (height) }   many: the same said about several of them
export function seePlane(o, L, v) {
  const night = L.sun.alt < -5;
  if (o.km >= (night ? 70 : 45)) return NO(tr('Too far away to see')); // whatever the weather is like
  if (o.alt < 0) return NO(tr('Below your horizon'));
  if (v === 'fog') return NO(shut.fog);
  if (v === 'clouds' && o.m > 2500) return o.km < 16 ? { ...NO(tr('Above the clouds, so you can only hear it')), many: tr('Above the clouds, so you can only hear them') } : NO(tr('Behind the clouds'));
  if (o.alt < 3) return NO(tr('Too low, behind houses and trees'));
  return { ...YES((night ? tr('Look for blinking lights') : tr('You can see it now')) + gap(v)), many: (night ? tr('Look for blinking lights') : tr('You can see them now')) + gap(v) };
}
/* ---------- rockets: could you see it climb from here? ---------- */
export function seeRocket(km, az, t, spot) {
  if (km > 1300) return NO(tr('Too far away to see from here'));
  const night = sunAlt(new Date(t), spot) < -4;
  if (km > 350 && !night) return NO(tr('Too far to see by day'));
  return YES(km > 500 ? tr('You may see it climb, low in the sky, 2 to 4 minutes after it lifts off') : tr('You may see it climb, low in the sky, half a minute after it lifts off'));
}
export function toPlace(spot, lat, lon) { // distance over the ground and direction
  const d = (lon - spot.lon) * RAD, y = Math.sin(d) * Math.cos(lat * RAD), x = spot.c * Math.sin(lat * RAD) - spot.s * Math.cos(lat * RAD) * Math.cos(d);
  const g = Math.acos(clamp(spot.s * Math.sin(lat * RAD) + spot.c * Math.cos(lat * RAD) * Math.cos(d), -1, 1)) * 6371;
  return { km: g, az: norm360(Math.atan2(y, x) * DEG) };
}
