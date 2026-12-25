// The solar eclipse of August 2, 2027 as one sees it from any place: how much of the Sun the Moon covers, and when.
// The path of the shadow comes from Fred Espenak (Eclipse Predictions by Fred Espenak, www.EclipseWise.com, solar/SEprime/2001-2100/SE2027Aug02Tprime.html).
// The numbers say where the axis of the shadow runs past the Earth, hour by hour from 10:00 (Jean Meeus, "Elements of Solar Eclipses", explains how to use them).
// Checked against the published times of 23 cities, to the second in the band of the total eclipse.
const RAD = Math.PI / 180, HOUR = 36e5, MIN = 6e4;
const T0 = Date.UTC(2027, 7, 2, 10) - 69184; // the time they are made for runs 69.184 seconds ahead of our clocks
const LAG = 69.1 * .00417807; // the Earth turns a little slower than that time: so many degrees by 2027
const X = [-.01977, .54471, -.00004, -.00001], Y = [.16007, -.21116, -.00012], D = [17.7625, -.0102], M = [328.4225, 15.0021], HALF = [.53062, .00001, -.00001], FULL = [-.01546, .00001, -.00001]; // the axis, its direction, and how wide the half shadow and the full shadow are
const at = (c, t) => c.reduceRight((s, a) => s * t + a, 0), clamp = (v) => Math.max(-1, Math.min(1, v));

// What one sees at a moment. covered: 0 to 1. x and y: where the middle of the Moon is, seen from the middle of the Sun, in radii of the Sun, with straight up at the top. moon: how large it is, compared with the Sun
export function sunAt(lat, lon, ms) {
  const t = (ms - T0) / HOUR, d = at(D, t) * RAD, h = (at(M, t) + lon - LAG) * RAD, f = lat * RAD, u = Math.atan(.99664719 * Math.tan(f)), s = .99664719 * Math.sin(u), c = Math.cos(u); // the Earth is a little flat
  const east = c * Math.sin(h), north = s * Math.cos(d) - c * Math.cos(h) * Math.sin(d), near = s * Math.sin(d) + c * Math.cos(h) * Math.cos(d), half = at(HALF, t) - near * .0046064, full = at(FULL, t) - near * .0045834;
  const dx = at(X, t) - east, dy = at(Y, t) - north, off = Math.hypot(dx, dy), sun = (half + full) / 2, moon = (half - full) / 2 / sun, q = off / sun, turn = Math.atan2(dx, dy) - Math.atan2(east, north);
  let covered = 0; if (q <= moon - 1) covered = 1; else if (q <= 1 - moon) covered = moon * moon; else if (q < 1 + moon) { const a = Math.acos(clamp((q * q + 1 - moon * moon) / (2 * q))), b = Math.acos(clamp((q * q + moon * moon - 1) / (2 * q * moon))); covered = (a - Math.sin(a) * Math.cos(a) + moon * moon * (b - Math.sin(b) * Math.cos(b))) / Math.PI; }
  const alt = Math.asin(clamp(Math.sin(d) * Math.sin(f) + Math.cos(d) * Math.cos(f) * Math.cos(h))) / RAD, az = (Math.atan2(-Math.cos(d) * Math.sin(h), Math.sin(d) * Math.cos(f) - Math.cos(d) * Math.sin(f) * Math.cos(h)) / RAD + 360) % 360;
  return { covered, moon, x: -Math.sin(turn) * q, y: -Math.cos(turn) * q, alt, az, half: off - half, full: off - Math.abs(full) }; // half and full: below zero inside of that shadow
}
// The moment between a and b at which f changes its sign
function cross(f, a, b) { const up = f(b) > 0; for (let i = 0; i < 40; i++) { const c = (a + b) / 2; if (f(c) > 0 === up) b = c; else a = c; } return (a + b) / 2; }
const UP = -.833; // the edge of the Sun stands on the horizon

// The whole eclipse for one place, or null where nothing is to be seen. from, till: how long one sees it. rises, sets: the Sun comes up or goes down in the middle of it. top: the moment with the most. full: when it's completely covered
export function course(lat, lon) {
  const see = (ms) => sunAt(lat, lon, ms), half = (ms) => see(ms).half; let mid = 0, least = Infinity; for (let t = T0 - 4 * HOUR; t <= T0 + 4 * HOUR; t += MIN) { const g = half(t); if (g < least) { least = g; mid = t; } }
  let a = mid - MIN, b = mid + MIN; for (let i = 0; i < 40; i++) { const c = a + (b - a) / 3, d = b - (b - a) / 3; if (half(c) < half(d)) b = d; else a = c; } mid = (a + b) / 2; if (half(mid) >= 0) return null;
  let from = cross(half, mid - 2.4 * HOUR, mid), till = cross(half, mid, mid + 2.4 * HOUR); const up = (ms) => see(ms).alt - UP, day = []; for (let t = from; t <= till; t += MIN) if (up(t) > 0) day.push(t); if (!day.length) return null;
  const rises = day[0] > from, sets = day[day.length - 1] < till - MIN; if (rises) from = cross(up, day[0] - MIN, day[0]); if (sets) till = cross(up, day[day.length - 1], day[day.length - 1] + MIN);
  const top = Math.max(from, Math.min(till, mid)), full = see(top).full < 0 ? [cross((ms) => see(ms).full, mid - .1 * HOUR, mid), cross((ms) => see(ms).full, mid, mid + .1 * HOUR)] : null; return { from, till, rises, sets, top, full, covered: see(top).covered };
}
