// The page: what is flying over this exact spot, right now.
import * as E from './engine.js';
import * as W from './words.js';
import * as T from './truth.js';
import { Earth, onGlobe, offGlobe, EARTH_KM } from './earth.js';
import { ICONS, COLS, ROWS, big, icons, inside, satThing, planeThing, rocketThing } from './things.js';
import { makeLayers } from './layers.js';
import { makeUp, highText } from './up.js';
import { KINDS, yearOf } from './pack.js';
import { makeLook } from './look.js';
import { declination } from './vendor/compass.js';
import { logo, NAME } from './brand.js';
import { makeAccount } from './account.js';
import { makeMarks, pin } from './marks.js';
import { search, loadTowns, townsReady, townAt } from './search.js';
import { makeBell } from './bell.js';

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
  sats: null, k0: null, k1: null, k2: null, waiting: '', launches: [], clouds: null, planes: { state: 'wait', list: [], t: 0 }, sel: null, follow: false, passes: {}, next: null, most: 3, trails: new Map(), heads: new Set(),
};
export const now = () => (S.at === null ? Date.now() + S.skew : S.at + (Date.now() - S.from) * S.speed);
const live = () => S.at === null;

/* ---------- the globe ---------- */
const WIDE = matchMedia('(min-width: 860px), (min-width: 560px) and (max-height: 500px)'), wide = () => WIDE.matches;
let cardOf = '', cardTo = 0; const card = () => { const k = innerWidth + 'x' + innerHeight; if (k !== cardOf) { cardOf = k; cardTo = wide() ? Math.round($('#scroll').getBoundingClientRect().right) + 12 : 0; } return cardTo; }; // on a computer a card stands on the left: the map starts here
const free = () => { const side = card(), top = wide() ? 0 : 56, low = wide() ? 0 : Math.min(innerHeight - $('#space').offsetHeight, Math.max(0, innerHeight - top - 90)); // on a tiny screen the card may cover it all: the map still needs a size
  return { side, low, top, w: innerWidth - side, h: innerHeight - low - top }; };
function homeZoom(lat) { // the whole Earth, as large as the free part of the screen allows
  const f = free(), r = Math.min(f.w * .43, f.h * .40), D = 1.5 * innerHeight, s = Math.sin(Math.atan(r / D));
  return Math.log2(2 * Math.PI * (D * s / (1 - s)) * Math.cos(lat * E.RAD) / 512);
}
// The nearest zoom at which something this high (km) still hangs in front of the eye and not behind it
const seeZoom = (km, lat) => Math.log2(1.5 * innerHeight * 6371 / (2.2 * km) * 2 * Math.PI * Math.cos(lat * E.RAD) / 512);
let earth = null;
// A browser without WebGL 2 can't draw the map. Everything else works all the same.
function noMap() {
  const no = () => null, m = { getZoom: () => 0, getCenter: () => ({ lat: S.spot.lat, lng: S.spot.lon }), isZooming: () => false }, e = { map: m, back: 0, only: -1, plane: 0, most: 0, pick: -1, ships: [], sats: null, none: true, on: () => e };
  for (const k of ['triggerRepaint', 'flyTo', 'zoomIn', 'zoomOut', 'setPadding', 'setCenter', 'jumpTo', 'easeTo', 'panBy', 'fire']) m[k] = no; for (const k of ['flat', 'at', 'setLine', 'satAt', 'setYou', 'ground', 'setTheme', 'setShips', 'setSats', 'nearest', 'moveSats', 'mine', 'half', 'calmTo', 'flatness']) e[k] = no;
  $('#map').replaceChildren(el('p', '', "This browser can't draw the map. Everything else works all the same.")); return e;
}
function openEarth() {
  const lat = E.clamp(S.spot.lat * .8, -50, 50);
  try { newEarth(lat); } catch (e) { console.warn('no map:', e && e.message || e); earth = noMap(); }
}
function newEarth(lat) {
  earth = new Earth($('#map'), {
    lat, lon: S.spot.lon, zoom: homeZoom(lat), now, theme: theme.now, font: 'Archivo', lang: 'en', icons: icons(), grid: [COLS, ROWS],
    fontUrl: [{ url: new URL('fonts/archivo.woff2', location.href).href, 'unicode-range': ['U+0-FF', 'U+2000-206F'] }, { url: new URL('fonts/archivo-ext.woff2', location.href).href, 'unicode-range': ['U+100-2BA', 'U+1E00-1EFF'] }],
  });
  pad(); earth.setYou(S.spot.lat, S.spot.lon);
  earth.on('drawn', drawTags).on('tap', tap).on('hold', hold).on('ready', () => { beam(); pad(); });
  let wait = 0; earth.on('lost', (gone) => { // normally the graphics card is back at once
    clearTimeout(wait); const old = $('#map > p'); if (old) old.remove(); if (!gone) return;
    wait = setTimeout(() => { const p = el('p', '', 'The map stopped. '), b = el('button', 'text', 'Load it again'); b.type = 'button'; b.onclick = () => location.reload(); p.append(b); $('#map').append(p); }, 6000);
  });
  const m = earth.map;
  m.on('dragstart', () => { S.follow = false; S.touched = true; paintFollow(); fold(true); }); for (const k of ['zoomstart', 'rotatestart']) m.on(k, (e) => { if (e.originalEvent) S.touched = true; }); m.on('moveend', movedMap);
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
// the names some browsers still have for time zones that were renamed
const OLD = { Calcutta: 'Asia/Kolkata', Kiev: 'Europe/Kyiv', Katmandu: 'Asia/Kathmandu', Rangoon: 'Asia/Yangon', Saigon: 'Asia/Ho_Chi_Minh', Asmera: 'Africa/Asmara', Coral_Harbour: 'America/Atikokan', Godthab: 'America/Nuuk', Faeroe: 'Atlantic/Faroe', Enderbury: 'Pacific/Kanton', Ponape: 'Pacific/Pohnpei', Truk: 'Pacific/Chuuk' };
async function firstSpot() {
  const last = keep.get('spot', null);
  if (last) { setSpot(last.lat, last.lon, last.h, last.how === 'gps' ? 'last' : last.how, null, last.town); } else {
    let z = 'Europe/Brussels'; try { z = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { /* keep the default */ }
    const zones = await fetch('data/zones.json').then((r) => r.json()).catch(() => ({})), last = z.split('/').pop();
    z = OLD[last] || [z, 'America/Argentina/' + last, 'America/Indiana/' + last, 'America/Kentucky/' + last].find((k) => zones[k]); const p = zones[z];
    if (p) setSpot(p[0], p[1], 0, 'guess', null, z.split('/').pop().replace(/_/g, ' ')); else setSpot(50.8467, 4.3525, 0, 'any', null, 'Brussels');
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
  set($('#spot-t'), how === 'gps' ? `Your exact spot, within ${W.nf(Math.max(1, Math.round(S.acc)))} m.` : how === 'last' ? 'Your last spot.' : how === 'guess' ? `Near ${name}, guessed from your clock.` : how === 'any' ? `This is what flies over ${name}. Your clock doesn't tell where you are.` : how === 'town' ? `${name}.` : `${S.spot.lat.toFixed(3)}, ${S.spot.lon.toFixed(3)}.`);
  b.textContent = how === 'last' ? 'Update' : 'Use my exact spot'; b.hidden = how === 'gps';
}
// To your spot, about 500 km around you: that is how far the planes are asked for. A second tap goes down to your streets.
const nearZoom = () => { const f = free(); return Math.log2(Math.min(f.w, f.h * 1.25) / 500 * 40075 * Math.cos(S.spot.lat * E.RAD) / 512); };
function toMe() {
  const m = earth.map, c = m.getCenter(), z = nearZoom(), here = T.toPlace(S.spot, c.lat, c.lng).km < 25 && Math.abs(m.getZoom() - z) < .3; S.follow = false;
  m.flyTo({ center: [S.spot.lon, S.spot.lat], zoom: S.sel && S.sel.kind === 'put' ? Math.max(m.getZoom(), 14) : here ? 11 : z, pitch: 0, bearing: 0, duration: 2200 }); paintFollow();
}
const toFar = () => { S.follow = false; const lat = E.clamp(S.spot.lat * .8, -50, 50); earth.map.flyTo({ center: [S.spot.lon, lat], zoom: homeZoom(lat), pitch: 0, bearing: 0, duration: 1800 }); paintFollow(); };

/* ---------- satellites ---------- */
const worker = new Worker('sats-worker.js', { type: 'module' });
worker.onmessage = (e) => {
  const m = e.data;
  if (m.is === 'loaded') { worker.postMessage({ do: 'kinds' }); S.made = m.made; satsHere(); }
  else if (m.is === 'kinds') { const was = S.sel && S.sel.kind === 'sat' && S.sats ? S.sats.ids[S.sel.i] : 0; S.sats = { n: m.v.length, flag: m.v, names: m.names, cospar: m.cospar, ids: m.ids }; S.stations = [25544, 48274].map((id) => m.ids.indexOf(id)).filter((i) => i >= 0); S.hubble = m.ids.indexOf(20580); S.things = m.names.map((n, i) => satThing(n, KINDS[m.v[i] & 127])); if (was) { const i = m.ids.indexOf(was); if (i < 0) select(null); else S.sel.i = i; } S.passes = {}; S.over = null; earth.setSats(m.v, pics()); restart(); askPasses(); }
  else if (m.is === 'all') gotFrame(m);
  else if (m.is === 'track') { if (S.sel && S.sel.kind === 'sat' && S.sel.i === m.i) drawTrack(m); }
  else if (m.is === 'about') { if (S.sel && S.sel.i === m.list[0].i) { S.sel.about = m.list[0]; paintCard(); } }
  else if (m.is === 'passes') { if (m.key.startsWith('sel ')) { if (S.sel && 'sel ' + S.sel.i === m.key) { S.sel.passes = m.list; paintCard(); } } else { S.passes[m.key] = m.list; paintNext(); } }
  else if (m.is === 'error') { console.warn('satellites:', m.of, m.text); if (m.of === 'load') noSats(); }
};
worker.onerror = () => { noSats(); };
function pics() { // which picture and how large. The stations are drawn on top of the others, and what is docked to them is part of them.
  const a = new Float32Array(S.sats.n * 2); for (let i = 0; i < S.sats.n; i++) if (!S.stations.includes(i) && !visitor(i)) { a[i * 2] = ICONS.indexOf(S.things[i]); a[i * 2 + 1] = big(S.things[i]); } return a;
}
let satTimer = 0, satTries = 0, satTag = '', satAt = 0; // satAt: when the newest orbits came
async function getSats() {
  clearTimeout(satTimer); if (S.sats && (up.isOpen || look.isOpen)) { satTimer = setTimeout(getSats, 60000); return; } // not while somebody looks at them
  try {
    const r = await fetch(LIVE + 'sats.gz', { cache: 'no-cache' }), tag = r.headers.get('ETag') || r.headers.get('Last-Modified') || ''; if (!r.ok) throw new Error(String(r.status));
    if (S.sats && tag && tag === satTag) return satsHere(); const b = await r.arrayBuffer(); satTag = tag; worker.postMessage({ do: 'load', data: b }, [b]);
  } catch { noSats(); }
}
function satsHere() { satAt = Date.now(); satTries = 0; $('#sats-msg').hidden = true; clearTimeout(satTimer); satTimer = setTimeout(getSats, 3 * 36e5); }
function noSats() { // tried again by itself, first quickly, then every two minutes
  satTag = ''; clearTimeout(satTimer); satTimer = setTimeout(getSats, Math.min(120, 5 * 2 ** satTries++) * 1000); if (S.sats) return;
  set($('#head'), "The satellites didn't load"); set($('#sats-msg span'), 'Maybe the connection is gone. This page tries again by itself.'); $('#sats-msg').hidden = false; paintNext();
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
  S.k1 = m; S.shown = m.shown; swap(); if (!S.on) { S.on = true; opening(); $('#up-go').disabled = false; if (upWanted !== null) { const h = upWanted; upWanted = null; setTimeout(() => goUp(h)); } } ships(); paintAll(); if (S.sel) { paintCard(); if (S.sel.kind === 'sat') askTrack(); }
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
// The opening: everything flies along its path to where it is right now, then the map goes down to your spot.
function opening() {
  const down = () => { if (!S.touched && !S.sel) earth.map.flyTo({ center: [S.spot.lon, S.spot.lat], zoom: nearZoom(), duration: 2600 }); };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return void earth.map.jumpTo({ center: [S.spot.lon, S.spot.lat], zoom: nearZoom() }); const t0 = performance.now(), T0 = 2800, B = 2000;
  const go = (ts) => { const f = E.clamp((ts - t0) / T0, 0, 1); earth.back = B * (1 - f) ** 3; earth.map.triggerRepaint(); if (f < 1) requestAnimationFrame(go); else { earth.back = 0; down(); } }; earth.back = B; requestAnimationFrame(go);
}

/* ---------- rockets, clouds, planes ---------- */
async function getLaunches() {
  try { const r = await fetch(LIVE + 'launches.json', { cache: 'no-cache' }); if (!r.ok) throw new Error(String(r.status)); const j = await r.json(); S.launches = j.list; paintRockets(); askPasses(); } catch { if (!S.launches.length) setTimeout(getLaunches, 60000); }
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
    S.planes = { state: 'live', t: Date.now(), src: got[0].src, list: [...all.values()] }; wait = Math.min(...got.map((g) => g.wait || 12000)); trails();
  } catch { if (Date.now() - S.planes.t > 60000) S.planes = { state: 'off', list: [], t: S.planes.t }; wait = 30000; }
  ships(); credit(); planeTimer = setTimeout(getPlanes, wait);
}
// The tail of a plane: the places it reported in the last minutes. Before the second report it is the way back along its course.
function trails() {
  const t = now(), had = S.trails; S.trails = new Map();
  for (const p of S.planes.list) {
    let l = had.get(p.hex); if (!l) { l = []; if (p.kt > 40) for (const s of [100, 50]) { const q = E.planeNow(p, new Date(p.at - s * 1000)); l.push([p.at - s * 1000, onGlobe(q.lat, q.lon)]); } }
    const last = l[l.length - 1]; if (!last || p.at - last[0] > 2500) l.push([p.at, onGlobe(p.lat, p.lon)]); while (l.length > 2 && l[1][0] < t - 330000) l.shift(); S.trails.set(p.hex, l);
  }
}
// Somebody turns the Earth to another place: its planes are asked for too.
function movedMap() { const c = earth.map.getCenter(); if (live() && earth.map.getZoom() > 4.3 && (!askedAt || T.toPlace({ lat: askedAt.lat, lon: askedAt.lng }, c.lat, c.lng).km > 200)) { clearTimeout(planeTimer); planeTimer = setTimeout(getPlanes, 500); } }
const LICENCE = { 'adsb.lol': 'Planes: ADSB.lol (ODbL)', FlyItalyADSB: 'Flight data: FlyItalyADSB (flyitalyadsb.com), CC BY-SA 4.0' };
function credit() { set($('#credit-p'), S.planes.src ? '. ' + (LICENCE[S.planes.src] || 'Planes: ' + S.planes.src) : ''); }
const fold = (on) => { const c = $('#credit'); if (c.classList.contains('folded') === on) return; c.classList.toggle('folded', on); $('#credit-b').setAttribute('aria-expanded', String(!on)); }; // phones: a tap on the © writes it out again
// Only planes with a signal of the last minute.
export function planesNow(t) {
  if (!live()) return []; const out = [];
  for (const p of S.planes.list) { const age = (t - p.at) / 1000; if (age > 60) continue; const r = E.planeLook(p, new Date(t), S.spot); if (r.alt < 0) continue; out.push({ p, r, age }); }
  return out.sort((a, b) => a.r.km - b.r.km);
}
// From far away planes would only hide the Earth, so they appear on the way down.
const planeFade = () => E.clamp((earth.map.getZoom() - 3.9) / .6, 0, 1);
// Planes and stations are drawn as what they are.
function ships() {
  if (!earth) return; const list = [], s = S.sel;
  if (live()) for (const p of S.planes.list) {
    const k = planeThing(p), pick = !!s && s.hex === p.hex, g = (t) => { const q = E.planeNow(p, new Date(t)), n = E.planeNow(p, new Date(t + 20000)); return { a: earth.flat(onGlobe(q.lat, q.lon, q.m / 1000)), b: earth.flat(onGlobe(n.lat, n.lon, n.m / 1000)), alpha: t - p.at > 60000 ? 0 : pick ? 1 : planeFade(), over: S.heads.has(p.hex) }; };
    list.push({ id: p.hex, shape: ICONS.indexOf(k), size: big(k), pick, tail: S.trails.get(p.hex), at: g });
  }
  const own = S.stations ? [...S.stations] : []; if (s && s.kind === 'sat' && !own.includes(s.i)) own.push(s.i); earth.pick = s && s.kind === 'sat' ? s.i : -1;
  for (const i of own) list.push({ id: 'sat' + i, sat: true, shape: ICONS.indexOf(S.things[i]), size: big(S.things[i]), pick: !!s && s.i === i, at: () => { const v = earth.satAt(i), k = i * 3, s = earth.sats; if (!v) return { a: [0, 0, 0], b: [0, 0, 0], alpha: 0 }; const a = earth.flat(v); return { a, b: earth.flat([v[0] + (s.b[k] - s.a[k]) * .5, v[1] + (s.b[k + 1] - s.a[k + 1]) * .5, v[2] + (s.b[k + 2] - s.a[k + 2]) * .5]) }; } });
  earth.setShips(list);
}

/* ---------- when does something pass? ---------- */
const trains = () => S.launches.filter((l) => l.id && /starlink/i.test(l.n) && Date.now() - l.t > 0 && Date.now() - l.t < 9 * 864e5);
let askedPasses = 0;
function askPasses() {
  if (!S.sats || !S.spot) return; askedPasses = Date.now(); const q = { do: 'passes', lat: S.spot.lat, lon: S.spot.lon, h: S.spot.height, from: Date.now() + S.skew };
  worker.postMessage({ ...q, key: 'stations', ids: [25544, 48274], hours: 24 * 8 }); worker.postMessage({ ...q, key: 'bright', hours: 36, minAlt: 35 });
  for (const l of trains()) worker.postMessage({ ...q, key: 'train ' + l.id, launch: l.id, hours: 48, minAlt: 15 });
}

/* ---------- what is above you ---------- */
let L = null, all = { sats: [], planes: [], look: [] };
const satTitle = (i) => W.satWords(S.sats.names[i], KINDS[S.sats.flag[i] & 127], yearOf(S.sats.cospar[i]));
const visitor = (i) => (S.sats.flag[i] & 127) === 1 && !(S.stations || []).includes(i); // ships and modules that fly with a station
// sats: over your head (higher than halfway up). planes: all near you, with the time they need to be over you. look: what you can really see now.
function gather(t) {
  const date = new Date(t), over = S.over = overNow(t).filter((o) => !visitor(o.i)), sun = T.sunFixed(date), v = T.veil(cloud(t)), sats = [], look = []; L = T.light(date, S.spot, 'town');
  const planes = planesNow(t).map((o) => { const way = E.planeOver(o.p, date, S.spot), head = E.overhead(o.p, date, S.spot), g = { id: 'p' + o.p.hex, hex: o.p.hex, p: o.p, r: o.r, head, soon: !head && way && way.t < 420 ? way.t : null, see: T.seePlane({ alt: o.r.alt, km: o.r.km, m: o.r.m }, L, v) }; return g; });
  for (const o of over) {
    const st = S.stations.includes(o.i), bright = st || !!(S.sats.flag[o.i] & 128), head = o.up / o.km >= Math.SQRT1_2; if (!head && !bright) continue;
    const r = satHere(o.i, t), see = bright ? T.seeSat({ name: S.sats.names[o.i], alt: r.alt, az: r.az, km: r.km, lit: T.lit(sun, r.p), bright }, L, v, date, S.spot) : { yes: false }, q = { id: 's' + o.i, i: o.i, r, high: r.high, see, yes: see.yes, st: st && (S.sats.ids[o.i] === 25544 ? 'station' : 'tiangong') };
    if (head) sats.push(q); if (see.yes) look.push(q);
  }
  look.sort((a, b) => !!b.st - !!a.st || a.see.mag - b.see.mag); planes.sort((a, b) => b.head - a.head || (a.soon ?? 1e4) - (b.soon ?? 1e4) || a.r.ground - b.r.ground);
  S.heads = new Set(planes.filter((o) => o.head).map((o) => o.hex)); return { sats, planes, look };
}
export const highWords = (km) => (km < 1 ? W.nf(Math.round(km * 100) * 10) + ' m' : km < 20 ? W.nf(km, 1) + ' km' : km < 1e4 ? W.nf(Math.round(km)) + ' km' : W.nf(Math.round(km / 100) * 100) + ' km');
const whereWords = (r) => (r.alt >= 80 ? 'Straight up' : `${W.cap(E.wind(r.az))}, ${r.alt < 1.5 ? 'at the horizon' : Math.round(r.alt) + '° up'}`);
const draw = (d, box) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', box || '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); s.append(p); return { s, p }; };
const ARROW = 'M12 2.900L20.900 11.800L18.200 14.500L13.900 10.200V21.300H10.100V10.200L5.800 14.500L3.100 11.800Z', SPOT = 'M12 5.500a6.500 6.500 0 1 0 0 13a6.500 6.500 0 0 0 0-13Z';
// A picture in a box that stays: it is only made again when it shows another thing. A plane is turned the way you would see it from here.
function show(box, thing, w, h, face) {
  if (box.thing !== thing) { box.thing = thing; box.replaceChildren(...(thing ? [inside(thing, w, h)] : [])); } if (thing && box.firstChild.face) box.firstChild.face(face ?? 65);
}
const facing = (p, r) => (p.track || 0) - r.az; // 0: it flies away from you, 180: it comes towards you
// A list that keeps its rows: they change their words, and only move when the order changes.
function lister(ol) {
  const rows = new Map();
  return (list, words, tap) => {
    const used = new Set(); let prev = null;
    for (const o of list) {
      used.add(o.id); let r = rows.get(o.id);
      if (!r) { const li = el('li'), b = el('button'), pic = el('span', 'pic'), a = draw(ARROW), x = el('span'), nm = el('b'), sub = el('span'), val = el('i'), v = el('span'), top = document.createTextNode(''), small = el('small'); b.type = 'button'; x.append(nm, sub); v.append(a.s, top); val.append(v, small); b.append(pic, x, val); li.append(b); r = { li, b, pic, a, nm, sub, val, top, small }; rows.set(o.id, r); }
      r.b.onclick = () => tap(o); const w = words(o); set(r.nm, w.name); set(r.sub, w.sub); if (r.top.data !== w.val) r.top.data = w.val; set(r.small, w.small); r.val.classList.toggle('on', !!w.on); show(r.pic, w.thing, 64, 46, w.face);
      if (w.dir === null) { if (r.d !== SPOT) r.a.p.setAttribute('d', r.d = SPOT); r.a.s.style.transform = ''; } else { if (r.d !== ARROW) r.a.p.setAttribute('d', r.d = ARROW); r.a.s.style.transform = `rotate(${Math.round(w.dir)}deg)`; }
      const next = prev ? prev.nextSibling : ol.firstChild; if (r.li !== next) ol.insertBefore(r.li, next); prev = r.li;
    }
    for (const [k, r] of rows) if (!used.has(k)) { r.li.remove(); rows.delete(k); }
  };
}
const lookList = lister($('#now')), planeList = lister($('#planes')); let headKey = '', order = [], orderAt = 0;
const upTo = (r) => (r.alt >= 80 ? null : r.az);
function paintHead(t) {
  const on = S.planes.state === 'live' && live(), n = all.planes.filter((o) => o.head).length, m = all.sats.length, when = live() ? 'right now' : `at ${W.hm(t)}`, key = [on, n, m, when].join(); if (key === headKey) return; headKey = key;
  const num = (v) => el('b', 'n', W.nf(v)), are = m === 1 && !n ? 'is' : 'are', tail = `${m === 1 ? ' satellite' : ' satellites'} ${are} over your head ${when}`;
  $('#head').replaceChildren(...(on && n ? [num(n), n === 1 ? ' plane and ' : ' planes and ', num(m), tail] : [num(m), tail]));
}
function paintNow() {
  if (!S.k1 || !S.spot) return; const t = now(); all = gather(t); paintHead(t); const c = cloud(t), v = T.veil(c), n = all.look.length, seen = all.planes.filter((o) => o.see.yes && o.r.alt > 12).length;
  set($('#see'), n || seen ? (v === 'some' ? 'There are clouds, so wait for a gap to see them.' : '') : L.sun.alt > -4 ? 'By day the sky is too bright for satellites. They light up after sunset.'
    : v === 'fog' ? "There is fog at your spot, so you can't see them right now." : v === 'clouds' ? `Clouds cover ${c.c}% of your sky, so you can't see them right now.` : 'None of them is bright enough to see at this moment.'); $('#see').hidden = !$('#see').textContent;
  $('#now-box').hidden = !n; lookList(all.look.slice(0, 4), (o) => ({ name: satTitle(o.i).title, sub: `${whereWords(o.r)}, ${o.see.why.replace(/^Look now: /, '')}`, val: highWords(o.high), small: 'high', on: true, dir: upTo(o.r), thing: S.things[o.i] }), (o) => select({ kind: 'sat', i: o.i }, true));
  let l = all.planes; if (Date.now() - orderAt > 5000 || !order.length) { order = l.map((o) => o.id); orderAt = Date.now(); } else { const at = new Map(order.map((k, i) => [k, i])); l = [...l].sort((a, b) => (at.get(a.id) ?? 999) - (at.get(b.id) ?? 999)); } // not a new order every second
  planeList(l.slice(0, S.most), (o) => ({ name: W.planeWords(o.p).title, sub: `${W.planeWords(o.p).flight}, ${highWords(o.r.m / 1000)} high`, val: o.head ? 'over you' : o.soon !== null ? `in ${Math.max(1, Math.round(o.soon / 60))} min` : W.far(o.r.ground), small: o.head ? 'now' : o.soon !== null ? 'over you' : 'away', on: o.head, dir: upTo(o.r), thing: planeThing(o.p), face: facing(o.p, o.r) }), (o) => select({ kind: 'plane', hex: o.hex }, true));
  const off = S.planes.state === 'off' && live(), pn = $('#planes-note'); $('#planes-box').hidden = !live() || S.planes.state === 'wait'; $('#more').hidden = l.length <= 3; set(pn, off ? 'No live signals from planes right now, so none are shown. This page never guesses a plane.' : l.length ? '' : 'No plane near you right now.'); pn.hidden = !pn.textContent;
  layers.set(all.sats, all.planes.filter((o) => o.head));
}
/* ---------- the way up: everything above you, by height ---------- */
const TV = 25; // television satellites stand in the south, seldom higher: they are shown from this height in the sky on
function upThings() {
  const t = now(), out = [], had = new Set(), date = new Date(t), side = (r) => ({ u: Math.sin(r.az * E.RAD) * Math.min(1, Math.tan((90 - r.alt) * E.RAD)) });
  const sat = (i, r, o = {}) => { had.add(i); out.push({ id: 's' + i, thing: S.things[i], title: satTitle(i).title, sub: o.sub || `${highText(r.high)} high, ${o.on ? 'you can see it now' : W.far(r.km) + ' away'}`, km: r.high, on: o.on, off: o.off, go: { kind: 'sat', i }, at: (q) => { const p = satHere(i, q); return p && !o.off ? side(p) : null; } }); };
  for (const o of all.sats) sat(o.i, o.r, { on: o.yes });
  // Dozens of them stand side by side in the south: six for television from one end to the other, and one for the weather.
  const south = (S.over || []).filter((o) => !had.has(o.i) && o.up / o.km > Math.sin(TV * E.RAD) && /^(tv|weather)$/.test(S.things[o.i])).map((o) => ({ i: o.i, r: satHere(o.i, t), k: S.things[o.i] })).filter((o) => Math.abs(o.r.high - 35786) < 150), tv = south.filter((o) => o.k === 'tv'), a0 = Math.min(...tv.map((o) => o.r.az)), wide = Math.max(...tv.map((o) => o.r.az)) - a0 + .01, bins = [];
  for (const o of tv) { const b = Math.floor((o.r.az - a0) / wide * 6); if (!bins[b] || o.r.alt > bins[b].r.alt) bins[b] = o; } bins.push(south.filter((o) => o.k === 'weather').sort((a, b) => b.r.alt - a.r.alt)[0]);
  for (const o of bins) if (o) sat(o.i, o.r, { sub: `${highText(o.r.high)} high, in the ${E.wind(o.r.az)}, ${Math.round(o.r.alt)}° up` });
  for (const i of [...S.stations, S.hubble]) if (i >= 0 && !had.has(i)) { const r = satHere(i, t); if (r) sat(i, r, { off: true, sub: `Flies here, but it is ${W.far(r.km)} from you now` }); }
  for (const o of all.planes.filter((q) => q.r.km < 60).slice(0, 12)) { const w = W.planeWords(o.p); out.push({ id: o.id, thing: planeThing(o.p), title: w.title, sub: `${w.flight}, ${highText(o.r.m / 1000)} high, ${o.head ? 'over you' : W.far(o.r.ground) + ' away'}`, km: o.r.m / 1000, on: o.head, go: { kind: 'plane', hex: o.hex }, at: (q) => { const r = E.planeLook(o.p, new Date(q), S.spot); return { ...side(r), deg: facing(o.p, r) }; } }); }
  return out;
}
const MIX = {
  internet: ['Internet', 'Starlink, OneWeb and others'], navigation: ['Navigation', 'GPS, Galileo, BeiDou: your phone uses them'], photos: ['Cameras', 'They photograph the Earth'], weather: ['Weather', 'They watch clouds, sea and air'],
  tv: ['Television and radio', 'They always stand at the same point in the sky'], phone: ['Phone and messages', 'For calls where there is no mast'], military: ['Government and military', "Little is said about what they do"], science: ['Science', 'Telescopes and measuring instruments'],
  station: ['Space stations', 'With the ships docked to them'], rocket: ['Old rocket parts', 'Left over from launches, still circling'], other: ['Other satellites', 'Small tests, students, companies'],
};
// All kinds down to the horizon. One can be picked, then only those are on the map.
function paintMix() {
  if (!S.over) return; $('#mix-box').hidden = false; const n = {}; for (const o of S.over) { const k = KINDS[S.sats.flag[o.i] & 127]; n[k] = (n[k] || 0) + 1; }
  const u = $('#mix'), only = earth.only >= 0 ? KINDS[earth.only] : ''; u.replaceChildren(); set($('#mix-p'), `${W.nf(S.over.length)} satellites are above your horizon. Most of them stand low and far away. Pick a kind to see only those on the map.`);
  for (const [k, c] of Object.entries(n).sort((a, b) => (a[0] === 'other') - (b[0] === 'other') || b[1] - a[1])) {
    const li = el('li', only === k ? 'on' : ''), b = el('button', '', MIX[k][0]); b.type = 'button'; b.setAttribute('aria-pressed', only === k); b.append(el('b', '', W.nf(c)));
    b.onclick = () => { earth.only = only === k ? -1 : KINDS.indexOf(k); earth.map.triggerRepaint(); paintMix(); if (earth.only >= 0 && earth.map.getZoom() > 3) toFar(); }; li.append(b); u.append(li);
  }
  const w = $('#mix-w'); w.hidden = !only; if (only) set(w, `${MIX[only][1]}. Only these are on the map now, tap again to see all.`);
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
    const li = el('li', e === ev[0] ? 'sign' : ''), t = el('time', '', W.hm(e.t)), x = el('div'), b = el('button', 'text', 'Remind me'), c = el('button', 'text', 'Show me'); t.append(el('small', '', dayWord(e.t))); x.append(el('b', '', e.a), el('span', '', e.b)); if (e.c) x.append(el('span', '', e.c));
    const pc = el('span', 'pic'); show(pc, S.things[e.i], 64, 58);
    b.type = c.type = 'button'; b.onclick = () => ics(e); c.onclick = () => { S.touched = true; goTo(e.t + (e.till - e.t) / 2, 1); select({ kind: 'sat', i: e.i }, false); S.follow = true; paintFollow(); }; x.append(b, c); li.append(t, x, pc); ol.append(li);
  }
  if (!ev.length) { const p = later[0]; ol.append(el('li', '', '')); ol.firstChild.append(el('time', '', p ? dayWord(p.start.t) : ''), el('span', '', p ? `The next space station you can see comes at ${W.hm(p.start.t)}.` : S.passes.stations ? 'Nothing bright passes over you in the next days.' : S.sats || !satTries ? 'Working it out.' : 'Waiting for the satellites.')); }
}
function ics(e) {
  const f = (t) => new Date(t).toISOString().replace(/[-:]|\.\d+/g, ''), x = (s) => s.replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n');
  save(new Blob([['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//over//EN', 'BEGIN:VEVENT', `UID:${f(e.t)}-${Math.random().toString(36).slice(2)}`, `DTSTAMP:${f(Date.now())}`, `DTSTART:${f(e.t)}`, `DTEND:${f(e.till || e.t + 6e5)}`, `SUMMARY:${x(e.a)}`, `DESCRIPTION:${x(e.b)}`, 'BEGIN:VALARM', 'TRIGGER:-PT10M', 'ACTION:DISPLAY', `DESCRIPTION:${x(e.a)}`, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')], { type: 'text/calendar' }), 'reminder.ics');
}
function save(blob, name) { const a = el('a'), u = URL.createObjectURL(blob); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 30000); }

/* ---------- rockets ---------- */
const soon = () => S.launches.filter((q) => (q.exact === 'DAY' ? Math.floor(q.t / 864e5 + 1) * 864e5 : q.t + 25 * 60000) > Date.now() && launchTime(q) !== null && !/Success|Failure/.test(q.state));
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
    x.append(el('b', '', rocketName(q)), el('span', '', `${cargo(q) ? cargo(q) + ', from ' : 'From '}${padName(q)}`), el('span', see.yes ? 'yes' : '', see.yes ? see.why : `${q.exact === 'DAY' ? '' : q.t < t ? 'Lifting off about now, ' : W.cap(W.inTime(q.t - t)) + ', '}${W.nf(Math.round(p.km / 10) * 10)} km from you`)); b.type = 'button'; b.onclick = () => select({ kind: 'rocket', id: q.n + q.t }, true); x.append(b); const pc = el('span', 'pic'); show(pc, rocketThing(rocketName(q)), 64, 78); li.append(tm, x, pc); ol.append(li);
  }
}

/* ---------- one thing up close ---------- */
let cameFrom = null; // where the keyboard was in the lists before a card opened
export function select(o, fly) {
  const at = document.activeElement; if (o && $('#home').contains(at)) cameFrom = at;
  S.sel = o; S.follow = false; if (earth) { earth.calmTo = o && o.kind === 'sat' ? .42 : 1; for (const k of ['track', 'sight', 'ring']) earth.setLine(k); }
  const own = marks.owns(o), putting = !!o && o.kind === 'put'; $('#home').hidden = !!o; $('#card').hidden = !o || own; $('#mark').hidden = !own || putting; $('#put').hidden = !putting; $('#pin').classList.toggle('on', putting);
  if (document.documentElement.classList.toggle('putting', putting) || putting !== S.putting) { S.putting = putting; pad(); } if (o) $('#scroll').scrollTo({ top: wide() || putting ? 0 : Math.min($('#scroll').scrollTop, innerHeight * .3) });
  if (o && o.kind === 'sat') { worker.postMessage({ do: 'about', key: 1, ids: [o.i] }); askTrack(); worker.postMessage({ do: 'passes', key: 'sel ' + o.i, ids: [S.sats.ids[o.i]], lat: S.spot.lat, lon: S.spot.lon, h: S.spot.height, from: Date.now() + S.skew, hours: 72 }); }
  if (o && fly) { const v = placeOf(o, now()); if (v) { const g = offGlobe(v); earth.map.flyTo({ center: [g.lon, g.lat], zoom: o.kind === 'rocket' ? Math.max(earth.map.getZoom(), 5) : o.kind === 'plane' || o.kind === 'mark' ? Math.max(earth.map.getZoom(), 8) : Math.min(seeZoom(g.km, g.lat), Math.max(homeZoom(g.lat), Math.min(earth.map.getZoom(), 3))), duration: 1500 }); } }
  ships(); if (own) marks.paint(o, true); else paintCard(); paintFollow(); if (!o) paintAll();
  if (o && cameFrom === at) { const h = [...document.querySelectorAll('#card-t, #mark-t, #put h2')].find((q) => q.offsetParent); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } } else if (!o && cameFrom) { const q = cameFrom; cameFrom = null; if (q.isConnected && q.offsetParent) q.focus({ preventScroll: true }); }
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
  const o = S.sel; if (!o) return; if (marks.owns(o)) return marks.paint(o); const t = now(), f = [], go = $('#card-go'), fo = $('#card-follow'), nx = $('#card-next'); let title = '', what = '', see = null, src = '', r = null, pic = null; nx.replaceChildren(); fo.hidden = false;
  if (o.kind === 'sat') {
    if (!S.k1) return; const w = satTitle(o.i), date = new Date(t), a = o.about; r = satHere(o.i, t); if (!r) return select(null); if (!L) gather(t); title = w.title; what = w.what + (a && Math.abs(a.minutes - 1436) < 8 && Math.abs(r.high - 35786) < 300 && a.tilt < 20 ? ` It goes round as fast as the Earth turns, so it always stays above the same ${a.tilt < 2 ? 'place' : 'part of it'}.` : '');
    see = T.seeSat({ name: S.sats.names[o.i], alt: r.alt, az: r.az, km: r.km, lit: T.lit(T.sunFixed(date), r.p), bright: !!(S.sats.flag[o.i] & 128) || S.stations.includes(o.i) }, L, T.veil(cloud(t)), date, S.spot);
    f.push(['Height', highWords(r.high)], ['Speed', a && a.kms ? W.nf(Math.round(a.kms * 360) * 10) + ' km/h' : ''], ['From you', W.far(r.km)], ['Where to look', r.alt > 0 ? whereWords(r) : ''], ['Once round the Earth', a ? (a.minutes < 1300 ? W.nf(a.minutes) + ' min' : W.nf(a.minutes / 60) + ' hours') : ''], ['Launched', String(yearOf(S.sats.cospar[o.i]) || '')]);
    src = a ? `Worked out from its orbit, measured ${W.nf(Math.max(1, (t - a.epoch) / 36e5))} hours ago.` : '';
    const p = o.passes && o.passes.find((q) => q.end.t > t); if (o.passes) { const li = el('li'), x = el('div'); if (p) { const tm = el('time', '', W.hm(p.start.t)); tm.append(el('small', '', dayWord(p.start.t))); const b = el('button', 'text', 'Remind me'); b.type = 'button'; b.onclick = () => ics({ t: p.start.t, till: p.end.t, a: title, b: `From ${E.wind(p.start.az)} to ${E.wind(p.end.az)}` }); x.append(el('b', '', 'Next time you can see it'), el('span', '', `${W.cap(E.wind(p.start.az))} to ${E.wind(p.end.az)}, ${Math.round(p.top.alt)}° up at most`), b); li.append(tm, x); nx.append(li); } }
    pic = [S.things[o.i]];
    const v = earth.satAt(o.i); if (v) { earth.setLine('ring', around(v), { color: [1, .82, .29, .5], width: 1.2 }); if (r.alt > 0) earth.setLine('sight', [S.spot, null].map((q) => (q ? onGlobe(q.lat, q.lon) : v)), { color: [1, .82, .29, .9], width: 1.3 }); else earth.setLine('sight'); }
  } else if (o.kind === 'plane') {
    const p = S.planes.list.find((q) => q.hex === o.hex), age = p ? (t - p.at) / 1000 : 99; if (!p || age > 60) { title = o.title || 'Plane'; what = 'Its signal is gone, so it is no longer shown.'; fo.hidden = true; } else {
      const w = W.planeWords(p); r = E.planeLook(p, new Date(t), S.spot); pic = [planeThing(p), facing(p, r)]; if (!L) gather(t); o.title = w.title; title = w.line || w.title; what = `${w.line ? W.cap(w.what) + '. ' : ''}Flight ${w.flight}${p.reg && p.reg !== w.flight ? ', registration ' + p.reg : ''}.`; see = T.seePlane({ alt: r.alt, km: r.km, m: r.m }, L, T.veil(cloud(t)));
      f.push(['Height', highWords(r.m / 1000)], ['Speed', W.nf(p.kt * 1.852) + ' km/h'], ['From you', W.far(r.km)], ['Where to look', r.alt > 0 ? whereWords(r) : ''], ['Heading', W.cap(E.wind(p.track || 0))], ['Sound reaches you after', r.alt > 0 && r.km < 25 ? Math.round(r.km / .33) + ' s' : '']); src = `From the plane's own radio signal, ${Math.max(0, Math.round(age))} seconds ago.`; }
  } else if (o.kind === 'rocket') {
    const q = rocketOf(o.id); if (!q) return select(null); const p = T.toPlace(S.spot, q.lat, q.lon), d = q.t - Date.now(); pic = [rocketThing(rocketName(q))]; title = rocketName(q); what = `${cargo(q) ? cargo(q) + '. ' : ''}Launches from ${padName(q)}.`; see = T.seeRocket(p.km, p.az, q.t, S.spot); fo.hidden = true;
    f.push(timed(q) ? [d > 0 ? 'Lifts off in' : 'Lifted off', countdown(d) + (d > 0 ? '' : ' ago')] : ['', ''], ['Your time', q.exact === 'DAY' ? `${launchDay(q)}, time not set` : `${launchDay(q)} ${launchTime(q)}`], ['From you', W.nf(Math.round(p.km / 10) * 10) + ' km'], ['Direction', W.cap(E.wind(p.az))], ['By', q.by || '']); src = 'Launch times change often. Data: Launch Library.';
    const b = el('button', 'text', 'Remind me'), li = el('li'); b.type = 'button'; b.onclick = () => ics({ t: q.t, a: title + ' lifts off', b: what }); li.append(el('time', '', ''), b); if (d > 0 && timed(q)) nx.append(li);
  } else if (o.kind === 'place') { const n = near(o.lat, o.lon); title = n ? (n.km < 3 ? n.name : `Near ${n.name}`) : 'This place'; what = `${n ? n.country + '. ' : ''}${o.lat.toFixed(4)}, ${o.lon.toFixed(4)}.`; f.push(['From you', W.far(T.toPlace(S.spot, o.lat, o.lon).km)]); }
  const pb = $('#card-pic'); pb.hidden = !pic; if (pic) show(pb, pic[0], Math.round(Math.min(170, $('#sheet').clientWidth * .4)), 112, pic[1]);
  set($('#card-t'), title); set($('#card-w'), what); const s = $('#card-s'); set(s, see ? see.why + (see.yes ? '' : '.') : ''); s.classList.toggle('yes', !!(see && see.yes));
  go.textContent = o.kind === 'place' ? 'Put a marker here' : 'Point me to it'; go.disabled = o.kind !== 'place' && !(r && r.alt > 0); go.hidden = o.kind === 'rocket';
  const dl = $('#card-f'), rowsF = f.filter((q) => q[1]); if (dl.children.length !== rowsF.length || dl.dataset.k !== rowsF.map((q) => q[0]).join()) { dl.replaceChildren(); dl.dataset.k = rowsF.map((q) => q[0]).join(); for (const [a] of rowsF) { const d = el('div'); d.append(el('dt', '', a), el('dd')); dl.append(d); } }
  rowsF.forEach((q, i) => set(dl.children[i].lastChild, q[1])); set($('#card-src'), src);
}
const countdown = (ms) => { const s = Math.abs(Math.round(ms / 1000)), d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60, p = (v) => String(v).padStart(2, '0'); return d ? `${d} d ${h} h` : `${h}:${p(m)}:${p(s % 60)}`; };
function paintFollow() { $('#card-follow').textContent = S.sel && S.sel.kind === 'place' ? "See what's above" : S.follow ? 'Stop following' : 'Follow it'; }

/* ---------- names on the globe ---------- */
const tags = new Map(), box = $('#tags'); let walls = []; // walls: the buttons, no name runs under them
function wantTags() {
  const out = [{ id: 'you', cls: 'you', a: 'You', b: '', v: () => onGlobe(S.spot.lat, S.spot.lon), top: 3 }], s = S.sel;
  for (const i of S.stations || []) out.push({ id: 's' + i, cls: s && s.i === i ? 'ship pick' : 'ship', a: S.sats.ids[i] === 25544 ? 'Space station' : 'Chinese space station', b: '', v: () => { const v = earth.satAt(i); return v && earth.flat(v); }, gap: () => earth.most * big(S.things[i]) * .5 + 4, top: 2 });
  if (s && s.kind === 'sat' && !(S.stations || []).includes(s.i)) out.push({ id: 'pick', cls: 'pick', a: satTitle(s.i).title, b: '', v: () => { const v = earth.satAt(s.i); return v && earth.flat(v); }, gap: () => earth.most * big(S.things[s.i]) * .5 + 6, top: 5 });
  if (s && s.kind === 'plane') out.push({ id: 'pick', cls: 'pick', a: s.title || '', b: '', v: () => placeOf(s, now()), gap: () => earth.plane * .6 + 6, top: 5 });
  if (s && s.kind === 'place') out.push({ id: 'pick', cls: 'pad pick', a: 'This place', b: '', v: () => placeOf(s), top: 5 });
  out.push(...marks.tags());
  const pads = new Map(); for (const q of soon()) { const k = q.lat.toFixed(1) + q.lon.toFixed(1); if (!pads.has(k) && pads.size < 5) pads.set(k, q); } if (s && s.kind === 'rocket') { const q = rocketOf(s.id); if (q) pads.set(q.lat.toFixed(1) + q.lon.toFixed(1), q); }
  for (const [k, q] of pads) out.push({ id: 'pad' + k, cls: 'pad' + (s && s.id === q.n + q.t ? ' pick' : ''), a: rocketName(q), b: Math.abs(q.t - Date.now()) < 36e5 * 24 && timed(q) ? (q.t > Date.now() ? 'in ' : 'since ') + countdown(q.t - Date.now()) : launchDay(q), v: () => onGlobe(q.lat, q.lon), top: 1 });
  if (live() && earth && earth.map.getZoom() > 6.3) { // flight numbers around the middle of the screen
    const c = earth.map.getCenter(), t = now(), near = S.planes.list.filter((p) => t - p.at < 60000).map((p) => ({ p, d: Math.hypot(p.lat - c.lat, (p.lon - c.lng) * Math.cos(c.lat * E.RAD)) })).sort((a, b) => a.d - b.d).slice(0, 22);
    const over = new Map(all.planes.map((o) => [o.hex, o.head || (o.soon !== null && o.soon < 300)]));
    for (const { p } of near) if (!(s && s.hex === p.hex)) out.push({ id: 'p' + p.hex, cls: over.get(p.hex) ? 'fl near' : 'fl', a: W.planeWords(p).flight, b: '', v: () => placeOf({ kind: 'plane', hex: p.hex }, now()), gap: () => earth.plane * .5 + 2, top: 0 });
  }
  return out;
}
function refreshTags() {
  if (!earth || earth.none || !S.spot) return; const used = new Set(); walls = [...document.querySelectorAll('#brand, #find, #tools, #time button, #credit p, #dots.on')].map((e) => e.getBoundingClientRect()).filter((r) => r.width).map((r) => [r.left - 3, r.top - 3, r.right + 3, r.bottom + 3]);
  for (const w of wantTags()) { used.add(w.id); let g = tags.get(w.id); if (!g) { g = { e: el('div', 'tag'), s: el('span'), a: document.createTextNode(''), b: el('small') }; g.s.append(g.a, g.b); g.e.append(g.s); if (w.pic) { g.pic = w.pic(); g.e.prepend(g.pic.el); } box.append(g.e); tags.set(w.id, g); } const c = 'tag ' + w.cls; if (g.cls !== c) { g.cls = c; g.e.className = c; g.flip = undefined; } if (g.a.data !== w.a) { g.a.data = w.a; g.w = 0; } if (g.b.textContent !== w.b) { g.b.textContent = w.b; g.w = 0; } g.v = w.v; g.top = w.top; g.gap = w.gap; }
  for (const [k, g] of tags) if (!used.has(k)) { g.e.remove(); tags.delete(k); } else if (g.pic) watch(g);
  const mine = [{ lat: S.spot.lat, lon: S.spot.lon, n: 'You' }, ...marks.where()], key = JSON.stringify(mine); if (key !== S.mine) { S.mine = key; earth.mine(mine); }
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
let dotsOn = false; // the line that says what the dots are
function drawTags() {
  eyes(); const far = S.on && earth.map.getZoom() < 3.3; if (far !== dotsOn) { $('#dots').classList.toggle('on', dotsOn = far); refreshTags(); }
  const side = free().side, low = innerHeight - (wide() ? 0 : free().low), done = walls.slice(), list = [...tags.values()].sort((a, b) => b.top - a.top);
  for (const g of list) { if (!g.w) { g.w = g.s.offsetWidth || 1; g.h = g.s.offsetHeight || 16; } }
  for (const g of list) {
    const v = g.v(), p = v && earth.at(v), gap = g.gap ? Math.round(g.gap()) : 15, off = !p || p.hidden || p.x < side - 4 || p.x > innerWidth + 10 || p.y < -10 || p.y > innerHeight + 10; g.e.classList.toggle('off', off); if (off) continue;
    const y = p.y - (g.pic ? 31 : 10); g.e.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`; if (g.pic) done.push([p.x - 13, p.y - 36, p.x + 13, p.y + 3]);
    const at = (left) => (left ? [p.x - gap - g.w - 2, y, p.x - gap + (g.pic ? 1 : 4), y + 4 + g.h] : [p.x + gap - (g.pic ? 1 : 5), y, p.x + gap + 1 + g.w, y + 4 + g.h]), bad = (b) => b[0] < side || b[2] > innerWidth - 4 || done.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
    let flip = !!g.flip, b = at(flip), hit = bad(b); if (hit && !bad(at(!flip))) { flip = !flip; b = at(flip); hit = false; } if (g.flip !== flip) { g.flip = flip; g.e.classList.toggle('flip', flip); g.was = 0; } // stays on its side as long as there is room
    if (hit && /pick/.test(g.cls)) { // a long name on a small screen: under what was picked, or above it, and next to the buttons
      const d = g.pic ? 9 : g.gap ? gap * .8 + 5 : 13, put = (y0) => { let x0 = Math.max(side + 6, Math.min(innerWidth - 6 - g.w, p.x - g.w / 2)); for (const q of walls) if (y0 < q[3] && y0 + g.h > q[1] && x0 < q[2] && x0 + g.w > q[0]) x0 = q[0] - g.w - 3; return [x0, y0, x0 + g.w, y0 + g.h]; };
      b = put(p.y + d); if (bad(b)) { const up = put(p.y - (g.pic ? 38 : d) - g.h); if (!bad(up)) b = up; } g.s.style.left = b[0] - p.x + 'px'; g.s.style.right = 'auto'; g.s.style.top = b[1] - p.y + 3 + 'px'; g.free = true; done.push(b); g.s.style.visibility = p.y > low + 20 ? 'hidden' : ''; continue;
    }
    if (g.free) { g.free = false; g.was = 0; g.s.style.left = g.s.style.right = g.s.style.top = ''; }
    if (g.gap && g.was !== gap) { g.was = gap; g.s.style[flip ? 'right' : 'left'] = gap + 'px'; g.s.style[flip ? 'left' : 'right'] = 'auto'; }
    g.s.style.visibility = (hit && !/pick/.test(g.cls)) || p.y > low + 20 ? 'hidden' : ''; if (!hit) done.push(b);
  }
}

/* ---------- tapping and pointing ---------- */
function under(pt, reach) {
  const mk = marks.under(pt); if (mk) return mk;
  if (S.k1) { let b = null; const t = now(); for (const q of earth.ships) { const g = q.at(t), p = g.alpha === 0 ? null : earth.at(g.a); if (!p || p.hidden) continue; const d = Math.hypot(p.x - pt.x, p.y - pt.y); if (d < Math.max(reach + 6, earth.half(q)) && (!b || d < b.d)) b = { d, id: q.id }; } if (b) return b.id.startsWith('sat') ? { kind: 'sat', i: +b.id.slice(3) } : { kind: 'plane', hex: b.id }; }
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
  const px = 7.6 * S.speed * 512 * 2 ** earth.map.getZoom() / 40075, gap = E.clamp(300 / px, 30, 1000); if (ts - lastTick < gap || look.isOpen || up.isOpen) return; lastTick = ts;
  if (S.follow && S.sel) { const v = placeOf(S.sel, t); if (v && !earth.map.isZooming()) { const g = offGlobe(v); earth.map.setCenter([g.lon, E.clamp(g.lat, -85, 85)]); } }
  earth.map.triggerRepaint();
}
setInterval(() => {
  if (document.hidden || !S.spot) return; paintTime(); if (!S.on) return; if (up.isOpen) { all = gather(now()); return up.refresh(); } openWanted(); refreshTags(); if (S.sel) { paintCard(); if (S.sel.kind === 'sat' && Date.now() - trackAt > 30000) askTrack(); } else paintNow();
  if (Date.now() - lastSlow > 20000) { lastSlow = Date.now(); if (!S.sel) { paintMix(); paintNext(); paintRockets(); } }
}, 1000);
function paintAll() { if (!S.spot) return; paintTime(); if (S.on) { refreshTags(); if (!S.sel) { paintNow(); paintMix(); } } paintNext(); paintRockets(); }
async function clockCheck() { // the phone's clock against a server's: a minute off would put satellites in the wrong place
  try { const a = Date.now(), r = await fetch('data/zones.json', { method: 'HEAD', cache: 'no-store' }), b = Date.now(), d = Date.parse(r.headers.get('date')); if (Number.isFinite(d) && b - a < 4000) { const off = d + 500 - (a + b) / 2; if (Math.abs(off) > 2500) { S.skew = off; restart(); } } } catch { /* offline */ }
}

/* ---------- search ---------- */
// The town a place belongs to. The list is loaded when somebody needs it.
function near(lat, lon) { if (!townsReady()) loadTowns().then(() => { if (townsReady() && S.sel) paintCard(); }); return townAt(lat, lon); }
function find() {
  const ol = $('#hits'), text = $('#q').value, only = !!S.sel && S.sel.kind === 'put'; // moving a marker: only places
  const to = (lat, lon, zoom, how, name) => () => { if (only) return void earth.map.flyTo({ center: [lon, lat], zoom, duration: 2200 }); setSpot(lat, lon, 0, how, null, name); select(null); toMe(); };
  const found = search(text, {
    S, only, title: satTitle, skip: visitor,
    planes: S.planes.list.map((p) => { const w = W.planeWords(p); return { keys: [p.flight, p.reg, w.title, p.hex], row: () => ({ pic: inside(planeThing(p), 60, 40), name: w.title, sub: 'Plane, flight ' + w.flight, go: () => select({ kind: 'plane', hex: p.hex }, true) }) }; }),
    rockets: soon().map((l) => ({ keys: [l.n, rocketName(l), l.from], row: () => ({ pic: inside(rocketThing(rocketName(l)), 60, 44), name: rocketName(l), sub: `Rocket, ${launchDay(l).replace(/^T/, 't')}, from ${padName(l)}`, go: () => select({ kind: 'rocket', id: l.n + l.t }, true) }) })),
    sat: (i) => { const w = satTitle(i); return { pic: inside(S.things[i], 60, 44), name: w.title, sub: w.what, go: () => select({ kind: 'sat', i }, true) }; },
    town: (t, name, land) => ({ pic: pin().el, name, sub: only ? land : `${land}. See what's above it`, go: to(t.lat, t.lon, 12.5, 'town', t.n) }),
    point: (a, b) => ({ pic: pin().el, name: `${a}, ${b}`, sub: 'This exact point', go: to(a, b, 15, 'typed', '') }),
  });
  ol.replaceChildren(); if (found.close) ol.append(el('li', 'dim', 'Nothing is called exactly that. These come close:'));
  for (const h of found.list) { const li = el('li'), b = el('button'), x = el('span'); b.type = 'button'; x.append(el('b', '', h.name), el('span', '', h.sub)); b.append(h.pic, x); b.onclick = () => { $('#search').close(); h.go(); }; li.append(b); ol.append(li); }
  if (!found.list.length && text.trim().length > 1) ol.append(el('li', 'dim', townsReady() ? 'Nothing found.' : 'Looking for it.'));
}

/* ---------- the pages of the card ---------- */
let page = 'now', settle = 0;
function tab(k) {
  const same = k === page && !S.sel, sc = $('#scroll'); page = k; if (S.sel) select(null);
  for (const n of ['now', 'next', 'places', 'more']) $('#tab-' + n).hidden = n !== k; for (const b of document.querySelectorAll('#tabs [data-tab]')) if (b.dataset.tab === k) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  if (wide()) sc.scrollTop = 0; else { // on a phone the page comes up over the map; a second tap puts it down again
    const top = k === 'now' || (same && sc.scrollTop > 40) ? 0 : Math.round(innerHeight * .4), go = () => sc.scrollTo({ top, behavior: 'smooth' });
    clearTimeout(settle); sc.style.overflowAnchor = 'none'; go(); // two quick taps: the browser can still be on the way to the first page and then forget the second
    settle = setTimeout(() => { sc.style.overflowAnchor = ''; if (!top && sc.scrollTop > 40) go(); }, 500);
  }
  paintAll();
}
function paintTheme() { for (const b of document.querySelectorAll('#themes button')) b.setAttribute('aria-checked', b.dataset.theme === theme.choice); }

/* ---------- buttons ---------- */
const ICON = { // drawn for this page: filled shapes, no outlines
  find: 'M8.300 1.500a6.800 6.800 0 1 0 3.900 12.370l4.150 4.150a1.250 1.250 0 0 0 1.770-1.770l-4.150-4.150A6.800 6.800 0 0 0 8.300 1.500Zm0 2.700a4.100 4.100 0 1 1 0 8.200 4.100 4.100 0 0 1 0-8.200Z', me: 'M17.6 2.3 2.5 8.4c-.8.3-.7 1.4.1 1.6l6 1.4 1.4 6c.2.8 1.3.9 1.6.1l6.1-15.1c.2-.4-.1-.7-.1-.1Z', far: 'M9 4.600a6.700 6.700 0 1 0 0 13.400A6.700 6.700 0 0 0 9 4.600ZM16.600 1.700a1.900 1.900 0 1 0 0 3.800 1.900 1.900 0 0 0 0-3.800Z', in: 'M8.7 3h2.600v5.700H17v2.600h-5.700V17H8.700v-5.700H3V8.700h5.700Z', out: 'M3 8.700h14v2.600H3Z',
  theme: 'M10 1.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17Zm0 2.700v11.600a5.800 5.800 0 0 1 0-11.600Z',
};
const stand = (lat, lon, name) => { setSpot(lat, lon, 0, 'town', null, name); select(null); toMe(); }; // look at the sky from another place
const openSearch = () => { $('#search').showModal(); $('#q').focus(); $('#q').select(); loadTowns().then(find); };
function controls() {
  for (const [id, k, f] of [['find', 'find', openSearch], ['t-me', 'me', toMe], ['t-far', 'far', toFar], ['t-in', 'in', () => earth.map.zoomIn()], ['t-out', 'out', () => earth.map.zoomOut()], ['look-2', 'theme', () => theme.set(theme.now === 'light' ? 'dark' : 'light')]]) { const b = $('#' + id); b.prepend(draw(ICON[k], '0 0 20 20').s); b.onclick = () => { if (id[0] === 't') S.touched = true; f(); }; }
  for (const b of [$('#look'), $('#look-1')]) { const a = draw(ARROW).s; a.setAttribute('width', 19); a.setAttribute('height', 19); b.prepend(a); b.onclick = () => lookUp(null); }
  for (const b of document.querySelectorAll('#tabs [data-tab]')) b.onclick = () => tab(b.dataset.tab); $('#scroll').addEventListener('touchstart', () => { clearTimeout(settle); $('#scroll').style.overflowAnchor = ''; }, { passive: true }); for (const b of document.querySelectorAll('#themes button')) b.onclick = () => { theme.set(b.dataset.theme); paintTheme(); };
  if (matchMedia('(hover: hover)').matches) set($('#themes [data-theme=auto]'), 'Like my computer'); paintTheme(); addEventListener('theme', (e) => { if (earth) earth.setTheme(e.detail); paintTheme(); });
  $('#exact').onclick = () => exact(); $('#up-go').onclick = () => goUp(0); $('#more').onclick = () => { S.most = S.most > 3 ? 3 : 15; $('#more').textContent = S.most > 3 ? 'Show fewer' : 'Show more'; paintNow(); };
  $('#card-x').onclick = () => select(null); $('#card-follow').onclick = () => { if (S.sel.kind === 'place') return stand(S.sel.lat, S.sel.lon, $('#card-t').textContent); S.follow = !S.follow; paintFollow(); if (S.follow && S.sel.kind === 'sat' && earth.flatness() < 1) { const v = placeOf(S.sel, now()), g = v && offGlobe(v), z = g && seeZoom(g.km, g.lat); if (g && earth.map.getZoom() > z) earth.map.easeTo({ center: [g.lon, g.lat], zoom: z, duration: 1200 }); } };
  $('#card-go').onclick = () => { if (S.sel.kind === 'place') marks.begin(S.sel); else lookUp(S.sel); };
  $('#credit-b').onclick = () => fold(false); if (innerWidth < 300 || innerHeight < 330) fold(true); else setTimeout(() => fold(true), 12e3);
  $('#live').onclick = () => { if (!live()) goLive(); }; $('#fast').onclick = () => { if (S.speed > 1) { if (Math.abs(now() - Date.now()) < 9e4) goLive(); else goTo(now(), 1); } else goTo(now(), 60); };
  const d = $('#search'); $('#q').oninput = find; d.addEventListener('click', (e) => { if (e.target === d) d.close(); }); d.querySelector('.close').onclick = () => d.close();
  addEventListener('resize', () => { if (earth) pad(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (S.sats) { if (live() && S.k1 && now() > S.k1.t) restart(); getPlanes(); } if (Date.now() - (S.sats ? satAt + 3 * 36e5 : 0) > 0) getSats(); if (Date.now() - askedPasses > 15 * 60000) { getLaunches(); getClouds(); askPasses(); } });
  addEventListener('online', () => { if (!S.sats) getSats(); getPlanes(); }); $('#sats-msg button').onclick = () => { satTries = 0; getSats(); };
  addEventListener('keydown', (e) => { const busy = d.open || account.open || /^(INPUT|TEXTAREA)$/.test(e.target.tagName); if (e.key === 'Escape' && up.isOpen) return up.close(); if (e.key === 'Escape' && S.sel && !d.open && !account.open) select(null); if (e.key === '/' && !busy && !up.isOpen) { e.preventDefault(); $('#find').click(); } });
}
const look = makeLook({
  S, now, overNow, satHere, planesNow, titleOf: satTitle, select, stations: () => S.stations || [], cloud, highWords,
  declination: () => { try { return declination(S.spot.lat, S.spot.lon, new Date()); } catch { return 0; } }, closed: () => { earth.map.triggerRepaint(); uncover(); },
});
function lookUp(target) { if (/^(guess|any|last)$/.test(S.how)) exact(true); const at = document.activeElement; look.open(target); cover(at); } // straight from the tap, or an iPhone won't ask

let upWanted = null; const goUp = (km) => { if (S.on) { const at = document.activeElement; up.open(km, now); cover(at); } else { upWanted = km; $('#up-go').disabled = !!S.spot && !satTries; } }; // pressed too early: it opens as soon as the satellites are there
const layers = makeLayers({ box: $('#layers'), S, thingOf: (o) => (o.p ? planeThing(o.p) : S.things[o.i]), go: goUp });
const up = makeUp({
  things: upThings, select: (o) => select(o, true), closed: () => { earth.map.triggerRepaint(); paintAll(); uncover(); },
  count: () => (S.over || []).filter((o) => { const v = earth.satAt(o.i); return v && Math.abs((Math.hypot(...v) - 1) * EARTH_KM - 35786) < 150; }).length, // satellites that stand still above your horizon
  place: () => (S.how === 'gps' ? 'at your exact spot' : S.how === 'typed' ? `at ${S.spot.lat.toFixed(3)}, ${S.spot.lon.toFixed(3)}` : S.town ? `in ${S.town}` : 'at your spot'),
});
const account = makeAccount({ keep, save, changed: (inside) => { marks.changed(inside); paintBell(); }, more: (t) => marks.all(t), leaving: (t) => bell.hush(t) });
// A view that fills the screen: the page behind it rests, and afterwards the keyboard is back where it was.
let opener = null; const behind = (off) => { for (const k of ['map', 'top', 'find', 'tools', 'time', 'tabs', 'scroll']) $('#' + k).inert = off; };
function cover(at) { opener = at; behind(true); if (look.isOpen) look.focus(); }
function uncover() { behind(false); if (opener && opener.isConnected && opener.offsetParent) opener.focus({ preventScroll: true }); opener = null; }
// The Back button of a phone closes what is open before it leaves the page. One extra step in the history stands for "something is open".
let going = false; const step = () => !!(history.state && history.state.open);
function backStep() { if (going) return; const open = look.isOpen || up.isOpen || $('#search').open || account.open || !!S.sel; if (open && !step()) history.pushState({ open: true }, ''); else if (!open && step()) { going = true; history.back(); } }
function backPressed() {
  const own = going; going = false; if (!own && !step()) { if (look.isOpen) look.close(); else if (up.isOpen) up.close(); else if ($('#search').open) $('#search').close(); else if (account.open) account.close(); else if (S.sel) $(S.sel.kind === 'put' ? '#put-x' : marks.owns(S.sel) ? '#mark-x' : '#card-x').click(); }
  backStep();
}
const bell = makeBell({ account, keep, changed: () => paintBell() });
function paintBell() { // the message in the evening: only for people who have a marker
  const w = bell.words, b = $('#bell-b'); $('#bell').hidden = !account.me || !marks || !marks.M.list.length || w === null; set($('#bell-w'), w || ''); b.hidden = !bell.can; b.setAttribute('aria-checked', String(bell.on)); b.disabled = bell.busy;
}
const marks = makeMarks({ S, keep, account, select, near, free, pad, earth: () => earth, tags: () => { refreshTags(); paintBell(); }, exact: (tell) => exact(false, tell), openSearch, stand, tab, wind: E.wind });
const brand = logo(); $('#brand').append(brand.el); document.title = `${NAME}: what's flying over you`;
controls();
await firstSpot();
openEarth();
getSats(); getLaunches(); clockCheck(); requestAnimationFrame(loop);
// A link or a message can ask for a page: #login, #places or one marker. It opens as soon as it is there.
let wanted = 0;
const openWanted = () => { if (wanted && S.on && earth && !earth.back && marks.M.list.some((m) => m.id === wanted)) { const id = wanted; wanted = 0; S.touched = true; select({ kind: 'mark', id }, true); } };
function follow(h) {
  const m = /^#mark-(\d{1,12})$/.exec(h || ''); if (m) { wanted = +m[1]; select(null); tab('places'); openWanted(); } else if (h === '#places') { select(null); tab('places'); } else if (h === '#login') { if (!account.me) account.login(); } else return;
  if (location.hash) history.replaceState(null, '', location.pathname);
}
addEventListener('popstate', backPressed); new MutationObserver(backStep).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['hidden', 'open'] }); backStep();
follow(location.hash); addEventListener('hashchange', () => follow(location.hash)); if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (e) => follow(e.data && e.data.to));
$('#bell-b').onclick = () => (bell.on ? bell.hush() : bell.ring()); bell.check();
marks.load(); account.fresh(); setInterval(() => { if (!document.hidden && account.me) { account.fresh(); if (Date.now() - marks.M.at > 240000) marks.load(); } }, 60000);
setInterval(getClouds, 30 * 60000); setInterval(() => { if (!document.hidden) { getLaunches(); askPasses(); } }, 30 * 60000);
document.body.classList.add('ready'); window.over = { S, earth: () => earth, select, goTo, goLive, look, marks, account, tab, layers, up };
