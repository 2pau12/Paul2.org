// The page: what is flying over this exact spot, right now.
import * as E from './engine.js';
import * as W from './words.js';
import * as T from './truth.js';
import { Earth, onGlobe, offGlobe, EARTH_KM } from './earth.js';
import { SLOTS, sheet, svg } from './shapes.js';
import { KINDS, yearOf } from './pack.js';
import { makeLook } from './look.js';
import { declination } from './vendor/compass.js';
import { logo, NAME } from './brand.js';
import { makeAccount } from './account.js';
import { makeMarks } from './marks.js';

const $ = (s) => document.querySelector(s);
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const set = (e, x) => { if (e.textContent !== x) e.textContent = x; };
const keep = {
  get: (k, d) => { try { const v = localStorage.getItem('sky-' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem('sky-' + k, JSON.stringify(v)); } catch { /* private window */ } },
};
const LIVE = '/live/', PLANES = '/now/planes'; // made by server/p2sky.py, like everything else under /now/
const STEP = 10000;

export const S = {
  spot: null, how: '', acc: null, town: '', skew: 0, at: null, from: 0, speed: 1,
  sats: null, k0: null, k1: null, k2: null, waiting: '', launches: [], clouds: null, planes: { state: 'wait', list: [], t: 0 }, sel: null, follow: false, passes: {}, next: null, most: 5, trails: new Map(),
};
export const now = () => (S.at === null ? Date.now() + S.skew : S.at + (Date.now() - S.from) * S.speed);
const live = () => S.at === null;

/* ---------- the globe ---------- */
const wide = () => innerWidth >= 860;
const free = () => { const cs = getComputedStyle(document.documentElement), side = wide() ? 408 : 0, low = wide() ? 0 : parseFloat(cs.getPropertyValue('--peek')) || 252; return { side, low, top: wide() ? 0 : 56, w: innerWidth - side, h: innerHeight - low - (wide() ? 0 : 56) }; };
function homeZoom(lat) { // the whole Earth, as large as the free part of the screen allows
  const f = free(), r = Math.min(f.w * .43, f.h * .40), D = 1.5 * innerHeight, s = Math.sin(Math.atan(r / D));
  return Math.log2(2 * Math.PI * (D * s / (1 - s)) * Math.cos(lat * E.RAD) / 512);
}
let earth = null;
function openEarth() {
  const lat = E.clamp(S.spot.lat * .8, -50, 50);
  earth = new Earth($('#map'), {
    lat, lon: S.spot.lon, zoom: homeZoom(lat), now, font: 'Archivo', lang: 'en', shipSheet: sheet(96), slots: SLOTS.length,
    fontUrl: [{ url: new URL('fonts/archivo.woff2', location.href).href, 'unicode-range': ['U+0-FF', 'U+2000-206F'] }, { url: new URL('fonts/archivo-ext.woff2', location.href).href, 'unicode-range': ['U+100-2BA', 'U+1E00-1EFF'] }],
  });
  pad(); earth.setYou(S.spot.lat, S.spot.lon);
  earth.on('drawn', drawTags).on('tap', tap).on('hold', hold).on('ready', () => { beam(); pad(); });
  const m = earth.map;
  m.on('dragstart', () => { S.follow = false; paintFollow(); }); m.on('moveend', movedMap);
  m.on('movestart', () => marks.lift(true)); m.on('moveend', () => { marks.lift(false); if (S.sel && S.sel.kind === 'put') paintCard(); });
  if (matchMedia('(hover: hover)').matches) { let last = 0; m.on('mousemove', (e) => { const t = performance.now(); if (t - last < 60) return; last = t; hover(e.point); }); m.on('mouseout', () => hover(null)); }
}
function pad() { const f = free(); earth.map.setPadding({ left: f.side, top: f.top, right: 0, bottom: f.low }); }
// A thin line straight up from your spot: everything around it is what's above you.
function beam() { const s = S.spot; earth.setLine('beam', [0, 150, 400, 800, 1400].map((k) => onGlobe(s.lat, s.lon, k)), { color: [1, .82, .29, .95], width: 1.6, high: true, fade: (f) => 1 - f }); }

/* ---------- your spot ---------- */
function setSpot(lat, lon, h, how, acc, town) {
  const moved = !S.spot || T.toPlace(S.spot, lat, lon).km > .03;
  S.spot = E.makeSpot(lat, lon, h || 0); S.how = how; S.acc = acc || null; if (town !== undefined) S.town = town;
  if (how === 'gps' || how === 'typed' || how === 'town') keep.set('spot', { lat: +lat.toFixed(5), lon: +lon.toFixed(5), h: Math.round(h || 0), how, town: S.town });
  showSpot(); if (!moved) return;
  S.passes = {}; S.next = null; S.over = null; if (earth) { earth.setYou(lat, lon); beam(); }
  paintAll(); getClouds(); getPlanes(); askPasses();
}
async function firstSpot() {
  const last = keep.get('spot', null);
  if (last) { setSpot(last.lat, last.lon, last.h, last.how === 'gps' ? 'last' : last.how, null, last.town); } else {
    let z = 'Europe/Brussels'; try { z = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { /* keep the default */ }
    const zones = await fetch('data/zones.json').then((r) => r.json()).catch(() => ({})), p = zones[z] || zones[z.replace('Calcutta', 'Kolkata').replace('Kiev', 'Kyiv')] || [50.83, 4.33];
    setSpot(p[0], p[1], 0, 'guess', null, z.split('/').pop().replace(/_/g, ' '));
  }
  if (navigator.permissions && last && last.how === 'gps') navigator.permissions.query({ name: 'geolocation' }).then((q) => { if (q.state === 'granted') exact(true); }).catch(() => {});
}
let watching = null, flown = false;
function exact(quiet, tell) { // tell: who says it when it doesn't work
  const b = $('#exact'), msg = $('#spot-msg'); msg.hidden = true; if (tell && S.how === 'gps') return toMe();
  const fail = (x) => { b.disabled = false; showSpot(); if (tell) tell(x); else if (!quiet) { msg.textContent = x; msg.hidden = false; } };
  if (!navigator.geolocation) return fail("This browser can't share your location. Search for your town instead.");
  if (!quiet) { b.textContent = 'Finding your spot'; b.disabled = true; flown = false; }
  if (watching !== null) navigator.geolocation.clearWatch(watching);
  watching = navigator.geolocation.watchPosition((p) => {
    const c = p.coords; b.disabled = false; setSpot(c.latitude, c.longitude, Number.isFinite(c.altitude) ? c.altitude : 0, 'gps', c.accuracy, '');
    if (!quiet && !flown) { flown = true; toMe(); }
  }, (e) => fail(e.code === 1 ? 'Your location is switched off for this site. Allow it in the browser settings, or search for your town.' : "Your location couldn't be found. Try again outside, or search for your town."), { enableHighAccuracy: true, maximumAge: 15000, timeout: 20000 });
}
function showSpot() {
  const how = S.how, name = S.town || 'your spot', b = $('#exact');
  set($('#spot-t'), how === 'gps' ? `Your exact spot, within ${W.nf(Math.max(1, Math.round(S.acc)))} m.` : how === 'last' ? 'Your last spot.' : how === 'guess' ? `Near ${name}, guessed from your clock.` : how === 'town' ? `${name}.` : `${S.spot.lat.toFixed(3)}, ${S.spot.lon.toFixed(3)}.`);
  b.textContent = how === 'last' ? 'Update' : 'Use my exact spot'; b.hidden = how === 'gps';
}
const toMe = () => { S.follow = false; earth.map.flyTo({ center: [S.spot.lon, S.spot.lat], zoom: Math.max(earth.map.getZoom(), S.sel && S.sel.kind === 'put' ? 14 : S.how === 'gps' ? 11 : 6.5), pitch: 0, bearing: 0, duration: 2200 }); paintFollow(); };
const toFar = () => { S.follow = false; const lat = E.clamp(S.spot.lat * .8, -50, 50); earth.map.flyTo({ center: [S.spot.lon, lat], zoom: homeZoom(lat), pitch: 0, bearing: 0, duration: 1800 }); paintFollow(); };

/* ---------- satellites ---------- */
const worker = new Worker('sats-worker.js', { type: 'module' });
worker.onmessage = (e) => {
  const m = e.data;
  if (m.is === 'loaded') { worker.postMessage({ do: 'kinds' }); S.made = m.made; }
  else if (m.is === 'kinds') { S.sats = { n: m.v.length, flag: m.v, names: m.names, cospar: m.cospar, ids: m.ids }; S.stations = [25544, 48274].map((id) => m.ids.indexOf(id)).filter((i) => i >= 0); earth.setSats(m.v); restart(); askPasses(); }
  else if (m.is === 'all') gotFrame(m);
  else if (m.is === 'track') { if (S.sel && S.sel.kind === 'sat' && S.sel.i === m.i) drawTrack(m); }
  else if (m.is === 'about') { if (S.sel && S.sel.i === m.list[0].i) { S.sel.about = m.list[0]; paintCard(); } }
  else if (m.is === 'passes') { if (m.key.startsWith('sel ')) { if (S.sel && 'sel ' + S.sel.i === m.key) { S.sel.passes = m.list; paintCard(); } } else { S.passes[m.key] = m.list; paintNext(); } }
  else if (m.is === 'error') console.warn('satellites:', m.of, m.text);
};
async function getSats() {
  try { const r = await fetch(LIVE + 'sats.gz', { cache: 'no-cache' }); if (r.ok) { const b = await r.arrayBuffer(); worker.postMessage({ do: 'load', data: b }, [b]); return; } } catch { /* said below */ }
  set($('#n-w'), "The satellite data couldn't be loaded. Check your connection and reload."); $('#n').hidden = true;
}
// Exact positions every few seconds; the screen moves smoothly between two of them.
const stepNow = () => STEP * Math.max(1, S.speed / 8);
const era = () => (S.at === null ? 'live' : S.at + '/' + S.speed);
function restart() { S.k0 = S.k1 = S.k2 = null; S.waiting = ''; if (S.sats) ask(now()); }
function ask(t) { if (S.waiting) return; S.waiting = era(); worker.postMessage({ do: 'all', t, key: S.waiting }); }
function gotFrame(m) {
  const mine = m.key === era(); S.waiting = ''; if (!mine) return restart();
  if (!S.k0) { S.k0 = m; return ask(m.t + stepNow()); }
  if (S.k1) { S.k2 = m; return; }
  S.k1 = m; S.shown = m.shown; swap(); if (!S.on) { S.on = true; opening(); } ships(); paintAll(); if (S.sel) { paintCard(); if (S.sel.kind === 'sat') askTrack(); }
}
function swap() { earth.moveSats(S.k0.t, S.k1.t - S.k0.t, S.k0.v, S.k1.v); }
const between = (t) => (S.k1 ? (t - S.k0.t) / (S.k1.t - S.k0.t) : 0);
function satKm(i, t) { const a = S.k0.e, b = S.k1.e, f = between(t), k = i * 3; if (!a[k] && !a[k + 1]) return null; return [a[k] + (b[k] - a[k]) * f, a[k + 1] + (b[k + 1] - a[k + 1]) * f, a[k + 2] + (b[k + 2] - a[k + 2]) * f]; }
export function satHere(i, t) { // exact direction and distance from the spot
  const p = satKm(i, t); if (!p) return null; const r = E.lookAt(S.spot, p); r.p = p; r.high = offGlobe([p[1], p[2], p[0]].map((v) => v / EARTH_KM)).km; return r;
}
export function overNow(t) { // every satellite above the horizon
  if (!S.k1) return []; const { ecef: q, s, c, sl, cl } = S.spot, out = [], a = S.k0.e, b = S.k1.e, f = between(t), ux = c * cl, uy = c * sl;
  for (let i = 0, k = 0; i < S.sats.n; i++, k += 3) {
    if (!a[k] && !a[k + 1]) continue; const x = a[k] + (b[k] - a[k]) * f - q[0], y = a[k + 1] + (b[k + 1] - a[k + 1]) * f - q[1], z = a[k + 2] + (b[k + 2] - a[k + 2]) * f - q[2], up = ux * x + uy * y + s * z;
    if (up > 0) out.push({ i, up, km: Math.hypot(x, y, z) });
  }
  return out;
}
// The opening: a few seconds in which everything flies along its path to where it is right now.
function opening() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return; const t0 = performance.now(), T0 = 4200, B = 2400;
  const go = (ts) => { const f = E.clamp((ts - t0) / T0, 0, 1); earth.back = B * (1 - f) ** 3; earth.map.triggerRepaint(); if (f < 1) requestAnimationFrame(go); else earth.back = 0; }; earth.back = B; requestAnimationFrame(go);
}

/* ---------- rockets, clouds, planes ---------- */
async function getLaunches() {
  try { const r = await fetch(LIVE + 'launches.json', { cache: 'no-cache' }); if (!r.ok) return; const j = await r.json(); S.launches = j.list; paintRockets(); askPasses(); } catch { /* asked again later */ }
}
async function getClouds() {
  const s = S.spot, k = `${s.lat.toFixed(1)}/${s.lon.toFixed(1)}`, old = keep.get('clouds', null), here = () => k === `${S.spot.lat.toFixed(1)}/${S.spot.lon.toFixed(1)}`; S.clouds = null;
  const use = (j) => { if (here()) { S.clouds = j.t; paintAll(); } };
  if (old && old.k === k && Date.now() - old.got < 40 * 60000) return use(old);
  try { // only a rough position is sent: one decimal is about 10 km
    const r = await fetch(`/now/clouds?lat=${s.lat.toFixed(1)}&lon=${s.lon.toFixed(1)}`); if (!r.ok) return;
    const o = { k, got: Date.now(), t: (await r.json()).t }; keep.set('clouds', o); use(o);
  } catch { /* no forecast, so nothing is said about clouds */ }
}
const cloud = (t) => T.cloudAt(S.clouds, t);
let planeTimer = 0, askedAt = null;
async function planesAt(lat, lon) { // only the rough area is sent, never the exact spot
  const r = await fetch(`${PLANES}?lat=${(Math.round(lat * 2) / 2).toFixed(1)}&lon=${(Math.round(lon * 2) / 2).toFixed(1)}`); if (!r.ok) throw new Error(String(r.status));
  const j = await r.json(), lag = Date.now() - j.now; if (!j.ok) throw new Error('no signal'); // times count from this phone's clock
  return { wait: j.wait, src: j.src, list: j.planes.map((p) => ({ hex: p[0], flight: p[1], reg: p[2], type: p[3], cat: p[4], lat: p[5], lon: p[6], ft: p[7], kt: p[8], track: p[9], fpm: p[10], at: p[11] + lag + S.skew })) };
}
async function getPlanes() {
  clearTimeout(planeTimer); if (!S.spot) return;
  if (document.hidden || !live()) { planeTimer = setTimeout(getPlanes, 4000); return; }
  const s = S.spot, c = earth && earth.map.getZoom() > 4.3 ? earth.map.getCenter() : null, away = c && T.toPlace(s, c.lat, c.lng).km > 200; let wait = 12000; askedAt = c;
  try {
    const got = (await Promise.all([planesAt(s.lat, s.lon), away ? planesAt(c.lat, c.lng) : null].map((q) => Promise.resolve(q).catch((e) => { if (e) return null; })))).filter(Boolean); if (!got.length) throw new Error('none');
    const all = new Map(); for (const g of got) for (const p of g.list) { const o = all.get(p.hex); if (!o || o.at < p.at) all.set(p.hex, p); }
    S.planes = { state: 'live', t: Date.now(), src: got[0].src, list: [...all.values()] }; wait = Math.min(...got.map((g) => g.wait || 12000));
  } catch { if (Date.now() - S.planes.t > 60000) S.planes = { state: 'off', list: [], t: S.planes.t }; wait = 30000; }
  ships(); credit(); planeTimer = setTimeout(getPlanes, wait);
}
// Somebody turns the Earth to another place: its planes are asked for too.
function movedMap() { const c = earth.map.getCenter(); if (live() && earth.map.getZoom() > 4.3 && (!askedAt || T.toPlace({ lat: askedAt.lat, lon: askedAt.lng }, c.lat, c.lng).km > 200)) { clearTimeout(planeTimer); planeTimer = setTimeout(getPlanes, 500); } }
const LICENCE = { 'adsb.lol': 'Planes: ADSB.lol (ODbL)', FlyItalyADSB: 'Flight data: FlyItalyADSB (flyitalyadsb.com), CC BY-SA 4.0' };
function credit() { set($('#credit-p'), S.planes.src ? '. ' + LICENCE[S.planes.src] : ''); }
// Only planes with a signal of the last minute.
export function planesNow(t) {
  if (!live()) return []; const out = [];
  for (const p of S.planes.list) { const age = (t - p.at) / 1000; if (age > 60) continue; const r = E.planeLook(p, new Date(t), S.spot); if (r.alt < 0) continue; out.push({ p, r, age }); }
  return out.sort((a, b) => a.r.km - b.r.km);
}
// From far away planes would only hide the Earth, so they appear on the way down.
const planeFade = () => E.clamp((earth.map.getZoom() - 4.1) / .7, 0, 1);
// Planes and stations are drawn as what they are.
function ships() {
  if (!earth) return; const list = [];
  if (live()) for (const p of S.planes.list) { const g = (t) => { const q = E.planeNow(p, new Date(t)), n = E.planeNow(p, new Date(t + 20000)); return { a: earth.flat(onGlobe(q.lat, q.lon, q.m / 1000)), b: earth.flat(onGlobe(n.lat, n.lon, n.m / 1000)), alpha: t - p.at > 60000 ? 0 : S.sel && S.sel.hex === p.hex ? 1 : planeFade() }; }; list.push({ id: p.hex, shape: SLOTS.indexOf(W.planeShape(p)), size: { wide: 1.2, jumbo: 1.3, light: .72, glider: .8, heli: .8 }[W.planeShape(p)] || 1, pick: S.sel && S.sel.hex === p.hex, at: g }); }
  for (const i of S.stations || []) list.push({ id: 'sat' + i, shape: SLOTS.indexOf(S.sats.ids[i] === 25544 ? 'station' : 'tiangong'), size: 1.7, pick: S.sel && S.sel.i === i, at: () => { const v = earth.satAt(i), k = i * 3, s = earth.sats; if (!v) return { a: [0, 0, 0], b: [0, 0, 0], alpha: 0 }; const a = earth.flat(v); return { a, b: earth.flat([v[0] + (s.b[k] - s.a[k]) * .5, v[1] + (s.b[k + 1] - s.a[k + 1]) * .5, v[2] + (s.b[k + 2] - s.a[k + 2]) * .5]) }; } });
  earth.setShips(list);
}

/* ---------- when does something pass? ---------- */
const trains = () => S.launches.filter((l) => l.id && /starlink/i.test(l.n) && Date.now() - l.t > 0 && Date.now() - l.t < 9 * 864e5);
function askPasses() {
  if (!S.sats || !S.spot) return; const q = { do: 'passes', lat: S.spot.lat, lon: S.spot.lon, h: S.spot.height, from: Date.now() + S.skew };
  worker.postMessage({ ...q, key: 'stations', ids: [25544, 48274], hours: 24 * 8 }); worker.postMessage({ ...q, key: 'bright', hours: 36, minAlt: 35 });
  for (const l of trains()) worker.postMessage({ ...q, key: 'train ' + l.id, launch: l.id, hours: 48, minAlt: 15 });
}

/* ---------- what is above you ---------- */
let L = null;
const satTitle = (i) => W.satWords(S.sats.names[i], KINDS[S.sats.flag[i] & 127], yearOf(S.sats.cospar[i]));
const visitor = (i) => (S.sats.flag[i] & 127) === 1 && !(S.stations || []).includes(i); // ships and modules that fly with a station
function gather(t) {
  const date = new Date(t), over = overNow(t), sun = T.sunFixed(date), v = T.veil(cloud(t)), out = []; L = T.light(date, S.spot, 'town'); S.over = over;
  const only = earth.only;
  if (only < 0) for (const o of planesNow(t)) { const w = W.planeWords(o.p); out.push({ id: 'p' + o.p.hex, hex: o.p.hex, kind: 'plane', name: w.title, r: o.r, high: o.r.m / 1000, see: T.seePlane({ alt: o.r.alt, km: o.r.km, m: o.r.m }, L, v), rank: Math.min(1.4, o.r.km / 200) }); }
  for (const o of over) {
    const st = S.stations.includes(o.i), kind = S.sats.flag[o.i] & 127, bright = !!(S.sats.flag[o.i] & 128), mine = only >= 0; if (mine ? kind !== only : visitor(o.i)) continue; const s = o.up / o.km; if (!mine && !st && !bright && s < .7) continue;
    const r = satHere(o.i, t), see = T.seeSat({ name: S.sats.names[o.i], alt: r.alt, az: r.az, km: r.km, lit: T.lit(sun, r.p), bright: bright || st }, L, v, date, S.spot); if (!mine && !st && !see.yes && !see.mag && s < .7) continue;
    out.push({ id: 's' + o.i, i: o.i, kind: 'sat', name: satTitle(o.i).title, r, high: r.high, see, what: KINDS[kind], rank: st ? 1.5 : 10 - s });
  }
  // One of each kind first, so that the list isn't five times the same.
  out.sort((a, b) => a.rank - b.rank); if (only < 0) { const had = new Set(); for (const o of out) if (o.what && o.rank > 5 && !had.has(o.what)) { had.add(o.what); o.rank -= 5; } }
  return out.sort((a, b) => (b.see.yes - a.see.yes) || a.rank - b.rank);
}
export const highWords = (km) => (km < 1 ? W.nf(Math.round(km * 100) * 10) + ' m' : km < 20 ? W.nf(km, 1) + ' km' : km < 1e4 ? W.nf(Math.round(km)) + ' km' : W.nf(Math.round(km / 100) * 100) + ' km');
const whereWords = (r) => (r.alt >= 80 ? 'Straight up' : `${W.cap(E.wind(r.az))}, ${Math.round(r.alt)}° up`);
// A small picture of your whole sky: the middle is straight up, the edge is the horizon, the top is north.
function dial() {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), g = (n, a) => { const e = document.createElementNS('http://www.w3.org/2000/svg', n); for (const k in a) e.setAttribute(k, a[k]); s.append(e); return e; };
  s.setAttribute('viewBox', '-23 -23 46 46'); s.setAttribute('class', 'dial'); g('circle', { r: 21, fill: '#151619', stroke: '#3b3c41', 'stroke-width': 1.3 }); g('path', { d: 'M0 -21v5', stroke: '#8a8b91', 'stroke-width': 1.6 }); g('circle', { r: 1.1, fill: '#6d6e74' });
  const tail = g('path', { stroke: '#fff', 'stroke-width': 2, 'stroke-linecap': 'round', opacity: .45, fill: 'none' }), dot = g('circle', { r: 3.6 }); return { s, tail, dot };
}
const onDial = (r) => { const d = (90 - Math.max(0, r.alt)) / 90 * 18.5, a = r.az * E.RAD; return [Math.sin(a) * d, -Math.cos(a) * d]; };
const rows = new Map(); let order = [], orderAt = 0;
function paintNow() {
  if (!S.k1 || !S.spot) return; const t = now(); let list = gather(t);
  if (Date.now() - orderAt > 6000 || !order.length) { order = list.map((o) => o.id); orderAt = Date.now(); } else { const at = new Map(order.map((k, i) => [k, i])); list.sort((a, b) => (at.get(a.id) ?? 999) - (at.get(b.id) ?? 999)); }
  const yes = list.filter((o) => o.see.yes).length, all = S.over.filter((o) => !visitor(o.i)).length, planes = list.filter((o) => o.kind === 'plane').length;
  set($('#n'), W.nf(all + planes)); const c = cloud(t), v = T.veil(c);
  set($('#see'), yes ? (yes === 1 ? 'You can see one of them with your own eyes right now.' : `You can see ${yes} of them with your own eyes right now.`) + (v === 'some' ? ' There are clouds, so wait for a gap.' : '')
    : L.sun.alt > -4 ? (S.planes.state === 'live' ? 'By day you can only see planes. After sunset the satellites light up.' : 'By day satellites are hidden by the bright sky. After sunset they light up.')
    : v === 'fog' ? "There's fog at your spot, so you can't see them right now. They're up there all the same." : v === 'clouds' ? `Clouds cover ${c.c}% of your sky, so you can't see them right now. They're up there all the same.` : 'None of them is bright enough to see at this moment.');
  set($('#now-h'), earth.only >= 0 ? MIX[KINDS[earth.only]][0] : yes ? 'Look now' : 'Right over you');
  const more = list.length > S.most; $('#more').hidden = !more; list = list.slice(0, S.most); const ol = $('#now'), used = new Set(); let prev = null;
  for (const o of list) {
    used.add(o.id); let r = rows.get(o.id);
    if (!r) { const li = el('li'), b = el('button'), d = dial(), x = el('span'), nm = el('b'), sub = el('span'), val = el('i'); b.type = 'button'; x.append(nm, sub); b.append(d.s, x, val); li.append(b); b.onclick = () => select(o.kind === 'sat' ? { kind: 'sat', i: o.i } : { kind: 'plane', hex: o.hex }, true); r = { li, d, nm, sub, val }; rows.set(o.id, r); }
    set(r.nm, o.name); set(r.val, highWords(o.high)); set(r.sub, o.see.yes ? o.see.why : o.what ? `${ONE[o.what]}, ${low(whereWords(o.r))}` : whereWords(o.r)); r.sub.classList.toggle('yes', o.see.yes);
    const p = onDial(o.r), bk = o.kind === 'sat' ? satHere(o.i, t - 40000) : null, q = bk ? onDial(bk) : p, col = o.see.yes ? '#ffd24a' : '#fff'; r.d.dot.setAttribute('cx', p[0].toFixed(1)); r.d.dot.setAttribute('cy', p[1].toFixed(1)); r.d.dot.setAttribute('fill', col); r.d.tail.setAttribute('stroke', col); r.d.tail.setAttribute('d', `M${q[0].toFixed(1)} ${q[1].toFixed(1)}L${p[0].toFixed(1)} ${p[1].toFixed(1)}`);
    const next = prev ? prev.nextSibling : ol.firstChild; if (r.li !== next) ol.insertBefore(r.li, next); prev = r.li;
  }
  for (const [k, r] of rows) if (!used.has(k)) { r.li.remove(); rows.delete(k); }
  const pn = $('#planes-note'); set(pn, S.planes.state === 'off' && live() ? "No live signals from planes right now, so none are shown. This page never guesses a plane." : ''); pn.hidden = !pn.textContent;
}
const low = (s) => (/^Straight/.test(s) ? 'straight up' : s.charAt(0).toLowerCase() + s.slice(1));
const ONE = { internet: 'Internet', navigation: 'Navigation', photos: 'Camera', weather: 'Weather', tv: 'Television', phone: 'Phone', military: 'Government', science: 'Science', station: 'Space station', rocket: 'Old rocket part', other: 'Satellite' };
const MIX = {
  internet: ['Internet', 'Starlink, OneWeb and others'], navigation: ['Navigation', 'GPS, Galileo, BeiDou: your phone uses them'], photos: ['Cameras', 'They photograph the Earth'], weather: ['Weather', 'They watch clouds, sea and air'],
  tv: ['Television', 'They always stand at the same point in the sky'], phone: ['Phone and messages', 'For calls where there is no mast'], military: ['Government and military', "Little is said about what they do"], science: ['Science', 'Telescopes and measuring instruments'],
  station: ['Space stations', 'With the ships docked to them'], rocket: ['Old rocket parts', 'Left over from launches, still circling'], other: ['Other satellites', 'Small tests, students, companies'],
};
function paintMix() {
  if (!S.over) return; const n = {}; for (const o of S.over) { const k = KINDS[S.sats.flag[o.i] & 127]; n[k] = (n[k] || 0) + 1; }
  const u = $('#mix'), only = earth.only >= 0 ? KINDS[earth.only] : ''; u.replaceChildren();
  for (const [k, c] of Object.entries(n).sort((a, b) => (a[0] === 'other') - (b[0] === 'other') || b[1] - a[1])) {
    const li = el('li', only === k ? 'on' : ''), b = el('button'), x = el('span'); b.type = 'button'; b.setAttribute('aria-pressed', only === k); x.append(el('strong', '', MIX[k][0]), el('span', '', only === k ? 'Only these are on the map now. Tap to see all again.' : MIX[k][1])); b.append(el('b', '', W.nf(c)), x);
    b.onclick = () => { earth.only = only === k ? -1 : KINDS.indexOf(k); order = []; earth.map.triggerRepaint(); paintNow(); paintMix(); }; li.append(b); u.append(li);
  }
}

/* ---------- what comes next ---------- */
function events() {
  const t0 = Date.now() + S.skew, end = t0 + 36 * 36e5, ev = [], P = S.passes;
  const pass = (p, name, big) => ev.push({ t: p.start.t, till: p.end.t, a: name, b: `${W.cap(E.wind(p.start.az))} to ${E.wind(p.end.az)}, ${p.top.alt > 75 ? 'right over you' : Math.round(p.top.alt) + '° up at most'}, ${Math.max(1, Math.round((p.end.t - p.start.t) / 60000))} min`, c: T.cloudWords(cloud(p.top.t)), big, i: p.i });
  const st = (P.stations || []).filter((p) => p.end.t > t0); for (const p of st) if (p.start.t < end) pass(p, /^ISS/.test(p.name) ? 'Space station' : 'Chinese space station', true);
  for (const l of trains()) for (const p of (P['train ' + l.id] || []).filter((q) => q.end.t > t0).slice(0, 2)) pass(p, 'A row of new Starlink satellites', true);
  for (const p of (P.bright || []).filter((q) => q.end.t > t0 && q.start.t < end && !/^(ISS|CSS)/.test(q.name)).map((q) => ({ ...q, m: W.satStd(q.name) + 5 * Math.log10(q.top.km / 1000) })).sort((a, b) => a.m - b.m).slice(0, 5)) pass(p, W.satWords(p.name, '', '').title, false);
  ev.sort((a, b) => a.t - b.t); return { ev, later: st.filter((p) => p.start.t >= end) };
}
const dayWord = (t) => W.cap(W.day(t).replace(/^(\w+)day .*/, '$1day'));
function paintNext() {
  if (!S.spot) return; const { ev, later } = events(), ol = $('#next'); ol.replaceChildren();
  for (const e of ev.slice(0, 7)) {
    const li = el('li'), t = el('time', '', W.hm(e.t)), x = el('div'), b = el('button', 'text', 'Remind me'), c = el('button', 'text', 'Show me'); t.append(el('small', '', dayWord(e.t))); x.append(el('b', '', e.a), el('span', '', e.b)); if (e.c) x.append(el('span', /Clear/.test(e.c) ? 'yes' : '', e.c));
    b.type = c.type = 'button'; b.onclick = () => ics(e); c.onclick = () => { goTo(e.t + (e.till - e.t) / 2, 1); select({ kind: 'sat', i: e.i }, false); S.follow = true; paintFollow(); }; x.append(b, c); li.append(t, x); ol.append(li);
  }
  if (!ev.length) { const p = later[0]; ol.append(el('li', '', '')); ol.firstChild.append(el('time', '', p ? dayWord(p.start.t) : ''), el('span', '', p ? `The next space station you can see comes at ${W.hm(p.start.t)}.` : S.passes.stations ? 'Nothing bright passes over you in the next days.' : 'Working it out.')); }
}
function ics(e) {
  const f = (t) => new Date(t).toISOString().replace(/[-:]|\.\d+/g, ''), x = (s) => s.replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n');
  save(new Blob([['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//over//EN', 'BEGIN:VEVENT', `UID:${f(e.t)}-${Math.random().toString(36).slice(2)}`, `DTSTAMP:${f(Date.now())}`, `DTSTART:${f(e.t)}`, `DTEND:${f(e.till || e.t + 6e5)}`, `SUMMARY:${x(e.a)}`, `DESCRIPTION:${x(e.b)}`, 'BEGIN:VALARM', 'TRIGGER:-PT10M', 'ACTION:DISPLAY', `DESCRIPTION:${x(e.a)}`, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')], { type: 'text/calendar' }), 'reminder.ics');
}
function save(blob, name) { const a = el('a'), u = URL.createObjectURL(blob); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 30000); }

/* ---------- rockets ---------- */
const soon = () => S.launches.filter((q) => (q.exact === 'DAY' ? q.t + 864e5 : q.t + 25 * 60000) > Date.now() && launchTime(q) !== null && !/Success|Failure/.test(q.state));
const timed = (l) => /^(SEC|MIN)$/.test(l.exact);
const launchTime = (l) => (timed(l) ? W.hm(l.t) : l.exact === 'HR' ? 'about ' + W.hm(l.t) : l.exact === 'DAY' ? '' : null);
const launchDay = (l) => (l.exact === 'DAY' ? new Date(l.t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : dayWord(l.t));
const rocketName = (l) => l.n.split(' | ')[0];
const cargo = (l) => { const m = l.n.split(' | ')[1]; return m && !/unknown/i.test(m) ? m : ''; };
const padName = (l) => l.from.replace(/, (USA|People's Republic of China|Russian Federation)$/, (m, a) => ', ' + { USA: 'USA', "People's Republic of China": 'China', 'Russian Federation': 'Russia' }[a]).replace(/ SFS,/, ',').replace(/ SFB,/, ',');
function paintRockets() {
  if (!S.spot) return; const ol = $('#rockets'), t = Date.now(), l = soon().slice(0, 5); ol.replaceChildren();
  for (const q of l) {
    const li = el('li'), tm = el('time', '', launchTime(q) || launchDay(q)), x = el('div'), p = T.toPlace(S.spot, q.lat, q.lon), see = T.seeRocket(p.km, p.az, q.t, S.spot), b = el('button', 'text', 'Show me'); tm.append(el('small', '', launchTime(q) ? launchDay(q) : 'time not set'));
    x.append(el('b', '', rocketName(q)), el('span', '', `${cargo(q) ? cargo(q) + ', from ' : 'From '}${padName(q)}`), el('span', see.yes ? 'yes' : '', see.yes ? see.why : `${q.exact === 'DAY' ? '' : q.t < t ? 'Lifting off about now, ' : W.cap(W.inTime(q.t - t)) + ', '}${W.nf(Math.round(p.km / 10) * 10)} km from you`)); b.type = 'button'; b.onclick = () => select({ kind: 'rocket', id: q.n + q.t }, true); x.append(b); li.append(tm, x); ol.append(li);
  }
}

/* ---------- one thing up close ---------- */
export function select(o, fly) {
  S.sel = o; S.follow = false; if (earth) for (const k of ['track', 'sight', 'ring']) earth.setLine(k);
  const own = marks.owns(o), putting = !!o && o.kind === 'put'; $('#home').hidden = !!o; $('#card').hidden = !o || own; $('#mark').hidden = !own || putting; $('#put').hidden = !putting; $('#pin').classList.toggle('on', putting);
  if (document.documentElement.classList.toggle('putting', putting) || putting !== S.putting) { S.putting = putting; pad(); } if (o) $('#scroll').scrollTo({ top: wide() || putting ? 0 : Math.min($('#scroll').scrollTop, innerHeight * .3) });
  if (o && o.kind === 'sat') { worker.postMessage({ do: 'about', key: 1, ids: [o.i] }); askTrack(); worker.postMessage({ do: 'passes', key: 'sel ' + o.i, ids: [S.sats.ids[o.i]], lat: S.spot.lat, lon: S.spot.lon, h: S.spot.height, from: Date.now() + S.skew, hours: 72 }); }
  if (o && fly) { const v = placeOf(o, now()); if (v) { const g = offGlobe(v); earth.map.flyTo({ center: [g.lon, g.lat], zoom: o.kind === 'rocket' ? Math.max(earth.map.getZoom(), 5) : o.kind === 'plane' || o.kind === 'mark' ? Math.max(earth.map.getZoom(), 8) : Math.max(homeZoom(g.lat), Math.min(earth.map.getZoom(), 3)), duration: 1500 }); } }
  ships(); if (own) marks.paint(o, true); else paintCard(); paintFollow(); if (!o) paintAll();
}
const rocketOf = (id) => S.launches.find((q) => q.n + q.t === id);
function placeOf(o, t) {
  if (o.kind === 'sat') return earth.satAt(o.i); if (o.kind === 'place') return onGlobe(o.lat, o.lon); if (o.kind === 'put') return null; if (o.kind === 'mark') { const m = marks.at(o); return m && onGlobe(m.lat, m.lon); } if (o.kind === 'rocket') { const q = rocketOf(o.id); return q && onGlobe(q.lat, q.lon); }
  const p = S.planes.list.find((q) => q.hex === o.hex); if (!p) return null; const q = E.planeNow(p, new Date(t)); return earth.flat(onGlobe(q.lat, q.lon, q.m / 1000));
}
let trackAt = 0;
function askTrack() { trackAt = Date.now(); const a = S.sel.about, m = a ? a.minutes : 95; if (m > 1300) return; worker.postMessage({ do: 'track', i: S.sel.i, t: now(), from: -m * .12, to: m * .95, n: 220, key: 1 }); }
function drawTrack(m) {
  const pts = []; for (let k = 0; k < m.v.length; k += 3) if (m.v[k] || m.v[k + 1]) pts.push([m.v[k], m.v[k + 1], m.v[k + 2]]);
  const z = -m.from / (m.to - m.from); earth.setLine('track', pts, { color: [1, .82, .29, .95], width: 1.7, fade: (f) => (f < z ? .12 + .3 * f / z : 1 - .82 * (f - z) / (1 - z)) }); earth.map.triggerRepaint();
}
function around(v) { // the part of the Earth from where it is above the horizon
  const r = Math.hypot(...v), n = v.map((x) => x / r), a = Math.acos(1 / Math.max(1.0001, r)), q = Math.abs(n[1]) < .9 ? [0, 1, 0] : [1, 0, 0], u = [n[1] * q[2] - n[2] * q[1], n[2] * q[0] - n[0] * q[2], n[0] * q[1] - n[1] * q[0]], l = Math.hypot(...u), e = u.map((x) => x / l), w = [n[1] * e[2] - n[2] * e[1], n[2] * e[0] - n[0] * e[2], n[0] * e[1] - n[1] * e[0]], out = [];
  for (let i = 0; i <= 96; i++) { const b = i / 96 * Math.PI * 2, c = Math.cos(b) * Math.sin(a), s = Math.sin(b) * Math.sin(a); out.push([0, 1, 2].map((k) => (n[k] * Math.cos(a) + e[k] * c + w[k] * s) * 1.0006)); } return out;
}
function paintCard() {
  const o = S.sel; if (!o) return; if (marks.owns(o)) return marks.paint(o); const t = now(), f = [], go = $('#card-go'), fo = $('#card-follow'), nx = $('#card-next'); let title = '', what = '', see = null, src = '', r = null; nx.replaceChildren(); fo.hidden = false;
  if (o.kind === 'sat') {
    if (!S.k1) return; const w = satTitle(o.i), date = new Date(t), a = o.about; r = satHere(o.i, t); if (!r) return select(null); if (!L) gather(t); title = w.title; what = w.what;
    see = T.seeSat({ name: S.sats.names[o.i], alt: r.alt, az: r.az, km: r.km, lit: T.lit(T.sunFixed(date), r.p), bright: !!(S.sats.flag[o.i] & 128) || S.stations.includes(o.i) }, L, T.veil(cloud(t)), date, S.spot);
    f.push(['Height', highWords(r.high)], ['Speed', a && a.kms ? W.nf(Math.round(a.kms * 360) * 10) + ' km/h' : ''], ['From you', W.far(r.km)], ['Where to look', r.alt > 0 ? whereWords(r) : ''], ['Once round the Earth', a ? (a.minutes < 1300 ? W.nf(a.minutes) + ' min' : W.nf(a.minutes / 60) + ' hours') : ''], ['Launched', String(yearOf(S.sats.cospar[o.i]) || '')]);
    src = a ? `Worked out from its orbit, measured ${W.nf(Math.max(1, (t - a.epoch) / 36e5))} hours ago.` : '';
    const p = o.passes && o.passes.find((q) => q.end.t > t); if (o.passes) { const li = el('li'), x = el('div'); if (p) { const tm = el('time', '', W.hm(p.start.t)); tm.append(el('small', '', dayWord(p.start.t))); const b = el('button', 'text', 'Remind me'); b.type = 'button'; b.onclick = () => ics({ t: p.start.t, till: p.end.t, a: title, b: `From ${E.wind(p.start.az)} to ${E.wind(p.end.az)}` }); x.append(el('b', '', 'Next time you can see it'), el('span', '', `${W.cap(E.wind(p.start.az))} to ${E.wind(p.end.az)}, ${Math.round(p.top.alt)}° up at most`), b); li.append(tm, x); nx.append(li); } }
    const v = earth.satAt(o.i); if (v) { earth.setLine('ring', around(v), { color: [1, .82, .29, .5], width: 1.2 }); if (r.alt > 0) earth.setLine('sight', [S.spot, null].map((q) => (q ? onGlobe(q.lat, q.lon) : v)), { color: [1, .82, .29, .9], width: 1.3 }); else earth.setLine('sight'); }
  } else if (o.kind === 'plane') {
    const p = S.planes.list.find((q) => q.hex === o.hex), age = p ? (t - p.at) / 1000 : 99; if (!p || age > 60) { title = o.title || 'Plane'; what = 'Its signal is gone, so it is no longer shown.'; fo.hidden = true; } else {
      const w = W.planeWords(p); r = E.planeLook(p, new Date(t), S.spot); if (!L) gather(t); o.title = title = w.title; what = `Flight ${w.flight}${p.reg && p.reg !== w.flight ? ', registration ' + p.reg : ''}.`; see = T.seePlane({ alt: r.alt, km: r.km, m: r.m }, L, T.veil(cloud(t)));
      f.push(['Height', highWords(r.m / 1000)], ['Speed', W.nf(p.kt * 1.852) + ' km/h'], ['From you', W.far(r.km)], ['Where to look', r.alt > 0 ? whereWords(r) : ''], ['Heading', W.cap(E.wind(p.track || 0))], ['Sound reaches you after', r.alt > 0 && r.km < 25 ? Math.round(r.km / .33) + ' s' : '']); src = `From the plane's own radio signal, ${Math.max(0, Math.round(age))} seconds ago.`; }
  } else if (o.kind === 'rocket') {
    const q = rocketOf(o.id); if (!q) return select(null); const p = T.toPlace(S.spot, q.lat, q.lon), d = q.t - Date.now(); title = rocketName(q); what = `${cargo(q) ? cargo(q) + '. ' : ''}Launches from ${padName(q)}.`; see = T.seeRocket(p.km, p.az, q.t, S.spot); fo.hidden = true;
    f.push(timed(q) ? [d > 0 ? 'Lifts off in' : 'Lifted off', countdown(d) + (d > 0 ? '' : ' ago')] : ['', ''], ['Your time', q.exact === 'DAY' ? `${launchDay(q)}, time not set` : `${launchDay(q)} ${launchTime(q)}`], ['From you', W.nf(Math.round(p.km / 10) * 10) + ' km'], ['Direction', W.cap(E.wind(p.az))], ['By', q.by || '']); src = 'Launch times change often. Data: Launch Library.';
    const b = el('button', 'text', 'Remind me'), li = el('li'); b.type = 'button'; b.onclick = () => ics({ t: q.t, a: title + ' lifts off', b: what }); li.append(el('time', '', ''), b); if (d > 0 && timed(q)) nx.append(li);
  } else if (o.kind === 'place') { const n = near(o.lat, o.lon); title = n ? (n.km < 3 ? n.name : `Near ${n.name}`) : 'This place'; what = `${n ? n.country + '. ' : ''}${o.lat.toFixed(4)}, ${o.lon.toFixed(4)}.`; f.push(['From you', W.far(T.toPlace(S.spot, o.lat, o.lon).km)]); }
  set($('#card-t'), title); set($('#card-w'), what); const s = $('#card-s'); set(s, see ? see.why + (see.yes ? '' : '.') : ''); s.classList.toggle('yes', !!(see && see.yes));
  go.textContent = o.kind === 'place' ? 'Put a marker here' : 'Point me to it'; go.disabled = o.kind !== 'place' && !(r && r.alt > 0); go.hidden = o.kind === 'rocket';
  const dl = $('#card-f'), rowsF = f.filter((q) => q[1]); if (dl.children.length !== rowsF.length || dl.dataset.k !== rowsF.map((q) => q[0]).join()) { dl.replaceChildren(); dl.dataset.k = rowsF.map((q) => q[0]).join(); for (const [a] of rowsF) { const d = el('div'); d.append(el('dt', '', a), el('dd')); dl.append(d); } }
  rowsF.forEach((q, i) => set(dl.children[i].lastChild, q[1])); set($('#card-src'), src);
}
const countdown = (ms) => { const s = Math.abs(Math.round(ms / 1000)), d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60, p = (v) => String(v).padStart(2, '0'); return d ? `${d} d ${h} h` : `${h}:${p(m)}:${p(s % 60)}`; };
function paintFollow() { $('#card-follow').textContent = S.sel && S.sel.kind === 'place' ? "See what's above" : S.follow ? 'Stop following' : 'Follow it'; }

/* ---------- names on the globe ---------- */
const tags = new Map(), box = $('#tags');
function wantTags() {
  const out = [{ id: 'you', cls: 'you', a: 'You', b: '', v: () => onGlobe(S.spot.lat, S.spot.lon), top: 3 }], s = S.sel;
  for (const i of S.stations || []) out.push({ id: 's' + i, cls: s && s.i === i ? 'ship pick' : 'ship', a: S.sats.ids[i] === 25544 ? 'Space station' : 'Chinese space station', b: '', v: () => { const v = earth.satAt(i); return v && earth.flat(v); }, top: 2 });
  if (s && s.kind === 'sat' && !(S.stations || []).includes(s.i)) out.push({ id: 'pick', cls: 'pick', a: satTitle(s.i).title, b: '', v: () => { const v = earth.satAt(s.i); return v && earth.flat(v); }, top: 5 });
  if (s && s.kind === 'plane') out.push({ id: 'pick', cls: 'pick', a: s.title || '', b: '', v: () => placeOf(s, now()), top: 5 });
  if (s && s.kind === 'place') out.push({ id: 'pick', cls: 'pad pick', a: 'This place', b: '', v: () => placeOf(s), top: 5 });
  out.push(...marks.tags());
  const pads = new Map(); for (const q of soon()) { const k = q.lat.toFixed(1) + q.lon.toFixed(1); if (!pads.has(k) && pads.size < 5) pads.set(k, q); } if (s && s.kind === 'rocket') { const q = rocketOf(s.id); if (q) pads.set(q.lat.toFixed(1) + q.lon.toFixed(1), q); }
  for (const [k, q] of pads) out.push({ id: 'pad' + k, cls: 'pad' + (s && s.id === q.n + q.t ? ' pick' : ''), a: rocketName(q), b: Math.abs(q.t - Date.now()) < 36e5 * 24 && timed(q) ? (q.t > Date.now() ? 'in ' : 'since ') + countdown(q.t - Date.now()) : launchDay(q), v: () => onGlobe(q.lat, q.lon), top: 1 });
  if (live() && earth && earth.map.getZoom() > 6.3) { // flight numbers around the middle of the screen
    const c = earth.map.getCenter(), t = now(), near = S.planes.list.filter((p) => t - p.at < 60000).map((p) => ({ p, d: Math.hypot(p.lat - c.lat, (p.lon - c.lng) * Math.cos(c.lat * E.RAD)) })).sort((a, b) => a.d - b.d).slice(0, 22);
    for (const { p } of near) if (!(s && s.hex === p.hex)) out.push({ id: 'p' + p.hex, cls: 'fl', a: W.planeWords(p).flight, b: '', v: () => placeOf({ kind: 'plane', hex: p.hex }, now()), top: 0 });
  }
  return out;
}
function refreshTags() {
  if (!earth || !S.spot) return; const used = new Set();
  for (const w of wantTags()) { used.add(w.id); let g = tags.get(w.id); if (!g) { g = { e: el('div', 'tag'), s: el('span'), a: document.createTextNode(''), b: el('small') }; g.s.append(g.a, g.b); g.e.append(g.s); if (w.pic) { g.pic = w.pic(); g.e.prepend(g.pic.el); } box.append(g.e); tags.set(w.id, g); } const c = 'tag ' + w.cls; if (g.cls !== c) { g.cls = c; g.e.className = c; g.flip = undefined; } if (g.a.data !== w.a) { g.a.data = w.a; g.w = 0; } if (g.b.textContent !== w.b) { g.b.textContent = w.b; g.w = 0; } g.v = w.v; g.top = w.top; }
  for (const [k, g] of tags) if (!used.has(k)) { g.e.remove(); tags.delete(k); } else if (g.pic) watch(g);
}
// A marker looks at the plane that is closest to it, or at the space station.
function watch(g) {
  const v = g.v(), p = v && earth.at(v); if (!p || p.hidden) return; let b = null; const t = now();
  if (live()) for (const q of S.planes.list) { if (t - q.at > 60000) continue; const u = placeOf({ kind: 'plane', hex: q.hex }, t), d = u && Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]); if (u && d < .06 && (!b || d < b.d)) b = { d, u }; }
  const s = b ? b.u : S.stations && S.stations.length ? placeOf({ kind: 'sat', i: S.stations[0] }, t) : null, q = s && earth.at(s); if (q) g.pic.look(q.x - p.x, q.y - (p.y - 21)); else g.pic.look(0, -1);
}
function eyes() {
  if (!S.k1) return; const t = now(), o = S.sel || (S.planes.list.length && planesNow(t)[0] ? { kind: 'plane', hex: planesNow(t)[0].p.hex } : S.stations && S.stations.length ? { kind: 'sat', i: S.stations[0] } : null), v = o && placeOf(o, t), p = v && earth.at(o.kind === 'sat' ? earth.flat(v) : v);
  if (p && !p.hidden) brand.look(p.x, p.y); else brand.look();
}
function drawTags() {
  eyes();
  const side = wide() ? 408 : 0, low = innerHeight - (wide() ? 0 : free().low), done = [], list = [...tags.values()].sort((a, b) => b.top - a.top);
  for (const g of list) { if (!g.w) { g.w = g.s.offsetWidth || 1; g.h = g.s.offsetHeight || 16; } }
  for (const g of list) {
    const v = g.v(), p = v && earth.at(v), gap = /ship/.test(g.cls) ? 24 : 15, flip = !!p && p.x + gap + g.w > innerWidth - (wide() ? 8 : 6) && p.x - gap - g.w > side; const off = !p || p.hidden || p.x < side - 4 || p.x > innerWidth + 10 || p.y < -10 || p.y > innerHeight + 10; g.e.classList.toggle('off', off); if (off) continue;
    const y = p.y - (g.pic ? 31 : 10); g.e.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`; if (g.flip !== flip) { g.flip = flip; g.e.classList.toggle('flip', flip); } const b = flip ? [p.x - gap - g.w - 2, y, p.x - gap + 4, y + 4 + g.h] : [p.x + gap - 5, y, p.x + gap + 1 + g.w, y + 4 + g.h], hit = done.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]); g.s.style.visibility = hit || p.y > low + 20 ? 'hidden' : ''; if (!hit) done.push(b);
  }
}

/* ---------- tapping and pointing ---------- */
function under(pt, reach) {
  const mk = marks.under(pt); if (mk) return mk;
  if (S.k1) { let b = null; const t = now(); for (const q of earth.ships) { const g = q.at(t), p = g.alpha === 0 ? null : earth.at(g.a); if (!p || p.hidden) continue; const d = Math.hypot(p.x - pt.x, p.y - pt.y); if (d < reach + 6 && (!b || d < b.d)) b = { d, id: q.id }; } if (b) return b.id.startsWith('sat') ? { kind: 'sat', i: +b.id.slice(3) } : { kind: 'plane', hex: b.id }; }
  for (const q of soon().slice(0, 12)) { const p = earth.at(onGlobe(q.lat, q.lon)); if (p && !p.hidden && Math.hypot(p.x - pt.x, p.y - pt.y) < reach) return { kind: 'rocket', id: q.n + q.t }; }
  const s = earth.nearest(pt, reach); return s ? { kind: 'sat', i: s.i } : null;
}
function tap(pt) {
  if (S.sel && S.sel.kind === 'put') { const g = earth.ground(pt); if (g) earth.map.easeTo({ center: [g.lon, g.lat], duration: 500 }); return; }
  const o = under(pt, matchMedia('(pointer: coarse)').matches ? 24 : 14); if (o && o.kind === 'draft') select(null); else if (o) select(o, false); else if (S.sel) select(null);
}
function hold(pt) { const g = earth.ground(pt); if (!g) return; if (S.sel && S.sel.kind === 'put') return tap(pt); if (navigator.vibrate) navigator.vibrate(12); select({ kind: 'place', ...g }); }
let tip = null;
function hover(pt) {
  const o = pt && S.k1 ? under(pt, 9) : null; $('#map').classList.toggle('over', !!o);
  if (!o || o.kind === 'mark' || o.kind === 'draft') { if (tip) { tip.remove(); tip = null; } return; }
  if (!tip) { tip = el('div', 'tag'); tip.append(el('span')); box.append(tip); }
  tip.firstChild.textContent = o.kind === 'sat' ? satTitle(o.i).title : o.kind === 'rocket' ? rocketName(rocketOf(o.id)) : W.planeWords(S.planes.list.find((q) => q.hex === o.hex) || {}).title; tip.style.transform = `translate(${pt.x}px,${pt.y + 16}px)`;
}

/* ---------- time ---------- */
export function goTo(t, speed) { S.at = t; S.from = Date.now(); S.speed = speed; restart(); ships(); paintTime(); }
export function goLive() { S.at = null; S.speed = 1; restart(); ships(); getPlanes(); paintTime(); }
function paintTime() {
  const t = now() - (earth ? earth.back : 0) * 1000, d = new Date(t); document.body.classList.toggle('away', !live()); set($('#clock'), live() ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : `${d.toLocaleDateString('en-GB', { weekday: 'short' })} ${W.hm(t)}, back to now`); set($('#fast'), S.speed > 1 ? 'Normal speed' : '60× faster');
}
let lastTick = 0, lastSlow = 0;
function loop(ts) {
  requestAnimationFrame(loop); if (document.hidden || !earth || !S.k1) return; const t = now(), len = S.k1.t - S.k0.t;
  if (t > S.k1.t + len || t < S.k0.t - len) return restart(); // the page was asleep
  if (S.k2 && t >= S.k1.t) { S.k0 = S.k1; S.k1 = S.k2; S.k2 = null; swap(); }
  if (!S.k2 && t > S.k0.t + len * .35) ask(S.k1.t + stepNow());
  const px = 7.6 * S.speed * 512 * 2 ** earth.map.getZoom() / 40075, gap = E.clamp(300 / px, 30, 1000); if (ts - lastTick < gap || look.isOpen) return; lastTick = ts;
  if (S.follow && S.sel) { const v = placeOf(S.sel, t); if (v && !earth.map.isZooming()) { const g = offGlobe(v); earth.map.setCenter([g.lon, E.clamp(g.lat, -85, 85)]); } }
  earth.map.triggerRepaint();
}
setInterval(() => {
  if (document.hidden || !S.spot) return; paintTime(); if (!S.on) return; refreshTags(); if (S.sel) { paintCard(); if (S.sel.kind === 'sat' && Date.now() - trackAt > 30000) askTrack(); } else paintNow();
  if (Date.now() - lastSlow > 20000) { lastSlow = Date.now(); if (!S.sel) { paintMix(); paintNext(); paintRockets(); } }
}, 1000);
function paintAll() { if (!S.spot) return; paintTime(); if (S.on) { refreshTags(); if (!S.sel) { paintNow(); paintMix(); } } paintNext(); paintRockets(); }
async function clockCheck() { // the phone's clock against a server's: a minute off would put satellites in the wrong place
  try { const a = Date.now(), r = await fetch('data/zones.json', { method: 'HEAD', cache: 'no-store' }), b = Date.now(), d = Date.parse(r.headers.get('date')); if (Number.isFinite(d) && b - a < 4000) { const off = d + 500 - (a + b) / 2; if (Math.abs(off) > 2500) { S.skew = off; restart(); } } } catch { /* offline */ }
}

/* ---------- search ---------- */
let towns = null;
const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
async function loadTowns() { if (towns) return; towns = []; towns = (await fetch('data/cities.txt').then((r) => r.text()).catch(() => '')).split('\n').filter(Boolean).map((l) => { const c = l.split('|'); return { n: c[0], c: c[1], lat: +c[2], lon: +c[3], k: plain(c[0]) }; }); find(); }
let country = null; try { country = new Intl.DisplayNames(['en'], { type: 'region' }); } catch { /* codes will do */ }
// The town a place belongs to, for people who don't read coordinates.
function near(lat, lon) {
  if (!towns) loadTowns().then(() => { if (S.sel) paintCard(); }); let b = null; const k = Math.cos(lat * E.RAD);
  for (const t of towns || []) { const y = t.lat - lat; if (y > .45 || y < -.45) continue; const x = ((t.lon - lon + 540) % 360 - 180) * k, d = x * x + y * y; if (d < .16 && (!b || d < b.d)) b = { d, t }; }
  return b && { name: b.t.n, country: country ? country.of(b.t.c) : b.t.c, km: Math.sqrt(b.d) * 111.2 };
}
function find() {
  const q = plain($('#q').value.trim()), ol = $('#hits'), putting = !!S.sel && S.sel.kind === 'put'; ol.replaceChildren(); if (q.length < 2) return; const pick = $('#search');
  const add = (pic, a, b, f) => { const li = el('li'), n = el('button'), x = el('span'); n.type = 'button'; x.append(el('b', '', a), el('span', '', b)); n.append(pic, x); n.onclick = () => { pick.close(); f(); }; li.append(n); ol.append(li); }, dot = () => el('i');
  const at = $('#q').value.trim().match(/^(-?\d{1,2}(?:[.,]\d+)?)\s*[,; ]\s*(-?\d{1,3}(?:[.,]\d+)?)$/); if (at) { const a = +at[1].replace(',', '.'), b = +at[2].replace(',', '.'); if (Math.abs(a) <= 90 && Math.abs(b) <= 180) add(dot(), `${a}, ${b}`, 'This exact point', () => { if (putting) return void earth.map.flyTo({ center: [b, a], zoom: 15, duration: 2200 }); setSpot(a, b, 0, 'typed', null, ''); toMe(); }); }
  if (!putting) for (const p of S.planes.list.filter((p) => plain(`${p.flight} ${p.reg} ${W.planeWords(p).title}`).includes(q)).slice(0, 4)) add(svg(W.planeShape(p), 26), W.planeWords(p).title, 'Plane, flight ' + W.planeWords(p).flight, () => select({ kind: 'plane', hex: p.hex }, true));
  if (!putting) for (const l of soon().filter((l) => plain(l.n + ' ' + l.from).includes(q)).slice(0, 3)) add(svg('rocket', 30, 30), rocketName(l), `Rocket, ${launchDay(l).replace(/^T/, 't')}, from ${padName(l)}`, () => select({ kind: 'rocket', id: l.n + l.t }, true));
  if (S.sats && !putting) { const hit = []; const alias = /^(iss|space st|international)/.test(q) ? 'iss (' : /^(tiangong|chinese)/.test(q) ? 'css (' : /^hubble/.test(q) ? 'hst' : q.replace(/^(starlink|oneweb|kuiper) (?=\d)/, '$1-'); for (let i = 0; i < S.sats.n && hit.length < 400; i++) { const n = S.sats.names[i].toLowerCase(), k = n.indexOf(alias); if (k >= 0) hit.push([k + n.length / 100, i]); } hit.sort((a, b) => a[0] - b[0]); const seen = new Set(); for (const [, i] of hit.filter(([, i]) => { const k = satTitle(i).title; return !visitor(i) && !seen.has(k) && seen.add(k); }).slice(0, 6)) add(S.stations.includes(i) ? svg(S.sats.ids[i] === 25544 ? 'station' : 'tiangong', 30) : dot(), satTitle(i).title, satTitle(i).what, () => select({ kind: 'sat', i }, true)); }
  if (towns) { const hit = towns.filter((t) => t.k.startsWith(q)).slice(0, 6); if (hit.length < 4) hit.push(...towns.filter((t) => !t.k.startsWith(q) && t.k.includes(q)).slice(0, 4)); for (const t of hit) add(dot(), t.n, `${putting ? '' : "See what's above it. "}${country ? country.of(t.c) : t.c}`, () => { if (putting) return void earth.map.flyTo({ center: [t.lon, t.lat], zoom: 12.5, duration: 2200 }); setSpot(t.lat, t.lon, 0, 'town', null, t.n); select(null); toMe(); }); }
  if (!ol.children.length) ol.append(el('li', 'dim', 'Nothing found.'));
}

/* ---------- buttons ---------- */
const ICON = { // drawn for this page: filled shapes, no outlines
  find: 'M8.300 1.500a6.800 6.800 0 1 0 3.900 12.370l4.150 4.150a1.250 1.250 0 0 0 1.770-1.770l-4.150-4.150A6.800 6.800 0 0 0 8.300 1.500Zm0 2.700a4.100 4.100 0 1 1 0 8.200 4.100 4.100 0 0 1 0-8.200Z', me: 'M17.6 2.3 2.5 8.4c-.8.3-.7 1.4.1 1.6l6 1.4 1.4 6c.2.8 1.3.9 1.6.1l6.1-15.1c.2-.4-.1-.7-.1-.1Z', far: 'M9 4.600a6.700 6.700 0 1 0 0 13.400A6.700 6.700 0 0 0 9 4.600ZM16.600 1.700a1.900 1.900 0 1 0 0 3.800 1.900 1.900 0 0 0 0-3.800Z', in: 'M8.7 3h2.600v5.700H17v2.600h-5.700V17H8.700v-5.700H3V8.700h5.700Z', out: 'M3 8.700h14v2.600H3Z',
};
const stand = (lat, lon, name) => { setSpot(lat, lon, 0, 'town', null, name); select(null); toMe(); }; // look at the sky from another place
const openSearch = () => { $('#search').showModal(); $('#q').focus(); $('#q').select(); loadTowns(); };
function controls() {
  for (const [id, k, f] of [['find', 'find', openSearch], ['t-me', 'me', toMe], ['t-far', 'far', toFar], ['t-in', 'in', () => earth.map.zoomIn()], ['t-out', 'out', () => earth.map.zoomOut()]]) { const b = $('#' + id), s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 0 20 20'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', ICON[k]); s.append(p); b.prepend(s); b.onclick = f; }
  $('#exact').onclick = () => exact(); $('#more').onclick = () => { S.most = S.most > 5 ? 5 : 24; $('#more').textContent = S.most > 5 ? 'Show fewer' : 'Show more'; paintNow(); };
  $('#to-next').onclick = () => $('#next-h').scrollIntoView({ behavior: 'smooth', block: 'start' }); $('#card-x').onclick = () => select(null); $('#card-follow').onclick = () => { if (S.sel.kind === 'place') return stand(S.sel.lat, S.sel.lon, $('#card-t').textContent); S.follow = !S.follow; paintFollow(); };
  $('#look').onclick = () => lookUp(null); $('#card-go').onclick = () => { if (S.sel.kind === 'place') marks.begin(S.sel); else lookUp(S.sel); };
  $('#live').onclick = () => { if (!live()) goLive(); }; $('#fast').onclick = () => { if (S.speed > 1) { if (Math.abs(now() - Date.now()) < 9e4) goLive(); else goTo(now(), 1); } else goTo(now(), 60); };
  const d = $('#search'); $('#q').oninput = find; d.addEventListener('click', (e) => { if (e.target === d) d.close(); }); d.querySelector('.close').onclick = () => d.close();
  addEventListener('resize', () => { if (earth) pad(); }); document.addEventListener('visibilitychange', () => { if (!document.hidden && S.sats) { if (live() && S.k1 && now() > S.k1.t) restart(); getPlanes(); } });
  addEventListener('keydown', (e) => { const busy = d.open || account.open || /^(INPUT|TEXTAREA)$/.test(e.target.tagName); if (e.key === 'Escape' && S.sel && !d.open && !account.open) select(null); if (e.key === '/' && !busy) { e.preventDefault(); $('#find').click(); } });
}
const look = makeLook({
  S, now, overNow, satHere, planesNow, titleOf: satTitle, select, stations: () => S.stations || [], cloud, highWords,
  declination: () => { try { return declination(S.spot.lat, S.spot.lon, new Date()); } catch { return 0; } }, closed: () => { earth.map.triggerRepaint(); },
});
function lookUp(target) { if (S.how === 'guess' || S.how === 'last') exact(true); look.open(target); } // straight from the tap, or an iPhone won't ask

const account = makeAccount({ keep, save, changed: (inside) => marks.changed(inside), more: (t) => marks.all(t) });
const marks = makeMarks({ S, keep, account, select, near, free, pad, earth: () => earth, tags: refreshTags, exact: (tell) => exact(false, tell), openSearch, stand, wind: E.wind });
const brand = logo(); $('#brand').append(brand.el); document.title = `${NAME}: what's flying over you`;
controls();
await firstSpot();
openEarth();
getSats(); getLaunches(); clockCheck(); requestAnimationFrame(loop);
if (location.hash === '#login') { history.replaceState(null, '', location.pathname); if (!account.me) account.login(); }
marks.load(); account.fresh(); setInterval(() => { if (!document.hidden && account.me) { account.fresh(); if (Date.now() - marks.M.at > 240000) marks.load(); } }, 60000);
setInterval(getClouds, 30 * 60000); setInterval(() => { if (!document.hidden) { getLaunches(); askPasses(); } }, 30 * 60000);
document.body.classList.add('ready'); window.over = { S, earth: () => earth, select, goTo, goLive, look, marks, account };
