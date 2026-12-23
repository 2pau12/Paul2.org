// Looking up: hold the phone to the sky, or drag on a computer, and see what is flying exactly there.
import * as E from './engine.js';
import * as W from './words.js';
import * as T from './truth.js';
import { big, drawAbove, drawPlane, inside, planeThing } from './things.js';
import { route } from './flight.js';

const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const set = (e, x) => { if (e.textContent !== x) e.textContent = x; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mix = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f), rgb = (c, a = 1) => `rgba(${c.map(Math.round).join(',')},${a})`;

/* ---------- which way does the phone point? ---------- */
// From the phone's own angles to three directions (x north, y east, z up): right, up and forward of the screen.
export function basisOf(alpha, beta, gamma, screen = 0) {
  const a = alpha * E.RAD, b = beta * E.RAD, g = gamma * E.RAD, cA = Math.cos(a), sA = Math.sin(a), cB = Math.cos(b), sB = Math.sin(b), cG = Math.cos(g), sG = Math.sin(g);
  let r = [cG * sA + cA * sB * sG, cA * cG - sA * sB * sG, -cB * sG], u = [cA * cB, -cB * sA, sB]; const f = [-(sA * sG - cA * cG * sB), -(cG * sA * sB + cA * sG), -(cB * cG)];
  if (screen) { const s = screen * E.RAD, c = Math.cos(s), n = Math.sin(s), R = r, U = u; r = R.map((v, i) => v * c + U[i] * n); u = U.map((v, i) => v * c - R[i] * n); } // screen turned on its side
  return { r, u, f };
}
export const turn = (v, deg) => { const c = Math.cos(deg * E.RAD), s = Math.sin(deg * E.RAD); return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]]; }; // clockwise seen from above
// An iPhone's angles start anywhere; its compass says how far they have to be turned so that north is north.
// The compass means the top of the phone, or its back once it stands up. Tilted towards you both differ by half a turn,
// so the answer that fits the turn known so far is taken. The first ones come while you still read the screen, where both agree.
export function northOf(old, heading, { u, f }) { // old: { off, n } or null
  const az = (v) => E.norm360(Math.atan2(v[1], v[0]) * E.DEG), flat = (v) => Math.hypot(v[0], v[1]), top = E.norm360(heading - az(u)), back = E.norm360(heading - az(f));
  if (!old) return { off: Math.abs(u[2]) < .75 ? top : back, n: 1 };
  const a = Math.abs(E.diff180(top, old.off)), b = Math.abs(E.diff180(back, old.off)), [w, k, d] = a <= b ? [top, flat(u), a] : [back, flat(f), b]; if (k < .3) return old; // too steep to tell
  if (d > 70 && u[2] > .2 && u[2] < .9 && f[2] < 0) return (old.far = (old.far || 0) + 1) > 40 ? { off: top, n: 1 } : old; // it was wrong from the start: begin again
  return { off: E.norm360(old.off + E.diff180(w, old.off) * Math.max(.008, 1 / (old.n + 1)) * k), n: old.n + 1 };
}
// Until the compass has found itself it says nothing but zeros, or it says that it only guesses (an accuracy below 0). The first good answer replaces all guesses.
export function hear(old, heading, accuracy, turned) { // old: what northOf said last, and if that was good
  if (!heading && !accuracy) return old; const good = !(accuracy < 0); if (old && old.good && !good) return old;
  if (old && !old.good && good) old = turned.f[2] > 0 ? { off: old.off, n: 0 } : null; // held up already: then the guess still helps to tell the top from the back
  return Object.assign(northOf(old, heading, turned), { good });
}

/* ---------- the colour of the sky for the height of the Sun ---------- */
const SKY = [[-18, [6, 9, 17], [27, 32, 45]], [-12, [8, 12, 24], [34, 41, 58]], [-7, [13, 21, 42], [70, 74, 96]], [-3, [29, 50, 92], [186, 142, 112]], [0, [48, 86, 142], [226, 176, 132]], [6, [56, 112, 182], [190, 205, 214]], [20, [44, 110, 190], [168, 203, 230]], [90, [36, 100, 184], [160, 200, 232]]];
function skyFor(alt) { let i = 0; while (i < SKY.length - 2 && alt > SKY[i + 1][0]) i++; const f = E.clamp((alt - SKY[i][0]) / (SKY[i + 1][0] - SKY[i][0]), 0, 1); return { top: mix(SKY[i][1], SKY[i + 1][1], f), low: mix(SKY[i][2], SKY[i + 1][2], f) }; }

export function makeLook(app) { // app: { S, now, overNow, satHere, planesNow, titleOf, select, stations, cloud, live }
  const box = el('div', 'look'), cv = el('canvas'), x = cv.getContext('2d'), close = el('button', 'pill', 'Close'), dir = el('p', 'where'), then = el('p', 'then'), card = el('button', 'got'), t1 = el('b'), t2 = el('span'), t3 = el('em'), pic = el('span', 'pic'), hint = el('p', 'hint'), fixB = el('button', 'pill fix', 'Line it up'), camB = el('button', 'pill cam', 'Camera'), video = el('video');
  box.hidden = true; close.type = card.type = fixB.type = 'button'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Look up'); card.append(t1, t2, t3, pic); video.muted = true; video.playsInline = true; video.setAttribute('playsinline', ''); video.hidden = true; camB.type = 'button'; const tools = el('div', 'tools'); tools.append(camB, fixB); then.append(el('span', 'yes')); box.append(video, cv, close, tools, dir, then, hint, card); document.body.append(box);
  let w = 0, h = 0, d = 1, fov = 62, B = null, az = 180, alt = 38, open = false, target = null, sensor = null, north = null, lost = false, fix = 0, abs = false, acc = null, decl = 0, frame = 0, hold = null, got = null, lock = null, moon = null, flight = null, lastList = 0, list = [], L = null, sun = null;
  const mapOf = () => { const r = turn([0, 1, 0], az), f = E.dirOf(az, alt), u = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]]; return { r, u: u[2] < 0 ? u.map((v) => -v) : u, f }; };
  // Drawn sky: a gentle fisheye. Over the camera: straight lines, as the lens sees them.
  const LENS = 65; let cam = null, zoom = 1; const mid = () => (cam ? h / 2 : h * .46);
  const lens = () => { const a = video.videoWidth || 9, b = video.videoHeight || 16, k = Math.max(w / a, h / b); return Math.max(a, b) * k / 2 / Math.tan(LENS * E.RAD / 2) * zoom; };
  const project = (v) => { const z = dot(v, B.f); if (z < (cam ? .08 : -.35)) return null; const k = cam ? lens() / z : 2 / (1 + z) * (h / 2 / (2 * Math.tan(fov * E.RAD / 4))); return [w / 2 + dot(v, B.r) * k, mid() - dot(v, B.u) * k, z]; };
  const back = (px, py) => { const s = h / 2 / (2 * Math.tan(fov * E.RAD / 4)), a = (px - w / 2) / s, b = (h * .46 - py) / s, q = (a * a + b * b) / 4, z = (1 - q) / (1 + q), k = (1 + z) / 2; return [0, 1, 2].map((i) => B.r[i] * a * k + B.u[i] * b * k + B.f[i] * z); };

  /* ----- sensors ----- */
  function feel(e) {
    if (e.alpha === null || e.beta === null) return; if (e.type === 'deviceorientation' && abs) return; if (e.type === 'deviceorientationabsolute') abs = true;
    const s = (screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0, b = basisOf(e.alpha, e.beta, e.gamma, s), flat = basisOf(e.alpha, e.beta, e.gamma);
    if (typeof e.webkitCompassHeading === 'number' && e.webkitCompassHeading >= 0) { // iPhone: angles start anywhere, the compass says where north is
      const h = e.webkitCompassHeading, q = e.webkitCompassAccuracy; acc = q < 0 || (!h && !q) ? 99 : q; north = hear(north, h, q, flat);
    } else { north ||= { off: 0, n: 1 }; lost = !(abs || e.absolute); }
    sensor = { b, t: performance.now() };
  }
  let quiet = 0; const say = (m, ms) => { set(hint, m); card.hidden = true; hint.hidden = false; quiet = performance.now() + ms; };
  async function ask() { // iPhones ask first, and only right after a tap
    const D = window.DeviceOrientationEvent; if (!D) return false;
    listen(true); if (typeof D.requestPermission !== 'function') return true;
    let said; try { said = await D.requestPermission(true); } catch { return false; } if (!open) return false;
    if (said === 'granted') { listen(false); listen(true); return true; } // from here on some browsers send something, but only to those who begin to listen now
    if (said === 'denied' && matchMedia('(pointer: coarse)').matches) say(W.apple ? 'You said no to motion, so drag to look around. To be asked again, close your browser completely and open this page anew.' : 'Your browser keeps motion switched off for this page, so drag to look around. You can allow it in its settings for this page.', 8000);
    return false;
  }
  const listen = (on) => { for (const k of ['deviceorientationabsolute', 'deviceorientation']) window[on ? 'addEventListener' : 'removeEventListener'](k, feel); };

  // Nobody touches a phone that points at the sky, and after half a minute it would go dark. So the screen stays on while this is open.
  let awake = null, asking = false; const sleep = () => { if (awake) awake.release(); awake = null; };
  async function wake() { if (!open || asking || document.hidden || !navigator.wakeLock || (awake && !awake.released)) return; asking = true; try { awake = await navigator.wakeLock.request('screen'); if (!open) sleep(); } catch { /* the phone saves its power */ } asking = false; }
  document.addEventListener('visibilitychange', wake); // it is taken back whenever the page is out of sight

  /* ----- everything there is to draw ----- */
  function refresh(t) {
    const S = app.S, date = new Date(t); L = T.light(date, S.spot, 'town'); sun = T.sunFixed(date); moon = L.moon; const v = T.veil(app.cloud(t)), out = [];
    for (const o of app.overNow(t)) {
      const fl = S.sats.flag[o.i], st = app.stations().includes(o.i), bright = !!(fl & 128) || st || S.rows.some((q) => q.i === o.i); if ((fl & 127) === 1 && !st) continue; const r = bright || (target && target.i === o.i) ? app.satHere(o.i, t) : null;
      out.push({ kind: 'sat', i: o.i, st, bright, lit: r ? T.lit(sun, r.p) : true, see: r ? T.seeSat({ name: S.sats.names[o.i], alt: r.alt, az: r.az, km: r.km, lit: T.lit(sun, r.p), bright }, L, v, date, S.spot) : null });
    }
    list = out;
  }
  const vecSat = (i, t) => { const S = app.S, a = S.k0.e, b = S.k1.e, f = (t - S.k0.t) / (S.k1.t - S.k0.t), k = i * 3, q = S.spot, X = a[k] + (b[k] - a[k]) * f - q.ecef[0], Y = a[k + 1] + (b[k + 1] - a[k + 1]) * f - q.ecef[1], Z = a[k + 2] + (b[k + 2] - a[k + 2]) * f - q.ecef[2], n = -q.s * q.cl * X - q.s * q.sl * Y + q.c * Z, e = -q.sl * X + q.cl * Y, u = q.c * q.cl * X + q.c * q.sl * Y + q.s * Z, l = Math.hypot(n, e, u); return [n / l, e / l, u / l, l]; };
  const label = (s, px, py, o = {}) => { x.font = `${o.w || 600} ${o.size || 14}px Archivo, sans-serif`; x.textAlign = o.align || 'left'; x.textBaseline = 'middle'; x.lineWidth = 3.5; x.lineJoin = 'round'; x.strokeStyle = o.halo || 'rgba(0,0,0,.55)'; x.strokeText(s, px, py); x.fillStyle = o.color || '#fff'; x.fillText(s, px, py); };
  // A name next to its thing: on the other side when the edge of the screen is close, and not over another name.
  let names = [];
  const beside = (s, p, gap, o = {}) => {
    if (p[0] < -6 || p[0] > w + 6) return; // the thing itself is out of sight
    x.font = `${o.w || 600} ${o.size || 14}px Archivo, sans-serif`; const n = x.measureText(s).width, left = p[0] + gap + n > w - 8 && p[0] - gap - n > 8, a = left ? p[0] - gap - n : p[0] + gap, b = [a - 3, p[1] - 9, a + n + 3, p[1] + 9];
    if (names.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) return; names.push(b); label(s, a, p[1], o);
  };
  function draw() {
    const S = app.S, t = app.now(); x.setTransform(d, 0, 0, d, 0, 0); if (!L || performance.now() - lastList > 1000) { lastList = performance.now(); if (S.k1) refresh(t); } if (!L) return;
    const sk = skyFor(L.sun.alt), n = 26, g = x.createLinearGradient(0, 0, 0, h), ground = [6, 6, 7];
    if (cam) x.clearRect(0, 0, w, h); else for (let i = 0; i <= n; i++) { const v = back(w / 2, h * i / n), a = Math.asin(E.clamp(v[2], -1, 1)) * E.DEG; g.addColorStop(i / n, rgb(mix(sk.low, sk.top, E.clamp(Math.max(0, a) / 62, 0, 1) ** .62))); }
    if (!cam) { x.fillStyle = g; x.fillRect(0, 0, w, h); }
    // circles at 30 and 60 degrees up, so that you can judge the height
    const a0 = Math.atan2(B.f[1], B.f[0]) * E.DEG; x.lineWidth = 1; x.strokeStyle = 'rgba(255,255,255,.13)';
    names = []; for (const up of [30, 60]) {
      x.beginPath(); let was = false; for (let k = -180; k <= 180; k += 5) { const p = project(E.dirOf(a0 + k, up)); if (p && p[2] > .15) { x[was ? 'lineTo' : 'moveTo'](p[0], p[1]); was = true; } else was = false; } x.stroke();
      let q = null; for (let k = 0; k < 120; k += .5) { const p = project(E.dirOf(a0 + k, up)); if (!p || p[2] < .15 || p[0] > w - 24) break; q = p; } if (q && q[0] > w * .6 && q[1] > 70) label(up + '°', q[0], q[1] - 9, { align: 'center', w: 500, size: 12, color: 'rgba(255,255,255,.5)', halo: 'rgba(0,0,0,0)' }); // the number at the right edge
    }
    // the ground
    const pts = []; for (let k = -100; k <= 100; k += 4) { const p = project(E.dirOf(a0 + k, 0)); if (p) pts.push(p); } if (pts.length > 1) { x.beginPath(); const below = project(E.dirOf(a0, -40)) || [w / 2, h * 3]; pts.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0], p[1])); const s = Math.sign((below[1] - pts[pts.length >> 1][1]) || 1) * h * 4; x.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1] + s); x.lineTo(pts[0][0], pts[0][1] + s); x.closePath(); x.fillStyle = rgb(ground); if (!cam) x.fill(); x.beginPath(); pts.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0], p[1])); x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = 1; x.stroke(); }
    for (const [k, a] of [['N', 0], ['north-east', 45], ['E', 90], ['south-east', 135], ['S', 180], ['south-west', 225], ['W', 270], ['north-west', 315]]) { const p = project(E.dirOf(a, 0)); if (p && p[2] > .3) label(k, p[0], p[1] + (k.length > 1 ? 17 : 21), { align: 'center', size: k.length > 1 ? 13 : 20, w: k.length > 1 ? 500 : 680, halo: rgb(ground, .9), color: k.length > 1 ? '#a6a7ac' : '#fff' }); }
    // Moon and Sun help to line things up
    if (moon && moon.alt > -1) { const p = project(E.dirOf(moon.az, moon.alt)); if (p) { x.beginPath(); x.arc(p[0], p[1], 9, 0, 7); x.fillStyle = `rgba(238,238,232,${.25 + .75 * moon.lit})`; x.fill(); beside('Moon', p, 15, { w: 480, size: 13, color: '#dddcd6' }); } }
    if (L.sun.alt > -1) { const p = project(E.dirOf(L.sun.az, L.sun.alt)); if (p) { x.beginPath(); x.arc(p[0], p[1], 14, 0, 7); x.fillStyle = '#fff'; x.fill(); beside('Sun', p, 21, { w: 480, size: 13 }); } }
    if (!S.k1) return; const c0 = [w / 2, mid()], day = L.sun.alt > -2; let best = null; const near = (p, o, r, plus = 0) => { const q = Math.hypot(p[0] - c0[0], p[1] - c0[1]) - r; if (q < 46 && (!best || q - plus < best.q)) best = { q: q - plus, o, p }; }; // plus: a plane next to a faint dot is what you mean
    for (const [from, to, dim] of [[4200, 2100, .3], [2100, 0, .75]]) { // short fading tails, so that you see where they fly
      x.beginPath(); for (const o of list) { if (o.bright) continue; const v = vecSat(o.i, t - from); if (v[2] < 0) continue; const p = project(v), q = p && project(vecSat(o.i, t - to)); if (!q || q[0] < -30 || q[1] < -30 || q[0] > w + 30 || q[1] > h + 30) continue; const l = Math.hypot(p[0] - q[0], p[1] - q[1]); if (l > .5 && l < 90) { x.moveTo(p[0], p[1]); x.lineTo(q[0], q[1]); } } x.lineWidth = 1.2; x.strokeStyle = `rgba(222,227,238,${.55 * dim})`; x.stroke();
    }
    // Far down in the sky they are dots. What is over your head, or bright, is drawn as what it is.
    const turnOf = (i, p) => { const q = project(vecSat(i, t + 6000)); return q ? Math.atan2(q[0] - p[0], p[1] - q[1]) : 0; }, over = [];
    x.beginPath(); for (const o of list) { if (o.bright) continue; const v = vecSat(o.i, t); if (v[2] < 0) continue; const p = project(v); if (!p || p[0] < -20 || p[1] < -20 || p[0] > w + 20 || p[1] > h + 20) continue; if (v[2] >= Math.SQRT1_2) { over.push([o, p]); near(p, o, 8, 6); continue; } x.moveTo(p[0] + 1.5, p[1]); x.arc(p[0], p[1], 1.5, 0, 7); near(p, o, 0); } x.fillStyle = day ? 'rgba(255,255,255,.7)' : 'rgba(214,220,232,.5)'; x.fill(); for (const [o, p] of over) if (!drawAbove(x, S.things[o.i], p[0], p[1], 30 * big(S.things[o.i]), turnOf(o.i, p))) { x.beginPath(); x.arc(p[0], p[1], 1.8, 0, 7); x.fill(); }
    for (const o of list) if (o.bright) { const v = vecSat(o.i, t); if (v[2] < 0) continue; const p = project(v); if (!p) continue; const yes = o.see && o.see.yes, col = yes ? '#ffc629' : '#fff', k = S.things[o.i], size = (o.st || yes || v[2] >= Math.SQRT1_2 ? 34 : 0) * big(k);
      if (!size || !drawAbove(x, k, p[0], p[1], size, turnOf(o.i, p))) { x.beginPath(); x.arc(p[0], p[1], yes ? 4 : 2.4, 0, 7); x.fillStyle = yes ? col : 'rgba(255,255,255,.85)'; x.fill(); } if (o.st || yes) beside(app.titleOf(o.i).title, p, size / 2 + 5, { color: col }); near(p, o, o.st ? 30 : yes ? 16 : 4, o.st ? 50 : yes ? 30 : 8); }
    flight = app.planesNow(t); const cl = T.veil(app.cloud(t)); for (const o of flight) { const p = project(E.dirOf(o.r.az, o.r.alt)); if (!p) continue; const n2 = E.planeLook(o.p, new Date(t + 5000), S.spot), q = project(E.dirOf(n2.az, n2.alt)), a = q ? Math.atan2(q[0] - p[0], p[1] - q[1]) : 0, see = T.seePlane({ alt: o.r.alt, km: o.r.km, m: o.r.m }, L, cl); o.see = see; o.kind = 'plane'; const k = planeThing(o.p), size = E.clamp(74 - o.r.km * .5, 26, 74), top = project(E.dirOf(o.r.az, Math.min(89, o.r.alt + 2)));
      // low in the sky one sees it from the side, high up from below
      if (!(o.r.alt < 38 ? drawPlane(x, k, p[0], p[1], size, (o.p.track || 0) - o.r.az, top ? Math.atan2(top[0] - p[0], p[1] - top[1]) : 0) : drawAbove(x, k, p[0], p[1], size * .8, a))) { x.beginPath(); x.arc(p[0], p[1], 2.4, 0, 7); x.fillStyle = '#fff'; x.fill(); } if (o.r.km < 60) beside(W.planeWords(o.p).flight, p, size / 2 + 5, { color: see.yes ? '#ffc629' : '#fff' }); near(p, o, 26, 50); }
    // the circle in the middle takes hold of what is closest
    const to = best ? best.p : c0; lock = lock ? [lock[0] + (to[0] - lock[0]) * .3, lock[1] + (to[1] - lock[1]) * .3] : [...to]; x.beginPath(); x.arc(lock[0], lock[1], best ? 25 : 31, 0, 7); x.strokeStyle = best ? '#ffc629' : 'rgba(255,255,255,.75)'; x.lineWidth = best ? 2 : 1.4; x.stroke(); got = best ? best.o : null;
    if (target) aim(t);
  }
  function aim(t) { // an arrow to the thing you are looking for
    let v = null; if (target.kind === 'sat') v = vecSat(target.i, t); else if (target.kind === 'plane') { const o = flight.find((q) => q.p.hex === target.hex); v = o && E.dirOf(o.r.az, o.r.alt); } if (!v) return; const p = project(v), c = [w / 2, mid()]; if (p && Math.hypot(p[0] - c[0], p[1] - c[1]) < 60) return;
    let a; if (p) a = Math.atan2(p[1] - c[1], p[0] - c[0]); else a = Math.atan2(-dot(v, B.u), dot(v, B.r)); const R = 92; x.save(); x.translate(c[0] + Math.cos(a) * R, c[1] + Math.sin(a) * R); x.rotate(a); x.beginPath(); x.moveTo(20, 0); x.lineTo(-9, -13); x.lineTo(-3, 0); x.lineTo(-9, 13); x.closePath(); x.fillStyle = '#ffc629'; x.strokeStyle = 'rgba(0,0,0,.6)'; x.lineWidth = 2; x.stroke(); x.fill(); x.restore();
  }
  const show = (k, deg) => { if (pic.k !== k) { pic.k = k; pic.replaceChildren(inside(k, 104, 76)); } if (pic.firstChild.face) pic.firstChild.face(deg); };
  function words(t) {
    const f = B.f, az0 = E.norm360(Math.atan2(f[1], f[0]) * E.DEG), al = Math.asin(E.clamp(f[2], -1, 1)) * E.DEG; set(dir, al > 80 ? 'Straight up' : `${W.cap(E.wind(az0))}, ${al < 0 ? 'below the horizon' : Math.round(al) + '° up'}`); const other = app.later(t); then.hidden = !other; set(then.firstChild, other);
    fixB.hidden = !sensor; camB.hidden = !sensor || !(navigator.mediaDevices && navigator.mediaDevices.getUserMedia); if (performance.now() < quiet) return;
    if (fixing) { card.hidden = true; hint.hidden = false; set(hint, 'Drag sideways until the Sun, the Moon or a plane is where you really see it'); return; }
    if (got && app.S.k1) {
      if (got.kind === 'plane') { const q = W.planeWords(got.p); set(t1, q.title); set(t2, `${route(got.p) || `Flight ${q.flight}`}, ${app.highWords(got.r.m / 1000)} high, ${W.far(got.r.km)} from you`); set(t3, got.see.why); t3.className = got.see.yes ? 'yes' : ''; show(planeThing(got.p), (got.p.track || 0) - got.r.az); }
      else { const r = app.satHere(got.i, t); if (r) { const q = app.titleOf(got.i), date = new Date(t), s = T.seeSat({ name: app.S.sats.names[got.i], alt: r.alt, az: r.az, km: r.km, lit: T.lit(sun, r.p), bright: got.bright }, L, T.veil(app.cloud(t)), date, app.S.spot); set(t1, q.title); set(t2, `${q.what} ${app.highWords(r.high)} high, ${W.far(r.km)} from you.`); set(t3, app.said(s, t)); t3.className = s.yes ? 'yes' : ''; show(app.S.things[got.i]); } }
      card.hidden = false; hint.hidden = true;
    } else { card.hidden = true; hint.hidden = false; set(hint, target ? 'Follow the arrow' : sensor ? (acc > 30 ? 'The compass is unsure. Move your phone in a figure of eight.' : lost ? "Your phone doesn't say where north is. Tap Line it up." : 'Move the circle onto one of them') : matchMedia('(pointer: coarse)').matches ? 'Drag to look around' : 'Drag to look around, scroll to zoom'); }
  }
  let lastWords = 0;
  function loop(ts) {
    if (!open) return; requestAnimationFrame(loop); if (ts - frame < 15) return; frame = ts;
    if (sensor && !(hold && !fixing)) { const k = (north ? north.off : 0) + decl + fix, b = sensor.b; const N = { r: turn(b.r, k), u: turn(b.u, k), f: turn(b.f, k) }; B = B ? steady(B, N, .35) : N; az = E.norm360(Math.atan2(B.f[1], B.f[0]) * E.DEG); alt = Math.asin(E.clamp(B.f[2], -1, 1)) * E.DEG; } else if (!sensor) B = mapOf();
    draw(); if (ts - lastWords > 160) { lastWords = ts; words(app.now()); }
  }
  const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((q) => q / l); };
  function steady(a, b, k) { const f = unit(mix(a.f, b.f, k)); let r = mix(a.r, b.r, k); const s = dot(r, f); r = unit(r.map((v, i) => v - f[i] * s)); const u = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]]; return { r, f, u: dot(u, b.u) < 0 ? u.map((v) => -v) : u }; }
  let fixing = false, pinch = 0; const fingers = new Map();
  function fit() { d = Math.min(3, devicePixelRatio || 1); w = innerWidth; h = innerHeight; cv.width = w * d; cv.height = h * d; }
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]); hold = { x: e.clientX, y: e.clientY, az, alt, fix }; });
  cv.addEventListener('pointermove', (e) => {
    if (!hold || !fingers.has(e.pointerId)) return; fingers.set(e.pointerId, [e.clientX, e.clientY]); if (fingers.size === 2) { const [a, b] = [...fingers.values()], q = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) { if (cam) zoom = E.clamp(zoom * q / pinch, .6, 1.8); else fov = E.clamp(fov * pinch / q, 14, 110); } pinch = q; return; }
    const k = cam ? E.DEG / lens() : fov / h, dx = (e.clientX - hold.x) * k, dy = (e.clientY - hold.y) * k; if (sensor) { if (fixing) fix = hold.fix - dx / Math.max(.25, Math.cos(alt * E.RAD)); } else { az = E.norm360(hold.az - dx / Math.max(.2, Math.cos(E.clamp(alt, -80, 80) * E.RAD))); alt = E.clamp(hold.alt + dy, -12, 89.9); }
  });
  const up = (e) => { fingers.delete(e.pointerId); pinch = 0; const [q] = fingers.values(); hold = q ? { x: q[0], y: q[1], az, alt, fix } : null; wake(); }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); // after two fingers the one that stays goes on from where it is
  cv.addEventListener('wheel', (e) => { e.preventDefault(); fov = E.clamp(fov * Math.exp(e.deltaY * .0012), 14, 110); }, { passive: false });
  fixB.onclick = () => { fixing = !fixing; fixB.textContent = fixing ? 'Done' : 'Line it up'; box.classList.toggle('fixing', fixing); lastWords = 0; };
  let films = 0;
  async function camera(on) {
    const mine = ++films; if (cam) { for (const q of cam.getTracks()) q.stop(); cam = null; video.srcObject = null; } video.hidden = true; box.classList.remove('live'); camB.textContent = 'Camera'; if (!on) return;
    try {
      const c = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } }); if (!open || mine !== films) { for (const q of c.getTracks()) q.stop(); return; } // closed, or tapped twice, while the browser asked
      cam = c; video.srcObject = c; video.hidden = false; await video.play().catch(() => {}); box.classList.add('live'); camB.textContent = 'Camera off';
    } catch { if (open && mine === films) say('The camera is switched off for this site.', 4000); }
  }
  camB.onclick = () => camera(!cam);
  function shut() { open = false; camera(false); sleep(); if (fixing) fixB.onclick(); hold = null; pinch = 0; fingers.clear(); box.hidden = true; listen(false); sensor = null; north = null; lost = false; abs = false; removeEventListener('resize', fit); app.closed(); }
  close.onclick = shut; card.onclick = () => { const o = got; if (!o) return; shut(); app.select(o.kind === 'plane' ? { kind: 'plane', hex: o.p.hex } : { kind: 'sat', i: o.i }, true); };
  addEventListener('keydown', (e) => {
    if (!open) return; if (e.key === 'Escape') { e.stopImmediatePropagation(); return shut(); } // only this closes, not the card behind it
    const s = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, 6], ArrowDown: [0, -6] }[e.key]; if (s) { az = E.norm360(az + s[0]); alt = E.clamp(alt + s[1], -12, 89.9); }
  });
  // Without sensors it starts at something you can see right now, else at the highest plane or a space station.
  function first(t) {
    if (!app.S.k1) return null; refresh(t); const cl = T.veil(app.cloud(t)), c = [];
    for (const o of app.planesNow(t)) if (o.r.alt > 4) c.push({ az: o.r.az, alt: o.r.alt, w: (T.seePlane({ alt: o.r.alt, km: o.r.km, m: o.r.m }, L, cl).yes ? 300 : 100) + o.r.alt });
    for (const o of list) if (o.bright) { const r = app.satHere(o.i, t); if (r && r.alt > 10) c.push({ az: r.az, alt: r.alt, w: (o.see && o.see.yes ? 200 : 0) + (o.st ? 150 : 0) + r.alt }); }
    return c.sort((a, b) => b.w - a.w)[0] || null;
  }
  return {
    open(o) {
      target = o || null; open = true; B = null; lock = null; got = null; fix = 0; L = null; box.hidden = false; fit(); addEventListener('resize', fit); decl = app.declination(); ask(); wake(); const t = app.now(); // both must be called straight from the tap
      if (o && o.kind === 'sat') { const r = app.satHere(o.i, t); if (r) { az = r.az; alt = E.clamp(r.alt, 5, 85); } } else if (o && o.kind === 'plane') { const q = app.planesNow(t).find((p) => p.p.hex === o.hex); if (q) { az = q.r.az; alt = E.clamp(q.r.alt, 5, 85); } } else { const b = first(t); az = b ? b.az : app.S.spot.lat >= 0 ? 180 : 0; alt = b ? E.clamp(b.alt, 8, 85) : 38; }
      requestAnimationFrame(loop);
    },
    aimAt(a, b, f) { az = a; alt = b; if (f) fov = f; }, get isOpen() { return open; }, view: () => ({ az, alt, fov }), get awake() { return !!awake && !awake.released; }, close: shut, focus() { close.focus({ preventScroll: true }); }, feel, camera,
  };
}
