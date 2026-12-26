// Looking up: hold the phone to the sky and see what is flying exactly there. The map lies around you as the ground, every place in its real direction.
// Only for phones and tablets, a computer can't be held up.
import * as E from './engine.js';
import * as W from './words.js';
import * as T from './truth.js';
import { behindHorizon } from './horizon.js';
import { basisOf, turn, makeNorth } from './north.js';
import { big, drawAbove, drawBelow, drawPlane, inside, planeThing } from './things.js';
import { route } from './flight.js';
import { tr, town } from './tongue.js';

const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; if (t === 'button') e.type = 'button'; return e; };
const set = (e, x) => { if (e.textContent !== x) e.textContent = x; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((q) => q / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f), rgb = (c, a = 1) => `rgba(${c.map((v) => Math.round(v * 255)).join(',')},${a})`;
const azOf = (v) => E.norm360(Math.atan2(v[1], v[0]) * E.DEG), altOf = (v) => Math.asin(E.clamp(v[2], -1, 1)) * E.DEG;
const YELLOW = '#ffc629', TOWER = 1.8; // km: from so high the ground is seen. Lower, and all the towns would lie on one line at the horizon.

/* ---------- the colours of the sky for the height of the Sun: overhead, at the horizon ---------- */
const SKY = [[-18, [6, 9, 17], [37, 45, 64]], [-12, [8, 12, 24], [45, 54, 76]], [-7, [13, 21, 42], [70, 74, 96]], [-3, [29, 50, 92], [186, 142, 112]], [0, [48, 86, 142], [226, 176, 132]], [6, [56, 112, 182], [196, 206, 212]], [20, [44, 110, 190], [176, 207, 231]], [90, [36, 100, 184], [166, 203, 232]]];
function colours(alt, cover) {
  let i = 0; while (i < SKY.length - 2 && alt > SKY[i + 1][0]) i++; const f = E.clamp((alt - SKY[i][0]) / (SKY[i + 1][0] - SKY[i][0]), 0, 1), at = (k) => mix(SKY[i][k], SKY[i + 1][k], f).map((v) => v / 255), dusk = E.clamp(1 - Math.abs(alt) / 10, 0, 1), day = E.clamp((alt + 7) / 14, 0, 1);
  const top = at(1), low = at(2), grey = (c, k) => mix(c, [.55, .59, .64].map((v) => v * (.14 + .86 * day) * (.8 + k)), cover * .5), white = mix([.13, .15, .19], [.95, .96, .98], day);
  return { top: grey(top, 0), low: grey(low, .2), away: grey(mix(low, top, .12 + .5 * dusk), .2), glow: mix([1, .95, .84], [1, .56, .26], dusk).map((v) => v * E.clamp((alt + 9) / 12, 0, 1) * (1 - cover * .8) * .6), white: mix(white, low, dusk * .55) };
}

export function makeLook(app) { // app: { S, now, live, keep, earth, light, next, track, overNow, satHere, planesNow, titleOf, select, stations, cloud, highWords, said, later, declination, closed, arrow }
  /* ---------- what it is made of ---------- */
  const box = el('div', 'look'), cv = el('canvas'), x = cv.getContext('2d'), video = el('video'), close = el('button', 'pill', tr('Close')), bar = el('div', 'bar'), tools = el('div', 'tools'), camB = el('button', 'pill cam', tr('Camera')), undo = el('button', 'pill', tr('Undo turn'));
  const dir = el('p', 'where'), then = el('p', 'then'), low = el('div', 'low'), hint = el('p', 'hint'), card = el('div', 'got'), open = el('button', 'open'), t1 = el('b'), t2 = el('span'), t3 = el('em'), pic = el('span', 'pic'), off = el('button', 'x'), signs = el('div', 'signs'), head = el('h2'), text = el('p'), rows = el('ol'), which = el('div', 'which');
  box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', tr('Look up')); hint.setAttribute('role', 'status'); off.setAttribute('aria-label', tr('Let go of it')); video.muted = true; video.playsInline = true; video.setAttribute('playsinline', ''); video.hidden = true;
  tools.append(undo, camB); then.append(el('span', 'yes')); open.append(t1, t2, t3, pic); card.append(open, off); signs.append(head, text, rows); low.append(hint, card, signs, which); bar.append(close, dir, tools); box.append(video, cv, bar, then, low); document.body.append(box);

  // Only planes, only satellites with the space stations, or both. Sun and Moon stay, they are where you can check the direction.
  let only = ''; const shows = (kind) => !only || kind === only || kind === 'body';
  which.setAttribute('role', 'radiogroup'); which.setAttribute('aria-label', tr('What you want to see'));
  for (const [k, s] of [['plane', tr('Planes')], ['', tr('Both')], ['sat', tr('Satellites')]]) { const b = el('button', '', s); b.setAttribute('role', 'radio'); b.kind = k; b.onclick = () => { app.keep.set('look-only', k); choose(k); }; which.append(b); }
  function choose(k) { only = k; for (const b of which.children) b.setAttribute('aria-checked', b.kind === k); if ([target, got, last && last.o].some((o) => o && !shows(o.kind))) letGo(); lastList = lastWords = planetsAt = 0; }

  let w = 0, h = 0, d = 1, fov = 66, B = null, az = 180, alt = 38, isOpen = false, frame = 0, hold = null, glide = null, begun = 0;
  let target = null, got = null, last = null, ring = null, snap = 0, speed = 0; // snap: when the circle closed around something. target: what somebody asked for. got: what the circle has hold of. last: what it had before the phone was taken down
  let list = [], flight = [], bodies = [], offers = [], seen = [], tags = [], L = null, sun = null, day = false, lastList = 0, lastWords = 0;

  /* ---------- from the sky to the screen and back: straight lines, as a camera sees them ---------- */
  const mapOf = () => { const f = E.dirOf(az, alt), r = turn([0, 1, 0], az), u = cross(f, r); return { r, u: u[2] < 0 ? u.map((v) => -v) : u, f }; };
  const LENS = 65; let cam = null, zoom = 1; const mid = () => (cam ? .5 : .42);
  const lens = () => { const a = video.videoWidth || 9, b = video.videoHeight || 16, k = Math.max(w / a, h / b); return Math.max(a, b) * k / 2 / Math.tan(LENS * E.RAD / 2) * zoom; }, far = () => (cam ? lens() : Math.max(w, h) / 2 / Math.tan(fov * E.RAD / 2));
  const project = (v) => { const z = dot(v, B.f); if (z < .06) return null; const k = far() / z; return [w / 2 + dot(v, B.r) * k, h * mid() - dot(v, B.u) * k, z]; }, inView = (p, m = 0) => !!p && p[0] > -m && p[1] > -m && p[0] < w + m && p[1] < h + m;
  const vecSat = (i, t) => { const S = app.S, a = S.k0.e, b = S.k1.e, f = (t - S.k0.t) / (S.k1.t - S.k0.t), k = i * 3, q = S.spot, X = a[k] + (b[k] - a[k]) * f - q.ecef[0], Y = a[k + 1] + (b[k + 1] - a[k + 1]) * f - q.ecef[1], Z = a[k + 2] + (b[k + 2] - a[k + 2]) * f - q.ecef[2], n = -q.s * q.cl * X - q.s * q.sl * Y + q.c * Z, e = -q.sl * X + q.cl * Y, u = q.c * q.cl * X + q.c * q.sl * Y + q.s * Z, l = Math.hypot(n, e, u); return [n / l, e / l, u / l, l]; };

  /* ---------- which way does the phone point? ---------- */
  const north = makeNorth(); let sensor = null, own = null, whole = null, since = 0, decl = 0, fix = 0, lined = null, lost = false, kept = null;
  // lined: somebody slid the sky with a finger until it fitted. From then on the gyroscope alone keeps the direction, the compass has no say any more. kept: what the compass was wrong by, for the next minutes at the same place.
  function feel(e) {
    if (e.alpha === null || e.beta === null) return; const t = performance.now(), s = (screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0, flat = basisOf(e.alpha, e.beta, e.gamma), b = s ? basisOf(e.alpha, e.beta, e.gamma, s) : flat; if (!since) { since = t; if (note === drag) quiet = 0; }
    if (typeof e.webkitCompassHeading === 'number' && e.webkitCompassHeading >= 0) { north.phone(flat, e.webkitCompassHeading, e.webkitCompassAccuracy, t); if (north.off !== null || t - since > 1200) sensor = { b, own: true }; } // iPhone
    else if (e.type === 'deviceorientationabsolute') { whole = { b: flat, t }; if (own && t - own.t < 70) north.pair(flat, own.b, t); if (!own || t - own.t > 500 || north.off === null) sensor = { b, own: false }; } // Android with its compass
    else { own = { b: flat, t }; if (north.off !== null && whole && t - whole.t < 3000) sensor = { b, own: true }; else if (!whole || t - whole.t > 3000) { sensor = { b, own: false }; lost = !e.absolute; } } // only the gyroscope; some send both together
    if (whole) lost = false;
  }
  const swing = () => (sensor.own && lined !== null ? lined : (sensor.own ? north.off ?? 0 : 0) + decl + fix), shift = (deg) => { if (sensor.own) lined = E.norm360(swing() + deg); else fix += deg; }; // how far the phone's own directions have to be turned
  const turned = () => lined !== null || fix !== 0, unsure = () => (turned() ? 5 : north.acc ? E.clamp(north.acc, 8, 20) : 12); // degrees the direction may be wrong by
  const listen = (on) => { for (const k of ['deviceorientationabsolute', 'deviceorientation']) window[on ? 'addEventListener' : 'removeEventListener'](k, feel); };
  // What it says when the phone doesn't tell how it is held. Nobody would think of dragging.
  const drag = W.inApp ? tr("Inside this app Oradaro can't feel how you move your phone, so drag to look around. Open it in {0} (often under •••), then the picture turns with you.", W.apple ? 'Safari' : 'Chrome') : tr('Drag to look around'); let mute = 0;
  async function ask() { // iPhones ask first, and only right after a tap
    const D = window.DeviceOrientationEvent; clearTimeout(mute); mute = setTimeout(() => { if (isOpen && !since && performance.now() > quiet) say(drag, 8000); }, 5000); if (!D) return; listen(true); if (typeof D.requestPermission !== 'function') return;
    let said; try { said = await D.requestPermission(true); } catch { return; } if (!isOpen) return; // true: with the compass
    if (said === 'granted') { listen(false); listen(true); } // from here on some browsers send something, but only to those who begin to listen now
    else say(W.inApp ? drag : W.apple ? tr('You said no to motion, so drag to look around. To be asked again, close your browser completely and open this page anew.') : tr('Your browser keeps motion switched off for this page, so drag to look around. You can allow it in its settings for this page.'), 8000);
  }
  // Nobody touches a phone that points at the sky, and after half a minute it would go dark. So the screen stays on while this is open.
  let awake = null, asking = false; const sleep = () => { if (awake) awake.release(); awake = null; };
  async function wake() { if (!isOpen || asking || document.hidden || !navigator.wakeLock || (awake && !awake.released)) return; asking = true; try { awake = await navigator.wakeLock.request('screen'); if (!isOpen) sleep(); } catch { /* the phone saves its power */ } asking = false; }
  document.addEventListener('visibilitychange', wake); // it is taken back whenever the page is out of sight

  /* ---------- what is up there ---------- */
  const NAMES = { Sun: tr('Sun'), Moon: tr('Moon'), Venus: tr('Venus'), Jupiter: tr('Jupiter'), Mars: tr('Mars'), Saturn: tr('Saturn') }, WINDS = tr('N NE E SE S SW W NW').split(' ');
  const PLANETS = ['Venus', 'Jupiter', 'Mars', 'Saturn']; let planets = [], planetsAt = 0; // no stars, but these four get mistaken for satellites
  function refresh(t) {
    const S = app.S, date = new Date(t); L = T.light(date, S.spot, 'town'); sun = T.sunFixed(date); const c = app.cloud(t), v = T.veil(c), open = v !== 'clouds' && v !== 'fog', out = [];
    if (shows('sat')) for (const o of app.overNow(t)) {
      const fl = S.sats.flag[o.i], st = app.stations().includes(o.i), bright = !!(fl & 128) || st || S.rows.some((q) => q.i === o.i); if ((fl & 127) === 1 && !st) continue; const r = bright || (target && target.i === o.i) ? app.satHere(o.i, t) : null;
      out.push({ kind: 'sat', i: o.i, st, bright, r, km: o.km, see: r ? T.seeSat({ name: S.sats.names[o.i], alt: r.alt, az: r.az, km: r.km, lit: T.lit(sun, r.p), bright }, L, v, date, S.spot) : null });
    }
    list = out.sort((a, b) => b.km - a.km); // the near ones lie on top
    const G = app.earth(); if (G.sky && (G.sky.lat !== S.spot.lat || G.sky.lon !== S.spot.lon)) G.stand({ lat: S.spot.lat, lon: S.spot.lon, high: TOWER }); // on a walk the ground comes along
    if (Math.abs(t - planetsAt) > 2e4) { planetsAt = t; planets = L.sun.alt > -2 || !shows('sat') ? [] : PLANETS.map((n) => ({ ...E.body(n, date, S.spot), mag: E.brightness(n, date).mag })).filter((q) => q.alt > 5 && q.mag + E.dimmed(q.alt) < L.limit - .5); }
    const dark = L.sun.alt < -2; bodies = [{ name: 'Sun', r: L.sun, yes: L.sun.alt > 0 && open }, { name: 'Moon', r: L.moon, yes: L.moon.alt > 1 && open && L.moon.lit > (dark ? .03 : .3) }, ...planets.map((q) => ({ name: q.name, r: q, yes: open, planet: true }))].filter((q) => q.r.alt > -1).map((q) => ({ kind: 'body', ...q, v: E.dirOf(q.r.az, q.r.alt) }));
    // The signs: what is worth turning to, the best first. Only when nothing can be seen, what is hidden comes.
    const all = []; for (const o of list) if (o.see && (o.see.yes || o.st)) all.push({ o, yes: o.see.yes, rank: o.see.yes ? (o.st ? 0 : 30 + o.see.mag * 4) : 160 });
    for (const o of near(t)) if (o.r.alt > 4 && (o.see.yes || o.r.km < 60)) all.push({ o, yes: o.see.yes, rank: o.see.yes ? 5 + o.r.km : 100 + o.r.km });
    all.sort((a, b) => a.rank - b.rank); offers = (all.some((q) => q.yes) ? all.filter((q) => q.yes) : all).slice(0, h < 620 ? 2 : 3); paint(t, c);
  }
  function paint(t, c) { // sky and ground take the light of this moment
    const G = app.earth(), cover = c ? (c.fog ? 1 : c.c / 100) : 0, s = L.sun; day = s.alt > -1.5; if (!G.sky) return; Object.assign(G.sky, colours(s.alt, cover), { sun: E.dirOf(s.az, s.alt), cover: E.clamp(cover, 0, 1), haze: c && c.fog ? 6 : day ? 34 : 40, dim: day ? E.clamp((9 - s.alt) / 18, 0, .5) : 0, drift: t / 4e5 % 100 }); app.light(day);
  }
  const near = (t) => { if (!shows('plane')) return []; const v = T.veil(app.cloud(t)); return app.planesNow(t).filter((o) => (o.r.km < 110 && E.sure(o.p, t)) || (target && target.hex === o.p.hex)).map((o) => ({ kind: 'plane', hex: o.p.hex, p: o.p, r: o.r, v: E.dirOf(o.r.az, o.r.alt), see: T.seePlane({ alt: o.r.alt, km: o.r.km, m: o.r.m }, L, v) })); };
  const same = (a, b) => !!a && !!b && a.kind === b.kind && a.i === b.i && a.hex === b.hex && a.name === b.name;
  const find = (q) => (q.kind === 'plane' ? flight : q.kind === 'body' ? bodies : list).find((o) => same(o, q)) || null;
  const where = (o, t) => (o.kind === 'sat' ? vecSat(o.i, t) : o.v), sees = (o) => (o.kind === 'body' ? o.yes : !!o.see && o.see.yes);

  /* ---------- drawing ---------- */
  const disc = (p, r, color) => { x.beginPath(); x.arc(p[0], p[1], r, 0, 7); x.fillStyle = color; x.fill(); }, mark = (o, p, r, size = r * 2) => { if (inView(p, r)) seen.push({ o, p, r, size }); };
  const ink = (a) => (day && !cam ? `rgba(16,22,34,${a})` : `rgba(255,255,255,${a})`), under = (a) => (day && !cam ? `rgba(255,255,255,${a})` : `rgba(4,6,10,${a})`);
  const letters = (s, px, py, size, weight, a = 1) => { x.font = `${weight} ${size}px Archivo, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 3; x.lineJoin = 'round'; x.strokeStyle = under(.7); x.strokeText(s, px, py); x.fillStyle = ink(a); x.fillText(s, px, py); };
  // A name stands on a small plate, like a sign: yellow for what your eyes can see now. On the other side of its thing when the edge is close, and never over another name.
  const plate = ([a, c, e, f], r) => { x.beginPath(); x.moveTo(a + r, c); x.arcTo(e, c, e, f, r); x.arcTo(e, f, a, f, r); x.arcTo(a, f, a, c, r); x.arcTo(a, c, e, c, r); x.closePath(); };
  const beside = (o, r) => (ring && same(o, got) ? Math.max(r, ring[2] + 2) : r) + 5; // the name of the one in the circle stands next to the circle
  const name = (s, p, gap, yes, rank, size = 13) => { if (inView(p, 6)) tags.push({ s, p, gap, yes, rank, size }); };
  function plates() {
    const done = words2 = []; x.textAlign = 'left'; x.textBaseline = 'middle';
    for (const q of tags.sort((a, b) => a.rank - b.rank)) {
      x.font = `640 ${q.size}px Archivo, sans-serif`; const n = x.measureText(q.s).width + 12, m = q.size * .85, at = (left) => { const a = left ? q.p[0] - q.gap - n : q.p[0] + q.gap; return [a, q.p[1] - m, a + n, q.p[1] + m]; }, bad = (b) => b[0] < 4 || b[2] > w - 4 || done.some((r) => b[0] < r[2] && b[2] > r[0] && b[1] < r[3] && b[3] > r[1]); let b = at(false); if (bad(b)) b = at(true); if (bad(b)) continue; done.push(b);
      plate(b, 5); x.fillStyle = q.yes ? YELLOW : 'rgba(16,17,20,.82)'; x.fill(); x.fillStyle = q.yes ? '#0f1012' : '#f6f7f8'; x.fillText(q.s, b[0] + 6, q.p[1] + .5);
    }
  }
  function backdrop() { // only where there is no map: the sky and a plain ground
    const sk = colours(L.sun.alt, 0), g = x.createLinearGradient(0, 0, 0, h), n = 24, k = far(), at = (y) => altOf(unit([0, 1, 2].map((i) => B.f[i] + B.u[i] * (h * mid() - y) / k))); for (let i = 0; i <= n; i++) { const a = at(h * i / n); g.addColorStop(i / n, rgb(a > 0 ? mix(sk.low, sk.top, E.clamp(a / 62, 0, 1) ** .62) : mix(sk.low, day ? [.80, .83, .82] : [.08, .09, .11], E.clamp(-a / 9, 0, 1) ** .5))); } x.fillStyle = g; x.fillRect(0, 0, w, h);
  }
  let words2 = [], beyond = [], places = [], placesAt = 0, floor = 0; // places: the towns around you. beyond: cities behind the horizon
  const spot = (s, p, size, weight, a) => { x.font = `${weight} ${size}px Archivo, sans-serif`; const n = x.measureText(s).width / 2 + 5, b = [p[0] - n, p[1] - size * .7, p[0] + n, p[1] + size * .7]; if (b[0] < 2 || b[2] > w - 2 || b[1] < 62 || b[3] > (floor || h) || words2.some((r) => b[0] < r[2] && b[2] > r[0] && b[1] < r[3] && b[3] > r[1])) return false; words2.push(b); letters(s, p[0], p[1], size, weight, a); return true; };
  const badge = (s, px, py, size) => { x.font = `720 ${size}px Archivo, sans-serif`; const n = x.measureText(s).width / 2 + 7, m = size * .5 + 5, b = [px - n, py - m, px + n, py + m]; if (b[3] > (floor || h) || words2.some((r) => b[0] < r[2] && b[2] > r[0] && b[1] < r[3] && b[3] > r[1])) return; words2.push(b); plate(b, 5); x.fillStyle = 'rgba(16,17,20,.86)'; x.fill(); x.fillStyle = '#f6f7f8'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s, px, py + .5); };
  function towns() { // near ones and large ones first
    const G = app.earth(), q = app.S.spot; if (!G.places) return; if (performance.now() - placesAt > 2000) { placesAt = performance.now(); places = G.places().map((o) => { const r = T.toPlace(q, o.lat, o.lon); return { n: r.km < 3 ? o.n : `${o.n} ${W.far(r.km)}`, km: r.km, v: E.dirOf(r.az, -Math.atan2(TOWER + r.km * r.km / 12742, r.km) * E.DEG), rank: r.km / [9, 12, 34, 90][o.size] }; }).filter((o) => o.rank < 1 && o.km > .4).sort((a, b) => a.rank - b.rank); }
    let n = 0; for (const o of places) { if (n > 13) break; const p = project(o.v); if (inView(p) && spot(o.n, p, 12.5 + 3 * Math.max(0, .6 - o.rank), 580, .9)) n++; }
  }
  function circles() { // at 30 and 60 degrees up, so that you can judge the height
    const a0 = azOf(B.f); x.lineWidth = 1; for (const up of cam ? [0, 30, 60] : [30, 60]) { x.strokeStyle = ink(up ? .14 : .5); x.beginPath(); let was = false; for (let k = -180; k <= 180; k += 4) { const p = project(E.dirOf(a0 + k, up)); if (p && inView(p, 300)) { x[was ? 'lineTo' : 'moveTo'](p[0], p[1]); was = true; } else was = false; } x.stroke(); }
  }
  function ground() { // what lies in which direction. It gives way to the names in the sky
    for (const [i, k] of WINDS.entries()) { const p = project(E.dirOf(i * 45, 0)); if (p && inView(p, 20) && p[1] > 60) badge(k, p[0], p[1] + 16, i % 2 ? 12 : 15); }
    if (!cam) towns(); for (const q of beyond) { const p = project(E.dirOf(q.az, 1.1)), b = p && project(E.dirOf(q.az, .1)); if (!b || !inView(p, 60) || !spot(q.n, [p[0], p[1] - 4], 12.5, 560, .82)) continue; x.beginPath(); x.moveTo(b[0], b[1]); x.lineTo(p[0], p[1] + 5); x.strokeStyle = ink(.55); x.lineWidth = 1; x.stroke(); }
    const p = project([0, 0, -1]); if (p && !cam) { disc(p, 9, day ? '#10151e' : '#fff'); disc(p, 7.2, day ? '#fff' : '#10151e'); disc(p, 5.4, YELLOW); } // you
  }
  function lights() { // Sun, Moon and bright planets
    for (const o of bodies) {
      const p = project(o.v); if (!p || !inView(p, 40)) continue; const r = o.name === 'Sun' ? 13 : o.name === 'Moon' ? 11 : 3;
      if (cam) { x.beginPath(); x.arc(p[0], p[1], r + 6, 0, 7); x.strokeStyle = '#fff'; x.lineWidth = 1.5; x.stroke(); } else if (o.name === 'Moon') moon(o, p, r); else disc(p, r, o.planet ? '#fff3cf' : '#fffdf4');
      name(NAMES[o.name], p, beside(o, r + 2), false, o.planet ? 40 : 90); mark(o, p, r);
    }
  }
  function moon(o, p, r) { // the part of it that shines, on its real side
    const s = E.dirOf(L.sun.az, L.sun.alt), q = project(unit(mix(o.v, s, .03))), k = o.r.lit; if (!q) return; x.save(); x.translate(p[0], p[1]); x.rotate(Math.atan2(q[1] - p[1], q[0] - p[0])); if (!day) { x.beginPath(); x.arc(0, 0, r, 0, 7); x.fillStyle = 'rgba(150,156,170,.22)'; x.fill(); }
    x.beginPath(); x.arc(0, 0, r, -Math.PI / 2, Math.PI / 2); x.ellipse(0, 0, Math.abs(1 - 2 * k) * r, r, 0, Math.PI / 2, -Math.PI / 2, k < .5); x.fillStyle = day ? 'rgba(255,255,255,.85)' : '#f1f0ea'; x.fill(); x.restore();
  }
  // Near is large and far away is small. A plane twice as far away is a little more than half as large, almost as for your eyes. On a large screen everything is larger, and two fingers bring it closer.
  const scale = (most) => E.clamp(Math.max(w, h) / 844, .8, 1.35) * E.clamp(cam ? zoom : Math.tan(33 * E.RAD) / Math.tan(fov * E.RAD / 2), .75, most), planeSize = (km) => E.clamp(112 * (7 / km) ** .85, 12, 150) * scale(2.2);
  // Every satellite is drawn as what it is, with a short tail so that you see where it flies.
  const sized = (km) => E.clamp(36 * (650 / km) ** .72, 9, 40);
  function satellites(t) {
    const there = []; for (const o of list) { const v = vecSat(o.i, t); if (v[2] < 0) continue; const p = project(v); if (p && inView(p, 30)) there.push([o, p, v]); }
    x.lineWidth = 1.3; x.lineCap = 'round'; for (const [from, to, a] of [[5200, 2600, .16], [2600, 0, .4]]) { x.beginPath(); for (const [o] of there) { const p = project(vecSat(o.i, t - from)), q = p && project(vecSat(o.i, t - to)); if (q && Math.hypot(p[0] - q[0], p[1] - q[1]) > .6) { x.moveTo(p[0], p[1]); x.lineTo(q[0], q[1]); } } x.strokeStyle = ink(a); x.stroke(); }
    for (const [o, p, v] of there) {
      const k = app.S.things[o.i], yes = sees(o), q = project(vecSat(o.i, t + 4000)), size = Math.max(sized(v[3]), o.st || yes ? 34 : 0) * big(k) * scale(1.5); x.globalAlpha = yes || o.st || same(o, got) ? 1 : E.clamp(1.2 - v[3] / 2900, .5, 1) * (day ? .7 : 1);
      if (!drawAbove(x, k, p[0], p[1], size, q ? Math.atan2(q[0] - p[0], p[1] - q[1]) : 0)) disc(p, 2, ink(.7)); x.globalAlpha = 1; if (o.st || yes) name(app.titleOf(o.i).title, p, beside(o, size / 2), yes, o.st ? 0 : 20); mark(o, p, size * .4, size);
    }
  }
  function planes(t) {
    flight = near(t); const low = (o) => { const g = o.r.ground; return -Math.atan2(TOWER + g * g / 12742, g) * E.DEG; };
    for (const o of flight) { // a thin line down to the place it flies over
      if (cam || o.r.km > 60 || o.r.alt < 1) continue; const a = project(o.v), b = project(E.dirOf(o.r.az, low(o))); if (!a || !b || (!inView(a, 40) && !inView(b, 40))) continue; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.strokeStyle = ink(.34); x.lineWidth = 1; x.stroke(); x.beginPath(); x.ellipse(b[0], b[1], 5, 2.2, 0, 0, 7); x.fillStyle = ink(.5); x.fill();
    }
    for (const o of flight.sort((a, b) => b.r.km - a.r.km)) {
      const p = project(o.v); if (!p) continue; const n = E.planeLook(o.p, new Date(t + 3000), app.S.spot), q = project(E.dirOf(n.az, n.alt)), k = planeThing(o.p), size = planeSize(o.r.km), top = project(E.dirOf(o.r.az, Math.min(89, o.r.alt + 2)));
      // low in the sky one sees it from the side, high up from below
      x.globalAlpha = same(o, got) ? 1 : E.clamp(1.25 - o.r.km / 200, .7, 1); // the air in between
      if (inView(p, 100) && !(o.r.alt < 38 ? drawPlane(x, k, p[0], p[1], size, o.r.track - o.r.az, top ? Math.atan2(top[0] - p[0], p[1] - top[1]) : 0) : drawBelow(x, k, p[0], p[1], size * .92, q ? Math.atan2(q[0] - p[0], p[1] - q[1]) : 0))) disc(p, 2.4, ink(.9)); x.globalAlpha = 1;
      const s = W.planeWords(o.p); if (o.r.km < (only ? 110 : 80)) name(s.line || s.flight, p, beside(o, size / 2), o.see.yes, 5 + o.r.km / 20, E.clamp(14.4 - o.r.km / 20, 10.5, 14)); mark(o, p, size * .3, size);
    }
  }
  // Where the one in the circle flies in the next minutes.
  let way = null; const flown = (m) => { // the exact path of a satellite, from the worker: points in the globe's own directions
    if (!way || way.key !== 'sat' + m.i) return; const q = app.S.spot, u = [q.c * q.sl, q.s, q.c * q.cl], n = [-q.s * q.sl, q.c, -q.s * q.cl], e = [q.cl, 0, -q.sl], p = []; for (let j = 0, k = m.v.length / 3; j < k; j++) { const v = [0, 1, 2].map((i) => m.v[j * 3 + i] - u[i]); p.push([m.t + (m.from + (m.to - m.from) * j / (k - 1)) * 60000, unit([dot(v, n), dot(v, e), dot(v, u)])]); } way.p = p;
  };
  function path(o, t) {
    const sat = o.kind === 'sat', key = o.kind + (sat ? o.i : o.hex); if (!way || way.key !== key) way = { key, at: 0, p: [] };
    if (Math.abs(t - way.at) > (sat ? 30000 : 2000)) { way.at = t; if (sat) app.track(o.i, t); else way.p = Array.from({ length: 16 }, (_, i) => { const r = E.planeLook(o.p, new Date(t + i * 8000), app.S.spot); return [t + i * 8000, E.dirOf(r.az, r.alt)]; }); }
    const yes = sees(o); x.lineWidth = 2; x.lineCap = 'butt'; let was = null; for (const [at, v] of way.p) { const p = v[2] > 0 ? project(v) : null, f = (at - t) / (sat ? 24e4 : 12e4); if (p && was && (inView(p, 200) || inView(was, 200))) { x.beginPath(); x.moveTo(was[0], was[1]); x.lineTo(p[0], p[1]); const a = f <= 0 ? .2 : .85 - f * .7; x.strokeStyle = yes ? `rgba(255,198,41,${a})` : ink(a * .7); x.stroke(); } was = p; }
  }
  // What does the circle take hold of? The height is right to a degree or two, but left and right is only as good as the compass. So what one can really see is also taken when it is a bit beside. What nobody can see has to be right inside.
  function pick() {
    const wide = E.clamp(unsure() * 1.2, 6, 13), a0 = azOf(B.f), h0 = altOf(B.f), c = [w / 2, h * mid()]; let best = null;
    for (const q of seen) {
      const o = q.o, yes = sees(o), v = where(o, app.now()), dh = (altOf(v) - h0) / 6, da = E.diff180(azOf(v), a0) * Math.cos((altOf(v) + h0) / 2 * E.RAD) / wide, px = Math.max(0, Math.hypot(q.p[0] - c[0], q.p[1] - c[1]) - q.r) / 40;
      let n = Math.min(dh * dh + da * da, px * px) + (o.kind === 'body' ? .15 : 0); if (!yes) { if (o.kind !== 'plane' && !o.st && !same(o, got) && speed > 14) continue; n = o.kind === 'plane' || o.st ? (dh * dh + da * da * 3) + .25 : px * px + .5 + (o.km > 9000 ? .15 : 0); if (n > 1.5) continue; } else if (n > 1.15) continue;
      if (same(o, got)) n -= .25; if (!best || n < best.n) best = { n, o, p: q.p };
    }
    return best;
  }
  // The way in: the map comes down to your street and then tilts up into the sky.
  const FLIGHT = 1500, down = () => (begun ? Math.min(1, (performance.now() - begun) / FLIGHT) : 1);
  function draw(t) {
    x.setTransform(d, 0, 0, d, 0, 0); if (!L || performance.now() - lastList > 1000) { lastList = performance.now(); if (app.S.k1) refresh(t); } if (!L) return; tags = []; seen = []; x.clearRect(0, 0, w, h); const fly = cam ? 1 : down(), a0 = E.clamp((fly - .5) / .4, 0, 1); if (cv.a !== a0) { cv.a = a0; box.style.setProperty('--in', a0); }
    const G = app.earth(); if (!cam) { if (G.sky) { const a = azOf(B.f), b = altOf(B.f), r0 = turn([0, 1, 0], a), u0 = cross(r0, B.f).map((v) => -v); G.gaze(a, b, -Math.atan2(dot(B.r, u0), dot(B.r, r0)) * E.DEG, far(), mid(), down(), B); } else backdrop(); }
    circles(); lights(); if (app.S.k1) { if (got && got.kind !== 'body') path(got, t); satellites(t); planes(t); } plates(); ground(); if (!app.S.k1) return;
    // the circle: on what somebody asked for, else on what is in the middle
    const c = [w / 2, h * mid()]; let at = null; if (target) { const o = find(target), p = o && project(where(o, t)); got = o; if (inView(p)) at = p; } else { const b = pick(); if (b && !same(b.o, got)) { snap = performance.now(); if (sees(b.o) && navigator.vibrate && sensor) navigator.vibrate(8); } got = b ? b.o : null; at = b && b.p; }
    const it = at && seen.find((q) => same(q.o, got)), [x1, y1] = at || c, to = [x1, y1, at ? E.clamp((it ? it.size : 40) * .56 + 4, 24, 80) : 31]; ring = ring ? ring.map((v, i) => v + (to[i] - v) * .3) : to; x.beginPath(); x.arc(ring[0], ring[1], ring[2] + (at ? 13 * Math.exp((snap - performance.now()) / 75) : 0), 0, 7); if (day && !cam) { x.strokeStyle = 'rgba(16,22,34,.35)'; x.lineWidth = at ? 5 : 3.4; x.stroke(); } x.strokeStyle = at ? YELLOW : '#fff'; x.lineWidth = at ? 2.8 : 1.6; x.stroke();
    if (target && got) aim(where(got, t));
  }
  const angle = (v) => { const p = project(v); return p ? Math.atan2(p[0] - w / 2, h * mid() - p[1]) : Math.atan2(dot(v, B.r), dot(v, B.u)); }; // 0: up, 90 degrees: to the right
  const free = (p) => !!p && p[0] > 8 && p[0] < w - 8 && p[1] > 62 && p[1] < (floor || h) - 6; // where nothing lies over the sky: under the buttons and over the words below
  function aim(v) { // an arrow to the thing you are looking for, until you see it
    if (free(project(v))) return; const c = [w / 2, h * mid()], R = 58; x.save(); x.translate(c[0], c[1]); x.rotate(angle(v)); x.beginPath(); x.moveTo(0, -R - 24); x.lineTo(19, -R + 8); x.lineTo(0, -R); x.lineTo(-19, -R + 8); x.closePath(); x.fillStyle = YELLOW; x.strokeStyle = 'rgba(0,0,0,.6)'; x.lineWidth = 2; x.stroke(); x.fill(); x.restore();
  }
  const steer = (v) => { const a = E.diff180(azOf(v), azOf(B.f)), up = altOf(v) - altOf(B.f), side = a * Math.cos(Math.max(0, Math.min(altOf(v), 80)) * E.RAD); return Math.abs(a) > 125 && altOf(v) < 70 ? tr('Turn around') : Math.abs(side) > 9 && Math.abs(side) > Math.abs(up) * .7 ? (a > 0 ? tr('Turn right') : tr('Turn left')) : Math.abs(up) > 9 ? (up > 0 ? tr('Higher') : tr('Lower')) : ''; };

  /* ---------- the words below ---------- */
  let quiet = 0, note = '', held = 0, heldKey = ''; const say = (m, ms) => { note = m; quiet = performance.now() + ms; lastWords = 0; };
  const show = (k, deg) => { if (pic.k !== k) { pic.k = k; pic.replaceChildren(...(k ? [inside(k, 104, 76)] : [])); } if (k && pic.firstChild.face) pic.firstChild.face(deg); };
  function describe(o, t) { // the card for one of them
    if (o.kind === 'plane') { const q = W.planeWords(o.p); set(t1, q.title); set(t2, tr('{0}, {1} high, {2} from you', route(o.p) || q.id, app.highWords(o.r.m / 1000), W.far(o.r.km))); set(t3, o.see.why); show(planeThing(o.p), o.r.track - o.r.az); }
    else if (o.kind === 'body') { set(t1, o.planet ? NAMES[o.name] : o.name === 'Sun' ? tr('The Sun') : tr('The Moon')); set(t2, o.planet ? tr('A planet, not a satellite. {0} from you.', W.far(o.r.km)) : tr('{0} from you.', W.far(o.r.km))); set(t3, o.name === 'Sun' ? tr('Never look into it') : o.yes ? tr('You can see it now') : tr('Clouds are in the way')); show(null); }
    else { const r = app.satHere(o.i, t); if (!r) return false; const q = app.titleOf(o.i), s = T.seeSat({ name: app.S.sats.names[o.i], alt: r.alt, az: r.az, km: r.km, lit: T.lit(sun, r.p), bright: o.bright }, L, T.veil(app.cloud(t)), new Date(t), app.S.spot); o.see = s; set(t1, q.title); set(t2, `${q.what} ${tr('{0} high, {1} from you.', app.highWords(r.high), W.far(r.km))}`); set(t3, app.said(s, t)); show(app.S.things[o.i]); }
    t3.className = sees(o) && o.name !== 'Sun' ? 'yes' : ''; open.disabled = o.kind === 'body'; card.classList.toggle('plain', o.kind === 'body'); return true;
  }
  function nothing(t) { // no plane near you, nothing to be seen: what to say then
    const s = app.S.planes, sats = () => app.next(t) || tr('Point at a satellite and you see what it is.'); if (only === 'sat') return [app.live() ? tr('No satellite can be seen right now') : tr('No satellite can be seen then'), sats()]; if (!app.live()) return only ? [tr('Planes are only shown live'), ''] : [tr('No satellite can be seen then'), sats()];
    if (s.state === 'off') return [tr('No signals from planes'), only ? tr('So none are shown, this page never guesses one. It tries again by itself.') : sats()]; if (s.state === 'wait' || Date.now() > s.till) return [tr('Listening for planes'), only ? '' : sats()];
    const one = only && app.planesNow(t)[0]; return [tr('No plane is near you right now'), only ? (one ? tr('The closest one is {0} away.', W.far(one.r.km)) : '') : sats()];
  }
  function sign(t) { // arrows to what can be seen now, like in an airport
    const yes = offers.some((q) => q.yes), [a, b] = offers.length ? [yes ? (app.live() ? tr('You can see now') : tr('You can see then')) : tr('Near you, but hidden'), ''] : nothing(t); set(head, a); set(text, b); text.hidden = !b;
    while (rows.children.length > offers.length) rows.lastChild.remove(); while (rows.children.length < offers.length) { const li = el('li'), b = el('button'), a = el('span', 'to'), m = el('span'), v = el('span', 'val'); a.append(app.arrow()); m.append(el('b'), el('span')); b.append(a, m, v); li.append(b); rows.append(li); }
    offers.forEach((q, i) => {
      const b = rows.children[i].firstChild, o = q.o, plane = o.kind === 'plane'; b.onclick = () => take(o); b.classList.toggle('no', !q.yes); set(b.children[1].firstChild, plane ? W.planeWords(o.p).title : app.titleOf(o.i).title);
      set(b.children[1].lastChild, !q.yes ? o.see.why : plane ? route(o.p) || W.planeWords(o.p).id : W.cap(o.see.how)); set(b.children[2], W.far(o.r.km));
    });
  }
  function words(t) {
    const a0 = azOf(B.f), al = altOf(B.f), now = performance.now(); set(dir, al > 80 ? tr('Straight up') : al < -70 ? tr('Straight down') : al < -4 ? W.cap(W.wind(a0)) : tr('{0}, {1}° up', W.cap(W.wind(a0)), Math.max(0, Math.round(al))));
    const doubt = sensor && !turned() ? (lost ? tr('Your phone has no compass: slide the view until it fits') : north.acc > 25 ? tr('Compass unsure: move your phone in an 8') : '') : '', other = doubt || app.later(t); then.hidden = !other; set(then.firstChild, other);
    undo.hidden = !sensor || !turned(); camB.hidden = !sensor || !(navigator.mediaDevices && navigator.mediaDevices.getUserMedia); const told = now < quiet ? note : '';
    let o = got; if (o) { const k = JSON.stringify([o.kind, o.i, o.hex, o.name]); if (k !== heldKey) { heldKey = k; held = now; } if (now - held > 700) last = { o, t: now }; else if (!sees(o) && !target && now - held < 250) o = null; } // what only flashes by isn't written out
    else if (sensor && last && now - last.t < (al < -6 ? 45000 : 500)) o = find(last.o) || (last.o.kind === 'plane' ? null : last.o); // taken down to read it, it stays
    floor = low.getBoundingClientRect().top; const v = target && got ? where(got, t) : null, go = v && !free(project(v)) ? steer(v) : '', m = told || go || (target && !got ? tr('It is out of sight now') : !o && al < -6 && sensor ? tr('Hold your phone up to the sky') : !o && !sensor ? tr('Drag to look around') : !target && o && !got && al < -6 ? tr('You pointed at') : ''); set(hint, m); hint.hidden = !m;
    if (o && app.S.k1 && describe(o, t)) { card.hidden = false; signs.hidden = true; off.hidden = !target; } else { card.hidden = true; signs.hidden = !app.S.k1; if (app.S.k1) sign(t); }
  }
  const arrows = () => { if (!signs.hidden) offers.forEach((q, i) => { const s = rows.children[i] && rows.children[i].querySelector('svg'); if (s) s.style.transform = `rotate(${(angle(where(q.o, app.now())) * E.DEG).toFixed(1)}deg)`; }); };
  function take(o) { target = { kind: o.kind, i: o.i, hex: o.hex, name: o.name }; got = o; lastWords = 0; if (!sensor) { const v = where(o, app.now()); glide = { az: azOf(v), alt: E.clamp(altOf(v), 2, 86) }; } }
  const letGo = () => { target = null; got = null; last = null; glide = null; lastWords = 0; };

  /* ---------- every picture ---------- */
  function loop(ts) {
    if (!isOpen) return; requestAnimationFrame(loop); if (ts - frame < 15) return; const dt = Math.min(.1, (ts - frame) / 1000); frame = ts;
    if (sensor) { const k = swing(), b = sensor.b, N = { r: turn(b.r, k), u: turn(b.u, k), f: turn(b.f, k) }; if (B) { const a = Math.acos(E.clamp(dot(B.f, N.f), -1, 1)) * E.DEG; speed += (a / dt * .25 - speed) * (1 - Math.exp(-dt * 12)); B = steady(B, N, E.clamp(.1 + a * .1, .1, .6)); } else B = N; az = azOf(B.f); alt = altOf(B.f); } // a hand trembles: small moves are smoothed, large ones followed at once
    else { if (glide) { const a = E.diff180(glide.az, az), b = glide.alt - alt; az = E.norm360(az + a * .14); alt += b * .14; if (Math.abs(a) + Math.abs(b) < .1) glide = null; } B = mapOf(); speed = 0; }
    const t = app.now(); draw(t); if (ts - lastWords > 160) { lastWords = ts; words(t); } arrows();
  }
  function steady(a, b, k) { const f = unit(mix(a.f, b.f, k)); let r = mix(a.r, b.r, k); const s = dot(r, f); r = unit(r.map((v, i) => v - f[i] * s)); const u = cross(f, r); return { r, f, u: dot(u, b.u) < 0 ? u.map((v) => -v) : u }; }

  /* ---------- the camera behind it ---------- */
  let films = 0;
  async function camera(on) {
    const mine = ++films; if (cam) { for (const q of cam.getTracks()) q.stop(); cam = null; video.srcObject = null; } video.hidden = true; box.classList.remove('live'); camB.textContent = tr('Camera'); if (!on) return;
    try {
      const c = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } }); if (!isOpen || mine !== films) { for (const q of c.getTracks()) q.stop(); return; } // closed, or tapped twice, while the browser asked
      cam = c; video.srcObject = c; video.hidden = false; await video.play().catch(() => {}); box.classList.add('live'); camB.textContent = tr('Camera off'); lastWords = 0;
    } catch { if (isOpen && mine === films) say(tr('The camera is switched off for this site.'), 4000); }
  }
  camB.onclick = () => { const on = !cam; app.keep.set('cam', on); camera(on); };

  /* ---------- fingers ---------- */
  const fingers = new Map(); let pinch = 0, tapped = null;
  const fit = () => { d = Math.min(3, devicePixelRatio || 1); w = innerWidth; h = innerHeight; cv.width = w * d; cv.height = h * d; };
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]); hold = { x: e.clientX, y: e.clientY, az, alt }; glide = null; tapped = fingers.size === 1 ? { x: e.clientX, y: e.clientY, t: performance.now() } : null; });
  cv.addEventListener('pointermove', (e) => {
    if (!hold || !fingers.has(e.pointerId)) return; const was = fingers.get(e.pointerId); if (tapped && Math.hypot(e.clientX - tapped.x, e.clientY - tapped.y) < 14) return; tapped = null; if (!W.inApp) clearTimeout(mute); fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size === 2) { const [a, b] = [...fingers.values()], q = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) { if (cam) zoom = E.clamp(zoom * q / pinch, .6, 1.8); else fov = E.clamp(fov * pinch / q, 20, 96); } pinch = q; return; }
    const k = E.DEG / far(), dx = e.clientX - was[0]; if (sensor) shift(-dx * k / Math.max(.25, Math.cos(alt * E.RAD))); // the phone holds the view. A finger can only turn it, for a compass that is wrong
    else { az = E.norm360(az - dx * k / Math.max(.2, Math.cos(E.clamp(alt, -80, 80) * E.RAD))); alt = E.clamp(alt + (e.clientY - was[1]) * k, -89, 89.9); }
  });
  const up = (e) => { fingers.delete(e.pointerId); pinch = 0; const [q] = fingers.values(); hold = q ? { x: q[0], y: q[1], az, alt } : null; wake(); if (e.type === 'pointerup' && tapped && performance.now() - tapped.t < 600) tap(tapped.x, tapped.y); tapped = null; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  function tap(px, py) { // on a thing in the sky: that one. Next to all of them: none.
    if (!L) return; let best = null; for (const q of seen) { const n = Math.hypot(q.p[0] - px, q.p[1] - py) - q.r * .6 - (sees(q.o) ? 16 : q.o.kind === 'plane' || q.o.st ? 12 : 0); if (n < 26 && (!best || n < best.n)) best = { n, o: q.o }; } if (best) take(best.o); else letGo();
  }
  undo.onclick = () => { lined = null; fix = 0; lastWords = 0; };
  function shut() {
    isOpen = false; if (sensor && turned() && app.S.spot) kept = { deg: sensor.own && lined !== null ? E.diff180(lined, (north.off ?? 0) + decl) : fix, t: Date.now(), spot: app.S.spot }; else kept = null;
    camera(false); sleep(); hold = glide = null; pinch = 0; fingers.clear(); box.hidden = true; listen(false); sensor = own = whole = null; since = 0; north.reset(); lined = null; lost = false; removeEventListener('resize', fit); document.documentElement.classList.remove('looking'); app.earth().stand(null); app.closed();
  }
  close.onclick = shut; off.onclick = letGo; open.onclick = () => { const o = got || (last && last.o); if (!o || o.kind === 'body') return; app.select(o.kind === 'plane' ? { kind: 'plane', hex: o.hex } : { kind: 'sat', i: o.i }, shut); };
  addEventListener('keydown', (e) => { if (isOpen && e.key === 'Escape' && !document.querySelector('dialog[open]')) { e.stopImmediatePropagation(); shut(); } }); // only this closes, not the card behind it

  return {
    open(o) {
      const k = app.keep.get('look-only', ''); choose((k === 'plane' || k === 'sat') && (!o || o.kind === k) ? k : ''); target = o ? { kind: o.kind, i: o.i, hex: o.hex } : null; isOpen = true; B = null; ring = null; got = last = way = null; L = null; speed = 0; quiet = 0; box.hidden = false; fit(); addEventListener('resize', fit); decl = app.declination(); const t = app.now(), s = app.S.spot; beyond = behindHorizon(s).map((q) => ({ ...q, n: `${town(q.n)} ${W.far(q.km)}` })); places = []; placesAt = 0;
      fix = kept && Date.now() - kept.t < 9e5 && Math.abs(kept.spot.lat - s.lat) < .003 && Math.abs(kept.spot.lon - s.lon) < .004 ? kept.deg : 0; ask(); wake(); if (app.keep.get('cam', false) && navigator.mediaDevices) camera(true); // all of them must be called straight from the tap
      document.documentElement.classList.add('looking'); app.earth().stand({ lat: s.lat, lon: s.lon, high: TOWER }); begun = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : performance.now();
      az = s.lat >= 0 ? 180 : 0; alt = 24; if (app.S.k1) { refresh(t); flight = near(t); const q = (target && find(target)) || (offers[0] && offers[0].o); if (q) { const v = where(q, t); az = azOf(v); alt = E.clamp(altOf(v), 5, 85); } } // without sensors it starts at what was asked for, or at the best there is
      requestAnimationFrame(loop);
    },
    flown, get isOpen() { return isOpen; }, get awake() { return !!awake && !awake.released; }, close: shut, focus() { close.focus({ preventScroll: true }); }, feel, camera, view: () => ({ az, alt, fov }), aimAt(a, b, f) { glide = null; az = a; alt = b; if (f) fov = f; },
    state: () => ({ only, got: got && { kind: got.kind, i: got.i, hex: got.hex, name: got.name }, target, lined, fix, off: north.off, acc: north.acc, seen: seen.map((q) => ({ kind: q.o.kind, i: q.o.i, hex: q.o.hex, name: q.o.name, x: q.p[0], y: q.p[1], size: q.size, yes: sees(q.o) })), offers: offers.map((q) => ({ kind: q.o.kind, i: q.o.i, hex: q.o.hex, yes: q.yes })), cam: !!cam }), spotOf: (a, b) => project(E.dirOf(a, b)),
  };
}
