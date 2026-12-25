// The sky on the ceiling, for a projector that points up: what flies over this place glides across the picture where it really is, between the real stars.
// The middle is straight up, and one lies below it: with north at the top, east is on the left. Its place, its bar and the planes come from wall.js.
// Old TVs run it too, so this file and all it loads do without the newest words of JavaScript: tools/tv.mjs says where one slipped in.
import { RAD, DEG, clamp, norm360, dirOf, planeLook, overhead } from './ground.js';
import { planeWords } from './words.js';
import { tr } from './tongue.js';
import { planeThing, drawBelow, drawAbove, big } from './things.js';
import { PLANE } from './flight.js';
import { $, set, keep, begin, spot, demo, planes, tried, last, busiest, now, fresh, goes, lineOf, watched } from './wall.js';

const EDGE = 62, LOW = 5, FULL = 9; // degrees: from the point overhead to the nearer edge of the picture; lower than that nothing is drawn; from here on a plane is fully there
const cv = $('#sky'), x = cv.getContext('2d'), font = getComputedStyle(document.body).fontFamily, WHITE = '#f6f7f8', DIM = '#a4a9b1', YELLOW = '#ffc629';
const canvas = (n, m = n) => { const e = document.createElement('canvas'); e.width = n; e.height = m; return e; };

/* ---------- from the sky to the picture ---------- */
// A stereographic picture: the figures of the stars keep their shape, and there is more room at the horizon, where most planes are.
let w = 0, h = 0, d = 1, R = 1, u = 1, mid = [0, 0], goal = [0, 0]; // R: from the middle to the horizon. u: how large everything is, 1 on a full HD picture. mid: where straight up is, on its way to goal
let spin = 0, cs = 1, sn = 0; // how far the picture is turned, clockwise, so that its north lies in the north of the room
const turnTo = (deg) => { spin = norm360(deg); cs = Math.cos(spin * RAD); sn = Math.sin(spin * RAD); };
const place = (n, e, up) => { const f = R / Math.max(1e-9, Math.sqrt(n * n + e * e + up * up) + up), a = -e * f, b = -n * f; return [mid[0] + a * cs - b * sn, mid[1] + a * sn + b * cs]; }; // north, east, up: any length
const at = (az, alt) => place(...dirOf(az, alt)), inside = (p, by) => p[0] > -by && p[1] > -by && p[0] < w + by && p[1] < h + by;
function size() {
  w = innerWidth; h = innerHeight; d = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(4.6e6 / (w * h))); R = Math.min(Math.max(w, h) / 2 * .97, Math.min(w, h) / 2 / Math.tan(EDGE / 2 * RAD)); u = clamp(Math.min(w, h) / 1080, .52, 3);
  cv.width = Math.round(w * d); cv.height = Math.round(h * d); aim(); mid = goal; still = null;
}
function aim() { // the card for somebody new covers a part of it: then straight up moves away from there
  const c = $('#set'), wide = w > h, m = c.hidden ? 0 : wide ? c.offsetWidth : c.offsetHeight; goal = wide ? [w / 2 - m * .32, h / 2] : [w / 2, (h - m * 1.16) / 2];
}

/* ---------- what stands still: stars, their figures, the Milky Way ---------- */
// They only turn with the Earth, a hair's breadth in ten seconds. So they are drawn once on a round sheet of their own, and that is laid under everything else.
let stars = null, still = null, milky = null, haze = null, half = null; // still: { c: the sheet, r: its radius, t: for when }. haze: the same for the Milky Way. half: the one that is being drawn
const colour = (bv) => { const T = [[-.3, 170, 196, 255], [0, 208, 222, 255], [.4, 248, 247, 255], [.8, 255, 236, 208], [1.2, 255, 214, 170], [1.7, 255, 190, 130]]; let i = 0; while (i < T.length - 2 && bv > T[i + 1][0]) i++; const f = clamp((bv - T[i][0]) / (T[i + 1][0] - T[i][0]), 0, 1); return [1, 2, 3].map((j) => Math.round(T[i][j] + (T[i + 1][j] - T[i][j]) * f)).join(); };
const round = (ra, dec) => { const c = Math.cos(dec * RAD); return [c * Math.cos(ra * RAD), c * Math.sin(ra * RAD), Math.sin(dec * RAD)]; };
fetch('data/stars.json').then((r) => r.json()).then((j) => {
  stars = { dots: [], lines: j.lines.map((l) => { const o = []; for (let i = 0; i < l.length; i += 2) o.push(round(l[i] / 100, l[i + 1] / 100)); return o; }) };
  for (let i = 0; i < j.stars.length; i += 4) stars.dots.push({ v: round(j.stars[i] / 100, j.stars[i + 1] / 100), m: j.stars[i + 2] / 100, c: colour(j.stars[i + 3] / 100) }); for (const o of stars.dots) o.f = `rgb(${o.c})`; still = null;
}).catch(() => { /* a sky without stars */ });
const cloud = new Image(); cloud.onload = () => { try { const c = canvas(cloud.naturalWidth, cloud.naturalHeight), g = c.getContext('2d'); g.drawImage(cloud, 0, 0); milky = { w: c.width, h: c.height, d: g.getImageData(0, 0, c.width, c.height).data }; } catch (e) { /* without it */ } }; cloud.src = 'art/milkyway.webp';
const sidereal = (t) => (280.46061837 + 360.98564736629 * (t / 864e5 - 10957.5) + spot.lon) * RAD; // how far the sky has turned over this place
let page = null;
function sheet(t) {
  const z = Math.min(d, 1300 / R), n = Math.ceil(2 * R * z), c = page && page.width === n ? page : (page = canvas(n)), g = c.getContext('2d'), a = sidereal(t), ca = Math.cos(a), sa = Math.sin(a), { s, c: co } = spot;
  const here = (v) => { const X = v[0] * ca + v[1] * sa, Y = v[0] * sa - v[1] * ca; return [co * v[2] - s * X, -Y, s * v[2] + co * X]; }, flat = (v) => [R - v[1] / (1 + v[2]) * R, R - v[0] / (1 + v[2]) * R];
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, n, n); if (haze) { g.imageSmoothingEnabled = true; g.drawImage(haze.c, 0, 0, c.width, c.height); }
  g.scale(z, z); g.lineWidth = Math.max(1, 1.2 * u); g.lineJoin = 'round'; g.strokeStyle = 'rgba(150,175,235,.2)'; g.beginPath();
  for (const l of stars.lines) { let was = null; for (const v of l) { const o = here(v), p = o[2] > .1 ? flat(o) : null; if (p && was) { g.moveTo(was[0], was[1]); g.lineTo(p[0], p[1]); } was = p; } } g.stroke();
  for (const o of stars.dots) {
    const v = here(o.v); if (v[2] < .02) continue; const p = flat(v), low = clamp(v[2] * 5, 0, 1), r = Math.max(.6, u * (.68 + 2.6 * Math.pow(10, -.17 * o.m))); g.globalAlpha = low * clamp(1.05 - o.m * .13, .36, 1); g.fillStyle = o.f; if (o.m > 3.4) { g.fillRect(p[0] - r * .9, p[1] - r * .9, r * 1.8, r * 1.8); continue; } // so small that nobody sees that it isn't round, and much faster
    if (o.m < 1.7) { const q = g.createRadialGradient(p[0], p[1], 0, p[0], p[1], r * 5); q.addColorStop(0, `rgba(${o.c},.42)`); q.addColorStop(1, `rgba(${o.c},0)`); g.fillStyle = q; g.beginPath(); g.arc(p[0], p[1], r * 5, 0, 7); g.fill(); g.fillStyle = o.f; }
    g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill();
  }
  return { c, r: R, t };
}

// The Milky Way, point by point: which direction is that, and how bright is it there? A few lines with each picture, so that nothing stutters, and all of it again after two minutes.
function mist(t) {
  const N = 220; if (!half) { if (!milky || (haze && Math.abs(t - haze.t) < 12e4)) return; const c = canvas(N); half = { c, g: c.getContext('2d'), row: 0, t, a: sidereal(t), key: spot }; half.p = half.g.createImageData(N, N); } if (half.key !== spot) { half = null; return; }
  const { p, a } = half, ca = Math.cos(a), sa = Math.sin(a), { s, c: co } = spot, to = Math.min(N, half.row + (haze ? 6 : 40));
  for (let j = half.row; j < to; j++) for (let i = 0; i < N; i++) {
    const dx = (N / 2 - i - .5) / (N / 2), dy = (N / 2 - j - .5) / (N / 2), q = dx * dx + dy * dy; if (q > 1) continue; const f = 2 / (1 + q), n = dy * f, e = dx * f, up = f - 1, X = co * up - s * n, ra = Math.atan2(X * sa + e * ca, X * ca - e * sa) * DEG;
    const o = (j * N + i) * 4, m = Math.min(milky.h - 1, Math.floor((90 - Math.asin(clamp(s * up + co * n, -1, 1)) * DEG) / 180 * milky.h)) * milky.w + Math.floor(norm360(ra) / 360 * milky.w) % milky.w; p.data[o] = 196; p.data[o + 1] = 208; p.data[o + 2] = 255; p.data[o + 3] = milky.d[m * 4] * .46 * clamp((1 - Math.sqrt(q)) * 5, 0, 1);
  }
  half.row = to; if (to === N) { half.g.putImageData(p, 0, 0); haze = half; half = still = null; }
}

/* ---------- satellites, the Sun, the Moon and the planets ---------- */
// The worker of the map does it: every 20 seconds it says where each one is and where it will be 20 seconds later. Older browsers can't start it: then there are planes and stars.
const STEP = 20000, KNOWN = { 25544: ['iss', tr('Space station')], 48274: ['tiangong', tr('Chinese space station')], 20580: ['hubble', tr('Hubble telescope')] };
let worker = null, sats = [], known = {}, wanted = 0, bodies = [], asked = 0, dots = 0; // sats: the steps that are known, the running one and the next. dots: how many are over this place
function orbits() {
  if (worker) return; try { worker = new Worker('sats-worker.js', { type: 'module' }); } catch (e) { return; } worker.onerror = (e) => e.preventDefault();
  worker.onmessage = ({ data: m }) => {
    if (m.is === 'loaded') { sats = []; wanted = 0; worker.postMessage({ do: 'kinds' }); } else if (m.is === 'kinds') { known = {}; for (const id of Object.keys(KNOWN)) { const i = m.ids.indexOf(+id); if (i >= 0) known[i] = KNOWN[id]; } known.ready = true; }
    else if (m.is === 'moved' && spot && m.key === String(spot.lat)) sats = sats.filter((q) => q.t !== m.t && q.t + STEP * 1.8 > now()).concat(m); else if (m.is === 'bodies' && spot && m.key === String(spot.lat)) bodies = m.list;
  };
  const get = async () => { try { const r = await fetch('/live/sats.gz'); if (!r.ok) throw new Error(String(r.status)); const b = await r.arrayBuffer(); worker.postMessage({ do: 'load', data: b }, [b]); setTimeout(get, 6 * 36e5); } catch (e) { setTimeout(get, 6e5); } }; get();
}
function askAhead(t) { // the next step is asked for some seconds before it is needed
  const n = Math.floor((t + 8000) / STEP) * STEP, first = Math.floor(t / STEP) * STEP; if (!worker) return;
  if (known.ready) for (const s of [first, n]) if (s > wanted) { wanted = s; worker.postMessage({ do: 'move', t: s, step: STEP, lat: spot.lat, lon: spot.lon, h: 0, key: String(spot.lat) }); }
  if (Math.abs(t - asked) > 6e4) { asked = t; worker.postMessage({ do: 'bodies', t, lat: spot.lat, lon: spot.lon, key: String(spot.lat) }); }
}
function satellites(t) { // a slow device can be late with the next step: then the last one goes on for a while
  const q = sats.find((a) => t >= a.t && t < a.t + STEP) || sats.find((a) => t >= a.t && t < a.t + STEP * 1.8); dots = q ? q.idx.length : 0; if (!q) return []; const f = (t - q.t) / STEP, v = q.v, out = [], s = Math.max(1.3, 1.9 * u);
  for (const sun of [0, 1]) { // those in sunlight are brighter, as outside
    x.fillStyle = sun ? 'rgba(255,220,140,.82)' : 'rgba(150,172,225,.5)';
    for (let i = 0; i < q.idx.length; i++) {
      if (q.lit[i] !== sun) continue; const j = i * 6, n = v[j] + (v[j + 3] - v[j]) * f, e = v[j + 1] + (v[j + 4] - v[j + 1]) * f, up = v[j + 2] + (v[j + 5] - v[j + 2]) * f, m = Math.hypot(n, e); if (up < m * .05) continue;
      const own = known[q.idx[i]], p = place(n, e, up); if (!inside(p, 60)) continue; if (own) { out.push({ own, p, sun, to: place(v[j + 3], v[j + 4], v[j + 5]), from: place(v[j], v[j + 1], v[j + 2]) }); continue; } if ((q.flag[i] & 127) === 1) continue; // a part of a station, or a ship that is docked there
      const a = m + up > 9000 ? s * .7 : s; x.fillRect(p[0] - a / 2, p[1] - a / 2, a, a);
    }
  }
  return out;
}
const NAMES = { Sun: tr('Sun'), Moon: tr('Moon'), Venus: tr('Venus'), Jupiter: tr('Jupiter'), Mars: tr('Mars'), Saturn: tr('Saturn') };
const glow = (p, r, c, a) => { const g = x.createRadialGradient(p[0], p[1], 0, p[0], p[1], r); g.addColorStop(0, `rgba(${c},${a})`); g.addColorStop(1, `rgba(${c},0)`); x.fillStyle = g; x.beginPath(); x.arc(p[0], p[1], r, 0, 7); x.fill(); };
function lights() {
  for (const o of bodies) {
    if (o.alt < 1) continue; const p = at(o.az, o.alt), r = (o.name === 'Sun' ? 17 : o.name === 'Moon' ? 15 : 2.9) * Math.max(u, .7); if (!inside(p, 80)) continue;
    glow(p, r * (o.name === 'Sun' ? 5 : 4), o.name === 'Sun' ? '255,214,130' : o.name === 'Mars' ? '255,170,120' : '232,236,255', o.name === 'Sun' ? .5 : .28 + (o.name === 'Moon' ? o.lit * .14 : .1));
    if (o.name === 'Moon') { // the part of it that shines, on its real side
      x.save(); x.translate(p[0], p[1]); x.rotate(Math.atan2(mid[1] - p[1], mid[0] - p[0]) + o.tilt * RAD); x.beginPath(); x.arc(0, 0, r, 0, 7); x.fillStyle = '#23262e'; x.fill();
      x.beginPath(); x.arc(0, 0, r, -Math.PI / 2, Math.PI / 2); x.ellipse(0, 0, Math.abs(1 - 2 * o.lit) * r, r, 0, Math.PI / 2, -Math.PI / 2, o.lit < .5); x.fillStyle = '#f3f1ea'; x.fill(); x.restore();
    } else { x.beginPath(); x.arc(p[0], p[1], r, 0, 7); x.fillStyle = o.name === 'Sun' ? '#fff4d6' : o.name === 'Mars' ? '#ffc3a0' : '#fff8e6'; x.fill(); }
    words.push({ id: o.name, p, gap: r + 9 * u, disc: r, small: NAMES[o.name], rank: -20 });
  }
}

/* ---------- planes ---------- */
// Each one is moved on along its course, thirty times a second. When its next signal says that it is somewhere else, it isn't put there with a jump: the difference melts away in some seconds.
const ships = new Map(), MELT = 5000, TRAIL = 34; // TRAIL: seconds of its way that stay behind it
const vec = (p, t) => { const r = planeLook(p, t, spot), v = dirOf(r.az, r.alt); return [v[0] * r.km, v[1] * r.km, v[2] * r.km]; };
const whereIs = (s, t) => { const v = vec(s.p, t), f = Math.exp((s.t - t) / MELT); return s.off && f > .001 ? [v[0] + s.off[0] * f, v[1] + s.off[1] * f, v[2] + s.off[2] * f] : v; };
function news() {
  const t = now(); for (const p of planes) {
    const s = ships.get(p.hex); if (!s) { ships.set(p.hex, { p, t, off: null, a: 0, phase: parseInt(p.hex.slice(-3), 16) || 0 }); continue; } if (s.p.at === p.at) { s.p = p; continue; }
    const a = whereIs(s, t), b = vec(p, t), o = [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; s.p = p; s.t = t; s.off = Math.hypot(o[0], o[1], o[2]) < 14 ? o : null;
  }
}
// Where the tips of the wings are in the pictures: how far from the middle, and how far behind it. Red shines on the left wing, green on the right one, and one looks at them from below.
const TIPS = { a320: [.43, .064], a321: [.36, .065], a330: [.43, .087], a340: [.43, .087], a350: [.44, .112], a380: [.47, .177], atr: [.47, -.03], b737: [.44, .134], b747: [.42, .191], b777: [.42, .145], b787: [.46, .138], biz: [.45, .126], crj: [.31, .107], dash8: [.41, -.021], e190: [.38, .07], glider: [.47, -.05], light: [.47, -.135], light_low: [.47, -.134] }, SHAPE = window.Path2D ? new Path2D(PLANE) : null;
const spark = {}; for (const c of ['255,40,40', '60,255,120', '255,255,255']) { const e = canvas(32), g = e.getContext('2d'), q = g.createRadialGradient(16, 16, 0, 16, 16, 16); q.addColorStop(0, `rgba(${c},1)`); q.addColorStop(.18, `rgba(${c},.75)`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(0, 0, 32, 32); spark[c] = e; }
const lamp = (c, px, py, r) => x.drawImage(spark[c], px - r, py - r, r * 2, r * 2);
let top = null; // the one highest up: it tells more than the others
function flying(t, dt) {
  const all = []; for (const [hex, s] of ships) {
    const v = whereIs(s, t), m = Math.hypot(v[0], v[1]), alt = Math.atan2(v[2], m) * DEG, km = Math.hypot(m, v[2]), here = fresh(s.p) && planes.includes(s.p) && s.p.ft > 300; s.a = clamp(s.a + (here ? dt : -dt) / 1200, 0, 1); if (!here && !s.a) { ships.delete(hex); continue; }
    const a = s.a * clamp((alt - LOW) / (FULL - LOW), 0, 1) * clamp(1.35 - km / 130, .55, 1); if (a > .02) all.push({ s, v, alt, km, a, thing: planeThing(s.p) });
  }
  all.sort((a, b) => a.alt - b.alt); // the highest one lies on top
  let best = null; for (const o of all) { const p = o.p = place(...o.v); o.size = 128 * u * Math.pow(11 / Math.max(o.km, 2.2), .55) * big(o.thing); o.seen = inside(p, 0); if (o.seen && o.a > .3) { o.over = overhead(o.s.p, t, spot); o.rank = o.alt + (o.over ? 40 : 0) + (goes(o.s.p) ? 12 : 0) + (top === o.s.p.hex ? 6 : 0); if (!best || o.rank > best.rank) best = o; } }
  top = best ? best.s.p.hex : null;
  x.lineCap = 'round'; x.lineJoin = 'round';
  for (const o of all) { // the way it came
    if (!inside(o.p, 400 * u)) continue; const f = Math.exp((o.s.t - t) / MELT), off = o.s.off && f > .001 ? o.s.off : null, pts = [o.p]; for (let i = 1; i <= 8; i++) { const v = vec(o.s.p, t - i * TRAIL * 125); if (off) { v[0] += off[0] * f; v[1] += off[1] * f; v[2] += off[2] * f; } if (v[2] < 0) break; pts.push(place(v[0], v[1], v[2])); }
    const e = pts[pts.length - 1]; if (Math.hypot(e[0] - o.p[0], e[1] - o.p[1]) < 3) continue; const g = x.createLinearGradient(o.p[0], o.p[1], e[0], e[1]); g.addColorStop(0, 'rgba(222,232,255,.72)'); g.addColorStop(.35, 'rgba(206,219,252,.3)'); g.addColorStop(1, 'rgba(200,214,250,0)'); x.strokeStyle = g;
    for (const [wide, a] of [[.085, .45], [.026, 1]]) { x.globalAlpha = o.a * a; x.lineWidth = Math.max(1, o.size * wide); x.beginPath(); x.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) x.lineTo(pts[i][0], pts[i][1]); x.stroke(); }
  }
  for (const o of all) {
    if (!inside(o.p, o.size)) continue; const n = vec(o.s.p, t + 4000), z = vec(o.s.p, t), q = place(o.v[0] + n[0] - z[0], o.v[1] + n[1] - z[1], o.v[2] + n[2] - z[2]), go = Math.hypot(q[0] - o.p[0], q[1] - o.p[1]) > .05, turn = go ? Math.atan2(q[0] - o.p[0], o.p[1] - q[1]) : ((o.s.p.track || 0) * -1 + spin) * RAD; o.turn = turn; x.globalAlpha = o.a;
    if (!drawBelow(x, o.thing, o.p[0], o.p[1], o.size, turn) && SHAPE) { x.save(); x.translate(o.p[0], o.p[1]); x.rotate(turn); x.scale(o.size / 24, o.size / 24); x.translate(-12, -12); x.fillStyle = '#cfd6e2'; x.fill(SHAPE); x.restore(); }
    const tip = TIPS[o.thing], beat = (t + o.s.phase * 7) % 1300; x.save(); x.translate(o.p[0], o.p[1]); x.rotate(turn); const r = Math.max(2.2, o.size * .038);
    if (tip) { const a = tip[0] * o.size, b = tip[1] * o.size; lamp('255,40,40', a, b, r); lamp('60,255,120', -a, b, r); if (beat < 70 || (beat > 170 && beat < 240)) { lamp('255,255,255', a, b, r * 2.4); lamp('255,255,255', -a, b, r * 2.4); } } // seen from below, its left wing is on the right
    if (beat > 650 && beat < 760) lamp('255,40,40', 0, o.size * .02, r * 2.2); x.restore();
    if (o.seen && o.a > .3) label(o, o.s.p.hex === top);
  }
  x.globalAlpha = 1; return all.filter((o) => o.seen && o.a > .3).length;
}

/* ---------- names ---------- */
// Next to its thing, on the side where there is room, and never over another one. Whoever finds no room stays without a name until there is some.
let words = [], taken = []; const tags = new Map(), boxes = [], signs = []; // taken: where the page itself has something. signs: the letters of the winds
const look = () => { taken = ['#brand svg', '#clock', '#say', '#quiet', '#credit', '#set', '#ask', '#bar'].map($).filter((e) => e && !e.hidden && (e.id !== 'say' && e.id !== 'quiet' || e.textContent) && (e.id !== 'bar' || demo || document.body.classList.contains('moved'))).map((e) => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom, e.className === 'card']; }).filter((b) => b[2] > b[0] && b[3] > b[1]); };
function label(o, first) {
  if (taken.some((b) => b[4] && o.p[0] > b[0] && o.p[0] < b[2] && o.p[1] > b[1] && o.p[1] < b[3])) return; // it is under a card
  const p = o.s.p, way = goes(p), z = clamp(Math.pow(o.size / (128 * u), .6), .6, 1.25) * (first ? 1.22 : .86), q = planeWords(p);
  words.push({ id: p.hex, p: o.p, gap: o.size * .5 + 8 * u, go: o.turn, rank: o.rank, a: o.a, z, gold: o.over, small: way ? way[0] : '', name: way ? way[1] : q.line || lineOf(p), more: !first || demo ? '' : !q.line ? (way ? lineOf(p) : '') : (way || !q.number ? lineOf(p) : q.number) + ', ' + q.what });
}
// Letters are slow to draw. So each name is drawn once, on a small sheet of its own, and again only when it has grown or shrunk by a tenth.
function write(g, q, z) {
  const rows = [[q.small, Math.max(11.5, 19 * z), 560, q.name ? DIM : '#9aa1ad'], [q.name, Math.max(14, 35 * z), 740, q.gold ? YELLOW : WHITE], [q.more, Math.max(11, 16.5 * z), 520, DIM]].filter((r) => r[0]), pad = 4 + 4 * u; let y = pad;
  x.save(); g.w = 0; for (const [s, px, bold] of rows) { x.font = `${bold} ${px}px ${font}`; g.w = Math.max(g.w, x.measureText(s).width); } x.restore(); g.h = rows.reduce((n, r) => n + r[1] * 1.16, 0); g.pad = pad; g.z = z;
  g.c = canvas(Math.ceil((g.w + pad * 2) * d), Math.ceil((g.h + pad * 2) * d)); const c = g.c.getContext('2d'); c.scale(d, d); c.textBaseline = 'middle'; c.textAlign = ['left', 'right', 'center', 'center'][g.side]; c.lineJoin = 'round'; c.strokeStyle = 'rgba(0,0,0,.8)'; const a = pad + [0, g.w, g.w / 2, g.w / 2][g.side];
  for (const [s, px, bold, color] of rows) { c.font = `${bold} ${px}px ${font}`; c.lineWidth = Math.max(2.5, px * .16); y += px * .58; c.strokeText(s, a, y); c.fillStyle = color; c.fillText(s, a, y); y += px * .58; }
}
function names(t, dt) {
  boxes.length = 0; boxes.push(...taken, ...signs); for (const q of words) if (q.disc || q.go !== undefined) { const m = q.disc || (q.gap - 8 * u) * .62; boxes.push(Object.assign([q.p[0] - m, q.p[1] - m, q.p[0] + m, q.p[1] + m], { id: q.id })); }
  words.sort((a, b) => b.rank - a.rank); const said = new Set(), m = 7 * u;
  for (const q of words) {
    let g = tags.get(q.id); if (!g) { g = { a: 0, side: 0 }; tags.set(q.id, g); } said.add(q.id); const z = (q.z || .8) * u, says = [q.small, q.name, q.more, q.gold].join('|'); if (g.says !== says || Math.abs(z / g.z - 1) > .1) { g.says = says; g.of = g.side; write(g, q, z); }
    const f = z / g.z, W = g.w * f, H = g.h * f, box = (side) => { const a = side === 0 ? q.p[0] + q.gap : side === 1 ? q.p[0] - q.gap - W : q.p[0] - W / 2, b = side < 2 ? q.p[1] - H / 2 : side === 2 ? q.p[1] + q.gap : q.p[1] - q.gap - H; return [a, b, a + W, b + H]; };
    const free = (b) => b[0] > 10 && b[2] < w - 10 && b[1] > 10 && b[3] < h - 10 && !boxes.some((r) => r.id !== q.id && b[0] < r[2] + m && b[2] > r[0] - m && b[1] < r[3] + m && b[3] > r[1] - m);
    const back = (side) => q.go !== undefined && [Math.sin(q.go), -Math.sin(q.go), -Math.cos(q.go), Math.cos(q.go)][side] < (side === g.side && g.a ? -.9 : -.75), fits = (side) => { const c = box(side); return !back(side) && free(c) ? c : null; }; // back: there lies the way it came
    let b = fits(g.side), ok = !!b; if (!ok) { b = box(g.side); if (g.a < .05) for (const side of [0, 1, 2, 3]) { const c = fits(side); if (c) { g.side = side; b = c; ok = true; break; } } } // it changes sides only while it can't be seen
    if (g.side !== g.of) { g.of = g.side; write(g, q, z); } g.a = clamp(g.a + (ok ? dt : -dt) / 500, 0, 1); if (ok) boxes.push(b); if (!g.a) continue;
    x.globalAlpha = g.a * Math.min(1, (q.a === undefined ? 1 : q.a) * 1.25); x.drawImage(g.c, b[0] - g.pad * f, b[1] - g.pad * f, g.c.width / d * f, g.c.height / d * f);
  }
  x.globalAlpha = 1; for (const id of [...tags.keys()]) if (!said.has(id)) tags.delete(id);
}
const WINDS = tr('N NE E SE S SW W NW').split(' ').filter((_, i) => i % 2 === 0);
function winds(t) { // at the horizon, or where the picture ends
  const bright = t < turning; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `700 ${Math.max(13, 24 * u)}px ${font}`; x.fillStyle = bright ? YELLOW : 'rgba(164,169,177,.6)';
  WINDS.forEach((s, i) => { const p = at(i * 90, 0), v = [p[0] - mid[0], p[1] - mid[1]], m = Math.max(16, 27 * u), r = Math.max(8, 15 * u), on = (f) => { const a = mid[0] + v[0] * f, b = mid[1] + v[1] * f; return [a - r, b - r, a + r, b + r]; };
    let f = Math.min(1, (v[0] > 0 ? w - m - mid[0] : mid[0] - m) / Math.max(1, Math.abs(v[0])), (v[1] > 0 ? h - m - mid[1] : mid[1] - m) / Math.max(1, Math.abs(v[1])));
    for (let b = on(f); f > .4 && taken.some((c) => !c[4] && b[0] < c[2] && b[2] > c[0] && b[1] < c[3] && b[3] > c[1]); b = on(f)) f *= .985; // not on top of the clock or the sources
    const b = signs[i] = on(f); x.fillText(s, b[0] + r, b[1] + r); });
}

/* ---------- the picture, thirty times a second ---------- */
let was = 0, many = 0;
function draw(real) {
  requestAnimationFrame(draw); if (document.hidden || !spot || real - was < 31) return; const dt = Math.min(200, real - was), t = now(); was = real; aim(); mid = mid.map((v, i) => v + (goal[i] - v) * Math.min(1, dt / 350));
  x.setTransform(d, 0, 0, d, 0, 0); x.globalAlpha = 1; x.fillStyle = '#000'; x.fillRect(0, 0, w, h); words = [];
  mist(t); if (stars && (!still || Math.abs(t - still.t) > 1e4)) still = sheet(t); if (still) { x.save(); x.translate(mid[0], mid[1]); x.rotate(spin * RAD); x.drawImage(still.c, -still.r, -still.r, still.r * 2, still.r * 2); x.restore(); }
  askAhead(t); lights(); const st = satellites(t); winds(t); many = flying(t, dt);
  for (const o of st) { const r = 92 * u * big(o.own[0]) * .7, turn = Math.atan2(o.to[0] - o.from[0], o.from[1] - o.to[1]); x.globalAlpha = o.sun ? 1 : .6; drawAbove(x, o.own[0], o.p[0], o.p[1], r, turn); x.globalAlpha = 1; words.push({ id: 's' + o.own[0], p: o.p, gap: r * .52, name: o.own[1], z: .8, rank: o.own[0] === 'iss' ? 200 : 60 }); }
  names(t, dt);
}

/* ---------- turning it, until its north lies in the north of the room ---------- */
let turning = 0, drag = null; const turned = () => { turning = now() + 6000; }, wish = parseFloat(new URLSearchParams(location.search).get('turn')); turnTo(Number.isFinite(wish) ? wish : keep.get('ceiling-turn') || 0);
const angle = (e) => Math.atan2(e.clientY - mid[1], e.clientX - mid[0]) * DEG;
cv.addEventListener('pointerdown', (e) => { drag = { a: angle(e), s: spin }; if (cv.setPointerCapture) cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', (e) => { if (!drag) return; const by = angle(e) - drag.a; if (Math.abs((by + 540) % 360 - 180) > 1.5 || drag.on) { drag.on = true; turnTo(drag.s + by); turned(); } });
for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, () => { if (drag && drag.on) keep.set('ceiling-turn', Math.round(spin)); drag = null; });
$('#turn').onclick = () => { const to = spin + 15; let n = 0; const step = () => { turnTo(to - 15 + ++n * 1.5); turned(); if (n < 10) setTimeout(step, 25); else keep.set('ceiling-turn', Math.round(spin)); }; if (!$('#turn').busy) { $('#turn').busy = true; setTimeout(() => { $('#turn').busy = false; }, 270); step(); } };

/* ---------- once a second ---------- */
const inView = (p, t) => { const v = vec(p, t), q = place(v[0], v[1], v[2]); return v[2] > .2 * Math.hypot(v[0], v[1]) && inside(q, 0) && !taken.some((b) => q[0] > b[0] && q[0] < b[2] && q[1] > b[1] && q[1] < b[3]); };
function paint() {
  if (!spot) return; const t = now(); look(); if (demo && tried && !last && planes.filter((p) => fresh(p) && p.ft > 300 && inView(p, t)).length < 2) return busiest(); // next to nothing over the city of the time zone: then where there is more
  set($('#say'), t < turning ? tr('Turn it until N points north') : demo ? tr('Over {0} right now', demo) : ''); set($('#quiet'), demo || !tried || many ? '' : tr('No plane over you right now.') + (dots ? ' ' + tr('The dots that move are satellites.') : '')); if (tried) watched();
}
addEventListener('resize', size); size();
begin({ name: 'ceiling', late: true, busy: (h) => (h > 4 && h < 21 ? [50.03, 8.57, 'Frankfurt', 'DE'] : h < 4 || h > 20 ? [33.75, -84.39, 'Atlanta', 'US'] : [35.68, 139.76, 'Tokyo', 'JP']), moved() { ships.clear(); tags.clear(); sats = []; bodies = []; wanted = 0; asked = 0; still = haze = half = null; orbits(); }, news() { news(); paint(); }, paint });
requestAnimationFrame(draw);
