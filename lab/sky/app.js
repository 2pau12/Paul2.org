// The page: what is flying over this exact spot, right now.
import * as E from './engine.js';
import * as W from './words.js';
import * as T from './truth.js';
import { onGlobe, offGlobe, EARTH_KM } from './ground.js';
import { ICONS, COLS, ROWS, big, icons, inside, insist, satThing, planeThing, rocketThing, isLike } from './things.js';
import * as about from './about.js';
import * as launch from './launch.js';
import * as air from './flight.js';
import { makeWide } from './wide.js';
import { makeLayers } from './layers.js';
import { makeUp, highText } from './up.js';
import { KINDS, yearOf } from './pack.js';
import { makeLook } from './look.js';
import { declination } from './lib/compass.js';
import { logo, NAME } from './brand.js';
import * as moves from './moves.js';
import { makeAccount } from './account.js';
import { makeRemind, save } from './remind.js';
import { makeShare, address, ownSky } from './share.js';
import { makeMarks, pin } from './marks.js';
import { search, satNamed, loadTowns, loadPorts, townsReady, townAt } from './search.js';
import { zoneCity } from './zone.js';
import { pull } from './pull.js';
import { tr, town, lang, locale } from './tongue.js';

const mapProgram = import('./earth.js'); mapProgram.catch(() => { /* whoever waits for it hears of it */ }); // half of everything there is to load. What flies over you doesn't wait for it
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
  sats: null, k0: null, k1: null, k2: null, waiting: '', launches: [], clouds: null, planes: { state: 'wait', list: [], t: 0 }, sel: null, follow: false, passes: {}, moon: [], rows: [], next: null, most: 4, nextMost: 3, layer: 'planes', kind: -1, trails: new Map(), heads: new Set(),
};
export const now = () => (S.at === null ? Date.now() + S.skew : S.at + (Date.now() - S.from) * S.speed);
const live = () => S.at === null;
const real = () => Date.now() + S.skew; // the right time, also on a phone whose clock is wrong

/* ---------- the globe ---------- */
const WIDE = matchMedia('(min-width: 860px), (min-width: 560px) and (max-height: 500px)'), wide = () => WIDE.matches;
// Some browsers on the iPhone, like DuckDuckGo, ask for room for the clock and for the edge below, although their own bars are there already. Then that room is only lost.
function bars() {
  if (!/iPhone|iPod/.test(navigator.userAgent)) return; const r = document.documentElement, all = ['--safe-t', '--safe-b']; for (const k of all) r.style.removeProperty(k);
  const room = all.reduce((n, k) => n + (parseFloat(getComputedStyle(r).getPropertyValue(k)) || 0), 0); if (room && innerHeight > innerWidth && screen.height - innerHeight > room + 50) for (const k of all) r.style.setProperty(k, '0px');
}
bars(); addEventListener('resize', bars);
let cardOf = '', cardTo = 0; const card = () => { const k = innerWidth + 'x' + innerHeight; if (k !== cardOf) { cardOf = k; cardTo = wide() ? Math.round($('#scroll').getBoundingClientRect().right) + 12 : 0; } return cardTo; }; // on a computer a card stands on the left: the map starts here
const free = () => { const side = card(), top = wide() ? 0 : 56, low = wide() ? 0 : Math.min(innerHeight - $('#space').offsetHeight, Math.max(0, innerHeight - top - 90)); // on a tiny screen the card may cover it all: the map still needs a size
  return { side, low, top, w: innerWidth - side, h: innerHeight - low - top }; };
function homeZoom(lat) { // the whole Earth, as large as the free part of the screen allows
  const f = free(), r = Math.min(f.w * .43, f.h * .40), D = 1.5 * innerHeight, s = Math.sin(Math.atan(r / D));
  return Math.log2(2 * Math.PI * (D * s / (1 - s)) * Math.cos(lat * E.RAD) / 512);
}
// The nearest zoom at which something this high (km) still hangs in front of the eye and not behind it
const seeZoom = (km, lat) => Math.log2(1.5 * innerHeight * 6371 / (2.2 * km) * 2 * Math.PI * Math.cos(lat * E.RAD) / 512);
let Earth = null, earth = null, fleet = null; // fleet: the planes of the whole visible map
// A browser without WebGL 2 can't draw the map. Everything else works all the same. yet: its program is still on its way.
function noMap(yet) {
  const no = () => null, m = { getZoom: () => 0, getPitch: () => 0, getBearing: () => 0, getCenter: () => ({ lat: S.spot.lat, lng: S.spot.lon }), isZooming: () => false, isMoving: () => false }, e = { map: m, back: 0, only: -1, plane: 0, most: 0, pick: -1, ships: [], sats: null, none: true, on: () => e };
  for (const k of ['triggerRepaint', 'flyTo', 'zoomIn', 'zoomOut', 'setPadding', 'getPadding', 'setCenter', 'jumpTo', 'easeTo', 'panBy', 'fire']) m[k] = no; for (const k of ['flat', 'at', 'setLine', 'satAt', 'setYou', 'ground', 'setTheme', 'setShips', 'setFleet', 'fly', 'inFleet', 'setSats', 'nearest', 'moveSats', 'mine', 'strip', 'half', 'calmTo', 'flatness', 'stand', 'gaze']) e[k] = no;
  if (!yet) $('#map').replaceChildren(el('p', '', tr("This browser can't draw the map. Everything else works all the same."))); return e;
}
function openEarth() {
  const lat = E.clamp(S.spot.lat * .8, -50, 50);
  try { newEarth(lat); } catch (e) { console.warn('no map:', e && e.message || e); bug('no map: ' + (e && e.message || e), e && e.stack); earth = noMap(); }
}
// With slow internet everything large waits until the satellites are there: the pictures from above and the sharp Earth. Together they were four times as much.
let large = null; const satsFirst = new Promise((r) => { large = r; setTimeout(r, 20000); });
let above = null; const sheet = () => above || (above = satsFirst.then(() => icons())), sharp = () => Promise.race([sheet(), satsFirst.then(() => new Promise((r) => setTimeout(r, 8000)))]); // first the pictures, then the Earth
function newEarth(lat) {
  earth = new Earth($('#map'), {
    lat, lon: S.spot.lon, zoom: homeZoom(lat), view: (kept && kept.view) || (begin === 'planes' ? { center: [S.spot.lon, S.spot.lat], zoom: nearZoom() } : null), now, theme: theme.now, font: 'Archivo', lang, icons: sheet(), after: sharp(), few: begin === 'planes' ? icons('planes') : null, before: seen, grid: [COLS, ROWS], smooth: hand(),
    fontUrl: [{ url: new URL('fonts/archivo-2.woff2', location.href).href, 'unicode-range': ['U+0-FF', 'U+2000-206F'] }, { url: new URL('fonts/archivo-ext-2.woff2', location.href).href, 'unicode-range': ['U+100-2BA', 'U+1E00-1EFF'] }],
  });
  pad(); earth.setYou(S.spot.lat, S.spot.lon); showLayer();
  if (!fleet) fleet = makeWide({ S, now, live, free, earth: () => earth, shown: () => (planesShown() ? planeFade() : 0), wanted: () => !document.hidden && live() && planesWanted() && !look.isOpen && !up.isOpen && !hurry, thing: (p) => { const k = planeThing(p); return [ICONS.indexOf(k), big(k)]; }, picked: () => (S.sel && S.sel.kind === 'plane' ? S.sel.hex : ''), missing, changed: () => { credit(); if (S.sel && S.sel.kind === 'plane') ships(); }, broken: movedMap });
  earth.on('drawn', () => { fleet.crowd(); drawTags(); }).on('tap', tap).on('hold', hold).on('ready', () => { beam(); pad(); const o = first; first = null; if (o) flyTo(o); });
  let wait = 0; earth.on('lost', (gone) => { // normally the graphics card is back at once
    clearTimeout(wait); const old = $('#map > p'); if (old) old.remove(); if (!gone) return;
    wait = setTimeout(() => { const p = el('p', '', tr('The map stopped.') + ' '), b = el('button', 'text', tr('Load it again')); b.type = 'button'; b.onclick = () => location.reload(); p.append(b); $('#map').append(p); }, 6000);
  });
  earth.on('soft', moves.none); for (const k of ['pointerdown', 'click', 'keydown']) addEventListener(k, () => earth.pause && earth.pause(), true);
  const m = earth.map;
  m.on('dragstart', () => { S.follow = false; S.touched = true; paintFollow(); fold(true); }); for (const k of ['zoomstart', 'rotatestart']) m.on(k, (e) => { if (e.originalEvent) S.touched = true; }); m.on('moveend', () => { if (earth.sky) return; goal = null; movedMap(); });
  m.on('movestart', (e) => { if (earth.sky) return; marks.lift(true); if (e.originalEvent && !(S.sel && S.sel.kind === 'put')) left = null; }); m.on('moveend', () => { if (earth.sky) return; marks.lift(false); if (S.sel && S.sel.kind === 'put') paintCard(); });
  if (matchMedia('(hover: hover)').matches) { let last = 0; m.on('mousemove', (e) => { const t = performance.now(); if (t - last < 60) return; last = t; hover(e.point); }); m.on('mouseout', () => hover(null)); }
}
const edges = () => { const f = free(); return { left: f.side, top: f.top, right: 0, bottom: f.low }; }; // what lies over the map
function pad() { earth.map.setPadding(edges()); }
let goal = null, first = null; // where the flight ends that the map is on; where somebody wanted to go before the map could move
const flyTo = (o) => { if (!earth.styled) { first = o; return; } const m = earth.map; m.flyTo({ padding: edges(), ...o, duration: (o.duration || 900) * (earth.soft ? .5 : 1) }); goal = m.isMoving() ? { pitch: m.getPitch(), bearing: m.getBearing(), ...o } : null; }; // every flight ends in the middle of what is free
const view = () => { if (goal) return goal; const m = earth.map, c = m.getCenter(); return { center: [c.lng, c.lat], zoom: m.getZoom(), pitch: m.getPitch(), bearing: m.getBearing() }; };
// "Back" on a card brings the map back too, if the page had moved it for the card and nobody has moved it by hand since.
let left = null;
function leave() { if (left || !earth || earth.none) return; left = { page, at: !S.touched || (atHome() && Math.abs(view().zoom - nearZoom()) < .5) ? null : view() }; }
function back() { const v = left; select(null); if (v) if (v.at && v.page === page) flyTo({ ...v.at, duration: 900 }); else home(); }
function even() { if (!earth) return; const e = edges(), was = earth.map.getPadding(); if (was && was.bottom !== e.bottom) earth.map.easeTo({ padding: e, duration: 300 }); } // the card got higher or lower: the map follows
// A thin line straight up from your spot: everything around it is what's above you.
function beam() { const s = S.spot; earth.setLine('beam', [0, 150, 400, 800, 1400].map((k) => onGlobe(s.lat, s.lon, k)), { color: [1, .82, .29, .95], width: 1.6, high: true, fade: (f) => 1 - f }); }

/* ---------- your spot ---------- */
let shown = null, asked = null; // where "You" is drawn, and where planes, passes and clouds were asked for. In a car you are somewhere else every second, but the sky is nearly the same 3 km on
function setSpot(lat, lon, h, how, acc, town) {
  const from = (a) => (a ? T.toPlace(a, lat, lon).km : 1e5), moved = from(shown) > .03, far = from(asked) > 3;
  if (how !== 'gps' && watching !== null) { navigator.geolocation.clearWatch(watching); watching = null; } // another place was picked: the phone must not pull you back when it reports yours again
  S.spot = E.makeSpot(lat, lon, h || 0); S.how = how; S.acc = acc || null; if (town !== undefined) S.town = town;
  if (how === 'gps' || how === 'typed' || how === 'town') keep.set('spot', { lat: +lat.toFixed(5), lon: +lon.toFixed(5), h: Math.round(h || 0), how, town: S.town });
  showSpot(); if (!moved) return;
  shown = S.spot; if (earth) { earth.setYou(lat, lon); beam(); }
  if (far) { asked = S.spot; S.passes = {}; S.moon = []; S.over = null; S.land = 0; getClouds(); getPlanes(); askPasses(); }
  paintAll();
}
async function firstSpot() {
  const last = keep.get('spot', null);
  if (last) setSpot(last.lat, last.lon, last.h, last.how === 'gps' ? 'last' : last.how, null, last.town); else { const z = await zoneCity(); if (z) setSpot(z.lat, z.lon, 0, 'guess', null, z.town); else setSpot(50.8467, 4.3525, 0, 'any', null, 'Brussels'); }
  if (navigator.permissions && last && last.how === 'gps') navigator.permissions.query({ name: 'geolocation' }).then((q) => { if (q.state === 'granted') exact(true); }).catch(() => {});
}
let watching = null, flown = false, silent = 0; // silent: some of the browsers inside other apps neither ask nor answer
function exact(quiet, tell) { // tell: who says it when it doesn't work
  const b = $('#exact'), msg = $('#spot-msg'); msg.hidden = true; if (!quiet) clearTimeout(silent); if (tell && S.how === 'gps') return toMe();
  let told = false; const fail = (x) => { clearTimeout(silent); b.disabled = false; showSpot(); told = true; if (tell) tell(x); else if (!quiet) { msg.textContent = x; msg.hidden = false; } };
  if (!navigator.geolocation) return fail(tr("This browser can't share your location. Search for your town instead."));
  const inside = tr("Inside this app Oradaro can't get your location. Open it in {0} (often under •••), or search for your town.", W.apple ? 'Safari' : 'Chrome'), lost = tr("Your location couldn't be found. Try again outside, or search for your town.");
  if (!quiet) { b.textContent = tr('Finding your spot'); b.disabled = true; flown = false; silent = setTimeout(() => fail(W.inApp ? inside : lost), W.inApp ? 12000 : 30000); }
  if (watching !== null) navigator.geolocation.clearWatch(watching);
  watching = navigator.geolocation.watchPosition((p) => {
    const c = p.coords, was = !!earth && atHome() && !S.sel; clearTimeout(silent); b.disabled = false; msg.hidden = true; if (told && tell) tell(''); told = false; setSpot(c.latitude, c.longitude, Number.isFinite(c.altitude) ? c.altitude : 0, 'gps', c.accuracy, '');
    if (!flown && (!quiet || (was && !atHome()))) { flown = true; toMe(); } // somebody comes back in another country: the map comes along
  }, (e) => (S.how === 'gps' && e.code !== 1) || fail(e.code !== 1 ? lost : W.inApp ? inside : tr('Your location is switched off for this site. Allow it in the browser settings, or search for your town.')), { enableHighAccuracy: true, maximumAge: 15000, timeout: 20000 });
}
function showSpot() {
  const how = S.how, name = /^Near /.test(S.town) ? tr('Near {0}', town(S.town.slice(5))) : S.town === 'This place' ? tr('This place') : town(S.town), b = $('#exact'), off = S.acc > 1000 ? W.far(Math.round(S.acc / 1000)) : W.tall(S.acc);
  set($('#spot-t'), how === 'gps' ? (S.acc > 1000 ? tr('Your rough spot, within {0}', off) : S.acc > 200 ? tr('Your spot, within {0}', off) : tr('Your exact spot, within {0}', off)) : how === 'last' ? tr('Your last spot') : name && how === 'guess' ? tr('Near {0}', name) : name && (how === 'any' || how === 'town') ? name : `${S.spot.lat.toFixed(3)}, ${S.spot.lon.toFixed(3)}`);
  b.textContent = how === 'last' ? tr('Update') : tr('Use my exact spot'); b.hidden = how === 'gps';
}
// How close the map goes to your spot. Planes: about 500 km around you, that is how far they are asked for. Satellites: far enough to have those over your head on it, near enough to draw each right above its place.
const across = (km, lat = S.spot.lat) => { const f = free(); return Math.log2(Math.min(f.w, f.h * 1.25) / km * 40075 * Math.cos(lat * E.RAD) / 512); };
const nearZoom = () => (S.layer === 'sats' ? Math.max(4.85, across(1250)) : across(300));
const atHome = () => { const [lon, lat] = view().center; return T.toPlace(S.spot, lat, lon).km < 25; };
function toMe() { // a second tap goes down to your streets
  const m = earth.map, z = nearZoom(), here = atHome() && Math.abs(view().zoom - z) < .3; S.follow = false;
  flyTo({ center: [S.spot.lon, S.spot.lat], zoom: S.sel && S.sel.kind === 'put' ? Math.max(m.getZoom(), 14) : here ? 11 : z, pitch: 0, bearing: 0, duration: 1300 }); paintFollow();
}
const toFar = (at) => { S.follow = false; const q = at && Number.isFinite(at.lat) ? at : S.spot, lat = E.clamp(q.lat * .8, -50, 50); flyTo({ center: [q.lon, lat], zoom: homeZoom(lat), pitch: 0, bearing: 0, duration: 1100 }); paintFollow(); };
/* ---------- one thing at a time ---------- */
// The page that is open decides what the map shows: satellites, planes or rockets. What somebody picked is always there.
const NONE = 99; // no satellite is of this kind
function showLayer() {
  if (!earth) return; earth.only = S.layer === 'sats' ? S.kind : NONE; ships(); refreshTags(); earth.map.triggerRepaint(); if (planesWanted()) listen();
}
function home() { // and each has the view that fits it
  if (S.layer === 'rockets') return toFar(soon()[0]); S.follow = false; flyTo({ center: [S.spot.lon, S.spot.lat], zoom: nearZoom(), pitch: 0, bearing: 0, duration: 900 });
}
function goLayer(was) { if (earth && S.layer !== was && (S.layer === 'rockets' || was === 'rockets' || atHome() || view().zoom < 4.6)) home(); }

/* ---------- satellites ---------- */
let worker = null; const bug = (what, at) => { if (window.oops) window.oops(what, at); };
const heard = (e) => {
  const m = e.data;
  if (m.is === 'loaded') { worker.postMessage({ do: 'kinds' }); S.made = m.made; satsHere(); }
  else if (m.is === 'kinds') { const was = S.sel && S.sel.kind === 'sat' && S.sats ? S.sats.ids[S.sel.i] : 0; S.sats = { n: m.v.length, flag: m.v, names: m.names, cospar: m.cospar, ids: m.ids }; S.stations = [25544, 48274].map((id) => m.ids.indexOf(id)).filter((i) => i >= 0); S.hubble = m.ids.indexOf(20580); S.things = m.names.map((n, i) => satThing(n, KINDS[m.v[i] & 127])); if (was) { const i = m.ids.indexOf(was); if (i < 0) select(null); else S.sel.i = i; } S.passes = {}; S.rows = []; S.over = null; earth.setSats(m.v, pics()); restart(); askPasses(); }
  else if (m.is === 'all') gotFrame(m);
  else if (m.is === 'track') { if (m.key === 'look') look.flown(m); else if (S.sel && S.sel.kind === 'sat' && S.sel.i === m.i) drawTrack(m); }
  else if (m.is === 'about') { if (S.sel && S.sel.i === m.list[0].i) { S.sel.about = m.list[0]; paintCard(); } }
  else if (m.is === 'passes') { if (m.key.startsWith('sel ')) { if (S.sel && 'sel ' + S.sel.i === m.key) { S.sel.passes = m.list; paintCard(); } } else { S.passes[m.key] = m.list; if (m.rows) S.rows = m.rows; paintNext(); } }
  else if (m.is === 'moon') { if (m.key === 'moon') { S.moon = m.list; paintNext(); } else linkedMoon(m.list); }
  else if (m.is === 'error') { console.warn('satellites:', m.of, m.text); bug(`satellites, ${m.of}: ${m.text}`); if (m.of === 'load') noSats(); }
};
function calculator() { // works out where all satellites are, beside the page. If its program didn't come, or it breaks, the next try starts a new one.
  if (worker) worker.terminate(); const w = worker = new Worker(new URL('./sats-worker.js', import.meta.url), { type: 'module' }); w.onmessage = heard; w.onerror = (e) => { if (w !== worker) return; bug('satellites: ' + (e.message || 'their program did not load'), `${e.filename}:${e.lineno}:${e.colno}`); worker.broken = true; S.waiting = ''; noSats(); };
}
calculator();
function pics() { // which picture and how large. The stations are drawn on top of the others, and what is docked to them is part of them.
  const a = new Float32Array(S.sats.n * 2); for (let i = 0; i < S.sats.n; i++) if (!S.stations.includes(i) && !visitor(i)) { a[i * 2] = ICONS.indexOf(S.things[i]); a[i * 2 + 1] = big(S.things[i]); } return a;
}
let satTimer = 0, satTries = 0, satTag = '', satAt = 0; // satAt: when the newest orbits came
async function getSats() {
  clearTimeout(satTimer); if (S.sats && (up.isOpen || look.isOpen)) { satTimer = setTimeout(getSats, 60000); return; } // not while somebody looks at them
  try {
    const r = await fetch(LIVE + 'sats.gz', { cache: 'no-cache' }), tag = r.headers.get('ETag') || r.headers.get('Last-Modified') || ''; if (!r.ok) throw new Error(String(r.status));
    if (S.sats && tag && tag === satTag) return satsHere(); const b = await r.arrayBuffer(); large(); satTag = tag; if (worker.broken) calculator(); worker.postMessage({ do: 'load', data: b }, [b]);
  } catch { noSats(); }
}
// The first page needs only the planes. The satellites are 25 times as much to load, so they come when the planes are drawn, or as soon as somebody wants them.
const ofUse = () => { if (window.opened) window.opened(); }; // theme.js measures how long that took
let needed = false, mapHere = null; const mapThere = new Promise((r) => { mapHere = r; }), needSats = () => { if (needed) return; needed = true; mapThere.then(getSats); };
function satsHere() { satAt = Date.now(); satTries = 0; $('#sats-msg').hidden = true; clearTimeout(satTimer); satTimer = setTimeout(getSats, 3 * 36e5); }
function noSats() { // tried again by itself, first quickly, then every two minutes
  large(); satTag = ''; clearTimeout(satTimer); satTimer = setTimeout(getSats, Math.min(120, 5 * 2 ** satTries++) * 1000); if (S.sats) return;
  set($('#head'), tr("The satellites didn't load")); set($('#sats-msg span'), tr('Maybe the connection is gone. This page tries again by itself.')); $('#sats-msg').hidden = false; paintNext();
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
  S.k1 = m; S.shown = m.shown; swap(); if (!S.on) { S.on = true; if (page !== 'planes') ofUse(); askPasses(); opening(); openAgain('sat'); $('#up-go').disabled = false; if (upWanted !== null) { const h = upWanted; upWanted = null; setTimeout(() => goUp(h)); } } ships(); paintAll(); if (S.sel) { paintCard(); if (S.sel.kind === 'sat') askTrack(); }
}
function swap() { earth.moveSats(S.k0.t, S.k1.t - S.k0.t, S.k0.v, S.k1.v); }
const between = (t) => (S.k1 ? (t - S.k0.t) / (S.k1.t - S.k0.t) : 0);
function satKm(i, t, of = 'e') { if (!S.k1) return null; const a = S.k0[of], b = S.k1[of], f = between(t), k = i * 3; if (!a[k] && !a[k + 1]) return null; return [a[k] + (b[k] - a[k]) * f, a[k + 1] + (b[k + 1] - a[k + 1]) * f, a[k + 2] + (b[k + 2] - a[k + 2]) * f]; }
export function satHere(i, t) { // exact direction and distance from the spot, and the height as the globe has it: the Earth is a little flat, 7 km would be wrong over the equator
  const p = satKm(i, t); if (!p) return null; const r = E.lookAt(S.spot, p); r.p = p; r.high = offGlobe(satKm(i, t, 'v')).km; return r;
}
export function overNow(t) { // every satellite above the horizon
  if (!S.k1) return []; const { ecef: q, s, c, sl, cl } = S.spot, out = [], a = S.k0.e, b = S.k1.e, f = between(t), ux = c * cl, uy = c * sl;
  for (let i = 0, k = 0; i < S.sats.n; i++, k += 3) {
    if (!a[k] && !a[k + 1]) continue; const x = a[k] + (b[k] - a[k]) * f - q[0], y = a[k + 1] + (b[k + 1] - a[k + 1]) * f - q[1], z = a[k + 2] + (b[k + 2] - a[k + 2]) * f - q[2], up = ux * x + uy * y + s * z;
    if (up > 0) out.push({ i, up, km: Math.hypot(x, y, z) });
  }
  return out;
}
// A link can open one thing at once, as a tap would: oradaro.com/?find=mynameisjeff a satellite, ?flight=RO391 a plane, ?launch= a rocket. With ?see= a friend sent it.
// It isn't one of the three free ones, and the address loses it as soon as something else is looked at: otherwise it would come back with every reload.
const LINKS = ['find', 'see', 'flight', 'launch', 'moon', 'page'], inLink = new URLSearchParams(location.search), link = { to: LINKS.find((k) => inLink.get(k)) || '', k: '', left: false }; link.text = (inLink.get(link.to) || '').trim().slice(0, 60); if (link.to === 'see') link.to = link.text === 'sky' ? '' : 'find';
const begin = link.to === 'page' && /^(sats|rockets|places)$/.test(link.text) ? link.text : /^(find|moon)$/.test(link.to) || link.text === 'sky' ? 'sats' : 'planes'; // the map opens on the planes around you, unless the link is about something else
const keyOf = (o) => `${o.kind} ${o.kind === 'sat' ? S.sats.ids[o.i] : o.hex || o.id}`, byLink = (o) => !!o && !link.left && link.k === keyOf(o), idle = () => !S.sel && !document.querySelector('dialog[open]');
function linked() {
  if (link.to === 'moon') { // from moon.html: ?moon=25544_1798419201, which station and when, and for a large town also where. The strip is worked out anew, so it is as exact as the newest orbit
    link.to = ''; const [id, t, lat, lon, h] = link.text.split('_').map(Number); if (!(id > 0) || !(Math.abs(t * 1000 - real()) < 12 * 864e5) || !idle()) return false; S.touched = true; const away = link.away = Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && T.toPlace(S.spot, lat, lon).km > 90; // close by, everything counts from where you are
    worker.postMessage({ do: 'moon', key: 'link', ids: [id], lat: away ? lat : S.spot.lat, lon: away ? lon : S.spot.lon, h: away ? h || 0 : land(), from: t * 1000 - 9e5, hours: .5, far: 160 }); return true;
  }
  const i = link.to === 'find' && idle() && page === 'sats' ? satNamed(link.text, { S, title: satTitle, skip: visitor, family }) : -1; if (link.to === 'find') link.to = ''; if (i < 0) return false;
  link.k = `sat ${S.sats.ids[i]}`; select({ kind: 'sat', i }, true); return true;
}
function linkedMoon(l) { if (l.length && idle()) openMoon(l[0], link.away); else if (!S.sel) home(); }
function linkedFlight() { if (link.to !== 'flight') return; link.to = ''; S.touched = true; tab('planes'); flights.find(link.text, 'link'); }
function linkedLaunch() { if (link.to !== 'launch') return; link.to = ''; if (!idle()) return; S.touched = true; const q = link.text.length > 7 && S.launches.find((l) => idOf(l).startsWith(link.text)); if (!q) return tab('rockets'); link.k = 'rocket ' + idOf(q); select({ kind: 'rocket', id: idOf(q) }, true); }
function unlink() { if (byLink(S.sel) || (!S.sel && !link.k)) return; link.left = true; bare(); }
function bare() { const u = new URL(location.href), n = LINKS.filter((k) => u.searchParams.has(k)); if (!n.length) return; for (const k of n) u.searchParams.delete(k); history.replaceState(history.state, '', u.pathname + u.search + u.hash); }
// Somebody came back to a tab that was open for long, and theme.js loads a newer version of the page. Or they come back from another page with the browser's own button, and the browser didn't keep this one.
// Then everything is where it was: the page, the map, and the card of a satellite or a rocket.
const kept = (() => { try { const o = JSON.parse(sessionStorage.getItem('sky-back')), [how] = performance.getEntriesByType('navigation'); sessionStorage.removeItem('sky-back'); return o && !location.search && (o.left ? how && how.type === 'back_forward' && Date.now() - o.t < 18e5 : Date.now() - o.t < 6e4) ? o : null; } catch { return null; } })();
// The map begins with the planes around you. With slow internet the first seconds belong to what one sees then: these planes and the land under them. All the rest, some of it below the edge of a phone's screen, waits until that is drawn, or until somebody does something.
let hurry = begin === 'planes' && !kept, relax = null; const seen = new Promise((r) => { relax = () => { hurry = false; document.documentElement.classList.remove('hurry'); dispatchEvent(new Event('calm')); large(); r(); }; });
function hurryUp() {
  let still = 0; const t0 = performance.now(), timer = setInterval(() => {
    const t = performance.now(), land = earth.few && earth.styled && earth.map.isSourceLoaded('osm'); still = land ? still || t : 0;
    if (hurry && t - t0 < 9000 && !earth.none && !(land && (S.planes.state !== 'wait' || t - still > 1500))) return; clearInterval(timer); relax(); // the land is there and the planes are not: when many people come at once that can take a few seconds, and nothing else is on its way
  }, 150);
  for (const k of ['pointerdown', 'wheel', 'keydown']) addEventListener(k, relax, { once: true, capture: true, passive: true });
}
function keepAll(left) {
  if (!earth || !S.on) return; const o = S.sel, { center, zoom, pitch, bearing } = view(), one = o && (o.kind === 'sat' || o.kind === 'rocket');
  try { sessionStorage.setItem('sky-back', JSON.stringify({ t: Date.now(), left, page, top: Math.round($('#scroll').scrollTop), view: S.touched || o ? { center, zoom, pitch, bearing } : null, sat: one && o.kind === 'sat' ? S.sats.ids[o.i] : 0, rocket: one && o.kind === 'rocket' ? o.id : '' })); } catch { /* it starts from the beginning */ }
}
addEventListener('pagehide', () => { try { const o = JSON.parse(sessionStorage.getItem('sky-back')); if (!o || o.left) keepAll(true); } catch { /* nothing is kept in this browser */ } }); // unless a newer version is about to load
addEventListener('fresh', (e) => {
  const o = S.sel; if (look.isOpen || up.isOpen || account.open || reminder.isOpen || $('#search').open || !live() || document.querySelector('iframe') || (o && o.kind !== 'sat' && o.kind !== 'rocket')) return e.preventDefault();
  keepAll(false);
});
function comeBack() {
  if (!kept) return; if (kept.page in LAYER || kept.page === 'settings') { setPage(kept.page); if (page === 'planes') flights.listen(); } if (kept.view) S.touched = true; setTimeout(() => $('#scroll').scrollTo(0, kept.top), 300);
}
function openAgain(kind) { if (!kept || S.sel) return; const i = kind === 'sat' && kept.sat ? S.sats.ids.indexOf(kept.sat) : -1; if (i >= 0) select({ kind, i }); else if (kind === 'rocket' && kept.rocket && rocketOf(kept.rocket)) select({ kind, id: kept.rocket }); }
// A link to a satellite begins farther out: everything flies along its path to where it is right now, then the map goes down to your spot.
function opening() {
  if (begin !== 'sats') return void (page === 'sats' && !S.touched && !S.sel && home());
  const down = () => { if (!linked() && !S.touched && !S.sel) flyTo({ center: [S.spot.lon, S.spot.lat], zoom: nearZoom(), duration: 1700 }); };
  if (moves.less.matches) return void (linked() || earth.map.jumpTo({ center: [S.spot.lon, S.spot.lat], zoom: nearZoom() })); let t0 = performance.now(); const T0 = 1900, B = 2000, html = document.documentElement.classList, end = () => { t0 = -1e9; }; for (const k of ['pointerdown', 'wheel', 'keydown']) addEventListener(k, end, { once: true, capture: true, passive: true }); // whoever does something doesn't have to wait for it
  // They come up from the ground, each to its own height: first the many low ones, then the ones for finding the way, last the ring of the television satellites.
  const go = (ts) => { const f = E.clamp((ts - t0) / T0, 0, 1); earth.back = B * (1 - f) ** 3; earth.reach = f < 1 ? 1 + .22 * (1 - (1 - Math.min(1, f / .55)) ** 3) + 5.6 * Math.max(0, (f - .34) / .66) ** 2.2 : 99; earth.map.triggerRepaint(); if (f < 1) requestAnimationFrame(go); else { earth.back = 0; html.remove('rising'); down(); } }; earth.back = B; earth.reach = 1; html.add('rising'); requestAnimationFrame(go);
}

/* ---------- rockets, clouds, planes ---------- */
let launchedAt = 0, noLaunches = 0;
async function getLaunches() {
  launchedAt = Date.now(); try { const r = await fetch(LIVE + 'launches.json', { cache: 'no-cache' }); if (!r.ok) throw new Error(String(r.status)); const j = await r.json(); S.launches = j.list; paintRockets(); linkedLaunch(); openAgain('rocket'); if (S.sel && S.sel.kind === 'rocket') paintCard(); if (!askedPasses || Date.now() - askedPasses > 25 * 60000) askPasses(); } catch { if (!S.launches.length) setTimeout(getLaunches, Math.min(60000, 4000 * 2 ** noLaunches++)); }
}
async function getClouds() {
  if (!S.spot) return; // back from another app before the place was known. It asks again then
  const s = S.spot, k = `${s.lat.toFixed(1)}/${s.lon.toFixed(1)}`, old = keep.get('clouds', null), here = () => k === `${S.spot.lat.toFixed(1)}/${S.spot.lon.toFixed(1)}`; S.clouds = null;
  const use = (j) => { if (!here()) return; S.clouds = j.t; const was = land(); S.land = j.h || 0; if (Math.abs(land() - was) > 20 && askedPasses) askMoon(); paintAll(); };
  if (old && old.k === k && Date.now() - old.got < 40 * 60000) return use(old);
  try { // only a rough position is sent: one decimal is about 10 km
    const r = await fetch(`/now/clouds?lat=${s.lat.toFixed(1)}&lon=${s.lon.toFixed(1)}`); if (!r.ok) return;
    const j = await r.json(), o = { k, got: Date.now(), t: j.t, h: j.h }; keep.set('clouds', o); use(o);
  } catch { /* no forecast, so nothing is said about clouds */ }
}
const cloud = (t) => T.cloudAt(S.clouds, t);
let planeTimer = 0, planeNext = 0, askedAt = null, onWay = '', onWaySince = 0;
// Our source allows only so many questions a day. A page that was left open on some desk must not use them up for everybody: after a quarter of an hour without a touch it rests.
let touchedAt = Date.now(); const resting = () => !look.isOpen && Date.now() - touchedAt > 15 * 60000;
function awake() { const was = resting(); touchedAt = Date.now(); if (was) { listen(); if (page === 'planes') paintNow(); } }
let mouse = ''; addEventListener('pointermove', (e) => { const k = e.screenX + ' ' + e.screenY; if (k !== mouse) { mouse = k; awake(); } }, { passive: true, capture: true }); // it also comes when only the page moved under the mouse
for (const k of ['pointerdown', 'wheel', 'keydown']) addEventListener(k, awake, { passive: true, capture: true });
const planesWanted = () => !resting() && (S.layer === 'planes' || look.isOpen || up.isOpen || $('#search').open || (!!S.sel && S.sel.kind === 'plane') || Date.now() - hinted < 9000); let hinted = 0, missed = 0; // hinted: somebody is about to open the page with the planes; missed: so many answers failed in a row
const listen = () => { clearTimeout(planeTimer); if (yours && !missed) planeNext = Math.min(planeNext, due()); planeTimer = setTimeout(getPlanes, Math.max(0, planeNext - Date.now())); };
// Your own area is asked for every few seconds while somebody looks at it. While the map shows other places twice a minute is enough, so that more of our few questions are left for those places.
let yours = null; // the last answer about it
const aware = () => !!yours && Date.now() <= yours.till && air.apart(yours.lat, yours.lon, S.spot.lat, S.spot.lon) < 100; // is known what flies around you? Not yet when you just jumped to your exact spot in another part of the country
const lookedAt = () => { if (look.isOpen || up.isOpen || !earth || earth.none) return true; const c = earth.map.getCenter(); return earth.map.getZoom() > across(500) - .7 && T.toPlace(S.spot, c.lat, c.lng).km < 600; };
const due = () => yours.t + (lookedAt() ? yours.wait : Math.max(yours.wait, 30000));
const rough = (lat, lon) => `?lat=${(Math.round(lat * 2) / 2).toFixed(1)}&lon=${(Math.round(lon * 2) / 2).toFixed(1)}`; // only the rough area is sent, never the exact spot
async function planesAt(lat, lon) {
  const q = rough(lat, lon), e = window.early; window.early = null; let { j, t } = (e && e.q === q && Date.now() - e.t < 30000 && await e.answer) || {}; // the first question left before this program was here (theme.js)
  if (!j) { const r = await fetch(PLANES + q); if (!r.ok) throw new Error(String(r.status)); j = await r.json(); t = Date.now(); }
  const lag = t - j.now; if (!j.ok) throw Object.assign(new Error('no signal'), { wait: j.slow && j.wait }); // times count from this phone's clock
  const wait = j.wait || 12000, of = j.of && { lat: j.of[0], lon: j.of[1] }, till = t + Math.max(60000, wait + 20000); // slow: many people look at once, so everybody gets the planes out of several looks at the sky, and some of these are older
  return { t, wait, till, src: j.src, mids: (j.mids || (j.mid ? [[...j.mid, 0]] : [])).map(([lat, lon, at]) => ({ lat, lon, at: at && at + lag + S.skew, of, till })), list: air.read(j, j.planes, lag + S.skew) };
}
// The planes of the areas, and those somebody follows, wherever they are.
function mix(list) {
  const own = list.filter((p) => !p.mine), have = new Set(own.map((p) => p.hex)); flights.take(own, real());
  for (const e of flights.list) if (!have.has(e.hex) && !e.down) { e.p.mine = true; own.push(e.p); } return own;
}
async function getPlanes() {
  clearTimeout(planeTimer); if (!S.spot) return;
  if (document.hidden || !live() || !planesWanted()) { planeTimer = setTimeout(getPlanes, 2000); return; }
  const s = S.spot, c = middle(), p0 = S.sel && S.sel.kind === 'plane' && planeOf(S.sel.hex), q0 = p0 && E.planeNow(p0, new Date(now())), spots = [s]; let wait = 12000; askedAt = c;
  for (const q of [q0, c && { lat: c.lat, lon: c.lng }]) if (q && spots.every((o) => air.apart(o.lat, o.lon, q.lat, q.lon) > 200)) spots.push(q);
  const about = spots.map((q) => rough(q.lat, q.lon)).join(); if (about === onWay && Date.now() - onWaySince < 10000) return; onWay = about; onWaySince = Date.now(); // the same question is on its way, its answer also plans the next one
  const kept = yours && !missed && Date.now() < due() - 300 && air.apart(yours.lat, yours.lon, s.lat, s.lon) < 20 ? yours : null;
  try {
    let soon = 0; const got = (await Promise.all(spots.map((q, i) => (!i && kept) || planesAt(q.lat, q.lon).then((g) => (i ? g : (yours = Object.assign(g, { lat: s.lat, lon: s.lon })))).catch((e) => { soon ||= e.wait; return null; })))).filter(Boolean); if (!got.length) throw Object.assign(new Error('none'), { wait: soon });
    const all = new Map(); for (const g of got) for (const p of g.list) { const o = all.get(p.hex); if (!o || o.at < p.at) all.set(p.hex, p); }
    S.planes = { state: 'live', t: Math.max(...got.map((g) => g.t)), till: Math.max(...got.map((g) => g.till)), src: [...new Set(got.flatMap((g) => g.src))], areas: got.flatMap((g) => g.mids), list: mix([...all.values()]) }; missed = 0; wait = Math.max(1000, Math.min(...got.map((g) => (g === yours ? due() : g.t + g.wait))) - Date.now()); if (got.length < spots.length) wait = Math.min(wait, 6000); trails(); if (page === 'planes') ofUse();
  } catch (e) { if (!e.wait && Date.now() > (S.planes.till || 0)) S.planes = { state: 'off', list: mix([]), t: S.planes.t }; wait = e.wait || Math.min(30000, 6000 * 2 ** missed++); }
  if (onWay === about) onWay = ''; clearTimeout(planeTimer);
  planeNext = Date.now() + wait; ships(); credit(); planeTimer = setTimeout(getPlanes, wait); if (page === 'planes' && !S.sel) paintNow();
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
// Exactly and often they are asked for around you, around the plane somebody picked, and in the middle of the map when one is close enough. From farther away wide.js does it.
const middle = () => (earth && planeFade() > 0 && (earth.map.getZoom() >= 6 || !fleet || fleet.off) ? earth.map.getCenter() : null);
function movedMap() { const c = middle(); if (live() && c && (!askedAt || air.apart(askedAt.lat, askedAt.lng, c.lat, c.lng) > 200)) { clearTimeout(planeTimer); planeTimer = setTimeout(getPlanes, 500); } }
const LICENCE = { 'adsb.lol': tr('Planes: {0}', 'ADSB.lol (ODbL)'), FlyItalyADSB: 'Flight data: FlyItalyADSB (flyitalyadsb.com), CC BY-SA 4.0' };
function credit() { set($('#credit-p'), [...new Set([...(S.planes.src || []), ...(fleet ? fleet.from() : [])])].map((k) => '. ' + (LICENCE[k] || tr('Planes: {0}', k))).join('')); }
// The planes of the places on the screen are still on their way: the page says so when it takes longer than a moment. n: how many percent of them, null: just asked for.
let noted = false, noteTimer = 0;
function missing(n) {
  const on = n === null || n > 8; if (!on && !noted) return; const e = $('#load'); if (n > 8) e.style.setProperty('--part', (1 - n / 100).toFixed(2)); if (on === noted) return;
  noted = on; clearTimeout(noteTimer); noteTimer = setTimeout(() => { e.hidden = !noted; if (!noted) e.style.removeProperty('--part'); }, on ? 1200 : 200);
}
const fold = (on) => { const c = $('#credit'); if (c.classList.contains('folded') === on) return; c.classList.toggle('folded', on); $('#credit-b').setAttribute('aria-expanded', String(!on)); }; // phones: a tap on the © writes it out again
// Only planes with a signal of the last minute, or a little older ones when many people look at once.
export function planesNow(t) {
  if (!live()) return []; const out = [];
  for (const p of S.planes.list) { const age = (t - p.at) / 1000; if (age * 1000 > E.shown(p)) continue; const r = E.planeLook(p, new Date(t), S.spot); if (r.alt < 0) continue; out.push({ p, r, age }); }
  return out.sort((a, b) => a.r.km - b.r.km);
}
// From very far away planes would only hide the Earth, so they appear on the way down: on a phone when about half of Europe is left, on a large screen a little later, because it shows more of the Earth.
const planeFrom = () => 3.9 + E.clamp(Math.log2(Math.sqrt(innerWidth * innerHeight) / 1100), -.6, .4), planeFade = () => E.clamp((earth.map.getZoom() - planeFrom()) / .25, 0, 1);
// Planes and stations are drawn as what they are.
function ships() {
  if (!earth) return; const list = [], s = S.sel, p0 = s && s.kind === 'plane' && planeOf(s.hex);
  if (live() && planesShown()) for (const p of p0 && p0.wide ? [...S.planes.list, p0] : S.planes.list) {
    const k = planeThing(p), pick = !!s && s.hex === p.hex, rank = fleet ? fleet.rank(p.hex) : 0, g = (t) => { const q = E.planeNow(p, new Date(t)), n = E.planeNow(p, new Date(t + 4000)); return { a: earth.flat(onGlobe(q.lat, q.lon, q.m / 1000)), b: earth.flat(onGlobe(n.lat, n.lon, n.m / 1000)), alpha: (p.wide ? fleet.gone(p) : t - p.at > (p.mine ? flights.stale : E.shown(p))) ? 0 : pick || p.mine ? 1 : fleet && rank > fleet.cut && !S.heads.has(p.hex) ? 0 : planeFade(), over: S.heads.has(p.hex) }; };
    list.push({ id: p.hex, shape: ICONS.indexOf(k), size: big(k), pick, tail: S.trails.get(p.hex), at: g });
  }
  const own = S.stations && S.layer === 'sats' && (S.kind < 0 || KINDS[S.kind] === 'station') ? [...S.stations] : []; if (s && s.kind === 'sat' && !own.includes(s.i)) own.push(s.i); earth.pick = s && s.kind === 'sat' ? s.i : -1;
  for (const i of own) list.push({ id: 'sat' + i, sat: true, shape: ICONS.indexOf(S.things[i]), size: big(S.things[i]), pick: !!s && s.i === i, at: () => { const v = earth.satAt(i), k = i * 3, s = earth.sats; if (!v) return { a: [0, 0, 0], b: [0, 0, 0], alpha: 0 }; const a = earth.flat(v); return { a, b: earth.flat([v[0] + (s.b[k] - s.a[k]) * .5, v[1] + (s.b[k + 1] - s.a[k + 1]) * .5, v[2] + (s.b[k + 2] - s.a[k + 2]) * .5]) }; } });
  earth.setShips(list); if (fleet) fleet.draw();
}
const planesShown = () => S.layer === 'planes' || (!!S.sel && S.sel.kind === 'plane');

/* ---------- when does something pass? ---------- */
let askedPasses = 0;
function askPasses() { // not before the number of satellites stands there: a slow phone would let it wait for these
  if (!S.sats || !S.spot || !S.on) return; askedPasses = Date.now(); const q = { do: 'passes', lat: S.spot.lat, lon: S.spot.lon, h: S.spot.height, from: real(), bright: true };
  worker.postMessage({ ...q, key: 'stations', ids: [25544, 48274], hours: 24 * 8 }); worker.postMessage({ ...q, key: 'bright', hours: 36, high: 35 });
  worker.postMessage({ ...q, key: 'rows', rows: true, hours: 36, high: 30 }); // new Starlinks that still fly close behind each other
  askMoon();
}
const land = () => S.spot.height || S.land || 0; // how high you stand: from the phone, or else how high the land is there (it comes with the clouds)
function askMoon() { worker.postMessage({ do: 'moon', key: 'moon', ids: [25544, 48274], lat: S.spot.lat, lon: S.spot.lon, h: land(), from: real(), hours: 72, far: 100 }); } // when does a station cross the Moon close by? (moon.js)

/* ---------- what is above you ---------- */
let all = { sats: [], planes: [], look: [] }, sky = null;
// Sun, Moon and what is bright enough, for the time that is shown and not for the time when it was asked last: a tap on a pass jumps into the evening.
const lightAt = (t) => { if (!sky || sky.spot !== S.spot || Math.abs(t - sky.t) > 2e4) sky = { ...T.light(new Date(t), S.spot, 'town'), spot: S.spot, t }; return sky; };
const rowAt = (i) => S.rows.find((q) => q.i === i), ROW = tr('A row of new Starlink satellites');
const shines = (i) => !!(S.sats.flag[i] & 128) || S.stations.includes(i) || S.rows.some((q) => q.all.includes(i)); // large or near enough for the eye, when the light is right
const satTitle = (i) => (rowAt(i) ? { title: ROW, what: tr('{0} of them came up together and still fly close behind each other, like a string of lights. Later they spread out around the whole Earth.', rowAt(i).all.length) } : W.satWords(S.sats.names[i], KINDS[S.sats.flag[i] & 127], yearOf(S.sats.cospar[i])));
const visitor = (i) => (S.sats.flag[i] & 127) === 1 && !(S.stations || []).includes(i); // ships and modules that fly with a station
// sats: over your head (higher than halfway up). planes: all near you, with the time they need to be over you. look: what you can really see now.
function gather(t) {
  const date = new Date(t), over = S.over = overNow(t).filter((o) => !visitor(o.i)), sun = T.sunFixed(date), v = T.veil(cloud(t)), sats = [], look = [], L = lightAt(t);
  const planes = planesNow(t).map((o) => { const sure = E.sure(o.p, t), way = sure && E.planeOver(o.p, date, S.spot), head = sure && E.overhead(o.p, date, S.spot), g = { id: 'p' + o.p.hex, hex: o.p.hex, p: o.p, r: o.r, age: o.age, head, soon: !head && way && way.t < 420 ? way.t : null, see: T.seePlane({ alt: o.r.alt, km: o.r.km, m: o.r.m }, L, v) }; return g; });
  for (const o of over) {
    const st = S.stations.includes(o.i), bright = st || !!(S.sats.flag[o.i] & 128) || !!rowAt(o.i), head = o.up / o.km >= Math.SQRT1_2; if (!head && !bright) continue;
    const r = satHere(o.i, t), see = bright ? T.seeSat({ name: S.sats.names[o.i], alt: r.alt, az: r.az, km: r.km, lit: T.lit(sun, r.p), bright }, L, v, date, S.spot) : { yes: false }, q = { id: 's' + o.i, i: o.i, r, high: r.high, see, yes: see.yes, st: st && (S.sats.ids[o.i] === 25544 ? 'station' : 'tiangong') };
    if (head) sats.push(q); if (see.yes) look.push(q);
  }
  look.sort((a, b) => !!b.st - !!a.st || a.see.mag - b.see.mag); planes.sort((a, b) => b.head - a.head || (a.soon ?? 1e4) - (b.soon ?? 1e4) || a.r.ground - b.r.ground);
  S.heads = new Set(planes.filter((o) => o.head).map((o) => o.hex)); return { sats, planes, look };
}
export const highWords = (km) => W.high(km);
const draw = (d, box) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', box || '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); s.append(p); return { s, p }; };
const ARROW = 'M12 2.900L20.900 11.800L18.200 14.500L13.900 10.200V21.300H10.100V10.200L5.800 14.500L3.100 11.800Z', SPOT = 'M12 5.500a6.500 6.500 0 1 0 0 13a6.500 6.500 0 0 0 0-13Z';
// A picture in a box that stays: it is only made again when it shows another thing. A plane is turned the way you would see it from here.
function show(box, thing, w, h, face) {
  if (box.thing !== thing) { box.thing = thing; box.replaceChildren(...(thing ? [inside(thing, w, h)] : [])); } if (thing && box.firstChild.face) box.firstChild.face(face ?? 65);
}
const facing = (p, r) => (r.track ?? p.track ?? 0) - r.az; // 0: it flies away from you, 180: it comes towards you
// A list that keeps its rows: they change their words, and only move when the order changes.
function lister(ol) {
  const rows = new Map();
  return (list, words, tap) => {
    const used = new Set(); let prev = null, fresh = 0;
    for (const o of list) {
      used.add(o.id); let r = rows.get(o.id);
      if (!r) { const li = el('li'), b = el('button'), pic = el('span', 'pic'), a = draw(ARROW), x = el('span'), nm = el('b'), sub = el('span'), val = el('i'), v = el('span'), top = document.createTextNode(''), small = el('small'); b.type = 'button'; x.append(nm, sub); v.append(a.s, top); val.append(v, small); b.append(pic, x, val); li.append(b); r = { li, b, pic, a, nm, sub, val, top, small }; rows.set(o.id, r); }
      r.b.onclick = () => tap(o); const w = words(o); set(r.nm, w.name); set(r.sub, w.sub); if (r.top.data !== w.val) r.top.data = w.val; set(r.small, w.small); r.val.classList.toggle('on', !!w.on); show(r.pic, w.thing, 64, 46, w.face);
      r.a.s.style.display = w.dir === undefined ? 'none' : ''; if (w.dir === null) { if (r.d !== SPOT) r.a.p.setAttribute('d', r.d = SPOT); r.a.s.style.transform = ''; } else { if (r.d !== ARROW) r.a.p.setAttribute('d', r.d = ARROW); r.a.s.style.transform = `rotate(${Math.round(w.dir)}deg)`; }
      const next = prev ? prev.nextSibling : ol.firstChild; if (r.li !== next) ol.insertBefore(r.li, next); prev = r.li; if (!r.old) { r.old = true; moves.row(r.li, fresh++); }
    }
    for (const [k, r] of rows) if (!used.has(k)) { r.li.remove(); rows.delete(k); }
  };
}
// "Look now" is only true now. On the way to a later pass it says when. And until when it can be seen, if that is known.
const said = (see, t, p) => (!see.how ? see.why : !live() ? tr('At {0} you can see it: {1}', W.hm(t), see.how) : p && p.end.t - t > 45000 ? tr('Look now, until {0}: {1}', W.hm(p.end.t), see.how) : see.why);
const passNow = (l, i, t) => (l || []).find((p) => p.i === i && p.start.t <= t && p.end.t > t);
const lookList = lister($('#now')), planeList = lister($('#planes')); let headKey = '', order = [], orderAt = 0;
const upTo = (r) => (r.alt >= 80 ? null : r.az), number = (h, v, say) => { let b = h.n; const old = b && b.parentNode === h; if (!old) { b = h.n = el('b', 'n'); h.replaceChildren(b, say); } else if (b.nextSibling.data !== say) b.nextSibling.data = say; moves.board(b, W.nf(v), !old); };
function paintHead(t) {
  const m = all.sats.length, w = live() ? tr('{0?satellite is|satellites are} over your head right now', m) : tr('{0?satellite is|satellites are} over your head at {1}', m, W.hm(t)), key = m + w; if (key === headKey) return; headKey = key;
  number($('#head'), m, ' ' + w);
}
// Under it: how to find them on the map, and with your eyes. From far away: what all the dots are.
let far = false, eyesSay = '';
function paintSee() {
  const e = $('#see'), key = !S.on ? '' : far ? 'far' : eyesSay; if (e.key === key) return; e.key = key; if (key !== 'far') return void e.replaceChildren(key);
  e.replaceChildren(tr('Every dot is a real satellite.') + ' ', ...[['over', tr('over your head')], ['', tr('in sunlight')], ['dark', tr('in the dark')]].map(([c, x]) => { const s = el('span', 'key'); s.append(el('i', c), x); return s; }));
}
function paintNow() {
  if (!S.spot || (!S.k1 && page !== 'planes')) return; const t = now(); all = gather(t); if (page === 'planes') return paintPlanes(t); if (page !== 'sats') return;
  paintHead(t); const c = cloud(t), v = T.veil(c), n = all.look.length, P = S.passes; for (const o of all.look.slice(0, 3)) { const p = passNow(P.stations, o.i, t) || passNow(P.rows, o.i, t) || passNow(P.bright, o.i, t); o.till = p && p.end.t - t > 45000 ? p.end.t : 0; }
  eyesSay = tr('They are yellow on the map.') + ' ' + (n ? (v === 'some' ? tr('There are clouds, so wait for a gap to see them.') : n === 1 ? tr('You can see one of them now.') : tr('You can see {0} of them now.', n)) : lightAt(t).sun.alt > -4 ? tr('By day the sky is too bright to see them.') : v === 'fog' ? tr('Fog hides them right now.') : v === 'clouds' ? tr('Clouds hide them right now.') : tr('None shines bright enough to see it now.')); paintSee();
  // A space station in the sky comes first, before everything else on the page
  const box = $('#now-box'), first = n > 0 && !!all.look[0].st; if (box.first !== first) { box.first = first; $(first ? '#see' : '#tab-sats .go-up').after(box); }
  box.hidden = !n; lookList(all.look.slice(0, 3), (o) => ({ name: satTitle(o.i).title, sub: o.till ? tr('{0}, until {1}', W.whereWords(o.r), W.hm(o.till)) : W.whereWords(o.r), val: '', small: '', on: false, dir: upTo(o.r), thing: S.things[o.i] }), (o) => select({ kind: 'sat', i: o.i }, true));
  layers.set(all.sats);
}
function paintPlanes(t) {
  let l = all.planes; const rest = resting(), off = S.planes.state === 'off', wait = !off && !aware(), above = l.filter((o) => o.head), n = above.length, seen = above.filter((o) => o.see.yes).length, round = l.filter((o) => o.r.ground < 150), near = round.length, /* as far as the map shows at first */ old = Math.max(0, ...round.map((o) => o.age)), h = $('#planes-h'), one = l[0], soonest = l.find((o) => o.soon !== null), key = rest ? 'rest' : off ? 'off' : wait ? 'wait' : n || -near;
  if (h.key !== key) { h.key = key; if (key > 0) number(h, n, ' ' + tr('{0?plane is|planes are} over your head right now', n)); else if (key < 0) number(h, near, ' ' + tr('{0?plane is|planes are} flying near you right now', near)); else h.replaceChildren(rest ? tr('The live view is paused') : off ? tr('No signals from planes') : wait ? tr('Listening for planes') : tr('No plane is near you right now')); }
  const say = rest ? tr('Nobody has touched this page for a while. Touch or click it anywhere and the planes come back.') : off ? tr('So none are shown, this page never guesses one. It tries again by itself.') : wait ? '' : planeFade() < .2 && !earth.none ? tr('Zoom in to see planes on the map.') : n ? `${n === 1 ? one.see.why : seen && seen < n ? tr('You can see {0} of them now', seen) : one.see.many || one.see.why}.` : soonest ? tr('The next one is over you {0}.', W.inTime(Math.max(6e4, soonest.soon * 1000))) : one ? tr('The closest one is {0} away.', W.far(one.r.ground)) : '', aged = !rest && !off && !wait && l.some((o) => o.p.slow) ? tr('Positions are up to {0} min old.', Math.max(1, Math.ceil(old / 60))) : '', pn = $('#planes-note'); set(pn, [say, aged].filter(Boolean).join(' ')); pn.hidden = !pn.textContent; // aged: many people look at once
  if (document.documentElement.classList.contains('aged') !== !!aged) { document.documentElement.classList.toggle('aged', !!aged); even(); }
  const up = $('#higher'), sats = all.sats.length; if (sats && live()) set(up, tr('And {0} {0?satellite|satellites} higher up', sats)); up.classList.toggle('later', !sats || !live()); // its place is kept until the satellites are loaded, so that the list doesn't jump
  if (Date.now() - orderAt > 5000 || !order.length) { order = l.map((o) => o.id); orderAt = Date.now(); } else { const at = new Map(order.map((k, i) => [k, i])); l = [...l].sort((a, b) => (at.get(a.id) ?? 999) - (at.get(b.id) ?? 999)); } // not a new order every second
  planeList(l.slice(0, S.most), (o) => ({ name: W.planeWords(o.p).title, sub: air.route(o.p) || tr('{0} high', highWords(o.r.m / 1000)), val: o.head ? tr('over you') : o.soon !== null ? W.inTime(Math.max(6e4, o.soon * 1000)) : W.far(o.r.ground), small: '', on: o.head, dir: upTo(o.r), thing: planeThing(o.p), face: facing(o.p, o.r) }), (o) => select({ kind: 'plane', hex: o.hex }, true));
  $('#more').hidden = l.length <= 4; flights.paint(real());
}
/* ---------- the way up: everything above you, by height ---------- */
const TV = 25; // television satellites stand in the south, seldom higher: they are shown from this height in the sky on
let upWas = []; function upThings() {
  if (!S.k1) return upWas; // the satellites are just being renewed
  const t = now(), out = [], had = new Set(), date = new Date(t), side = (r) => ({ u: Math.sin(r.az * E.RAD) * Math.min(1, Math.tan((90 - r.alt) * E.RAD)) });
  const sat = (i, r, o = {}) => { had.add(i); out.push({ id: 's' + i, thing: S.things[i], title: satTitle(i).title, sub: o.sub || (o.on ? tr('{0} high, you can see it now', highText(r.high)) : tr('{0} high, {1} away', highText(r.high), W.far(r.km))), km: r.high, on: o.on, off: o.off, go: { kind: 'sat', i }, at: (q) => { const p = satHere(i, q); return p && !o.off ? side(p) : null; } }); };
  for (const o of all.sats) sat(o.i, o.r, { on: o.yes });
  // Dozens of them stand side by side in the south: six for television from one end to the other, and one for the weather.
  const south = (S.over || []).filter((o) => !had.has(o.i) && o.up / o.km > Math.sin(TV * E.RAD) && /^(tv|weather)$/.test(KINDS[S.sats.flag[o.i] & 127])).map((o) => ({ i: o.i, r: satHere(o.i, t), k: KINDS[S.sats.flag[o.i] & 127] })).filter((o) => Math.abs(o.r.high - 35786) < 150), tv = south.filter((o) => o.k === 'tv'), a0 = Math.min(...tv.map((o) => o.r.az)), wide = Math.max(...tv.map((o) => o.r.az)) - a0 + .01, bins = [];
  for (const o of tv) { const b = Math.floor((o.r.az - a0) / wide * 6); if (!bins[b] || o.r.alt > bins[b].r.alt) bins[b] = o; } bins.push(south.filter((o) => o.k === 'weather').sort((a, b) => b.r.alt - a.r.alt)[0]);
  for (const o of bins) if (o) sat(o.i, o.r, { sub: tr('{0} high, {1.in}, {2}° up', highText(o.r.high), W.wind(o.r.az), Math.round(o.r.alt)) });
  for (const i of [...S.stations, S.hubble]) if (i >= 0 && !had.has(i)) { const r = satHere(i, t); if (r) sat(i, r, all.look.some((o) => o.i === i) ? { on: true } : { off: true, sub: tr('Flies here, but it is {0} from you now', W.far(r.km)) }); } // low in the sky one can see it too
  for (const o of all.planes.filter((q) => q.r.km < 60).slice(0, 12)) { const w = W.planeWords(o.p), what = [o.p.to ? tr('To {0}', air.townOf(o.p.to)) : w.flight, highText(o.r.m / 1000)]; out.push({ id: o.id, thing: planeThing(o.p), title: w.title, sub: o.head ? tr('{0}, {1} high, over you', ...what) : tr('{0}, {1} high, {2} away', ...what, W.far(o.r.ground)), km: o.r.m / 1000, on: o.head, go: { kind: 'plane', hex: o.hex }, at: (q) => { const r = E.planeLook(o.p, new Date(q), S.spot); return { ...side(r), deg: facing(o.p, r) }; } }); }
  return upWas = out;
}
const MIX = {
  internet: [tr('Internet'), tr('Starlink, OneWeb and others')], navigation: [tr('Navigation'), tr('GPS, Galileo, BeiDou: your phone uses them')], photos: [tr('Cameras'), tr('They photograph the Earth')], weather: [tr('Weather'), tr('They watch clouds, sea and air')],
  tv: [tr('Television and radio'), tr('They always stand at the same point in the sky')], phone: [tr('Phone and messages'), tr('For calls where there is no mast')], military: [tr('Government and military'), tr("Little is said about what they do")], science: [tr('Science'), tr('Telescopes and measuring instruments')],
  station: [tr('Space stations'), tr('With the ships docked to them')], rocket: [tr('Old rocket parts'), tr('Left over from launches, still circling')], other: [tr('Other satellites'), tr('Small tests, students, companies')],
};
// All kinds down to the horizon. One can be picked, then only those are on the map.
function paintMix() {
  if (!S.over || page !== 'sats') return; $('#mix-box').hidden = false; const n = {}; for (const o of S.over) { const k = KINDS[S.sats.flag[o.i] & 127]; n[k] = (n[k] || 0) + 1; }
  const u = $('#mix'), only = S.kind >= 0 ? KINDS[S.kind] : ''; u.replaceChildren();
  for (const [k, c] of Object.entries(n).sort((a, b) => (a[0] === 'other') - (b[0] === 'other') || b[1] - a[1])) {
    const li = el('li', only === k ? 'on' : ''), b = el('button', '', MIX[k][0]); b.type = 'button'; b.setAttribute('aria-pressed', only === k); b.append(el('b', '', W.nf(c)));
    b.onclick = () => { S.kind = only === k ? -1 : KINDS.indexOf(k); showLayer(); paintMix(); if (S.kind >= 0 && earth.map.getZoom() > 3) toFar(); }; li.append(b); u.append(li);
  }
  const w = $('#mix-w'); w.hidden = !only; if (only) set(w, `${MIX[only][1]}. ${tr('Only these are on the map now, down to your horizon. Tap again to see all.')}`);
}

/* ---------- what comes next ---------- */
function events() {
  const t0 = real(), end = t0 + 36 * 36e5, ev = [], P = S.passes;
  const pass = (p, name, big, about) => ev.push({ about, t: p.start.t, till: p.end.t, a: name, b: `${W.way(p)}, ${Math.max(1, Math.round((p.end.t - p.start.t) / 60000))}\u00a0min`, top: p.top.alt > 75 ? tr('right over you') : tr('{0}° up at most', Math.round(p.top.alt)), c: T.cloudWords(cloud(p.top.t)), big, i: p.i });
  const st = (P.stations || []).filter((p) => p.start.t > t0), near = st.filter((p) => p.start.t < end); for (const p of near.length ? near : st.slice(0, 1)) pass(p, /^ISS/.test(p.name) ? tr('Space station') : tr('Chinese space station'), true); // the next station is always told, even when it takes days
  for (const p of (P.rows || []).filter((q) => q.start.t > t0 && q.start.t < end).sort((a, b) => a.start.t - b.start.t).slice(0, 4)) pass(p, ROW, true, true); // they are still on their way up, so the time is never exact
  for (const p of (P.bright || []).filter((q) => q.start.t > t0 && q.start.t < end && !/^(ISS|CSS)/.test(q.name)).map((q) => ({ ...q, m: W.satStd(q.name) + 5 * Math.log10(q.top.km / 1000) })).sort((a, b) => a.m - b.m).slice(0, 5)) pass(p, W.satWords(p.name, '', '').title, false);
  // A station in front of the Moon, close enough to go there: the nearest of the next three days, but nobody waits a day for a few kilometres less
  const moon = S.moon.filter((c) => c.t > t0 && c.km < 40).sort((a, b) => a.km - b.km + (a.t - b.t) / 864e5 * 5)[0]; if (moon) ev.push({ t: moon.t, till: moon.t + 1000, a: tr('Space station in front of the Moon'), b: W.strip(moon, only()), c: T.cloudWords(cloud(moon.t)), big: true, i: S.sats.ids.indexOf(moon.id), moon });
  return ev.sort((a, b) => a.t - b.t);
}
const firstOf = (ev, n) => { const s = [ev.find((e) => !e.moon && S.stations.includes(e.i)), ev.find((e) => e.moon)].filter((e) => e && !ev.slice(0, n).includes(e)); return [...ev.slice(0, n - s.length), ...s].sort((a, b) => a.t - b.t); }; // most people come for the space station, so it never hides behind "Show more"
const dayWord = (t) => W.cap(W.day(t, Date.now(), true));
// A row with a time that can be tapped, for passes and for rockets. time: a text, or ['about', a text]
const about1 = (t, yes = true) => (yes ? [tr('about'), W.hm(t)] : W.hm(t));
function timeRow(cls, time, day, name, lines, thing, h, tap) {
  const li = el('li', cls), b = el('button', 'row'), t = el('time'), x = el('span'), pc = el('span', 'pic'), [clock, about] = [].concat(time).reverse(); b.type = 'button'; if (about) t.append(el('small', '', about)); t.append(clock); if (day) t.append(el('small', '', day)); x.append(el('b', '', name)); for (const q of lines) if (q) x.append(q instanceof Node ? q : el('span', '', q));
  show(pc, thing, 64, h); b.append(t, x, pc); b.onclick = tap; li.append(b); return li;
}
const remind = (e) => { const b = el('button', 'text', tr('Remind me')); b.type = 'button'; b.onclick = () => ics(e); return b; };
function ahead(e) { if (!may({ kind: 'sat', i: e.i }, () => ahead(e))) return; leave(); S.touched = true; S.ahead = true; goTo(e.t + (e.till - e.t) / 2, 1); select({ kind: 'sat', i: e.i }, false); S.follow = true; paintFollow(); } // the map jumps to that moment; closing the card comes back to now
// The town, as long as only that is known and not your exact spot. Then nobody can say whether you stand in a strip a few kilometres wide
const only = () => { const rough = S.acc > 1500; if (!rough && !/^(guess|any|town)$/.test(S.how)) return ''; const n = rough && townsReady() && townAt(S.spot.lat, S.spot.lon); return n ? n.name : rough ? null : town(String(S.town || '').replace(/^Near /, '')) || null; };
// The strip from which one sees a station cross the Moon, on the map, with a card that says when, where and how it looks
let moonpic = null; function openMoon(c, away = false) { // away: over another town, far from you
  leave(); S.touched = true; const o = { kind: 'place', lat: c.lat, lon: c.lon, moon: c, away }, own = !away; select(o, false); const film = el('canvas', 'film'); o.pic = film;
  flyTo({ center: own ? [S.spot.lon + (((c.lon - S.spot.lon + 540) % 360) - 180) / 2, (S.spot.lat + c.lat) / 2] : [c.lon, c.lat], zoom: Math.min(12.5, across(Math.max(own ? c.km * 1.9 : 0, c.half * 5), c.lat)), pitch: 0, bearing: 0, duration: 1100 });
  import('./moonpic.js').then((m) => { moonpic = m; if (S.sel !== o) return; paintCard(); paintFollow(); return m.show(film, c, { slow: 8, still: moves.less.matches, lens: false }).then((f) => { if (S.sel === o) o.film = f; else f.stop(); }); }).catch(() => { /* then the card has no picture */ });
}
function paintNext() {
  if (!S.spot || page !== 'sats') return; const ev = events(), ol = $('#next'); ol.replaceChildren(); $('#next-more').hidden = ev.length <= 3;
  for (const e of firstOf(ev, S.nextMost)) { const li = timeRow(e === ev[0] ? 'tap sign' : 'tap', about1(e.t, !!e.about), dayWord(e.t), e.a, [e.b, e.c], S.things[e.i], 58, () => (e.moon ? openMoon(e.moon) : ahead(e))); if (e === ev[0] && !e.moon) li.append(remind({ ...e, a: tr('Look up: {0}', e.a), b: `${e.b}, ${e.top}`, pic: S.things[e.i] })); ol.append(li); }
  if (!ev.length) { ol.append(el('li', '', '')); ol.firstChild.append(el('time'), el('span', '', S.passes.stations ? tr('Nothing bright passes over you in the next days.') : S.sats || !satTries ? tr('Working it out.') : tr('Waiting for the satellites.'))); }
}
const ics = (e) => reminder.open(e, `${dayWord(e.t)}, ${[].concat(about1(e.t, !!e.about)).join(' ')}`, inside(e.pic, 190, 104));

/* ---------- rockets ---------- */
const soon = () => launch.soon(S.launches, real()), lately = () => launch.lately(S.launches, real()), idOf = (q) => q.uid || q.n;
const timed = launch.isTimed, gone = (q) => launch.isOver(q) || real() - q.t > 15 * 60000; // by then nobody sees it any more
const { launchTime, launchDay, rocketName, cargo, padName, padShort } = launch;
function paintRockets() {
  if (!S.spot || page !== 'rockets') return; const t = real(), l = soon().slice(0, 6), off = l.find((q) => launch.isFlying(q, t)), q0 = l.find((q) => !timed(q) || q.t > t - 25 * 60000 || launch.isHeld(q)), past = lately();
  set($('#rockets-h'), off ? tr('A rocket is flying right now') : !q0 ? (S.launches.length ? tr('No rocket is planned for the next days') : tr('Looking for the next rockets')) : launch.isHeld(q0) ? tr('The countdown of the next rocket is stopped') : timed(q0) && q0.t < t ? tr('A rocket lifts off about now') : tr('The next rocket lifts off {0}', timed(q0) ? W.inTime(q0.t - t) : q0.exact === 'DAY' ? tr('on {0}', launchDay(q0)) : q0.t < t ? tr('soon') : W.onDay(q0.t)));
  const row = (q) => { const p = T.toPlace(S.spot, q.lat, q.lon), see = gone(q) ? {} : T.seeRocket(p.km, p.az, q.t, S.spot), st = launch.status(q, t).short; return timeRow('tap', launchTime(q) || launchDay(q), launchTime(q) ? launchDay(q) : tr('time not set'), rocketName(q), [tr('From {0}', padShort(q)), st, see.yes ? el('span', 'yes', see.why) : ''], rocketThing(rocketName(q)), 64, () => select({ kind: 'rocket', id: idOf(q) }, true)); };
  $('#rockets').replaceChildren(...l.map(row)); $('#flown-h').hidden = !past.length; $('#flown').replaceChildren(...past.map(row));
}

/* ---------- one thing up close ---------- */
const PAGE = { sat: 'sats', plane: 'planes', rocket: 'rockets', mark: 'places', put: 'places' }; // the page a thing belongs to
let cameFrom = null; // where the keyboard was in the lists before a card opened
// Looking is free: everybody opens every plane, satellite and rocket. An account is for places and followed flights (Paul2, Dec 26, 2026).
// With a number here the page offers a free account after so many of them: what was tapped opens as soon as there is one, and what was open before stays free. Then the privacy page has to say again what the browser remembers for it.
const FREE = Infinity;
if (FREE === Infinity) try { localStorage.removeItem('sky-opened'); } catch { /* private window */ } // what the browser remembered when three were free
function may(o, then) {
  if (FREE === Infinity || account.me || !['sat', 'plane', 'rocket'].includes(o.kind) || (o.kind === 'plane' && flights.has(o.hex))) return true;
  const k = keyOf(o), was = keep.get('opened', []), l = Array.isArray(was) ? was : []; if (k === link.k || l.includes(k)) return true; if (l.length < FREE) { keep.set('opened', [...l, k]); return true; }
  const p = o.kind === 'plane' && planeOf(o.hex), q = o.kind === 'rocket' && rocketOf(o.id), w = p && W.planeWords(p), n = w ? (w.line ? w.title : w.what) : q ? rocketName(q) : satTitle(o.i).title, thing = p ? planeThing(p) : q ? rocketThing(rocketName(q)) : S.things[o.i];
  account.join({ then, pic: () => inside(thing, 190, 104), text: p ? (air.route(p) ? tr('This {0} flies from {1}. See when it lands and how far it still has to go.', n, air.route(p)) : tr('See how high and how fast this {0} is flying right now, and which way.', n)) : q ? tr('See what {0} carries, when it lifts off and where to watch it live.', n) : tr('{0}: see what it does, how fast it flies and when you can see it.', n) }); return false;
}
function member(p, then) { // following a flight needs an account
  if (account.me) return true; account.join({ then, pic: () => inside(planeThing(p || {}), 190, 104), text: tr('Then you can follow this flight all the way to its landing.') }); return false;
}
const openThing = (o, close) => { const go = () => { close(); select(o, true); }; if (may(o, go)) go(); }; // from a view that fills the screen: it stays until the thing really opens
let onCard = null;
export function select(o, fly) {
  if (o && !may(o, () => select(o, fly))) return;
  if (o && fly) leave(); else if (!o) left = null;
  const at = document.activeElement; if (o && $('#home').contains(at)) cameFrom = at; const own0 = o && PAGE[o.kind]; if (own0 && own0 !== page) setPage(own0); if (!o && S.ahead) { S.ahead = false; goLive(); }
  if (S.sel && S.sel.film && S.sel !== o) S.sel.film.stop(); S.sel = o; S.follow = false; if (flights.leave(o && o.hex)) { S.planes.list = mix(S.planes.list); trails(); } unlink(); set($('#card-x'), byLink(o) ? tr("What's over you?") : tr('Back')); $('#card').classList.toggle('sent', byLink(o)); $('#card-share').hidden = !o || !['sat', 'plane', 'rocket'].includes(o.kind); if (earth) { earth.calmTo = o && o.kind === 'sat' ? .42 : 1; for (const k of ['track', 'sight', 'ring', 'flown', 'rest']) earth.setLine(k); earth.strip(o && o.moon); }
  const own = marks.owns(o), putting = !!o && o.kind === 'put'; $('#home').hidden = !!o; $('#card').hidden = !o || own; $('#mark').hidden = !own || putting; $('#put').hidden = !putting; $('#pin').classList.toggle('on', putting);
  const was = onCard; onCard = o && JSON.stringify([o.kind, o.i, o.hex, o.id, o.lat, o.lon]);
  const html = document.documentElement.classList, shape = putting ? 'put' : o && o.kind === 'plane' ? 'plane' : ''; html.toggle('putting', putting); html.toggle('flight', shape === 'plane'); if (shape !== S.shape) { S.shape = shape; if (shape !== 'plane') even(); } // a plane's card stands a little higher, so that both airports are seen
  if (shape === 'plane') paintCard(); // first, because the map wants to know how high it gets
  if (o) calm(), $('#scroll').scrollTo({ top: wide() || putting ? 0 : Math.min($('#scroll').scrollTop, innerHeight * .3) });
  launch.clear($('#card-more')); $('#card').classList.toggle('on-air', !!o && o.kind === 'rocket' && launch.onAir(rocketOf(o.id), real())); if (o && o.kind === 'sat') { about.read(() => { if (S.sel && S.sel.kind === 'sat') paintCard(); }); worker.postMessage({ do: 'about', key: 1, ids: [o.i] }); askTrack(); if (shines(o.i)) worker.postMessage({ do: 'passes', bright: true, key: 'sel ' + o.i, ids: [S.sats.ids[o.i]], lat: S.spot.lat, lon: S.spot.lon, h: S.spot.height, from: real(), hours: 72 }); }
  if (o && fly === 'whole' && wholeWay()) { /* the camera is on its way */ } else if (o && fly) { const v = placeOf(o, now()); if (v) { const g = offGlobe(v); flyTo({ center: [g.lon, g.lat], zoom: o.kind === 'rocket' ? Math.max(earth.map.getZoom(), 5) : o.kind === 'plane' || o.kind === 'mark' ? Math.max(earth.map.getZoom(), 8) : Math.min(seeZoom(g.km, g.lat), Math.max(homeZoom(g.lat), Math.min(earth.map.getZoom(), 3))), duration: 900 }); } }
  else if (shape === 'plane' && !wide()) { const v = placeOf(o, now()), q = v && earth.at(v), low = innerHeight - free().low - 36; if (q && q.y > low) earth.map.panBy([0, q.y - low], { duration: 300 }); } // it was tapped where the card is now
  if (shape === 'plane' && (planeOf(o.hex) || {}).wide) getPlanes(); // so far it is only roughly known: its area is asked for at once
  ships(); refreshTags(); if (own) marks.paint(o, true); else paintCard(); paintFollow(); if (!o) paintAll(); if (o && !own && !putting && onCard !== was) moves.card($('#card'), $('#card-pic'), o.kind);
  if (o && cameFrom === at) { const h = [...document.querySelectorAll('#card-t, #mark-t, #put h2')].find((q) => q.offsetParent); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } } else if (!o && cameFrom) { const q = cameFrom; cameFrom = null; if (q.isConnected && q.offsetParent) q.focus({ preventScroll: true }); }
}
const rocketOf = (id) => S.launches.find((q) => idOf(q) === id), planeOf = (hex) => S.planes.list.find((q) => q.hex === hex) || (fleet && fleet.all.get(hex));
// From one airport to the other, all of it on the map.
function wholeWay() {
  const o = S.sel, p = planeOf(o.hex), f = p && air.flightOf(p, now()); if (!f || !f.to) return false; const w = air.wholeWay(p, f), g = offGlobe(w.mid); leave(); S.follow = false; o.whole = true;
  flyTo({ center: [g.lon, g.lat], zoom: Math.min(9, Math.max(homeZoom(g.lat), across(w.km * 1.3, g.lat))), pitch: 0, bearing: 0, duration: 1100 }); return true;
}
function placeOf(o, t) {
  if (o.kind === 'sat') return earth.satAt(o.i) || satKm(o.i, t, 'v'); if (o.kind === 'place') return onGlobe(o.lat, o.lon); if (o.kind === 'put') return null; if (o.kind === 'mark') { const m = marks.at(o); return m && onGlobe(m.lat, m.lon); } if (o.kind === 'rocket') { const q = rocketOf(o.id); return q && onGlobe(q.lat, q.lon); }
  const p = planeOf(o.hex); if (!p) return null; const q = E.planeNow(p, new Date(t)); return earth.flat(onGlobe(q.lat, q.lon, q.m / 1000));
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
  const o = S.sel; if (!o) return; if (marks.owns(o)) return marks.paint(o); const t = now(), f = [], go = $('#card-go'), fo = $('#card-follow'), nx = $('#card-next'); let title = '', what = '', tale = '', st = null, see = null, src = '', r = null, pic = null, rocket = null, trip = null, crew = false, whale = false; nx.replaceChildren(); fo.hidden = false;
  if (o.kind === 'sat') {
    if (!S.k1) return; const w = satTitle(o.i), date = new Date(t), a = o.about; r = satHere(o.i, t); if (!r) return select(null); title = w.title; const name = S.sats.names[o.i]; crew = /^(ISS( \(|$)|CSS)/.test(name); const m = about.more(name, KINDS[S.sats.flag[o.i] & 127]), b = about.born(S.sats.ids[o.i], S.sats.cospar[o.i], name), old = !!b && b.dead && KINDS[S.sats.flag[o.i] & 127] !== 'rocket';
    if (old) { st = { head: tr('It no longer works.'), say: w.quiet ? '' : tr('It still circles the Earth.') }; what = w.phone || w.off ? W.first(w.what) : w.what; } else { what = m && m.what || (w.phone && r.alt < 0 ? W.first(w.what) : w.what); tale = m ? m.more : ''; if (visitor(o.i)) st = { head: '', say: moored(o.i) ? tr('Right now it is at the space station.') : tr('Right now it flies on its own.') }; } what += (a && Math.abs(a.minutes - 1436) < 8 && Math.abs(r.high - 35786) < 300 && a.tilt < 20 ? ' ' + (a.tilt < 2 ? tr('It goes round as fast as the Earth turns, so it always stays above the same place.') : tr('It goes round as fast as the Earth turns, so it always stays above the same part of it.')) : '');
    see = T.seeSat({ name: S.sats.names[o.i], alt: r.alt, az: r.az, km: r.km, lit: T.lit(T.sunFixed(date), r.p), bright: shines(o.i) }, lightAt(t), T.veil(cloud(t)), date, S.spot);
    f.push([tr('Height'), highWords(r.high)], [tr('Speed'), a && a.kms ? W.speed(a.kms * 3600, 10) : ''], [tr('From you'), W.far(r.km)], [tr('Where to look'), r.alt > 0 ? W.whereWords(r) : ''], [tr('Once round the Earth'), a ? (a.minutes < 200 ? W.nf(a.minutes) + ' min' : tr('{0} hours', W.nf(a.minutes / 60, a.minutes < 1300 ? 1 : 0))) : ''], [tr('Launched'), b && b.day || String(yearOf(S.sats.cospar[o.i]) || '')], [tr('Launched from'), b ? b.from : ''], [tr('Belongs to'), b ? b.by : ''], [tr('Up there now'), about.family(name, S.sats.names)]);
    src = (a ? tr('Worked out from its orbit, measured {0} {0?hour|hours} ago.', Math.max(1, Math.round((real() - a.epoch) / 36e5))) : '') + (isLike(name) ? ' ' + tr('The picture shows a typical one of its kind, not exactly this one.') : '');
    const p = o.passes && o.passes.find((q) => q.start.t > real()); see.why = said(see, t, passNow(o.passes, o.i, t)); if (o.passes) { const li = el('li'), x = el('div'); if (p) { const tm = el('time', '', W.hm(p.start.t)); tm.append(el('small', '', dayWord(p.start.t))); const b = remind({ t: p.start.t, till: p.end.t, a: tr('Look up: {0}', title), b: `${W.way(p)}, ${tr('{0}° up at most', Math.round(p.top.alt))}`, pic: S.things[o.i] }); x.append(el('b', '', tr('Next time you can see it')), el('span', '', `${W.way(p)}, ${tr('{0}° up at most', Math.round(p.top.alt))}`), b); li.append(tm, x); nx.append(li); } }
    pic = [S.things[o.i]];
    const v = earth.satAt(o.i); if (v) { earth.setLine('ring', around(v), { color: [1, .82, .29, .5], width: 1.2 }); if (r.alt > 0) earth.setLine('sight', [S.spot, null].map((q) => (q ? onGlobe(q.lat, q.lon) : v)), { color: [1, .82, .29, .9], width: 1.3 }); else earth.setLine('sight'); }
  } else if (o.kind === 'plane') {
    const p = planeOf(o.hex) || (flights.of(o.hex) || {}).p, own = flights.of(o.hex), age = p ? (t - p.at) / 1000 : 99, lost = p && p.wide ? fleet.gone(p) : age * 1000 > (own ? flights.stale : p ? E.shown(p) : 6e4), w = p && W.planeWords(p);
    if (!p || (lost && !own)) { title = o.title || tr('Plane'); what = tr('Its signal is gone, so it is no longer shown.'); fo.hidden = true; $('#card-share').hidden = true; } else { $('#card-share').hidden = false;
      trip = air.flightOf(p, t); o.trip = trip; o.title = w.title; whale = /^(A337|A3ST)/.test(p.type); title = w.line || w.title; what = (w.line ? W.cap(w.what) + '. ' : '') + (p.reg && w.number ? tr('Flight {0}, registration {1}.', w.number, p.reg) : w.id + '.'); trip.over = own && own.down; r = E.planeLook(p, new Date(t), S.spot); const face = facing(p, r); pic = [planeThing(p), whale ? (E.norm360(face) < 180 ? 112 : -112) : face]; // a Beluga always shows its smile
      if (own && own.down) st = { head: tr('It has landed.'), say: '' };
      if (lost) { r = null; if (!own.down) { st = { head: '', say: (own.lost ? tr('No signal since {0}. Over the sea and in empty regions nobody hears it.', W.hm(p.at)) : tr('Last heard at {0}.', W.hm(p.at))) + (trip.to ? ' ' + tr('The times are worked out from its last signal.') : '') }; f.push([tr('Height then'), highWords(p.ft * 3.048e-4)], [tr('Speed then'), W.speed(p.kt * 1.852)]); } } else {
        air.ask(p, () => { if (S.sel && S.sel.hex === o.hex) { paintCard(); refreshTags(); } }); tale = air.halfWay(trip, t) || (whale ? tr('It carries wings and other parts that are too large for a truck, from factory to factory.') : ''); see = T.seePlane({ alt: r.alt, km: r.km, m: r.m }, lightAt(t), T.veil(cloud(t)));
        f.push([tr('Height'), highWords(r.m / 1000)], [tr('Speed'), W.speed(p.kt * 1.852)], [tr('From you'), W.far(r.km)], [tr('Where to look'), r.alt > 0 ? W.whereWords(r) : ''], [tr('Heading'), trip.to ? '' : W.cap(W.wind(p.track || 0))], [tr('Sound reaches you after'), r.alt > 0 && r.km < 25 ? Math.round(r.km / .33) + ' s' : '']);
      }
      src = (lost ? '' : (age < 90 ? tr("From the plane's own radio signal, {0} {0?second|seconds} ago.", Math.max(0, Math.round(age))) : tr("From the plane's own radio signal, {0} minutes ago.", Math.round(age / 60))) + ' ') + (trip.to ? tr('Where it flies to comes from a public list of flight numbers. When it lands is worked out from distance and speed, not from a timetable. All times are in your own time zone.') : '');
      const l = air.lines(p, trip, t), c = [1, .82, .29]; earth.setLine('rest', l.rest, { color: [...c, .55], width: 1.2 }); earth.setLine('flown', l.flown, { color: [...c, .95], width: 2, fade: l.fade });
    }
  } else if (o.kind === 'rocket') {
    const q = rocketOf(o.id); if (!q) return select(null); const p = T.toPlace(S.spot, q.lat, q.lon), d = q.t - real(), over = launch.isOver(q); rocket = q; pic = [rocketThing(rocketName(q))]; title = rocketName(q); what = (cargo(q) ? cargo(q) + '. ' : '') + (over || d < -60000 ? tr('From {0}.', padName(q)) : tr('It lifts off from {0}.', padName(q))); if (!gone(q)) see = T.seeRocket(p.km, p.az, q.t, S.spot); st = launch.status(q, real());
    const held = launch.isHeld(q); f.push(timed(q) && !held ? [d > 0 ? tr('Lifts off in') : launch.isOff(q) ? tr('Lifted off') : tr('Planned lift-off'), d > -864e5 && !over ? (d > 0 ? countdown(d) : tr('{0} ago', countdown(d))) : ''] : ['', ''], [over ? tr('Lifted off') : held ? tr('Was planned for') : tr('Your time'), q.exact === 'DAY' ? tr('{0}, time not set', launchDay(q)) : [launchDay(q), ...[].concat(launchTime(q))].join(' ')], [tr('From you'), W.far(p.km)], [tr('Direction'), W.cap(W.wind(p.az))], [tr('By'), q.by || '']); src = `${over ? '' : tr('Launch times change often.') + ' '}${tr('Data: {0}.', 'Launch Library')}`;
    fo.hidden = !(d > 0 && timed(q)) || held; o.remind = { t: q.t, a: tr('{0} lifts off', title), b: `${what} ${tr('Launch times change often, so look again before it starts.')}`, pic: pic[0] };
  } else if (o.moon) {
    const c = o.moon, n = near(o.lat, o.lon), left = c.t - real(); title = tr('The space station crosses the Moon'); what = `${dayWord(c.t)}, ${W.hms(c.t)}${o.away ? ' ' + tr('(your time)') : ''}. ${n && (o.away || !c.inside) ? (n.km < 3 ? n.name : tr('Near {0}', n.name)) + '. ' : ''}`; if (moonpic) { if (!o.away) what += W.strip(c, only()) + '. '; what += moonpic.takes(c); tale = moonpic.sight(c); f.push(...moonpic.facts(c, o.away ? '' : T.cloudWords(cloud(c.t)))); o.remind = { ...moonpic.reminder(c), pic: S.things[S.sats.ids.indexOf(c.id)] }; }
    st = Math.abs(left) < 3000 ? { head: tr('Look now'), say: '' } : left > 0 && left < 36e5 ? { head: tr('In {0} min', `${Math.floor(left / 6e4)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}`), say: '' } : left < 0 ? { head: '', say: tr('That is over.') } : null; fo.hidden = left < 6e4;
    src = tr('The place is right to about a kilometre and the time to about a second. Look again on the day itself: when the station fires its engines, the strip moves.') + ' ' + tr('Photo of the Moon and the station: {0}.', 'NASA/Joel Kowsky');
  } else if (o.kind === 'place') { const n = near(o.lat, o.lon); title = n ? (n.km < 3 ? n.name : tr('Near {0}', n.name)) : tr('This place'); o.name = n ? (n.km < 3 ? n.en : 'Near ' + n.en) : 'This place'; what = `${n ? n.country + '. ' : ''}${o.lat.toFixed(4)}, ${o.lon.toFixed(4)}.`; f.push([tr('From you'), W.far(T.toPlace(S.spot, o.lat, o.lon).km)]); }
  const pb = $('#card-pic'); pb.hidden = !pic; if (o.pic) { pb.hidden = false; if (pb.firstChild !== o.pic) { pb.thing = o.pic; pb.replaceChildren(o.pic); } } else if (pic) show(pb, pic[0], Math.round(Math.min(170, $('#sheet').clientWidth * .4)), 112, pic[1]);
  set($('#card-t'), title); set($('#card-w'), what); set($('#card-m'), tale); $('#card-m').hidden = !tale; const h = $('#card-h'); h.hidden = !st || !(st.head || st.say); if (st) { set(h.firstChild, st.head); set(h.lastChild, st.say); } const s = $('#card-s'); set(s, see ? see.why + (see.yes ? '' : '.') : ''); s.classList.toggle('yes', !!(see && see.yes));
  go.textContent = o.moon ? (o.moon.t < real() - 3000 ? tr('Find the next one') : tr('How to film it')) : o.kind === 'place' ? tr('Put a marker here') : tr('Point me to it'); go.hidden = o.kind === 'rocket' || (o.kind !== 'place' && !(hand() && r && r.alt > 0)); // nobody can point at what is below the horizon
  air.paintTrip($('#card-trip'), trip, t); tall($('#card-trip')); const cw = $('#card-way'); cw.hidden = $('#card-trip').hidden; if (!cw.hidden) set(cw, o.whole ? tr('Back to the plane') : tr('Show the whole way'));
  const dl = $('#card-f'), rowsF = f.filter((q) => q[1]); if (dl.children.length !== rowsF.length || dl.dataset.k !== rowsF.map((q) => q[0]).join()) { dl.replaceChildren(); dl.dataset.k = rowsF.map((q) => q[0]).join(); for (const [a] of rowsF) { const d = el('div'); d.append(el('dt', '', a), el('dd')); dl.append(d); } }
  rowsF.forEach((q, i) => set(dl.children[i].lastChild, q[1])); set($('#card-src'), src); if (rocket) launch.paint($('#card-more'), rocket, real(), title); else if (crew) launch.leads($('#card-more'), 'astronauts', tr('Who is on board right now?')); else if (whale) launch.leads($('#card-more'), 'beluga', tr('Where are the other Belugas?')); else launch.clear($('#card-more'));
}
// On a phone the card of a plane stands so high that the time of the landing is in sight, however long the names are.
let tallest = 0; function tall(trip) {
  if (wide() || $('#scroll').scrollTop > 40) return; const h = trip.hidden ? 0 : Math.ceil(trip.getBoundingClientRect().bottom - $('#sheet').getBoundingClientRect().top) + 11;
  if (h !== tallest) document.documentElement.style.setProperty('--tall', (tallest = h) + 'px');
}
// Is this ship at its station? Both orbits are known to a few kilometres.
function moored(i) { const v = earth.satAt(i); return !!v && S.stations.some((k) => { const q = earth.satAt(k); return !!q && Math.hypot(v[0] - q[0], v[1] - q[1], v[2] - q[2]) * EARTH_KM < 30; }); }
const countdown = (ms) => { const s = Math.abs(Math.round(ms / 1000)), d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60, p = (v) => String(v).padStart(2, '0'); return d ? tr('{0} d {1} h', d, h) : `${h}:${p(m)}:${p(s % 60)}`; };
function paintFollow() { $('#card-follow').textContent = S.sel && (S.sel.kind === 'rocket' || S.sel.moon) ? tr('Remind me') : S.sel && S.sel.kind === 'place' ? tr("See what's above") : (S.sel && S.sel.kind === 'plane' ? flights.has(S.sel.hex) : S.follow) ? tr('Stop following') : tr('Follow it'); }

/* ---------- sharing ---------- */
// The name of a satellite in a link: the same in every language, and it leads back to exactly this one. Else its number in the catalogue.
const FAMOUS = { 25544: 'iss', 48274: 'tiangong', 20580: 'hubble' };
function linkName(i) { const id = S.sats.ids[i], n = FAMOUS[id] || S.sats.names[i].replace(/ \[.*/, '').toLowerCase().replace(/[^a-z\d]+/g, '-').replace(/^-|-$/g, ''); return satNamed(n, { S, title: satTitle, skip: visitor, family }) === i ? n : String(id); }
function heading(i, t) { const at = (m) => { const r = satHere(i, m), a = r.az * Math.PI / 180, d = 90 - r.alt; return [Math.sin(a) * d, Math.cos(a) * d]; }, a = at(t), b = at(t + 4000); return Math.hypot(b[0] - a[0], b[1] - a[1]) < .01 ? 0 : Math.atan2(b[0] - a[0], b[1] - a[1]); } // which way it moves across the sky, with north above
// What is open on a card, or else how many satellites are over your head. The words never say where you are.
function share(o) {
  const t = now(), sky = address('sky'), when = [W.hm(t), new Date(t).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })], up = (km) => tr('{0} up', highWords(km)), ask = tr("What's over you?");
  if (!o) {
    const l = S.on ? gather(t).sats : [], n = W.nf(l.length), own = ownSky(t, W.TWELVE, real()), say = live() ? tr('{0?satellite is|satellites are} over my head right now', l.length) : tr('{0?satellite is|satellites are} over my head at {1}', l.length, W.hm(t));
    return sharing.open(l.length ? { n, head: say, when, sky: l.map(({ i, r }) => ({ thing: S.things[i], az: r.az, alt: r.alt, turn: heading(i, t) })), text: `${n} ${say}. ${ask}`, ...own } : { head: tr("See what's flying over you"), thing: 'iss', text: tr("See what's flying over you: satellites, space stations, planes and rockets, live."), link: sky });
  }
  if (o.kind === 'sat') {
    const { title } = satTitle(o.i), r = satHere(o.i, t), a = o.about, over = r && live() && r.alt >= 45 ? tr('Over my head right now: {0}', title) : '', p = (o.passes || []).find((q) => q.start.t > real());
    return sharing.open({ head: over || title, sub: [r ? up(r.high) : '', a && a.kms ? W.speed(a.kms * 3600, 10) : ''].filter(Boolean).join(', '), when, thing: S.things[o.i], text: over ? `${over}. ${ask}` : p ? tr('{0}: visible here {1} at {2}. And where you are?', title, W.onDay(p.start.t), W.hm(p.start.t)) : tr('{0}, live on the map.', title), link: address(linkName(o.i), S.things[o.i]) });
  }
  if (o.kind === 'plane') { // not that it is over you: with its number and the time one could work out where that was
    const f = flights.of(o.hex), p = planeOf(o.hex) || (f || {}).p; if (!p) return; const w = W.planeWords(p), way = air.route(o.trip && o.trip.to ? o.trip : p), no = (f && f.typed) || w.number || p.reg;
    return sharing.open({ head: way || w.title, sub: way ? [w.title, no].filter(Boolean).join(', ') : no || '', when, thing: planeThing(p), face: 68, text: way ? tr('Flight {0}, {1}, live on the map.', no, way) : tr('{0}, live on the map.', [w.title, no].filter(Boolean).join(', ')), link: no ? address('flight-' + no.replace(/[^\w-]/g, ''), planeThing(p)) : sky });
  }
  const q = rocketOf(o.id); if (!q) return; const name = rocketName(q), off = gone(q), date = new Date(q.t).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', ...(q.exact === 'DAY' ? { timeZone: 'UTC' } : {}) });
  sharing.open({ head: name, sub: `${W.cap(date)}, ${padShort(q)}`, thing: rocketThing(name), text: off ? tr('{0} has lifted off. See how it went:', name) : tr('{0} flies to space. The countdown:', name), link: q.uid ? address('launch-' + q.uid.slice(0, 8), rocketThing(name)) : sky });
}

/* ---------- names on the globe ---------- */
const tags = new Map(), box = $('#tags'); let walls = []; // walls: the buttons, no name runs under them
function wantTags() {
  const out = [{ id: 'you', cls: 'you', a: tr('You'), b: '', v: () => onGlobe(S.spot.lat, S.spot.lon), top: 3 }], s = S.sel;
  if (S.layer === 'sats' && (S.kind < 0 || KINDS[S.kind] === 'station')) for (const i of S.stations || []) out.push({ id: 's' + i, cls: s && s.i === i ? 'ship pick' : 'ship', a: S.sats.ids[i] === 25544 ? tr('Space station') : tr('Chinese space station'), b: '', v: () => { const v = earth.satAt(i); return v && earth.flat(v); }, gap: () => earth.most * big(S.things[i]) * .5 + 4, top: 2 });
  if (s && s.kind === 'sat' && !((S.stations || []).includes(s.i) && S.layer === 'sats')) out.push({ id: 'pick', cls: 'pick', a: satTitle(s.i).title, b: '', v: () => { const v = earth.satAt(s.i); return v && earth.flat(v); }, gap: () => earth.most * big(S.things[s.i]) * .5 + 6, top: 5 });
  if (s && s.kind === 'plane') out.push({ id: 'pick', cls: 'pick', a: s.title || '', b: '', v: () => placeOf(s, now()), gap: () => Math.max(32, earth.plane) * .6 + 6, top: 5 });
  if (s && s.kind === 'plane' && s.trip) { const { from, to, up, at, late } = s.trip, near = earth.map.getZoom() > 7.5; for (const [id, q, b] of [['from', from, up ? tr('took off {0}', W.hm(up)) : ''], ['to', to, at && !late ? tr('about {0}', air.clock(at, now())) : '']]) if (q) out.push({ id, cls: 'pad', a: air.port(q), b: near ? '' : b, v: () => onGlobe(q.lat, q.lon), top: 3, any: q }); }
  if (s && s.kind === 'place') out.push({ id: 'pick', cls: 'pad pick', a: s.moon ? tr('Middle of the strip') : tr('This place'), b: '', v: () => placeOf(s), top: 5 });
  out.push(...marks.tags());
  const pads = new Map(); if (S.layer === 'rockets') for (const q of soon()) { const k = q.lat.toFixed(1) + q.lon.toFixed(1); if (!pads.has(k) && pads.size < 5) pads.set(k, q); } if (s && s.kind === 'rocket') { const q = rocketOf(s.id); if (q) pads.set(q.lat.toFixed(1) + q.lon.toFixed(1), q); }
  for (const [k, q] of pads) out.push({ id: 'pad' + k, cls: 'pad' + (s && s.id === idOf(q) ? ' pick' : ''), a: rocketName(q), b: launch.isHeld(q) ? tr('countdown stopped') : Math.abs(q.t - real()) < 36e5 * 24 && timed(q) ? (q.t > real() ? tr('in {0}', countdown(q.t - real())) : tr('{0} ago', countdown(q.t - real()))) : launchDay(q), v: () => onGlobe(q.lat, q.lon), top: 1 });
  if (live() && S.layer === 'planes' && planeFade() > .5) for (const o of all.planes) if (o.head && !(s && s.hex === o.hex)) out.push({ id: o.id, cls: 'fl near', a: W.planeWords(o.p).title, b: air.route(o.p), v: () => placeOf({ kind: 'plane', hex: o.hex }, now()), gap: () => earth.plane * .5 + 2, top: 1 });
  return out;
}
function refreshTags() {
  if (!earth || earth.none || !S.spot) return; const used = new Set(); walls = [...document.querySelectorAll('#brand, #find, #load, #tools, #time button, #credit p')].map((e) => e.getBoundingClientRect()).filter((r) => r.width).map((r) => [r.left - 3, r.top - 3, r.right + 3, r.bottom + 3]);
  for (const w of wantTags()) { used.add(w.id); let g = tags.get(w.id); if (!g) { g = { e: el('div', 'tag'), s: el('span'), a: document.createTextNode(''), b: el('small') }; g.s.append(g.a, g.b); g.e.append(g.s); if (w.pic) { g.pic = w.pic(); g.e.prepend(g.pic.el); } box.append(g.e); tags.set(w.id, g); } const c = 'tag ' + w.cls; if (g.cls !== c) { g.cls = c; g.e.className = c; g.flip = undefined; if (/pick/.test(c)) moves.pop(g.s); } if (g.a.data !== w.a) { g.a.data = w.a; g.w = 0; } if (g.b.textContent !== w.b) { g.b.textContent = w.b; g.w = 0; } g.v = w.v; g.top = w.top; g.gap = w.gap; g.any = w.any; }
  for (const [k, g] of tags) if (!used.has(k)) { g.e.remove(); tags.delete(k); } else if (g.pic) watch(g);
  const ports = [...tags.values()].filter((g) => g.any && !g.free).map((g) => ({ lat: g.any.lat, lon: g.any.lon, n: g.a.data, m: g.b.textContent, left: !!g.flip })), mine = [{ lat: +S.spot.lat.toFixed(4), lon: +S.spot.lon.toFixed(4), n: tr('You') }, ...marks.where(), ...ports], key = JSON.stringify(mine); if (key !== S.mine) { S.mine = key; earth.mine(mine); }
}
// A marker looks at the plane that is closest to it, or at the space station.
function watch(g) {
  const v = g.v(), p = v && earth.at(v); if (!p || p.hidden) return; let b = null; const t = now();
  if (live()) for (const q of S.planes.list) { if (t - q.at > E.shown(q)) continue; const u = placeOf({ kind: 'plane', hex: q.hex }, t), d = u && Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]); if (u && d < .06 && (!b || d < b.d)) b = { d, u }; }
  const s = b ? b.u : S.stations && S.stations.length ? placeOf({ kind: 'sat', i: S.stations[0] }, t) : null, q = s && earth.at(s); if (q) g.pic.look(q.x - p.x, q.y - (p.y - 21)); else g.pic.look(0, -1);
}
function eyes() {
  if (!S.k1 && S.layer !== 'planes') return; const t = now(), o = S.sel || (S.layer === 'planes' && S.planes.list.length && planesNow(t)[0] ? { kind: 'plane', hex: planesNow(t)[0].p.hex } : S.stations && S.stations.length ? { kind: 'sat', i: S.stations[0] } : null), v = o && placeOf(o, t), p = v && earth.at(o.kind === 'sat' ? earth.flat(v) : v);
  if (p && !p.hidden) brand.look(p.x, p.y); else brand.look();
}
function drawTags() {
  eyes(); const was = far; far = !earth.none && earth.map.getZoom() < 3.4; if (was !== far) paintSee();
  const side = free().side, low = innerHeight - (wide() ? 0 : free().low), done = walls.slice(), list = [...tags.values()].sort((a, b) => b.top - a.top);
  for (const g of list) { if (!g.w) { g.w = g.s.offsetWidth || 1; g.h = g.s.offsetHeight || 16; } }
  for (const g of list) {
    const v = g.v(), p = v && earth.at(v), gap = g.gap ? Math.round(g.gap()) : 15, off = !p || p.hidden || p.x < side - 4 || p.x > innerWidth + 10 || p.y < -10 || p.y > innerHeight + 10; g.e.classList.toggle('off', off); if (off) continue;
    const y = p.y - (g.pic ? 31 : 10); g.e.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`; if (g.pic) done.push([p.x - 13, p.y - 36, p.x + 13, p.y + 3]);
    const at = (left) => (left ? [p.x - gap - g.w - 2, y, p.x - gap + (g.pic ? 1 : 4), y + 4 + g.h] : [p.x + gap - (g.pic ? 1 : 5), y, p.x + gap + 1 + g.w, y + 4 + g.h]), bad = (b) => b[0] < side || b[2] > innerWidth - 4 || done.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
    let flip = !!g.flip, b = at(flip), hit = bad(b); if (hit && !bad(at(!flip))) { flip = !flip; b = at(flip); hit = false; } if (g.flip !== flip) { g.flip = flip; g.e.classList.toggle('flip', flip); g.was = 0; } // stays on its side as long as there is room
    const must = /pick/.test(g.cls); if (hit && (must || g.any)) { // a long name on a small screen: under what was picked, or above it, and next to the buttons. The airports of a flight too, if there is room
      const d = g.pic ? 9 : g.gap ? gap * .8 + 5 : 13, put = (y0) => { let x0 = Math.max(side + 6, Math.min(innerWidth - 6 - g.w, p.x - g.w / 2)); for (const q of walls) if (y0 < q[3] && y0 + g.h > q[1] && x0 < q[2] && x0 + g.w > q[0]) x0 = q[0] - g.w - 3; return [x0, y0, x0 + g.w, y0 + g.h]; };
      b = put(p.y + d); if (bad(b)) { const up = put(p.y - (g.pic ? 38 : d) - g.h); if (!bad(up)) b = up; } const no = !must && bad(b); g.s.style.left = b[0] - p.x + 'px'; g.s.style.right = 'auto'; g.s.style.top = b[1] - p.y + 3 + 'px'; g.free = true; if (!no) done.push(b); g.s.style.visibility = no || p.y > low + 20 ? 'hidden' : ''; continue;
    }
    if (g.free) { g.free = false; g.was = 0; g.s.style.left = g.s.style.right = g.s.style.top = ''; }
    if (g.gap && g.was !== gap) { g.was = gap; g.s.style[flip ? 'right' : 'left'] = gap + 'px'; g.s.style[flip ? 'left' : 'right'] = 'auto'; }
    g.s.style.visibility = (hit && !must) || p.y > low + 20 ? 'hidden' : ''; if (!hit) done.push(b);
  }
}

/* ---------- tapping and pointing ---------- */
function under(pt, reach) {
  const mk = marks.under(pt); if (mk) return mk;
  { let b = null; const t = now(); for (const q of earth.ships) { const g = q.at(t), p = g.alpha === 0 ? null : earth.at(g.a); if (!p || p.hidden) continue; const d = Math.hypot(p.x - pt.x, p.y - pt.y); if (d < Math.max(reach + 6, earth.half(q)) && (!b || d < b.d)) b = { d, id: q.id }; } const w = fleet && planesShown() ? fleet.under(pt, reach + 6) : null; if (w && (!b || w.d < b.d)) return { kind: 'plane', hex: w.hex }; if (b) return b.id.startsWith('sat') ? { kind: 'sat', i: +b.id.slice(3) } : { kind: 'plane', hex: b.id }; }
  if (S.layer === 'rockets') for (const q of soon().slice(0, 12)) { const p = earth.at(onGlobe(q.lat, q.lon)); if (p && !p.hidden && Math.hypot(p.x - pt.x, p.y - pt.y) < reach) return { kind: 'rocket', id: idOf(q) }; }
  const s = earth.nearest(pt, reach); return s ? { kind: 'sat', i: s.i } : null;
}
function tap(pt) {
  if (S.sel && S.sel.kind === 'put') { const g = earth.ground(pt); if (g) earth.map.easeTo({ center: [g.lon, g.lat], duration: 500 }); return; }
  const o = under(pt, hand() ? 24 : 14); if (o && o.kind === 'draft') select(null); else if (o) select(o, false); else if (S.sel) select(null); if (tip) hover(null);
}
function hold(pt) { const g = earth.ground(pt); if (!g) return; if (S.sel && S.sel.kind === 'put') return tap(pt); if (navigator.vibrate) navigator.vibrate(12); select({ kind: 'place', ...g }); }
let tip = null;
function hover(pt) {
  const o = pt ? under(pt, 9) : null; $('#map').classList.toggle('over', !!o);
  if (!o || o.kind === 'mark' || o.kind === 'draft' || (S.sel && S.sel.kind === o.kind && S.sel.hex === o.hex && S.sel.i === o.i && S.sel.id === o.id)) { if (tip) { tip.remove(); tip = null; } return; }
  if (!tip) { tip = el('div', 'tag'); const s = el('span'); s.append(document.createTextNode(''), el('small')); tip.append(s); box.append(tip); }
  const p = o.kind === 'plane' && planeOf(o.hex), s = tip.firstChild; s.firstChild.data = o.kind === 'sat' ? satTitle(o.i).title : o.kind === 'rocket' ? rocketName(rocketOf(o.id)) : W.planeWords(p || {}).title; s.lastChild.textContent = p ? air.route(p) : '';
  tip.classList.toggle('flip', pt.x + s.offsetWidth + 24 > innerWidth); tip.style.transform = `translate(${pt.x}px,${pt.y + 16}px)`;
}

/* ---------- time ---------- */
export function goTo(t, speed) { S.at = t; S.from = Date.now(); S.speed = speed; restart(); ships(); paintTime(); }
export function goLive() { S.at = null; S.speed = 1; restart(); ships(); getPlanes(); paintTime(); }
function paintTime() {
  const t = now() - (earth ? earth.back : 0) * 1000, d = new Date(t); document.body.classList.toggle('away', !live()); set($('#clock'), live() ? d.toLocaleTimeString([], { hour: W.TWELVE ? 'numeric' : '2-digit', minute: '2-digit', second: '2-digit' }) : tr('{0}, back to now', `${d.toLocaleDateString(locale, { weekday: 'short' })} ${W.hm(t)}`)); set($('#fast'), S.speed > 1 ? tr('Normal speed') : tr('60× faster'));
}
let lastTick = 0, lastSlow = 0, gliding = 0;
function glide() { // the map slides to what it follows from now on, and stays with it
  const sat = S.sel.kind === 'sat', ms = S.speed > 1 ? 0 : earth.soft ? 250 : 450, v = placeOf(S.sel, now() + (sat ? 0 : ms)); if (!v) return; const g = offGlobe(v), z = sat && earth.flatness() < 1 ? Math.min(seeZoom(g.km, g.lat), earth.map.getZoom()) : earth.map.getZoom();
  gliding = performance.now() + ms; earth.map.easeTo({ center: [g.lon, E.clamp(g.lat, -85, 85)], zoom: z, padding: edges(), duration: ms });
}
function loop(ts) {
  requestAnimationFrame(loop); if (document.hidden || !earth) return; const t = now();
  if (S.k1) {
    const len = S.k1.t - S.k0.t; if (t > S.k1.t + len || t < S.k0.t - len) return restart(); // the page was asleep
    if (S.k2 && t >= S.k1.t) { S.k0 = S.k1; S.k1 = S.k2; S.k2 = null; swap(); }
    if (!S.k2 && t > S.k0.t + len * .35) ask(S.k1.t + stepNow());
  } else if (S.layer !== 'planes') return; // without satellites only planes move
  // The map is drawn again when something moved by a third of a pixel. In a second a satellite flies 7.6 km, a plane a quarter of one, and on the other pages nothing moves at all. A slow graphics card gets time to breathe
  const is = (k) => !!S.sel && S.sel.kind === k, km = S.layer === 'sats' || is('sat') ? 7.6 : S.layer === 'planes' || is('plane') ? .27 : 0, px = km * S.speed * 512 * 2 ** earth.map.getZoom() / 40075, gap = E.clamp(Math.max(300 / px, earth.cost > 12 ? earth.cost * 5 : 0), 30, 1000); if (ts - lastTick < gap || look.isOpen || up.isOpen) return; lastTick = ts;
  if (S.follow && S.sel && ts > gliding + (earth.map.isMoving() ? 400 : 0)) { const v = placeOf(S.sel, t); if (v && !earth.map.isZooming()) { const g = offGlobe(v); earth.map.setCenter([g.lon, E.clamp(g.lat, -85, 85)]); } } // a slow phone may need a little longer to arrive
  earth.map.triggerRepaint();
}
setInterval(() => {
  if (document.hidden || !S.spot) return; paintTime(); if (!S.on && page !== 'planes') return; if (up.isOpen) { all = gather(now()); return up.refresh(); } refreshTags(); if (S.sel) { paintCard(); if (S.sel.kind === 'sat' && Date.now() - trackAt > 30000) askTrack(); } else paintNow();
  if (Date.now() - lastSlow > 20000) { lastSlow = Date.now(); if (!S.sel) { paintMix(); paintNext(); paintRockets(); } }
}, 1000);
function paintAll() { if (!S.spot) return; paintTime(); if (S.on) { refreshTags(); if (!S.sel) { paintNow(); paintMix(); } } paintNext(); paintRockets(); }
async function clockCheck() { // the phone's clock against a server's: a minute off would put satellites in the wrong place
  try { const a = Date.now(), r = await fetch('data/zones.json', { method: 'HEAD', cache: 'no-store' }), b = Date.now(), d = Date.parse(r.headers.get('date')); if (Number.isFinite(d) && b - a < 4000) { const off = d + 500 - (a + b) / 2; if (Math.abs(off) > 2500) { S.skew = off; restart(); } } } catch { /* offline */ }
}

/* ---------- search ---------- */
// The town a place belongs to. The list is loaded when somebody needs it.
function near(lat, lon) { if (!townsReady()) loadTowns().then(() => { if (townsReady() && S.sel) paintCard(); }); return townAt(lat, lon); }
// Whoever types "gps" or "starlink" means all of them: how many are above the horizon now, and which. The highest comes first, the old ones that no longer work last.
function family(typed) {
  const f = about.called(typed), t = now(), l = []; if (!f) return null; const up = new Map(overNow(t).map((o) => [o.i, o.up / o.km]));
  S.sats.names.forEach((name, i) => { if (f[0].test(name) && !visitor(i)) l.push({ i, off: W.rests(name), up: up.get(i) || 0 }); }); if (!l.length) return null; l.sort((a, b) => a.off - b.off || b.up - a.up);
  const n = l.filter((o) => o.up && !o.off).length, w = satTitle(l[0].i), say = n > 1 ? tr('{0} are above your horizon right now.', f[1](n)) + (w.phone && n > 3 ? ' ' + tr('Your phone needs four such satellites to know where it is.') : '') : n ? tr('One of these is above your horizon right now.') : tr('None of these is above your horizon right now.');
  return { list: l.slice(0, n > 14 ? 8 : Math.max(6, n)).map((o) => o.i), note: live() ? say : '' };
}
// The picture of a page in the list. The sun has a piece missing.
const SUN = 'M16.42 6.08A15 15 0 1 0 32.67 24.13A13 13 0 0 1 16.42 6.08Z', photo = (name, c) => { const im = el('img', c); im.alt = ''; insist(im, `art/${name}.webp`); return im; };
const PIC = { beluga: () => inside(planeThing({ type: 'A337' }), 60, 40), moon: () => photo('moon', 'moon'), eclipse: () => { const { s } = draw(SUN, '0 0 40 40'); s.classList.add('sun'); return s; }, astronauts: () => inside('iss', 60, 44), starlink: () => inside('starlink', 60, 44), rocket: () => inside(rocketThing('Falcon 9'), 60, 44), helicopter: () => inside('heli', 60, 40), plane: () => inside('a320', 60, 40), light: () => el('b', 'gate', '?'), 'board/': () => photo('on-tv', 'shot'), 'ceiling/': () => photo('on-ceiling', 'shot') };
let known = null; const loadKnown = () => import('./known.js').then((m) => { known = m.known; }, () => {});
function find() {
  const ol = $('#hits'), text = $('#q').value, only = !!S.sel && S.sel.kind === 'put'; $('#q-x').hidden = !text; // moving a marker: only places
  const to = (lat, lon, zoom, how, name) => () => { if (only) return void flyTo({ center: [lon, lat], zoom, duration: 1300 }); stand(lat, lon, name, how); };
  const satRow = (i, many) => { // no phone hears a satellite that is below the horizon
    const w = satTitle(i), r = many || w.phone ? satHere(i, now()) : null, up = !r || r.alt > 0; return { pic: inside(S.things[i], 60, 44), name: w.title, sub: w.off ? w.what : up ? (many && r ? W.whereWords(r) : w.what) : `${W.first(w.what)} ${tr('Below your horizon')}.`, go: () => select({ kind: 'sat', i }, true) };
  };
  const found = search(text, {
    S, only, title: satTitle, skip: visitor, family,
    known: (q) => (known ? known(q) : []).flatMap((k) => [{ r: k.r, w: -1, name: k.name, sub: k.sub, pic: k.href ? PIC[k.id]() : el('b', 'gate', String(k.year)), href: k.href }, ...(k.station && S.sats && S.stations && S.stations.length ? [{ r: k.r, w: -.5, ...satRow(S.stations[0]) }] : [])]),
    planes: S.planes.list.map((p) => { const w = W.planeWords(p); return { keys: [p.flight, w.flight, p.reg, w.title, p.hex], way: air.route(p), row: () => ({ pic: inside(planeThing(p), 60, 40), name: w.title, sub: air.route(p) ? tr('Plane from {0}', air.route(p)) : w.id, go: () => select({ kind: 'plane', hex: p.hex }, true) }) }; }),
    rockets: soon().map((l) => ({ keys: [l.n, rocketName(l), l.from, l.by], row: () => ({ pic: inside(rocketThing(rocketName(l)), 60, 44), name: rocketName(l), sub: tr('Rocket, {0}, from {1}', l.exact === 'DAY' ? launchDay(l) : W.day(l.t, Date.now(), true), padName(l)), go: () => select({ kind: 'rocket', id: idOf(l) }, true) }) })),
    sat: satRow,
    town: (t, name, land) => ({ pic: pin().el, name, sub: only ? land : tr("{0}. See what's above it", land), go: to(t.lat, t.lon, 12.5, 'town', t.en) }),
    port: (a, land) => ({ pic: el('b', 'gate', a.code), name: a.name ? a.n : tr('{0} airport', a.n), sub: only ? land : tr('{0}. See the planes there', land), go: () => { if (!only) { tab('planes'); stand(a.lat, a.lon, a.n); } flyTo({ center: [a.lon, a.lat], zoom: across(70, a.lat), duration: 1700 }); } }),
    land: only ? null : (name, where) => ({ pic: inside(planeThing({ type: 'A320' }), 60, 40), name, sub: tr('See the planes over it'), go: () => { const b = where(), f = free(), fit = Math.log2(Math.min(f.w / b.w, f.h / b.h) / 1.25 * 40075 * Math.cos(b.lat * E.RAD) / 512), least = planeFrom() + .4; tab('planes'); S.touched = true; flyTo({ center: fit < least ? [b.big.lon, b.big.lat] : [b.lon, b.lat], zoom: E.clamp(fit, least, 9), duration: 1700 }); } }), // too large for the screen: its largest town in the middle
    point: (a, b) => ({ pic: pin().el, name: `${a}, ${b}`, sub: tr('This exact point'), go: to(a, b, 15, 'typed', '') }),
  });
  ol.replaceChildren(); if (found.close || found.note) ol.append(el('li', found.note ? 'note' : 'dim', found.note || tr('Nothing is called exactly that. These come close:')));
  for (const h of found.list) { const li = el('li'), b = el(h.go ? 'button' : h.href ? 'a' : 'div', h.go ? '' : 'told'), x = el('span'); x.append(el('b', '', h.name), el('span', '', h.sub)); b.append(h.pic, x); if (h.href) b.href = h.href; if (h.go) { b.type = 'button'; b.onclick = () => { $('#search').close(); h.go(); }; } li.append(b); ol.append(li); }
  if (!only && W.isFlight(text) && !S.planes.list.some((p) => [p.flight, p.reg, W.planeWords(p).flight].includes(text.toUpperCase().replace(/\s/g, '')))) { // not around here, but maybe somewhere else on Earth
    const li = el('li'), b = el('button'), x = el('span'), name = text.toUpperCase().trim(); b.type = 'button'; x.append(el('b', '', tr('Flight {0}', name)), el('span', '', tr('Look for it everywhere'))); b.append(inside(planeThing({ type: 'A320' }), 60, 40), x); b.onclick = () => { $('#search').close(); select(null); tab('planes'); $('#fly-q').value = name; flights.find(name); }; li.append(b); ol.append(li);
  } else if (!found.list.length && text.trim().length > 1) ol.append(el('li', 'dim', townsReady() ? tr('Nothing found.') : tr('Looking for it.')));
}

/* ---------- the pages of the card ---------- */
const LAYER = { sats: 'sats', planes: 'planes', rockets: 'rockets', places: 'marks' }; let page = 'planes', settle = 0;
const ORDER = ['planes', 'sats', 'rockets', 'places', 'settings'];
function setPage(k) {
  const side = Math.sign(ORDER.indexOf(k) - ORDER.indexOf(page)); page = k; S.layer = LAYER[k] || S.layer; document.documentElement.dataset.page = k; for (const n of ORDER) $('#tab-' + n).hidden = n !== k;
  for (const b of document.querySelectorAll('#tabs [data-tab]')) if (b.dataset.tab === k) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  if (k === 'planes' && !hurry) large(); if (k === 'planes' && !live()) { S.ahead = false; goLive(); } showLayer(); if (side) moves.page($('#tab-' + k), side); line();
}
// On a computer a yellow line stands under the page that is open. It slides over to the next one.
function line() { const t = $('#tabs'), b = t.querySelector('[aria-current]'); if (b && wide()) { t.style.setProperty('--x', b.offsetLeft + 'px'); t.style.setProperty('--w', b.offsetWidth); if (!moves.less.matches) setTimeout(() => t.classList.add('glides'), 60); } } // the first time it is just there
function calm() { clearTimeout(settle); $('#scroll').style.overflowAnchor = ''; } // nothing more to look after
function inSight(...l) { // an answer has to be seen: on a phone the card comes up as far as that needs, and the first of them stays in sight
  l = l.filter((e) => e.offsetHeight); if (!l.length) return; const sc = $('#scroll'), box = sc.getBoundingClientRect(), r = l.map((e) => e.getBoundingClientRect()), up = Math.max(...r.map((q) => q.bottom)) + 18 - box.bottom, most = r[0].top - box.top - 12; if (up <= 0 && most >= 0) return;
  calm(); sc.scrollTo({ top: sc.scrollTop + Math.min(most, wide() ? up : Math.max(up, innerHeight * .4 - sc.scrollTop)), behavior: 'smooth' });
}
function tab(k) {
  const same = k === page && !S.sel, sc = $('#scroll'), was = S.layer; if (S.sel) back(); setPage(k); if (k === 'planes') flights.listen(); if (k === 'sats') needSats(); if ((S.on || satTries || begin === 'planes') && !same) { S.touched = true; goLayer(was); }
  if (wide()) sc.scrollTop = 0; else { // on a phone the settings come up over the map, everything else stands at its lower edge
    const top = k !== 'settings' ? 0 : $('#space').offsetHeight, go = () => sc.scrollTo({ top, behavior: 'smooth' });
    // Two quick taps, or a slow phone: the browser can still be on the way to the first page and forget the second. So look again, a few times.
    const there = () => top ? sc.scrollTop > Math.min(top, sc.scrollHeight - sc.clientHeight) - 40 : sc.scrollTop < 40; // it may stop higher: it snaps to the upper edge of the card
    const look = (n) => { settle = setTimeout(() => { if (!n || there()) return calm(); go(); look(n - 1); }, 800); };
    calm(); sc.style.overflowAnchor = 'none'; go(); look(4);
  }
  paintAll();
}
function paintTheme() { for (const b of document.querySelectorAll('#themes button')) b.setAttribute('aria-checked', b.dataset.theme === theme.choice); }

/* ---------- buttons ---------- */
const SIGN = { // the pages, like the signs in an airport; all but the last are drawn upright and turned
  sats: 'M9.300 7.900h5.400v8.200H9.300ZM.700 9h3.200v6H.700ZM4.800 9h3.200v6H4.800ZM16 9h3.200v6H16ZM20.100 9h3.200v6h-3.200ZM8 11.100h1.300v1.800H8ZM14.700 11.100H16v1.800h-1.300ZM8.900 17.300h6.200a3.100 3.100 0 0 1-6.200 0Z',
  planes: air.PLANE,
  rockets: 'M12 .600c2.700 2.200 4 5.200 4 8.700v7.500H8V9.300C8 5.800 9.300 2.800 12 .600ZM6.700 11.800v7l-3.600 2v-4.700ZM17.300 11.800v7l3.600 2v-4.700ZM9.500 18.100h5l1 3.900h-7Z',
  places: 'M12 1.800a7.600 7.600 0 0 0-7.600 7.600c0 5.400 5.400 10.300 7.600 12.800 2.200-2.500 7.600-7.400 7.600-12.800A7.600 7.600 0 0 0 12 1.800Zm0 4.600a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z',
};
const ICON = { // drawn for this page: filled shapes, no outlines
  find: 'M8.300 1.500a6.800 6.800 0 1 0 3.900 12.370l4.150 4.150a1.250 1.250 0 0 0 1.770-1.770l-4.150-4.150A6.800 6.800 0 0 0 8.300 1.500Zm0 2.700a4.100 4.100 0 1 1 0 8.200 4.100 4.100 0 0 1 0-8.200Z', me: 'M17.6 2.3 2.5 8.4c-.8.3-.7 1.4.1 1.6l6 1.4 1.4 6c.2.8 1.3.9 1.6.1l6.1-15.1c.2-.4-.1-.7-.1-.1Z', far: 'M9 4.600a6.700 6.700 0 1 0 0 13.400A6.700 6.700 0 0 0 9 4.600ZM16.600 1.700a1.900 1.900 0 1 0 0 3.800 1.900 1.900 0 0 0 0-3.800Z', in: 'M8.7 3h2.600v5.700H17v2.600h-5.700V17H8.700v-5.700H3V8.700h5.700Z', out: 'M3 8.700h14v2.600H3Z',
  who: 'M10 1.900a4.200 4.200 0 1 0 0 8.400 4.200 4.200 0 0 0 0-8.400ZM2.300 18.100c0-4.200 3.300-6.400 7.700-6.400s7.700 2.200 7.700 6.400Z',
  theme: 'M10 1.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17Zm0 2.700v11.600a5.800 5.800 0 0 1 0-11.600Z',
  share: 'M11.900 2.500 18.700 8.900a.85.85 0 0 1 0 1.250l-6.800 6.350V12.700C7.700 12.600 4.600 13.900 1.900 17.300 2.300 11.300 5.600 7 11.900 6.300Z',
};
const stand = (lat, lon, name, how = 'town') => { setSpot(lat, lon, 0, how, null, name); select(null); if (page !== 'planes') tab('sats'); home(); }; // the sky above another place: its page comes too, from wherever one was
const openSearch = () => { needSats(); $('#search').showModal(); listen(); $('#q').focus(); $('#q').select(); loadTowns().then(find); loadPorts().then(find); if (!known) loadKnown().then(find); };
function controls() {
  for (const [id, k, f] of [['find', 'find', openSearch], ['t-me', 'me', toMe], ['t-far', 'far', () => toFar()], ['t-in', 'in', () => earth.map.zoomIn()], ['t-out', 'out', () => earth.map.zoomOut()], ['look-2', 'theme', () => theme.set(theme.now === 'light' ? 'dark' : 'light')]]) { const b = $('#' + id); b.prepend(draw(ICON[k], '0 0 20 20').s); b.onclick = () => { if (id[0] === 't') { S.touched = true; left = null; } f(); }; }
  for (const b of [$('#look'), $('#look-1')]) { const a = draw(ARROW).s; a.setAttribute('width', 19); a.setAttribute('height', 19); b.prepend(a); b.onclick = () => lookUp(null); }
  for (const b of document.querySelectorAll('#tabs span')) b.dataset.t = b.textContent;
  // With a mouse the page is there as soon as the button goes down, and the planes are asked for when the mouse comes near.
  for (const b of document.querySelectorAll('#tabs [data-tab]')) { const open = () => { moves.sign(b.querySelector('svg'), b.dataset.tab); tab(b.dataset.tab); }; let done = false; b.onpointerdown = (e) => { done = e.pointerType === 'mouse' && !e.button; if (done) open(); }; b.onclick = (e) => { if (done && e.detail) done = false; else open(); }; if (b.dataset.tab === 'planes') b.onpointerenter = () => { if (!planesWanted()) { hinted = Date.now(); listen(); } }; const a = draw(SIGN[b.dataset.tab]); if (b.dataset.tab !== 'places') a.p.setAttribute('transform', 'rotate(45 12 12)'); b.prepend(a.s); } $('#higher').onclick = () => tab('sats'); let from = page; $('#me').append(draw(ICON.who, '0 0 20 20').s); $('#me').onclick = () => { if (page !== 'settings') from = page; tab('settings'); }; $('#set-x').onclick = () => tab(from); for (const b of document.querySelectorAll('#themes button')) b.onclick = () => { theme.set(b.dataset.theme); paintTheme(); };
  if (matchMedia('(hover: hover)').matches) set($('#themes [data-theme=auto]'), tr('Like my computer')); paintTheme(); for (const s of document.querySelectorAll('.tongue')) { s.value = lang; s.onchange = () => { keep.set('lang', s.value); location.reload(); }; } addEventListener('theme', (e) => { if (earth) earth.setTheme(e.detail); paintTheme(); });
  if (lang === 'en') { // kilometres or miles: only the English page has both, so the choice stands only there
    const both = [['km', 'Kilometres'], ['mi', 'Miles']], is = W.miles ? 'mi' : 'km', take = (v) => { if (v !== is) { keep.set('units', v); location.reload(); } }, box = el('div', 'set'), g = el('div'), l = el('label', 'language'), s = el('select'); g.id = 'units'; g.setAttribute('role', 'radiogroup');
    for (const [v, x] of both) { const b = el('button', '', x), o = el('option', '', x); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', v === is); b.onclick = () => take(v); g.append(b); o.value = v; s.append(o); }
    for (const e of [g, s]) e.setAttribute('aria-label', 'Distances'); s.value = is; s.onchange = () => take(s.value); box.append(el('span', '', 'Distances'), g); $('#themes').parentNode.after(box); l.append(s); $('footer .language').after(l);
  }
  $('#exact').onclick = () => exact(); $('#up-go').onclick = () => goUp(0); $('#more').onclick = () => { S.most = S.most > 4 ? 4 : 15; $('#more').textContent = S.most > 4 ? tr('Show fewer') : tr('Show more'); paintNow(); }; $('#next-more').onclick = () => { S.nextMost = S.nextMost > 3 ? 3 : 8; $('#next-more').textContent = S.nextMost > 3 ? tr('Show fewer') : tr('Show more'); paintNext(); };
  const toMap = () => { if (!wide()) $('#scroll').scrollTo({ top: 0, behavior: 'smooth' }); }; // on a phone the card may lie over what the button changes
  $('#card-x').onclick = () => { if (byLink(S.sel)) { tab('sats'); home(); } else back(); }; $('#card-follow').onclick = () => { if (S.sel.kind === 'rocket' || S.sel.moon) return S.sel.remind && ics(S.sel.remind); if (S.sel.kind === 'place') return stand(S.sel.lat, S.sel.lon, S.sel.name); if (S.sel.kind === 'plane') { const p = planeOf(S.sel.hex), on = !flights.has(S.sel.hex); if (on && !member(p, () => { if (S.sel && S.sel.kind === 'plane' && !flights.has(S.sel.hex)) $('#card-follow').click(); })) return; if (on && p) flights.add(p, ''); else { flights.drop(S.sel.hex); if (!p || p.mine) return back(); } S.follow = on; S.sel.whole = false; paintCard(); } else S.follow = !S.follow; paintFollow(); if (S.follow) { toMap(); leave(); glide(); } };
  $('#card-way').onclick = () => { if (S.sel.whole) { S.sel.whole = false; const v = placeOf(S.sel, now()), g = v && offGlobe(v); if (g) flyTo({ center: [g.lon, g.lat], zoom: 8, duration: 1100 }); } else wholeWay(); paintCard(); toMap(); };
  $('#card-go').onclick = () => { if (S.sel.moon) location.href = `${lang === 'en' ? '' : lang + '/'}moon.html${S.sel.moon.t < real() - 3000 ? '' : '#film'}`; else if (S.sel.kind === 'place') marks.begin(S.sel); else lookUp(S.sel); };
  for (const id of ['card-share', 'share-sky']) $('#' + id).prepend(draw(ICON.share, '0 0 20 20').s); $('#card-share').onclick = () => share(S.sel); $('#share-sky').onclick = () => share(null);
  for (const k of ['touchstart', 'wheel']) $('#scroll').addEventListener(k, calm, { passive: true }); // now somebody scrolls by hand
  pull($('#scroll'), $('#sheet'), { active: () => !wide(), rests: () => [0, $('#space').offsetHeight] });
  $('#credit-b').onclick = () => fold(false); if (innerWidth < 300 || innerHeight < 330) fold(true); else setTimeout(() => fold(true), 8e3);
  $('#live').onclick = () => { if (!live()) goLive(); }; $('#fast').onclick = () => { if (S.speed > 1) { if (Math.abs(now() - Date.now()) < 9e4) goLive(); else goTo(now(), 1); } else goTo(now(), 60); };
  const d = $('#search'); $('#q').oninput = find; $('#q-x').onclick = () => { $('#q').value = ''; find(); $('#q').focus(); }; d.addEventListener('click', (e) => { if (e.target === d) d.close(); }); d.querySelector('.close').onclick = () => d.close(); d.addEventListener('close', () => { if (hand()) $('#find').blur(); }); // a phone would draw a ring around the button
  // Enter takes the first hit, the arrows walk through the list. On a phone the key only puts the keyboard away, so that one sees the whole list.
  d.addEventListener('keydown', (e) => {
    const q = $('#q'), l = [...$('#hits').querySelectorAll('button, a')], i = l.indexOf(e.target), text = q.value; if (W.typing(e) || (e.target !== q && i < 0)) return;
    const first = () => { const b = $('#hits').querySelectorAll('button, a'), top = $('#hits').firstElementChild; if (top && top.querySelector('div')) return; if (b.length === 1 || (b.length && !hand())) b[0].click(); };
    if (e.key === 'Enter' && i < 0) { e.preventDefault(); if (hand()) q.blur(); if (townsReady()) first(); else loadTowns().then(() => { if (d.open && q.value === text) { find(); first(); } }); }
    if (e.key === 'ArrowDown' || (e.key === 'ArrowUp' && i >= 0)) { e.preventDefault(); (e.key === 'ArrowDown' ? l[i + 1] : l[i - 1] || q)?.focus(); }
  });
  addEventListener('resize', () => { if (earth) pad(); line(); }); if (document.fonts) document.fonts.ready.then(line); document.addEventListener('visibilitychange', () => { if (document.hidden) return; awake(); if (S.sats) { if (live() && S.k1 && now() > S.k1.t) restart(); getPlanes(); } if (Date.now() - (S.sats ? satAt + 3 * 36e5 : 0) > 0) getSats(); if (Date.now() - askedPasses > 15 * 60000) { getLaunches(); getClouds(); askPasses(); } });
  addEventListener('online', () => { if (!S.sats) getSats(); getPlanes(); }); $('#sats-msg button').onclick = () => { satTries = 0; getSats(); };
  addEventListener('keydown', (e) => { const busy = d.open || account.open || reminder.isOpen || sharing.isOpen || /^(INPUT|TEXTAREA)$/.test(e.target.tagName); if (look.isOpen) return; if (e.key === 'Escape' && up.isOpen) return up.close(); if (e.key === 'Escape' && S.sel && !d.open && !account.open && !reminder.isOpen && !sharing.isOpen) $('#card-x').offsetParent ? $('#card-x').click() : back(); if (e.key === '/' && !busy && !up.isOpen) { e.preventDefault(); $('#find').click(); } });
}
let nextUp = null, homely = false; const look = makeLook({
  S, now, live, keep, overNow, satHere, planesNow, aware, titleOf: satTitle, select: openThing, stations: () => S.stations || [], cloud, highWords, said, later: (t) => (live() ? '' : tr('This is the sky at {0} {1}', W.hm(t), W.day(t))), arrow: () => draw(ARROW).s,
  declination: () => { try { return declination(S.spot.lat, S.spot.lon, new Date()); } catch { return 0; } }, track: (i, t) => worker.postMessage({ do: 'track', i, t, from: -1, to: 4, n: 20, key: 'look' }),
  next: () => { if (!live()) return ''; if (!nextUp || Date.now() - nextUp.at > 5000) nextUp = { at: Date.now(), e: events().find((e) => e.t < real() + 36 * 36e5) }; const e = nextUp.e; return !e ? '' : e.about ? tr('Next: {0} about {1} {2}', e.a, W.hm(e.t), W.day(e.t, Date.now(), true)) : tr('Next: {0} at {1} {2}', e.a, W.hm(e.t), W.day(e.t, Date.now(), true)); },
  earth: () => earth, light: (day) => { const k = day ? 'day' : 'night'; if (earth.look !== k) earth.setTheme(k); }, // the ground is as bright as the sky
  closed: () => { earth.setTheme(theme.now); earth.map.triggerRepaint(); uncover(); if (homely && !S.sel && !atHome()) toMe(); },
});
const hand = () => matchMedia('(pointer: coarse)').matches; // a phone or a tablet: only those can be held up to the sky
function lookUp(target) { // straight from the tap, or an iPhone won't ask
  if (!hand()) return;
  if (!live() && !target) { S.ahead = false; goLive(); } if (/^(guess|any|last)$/.test(S.how)) exact(true); const at = document.activeElement; homely = atHome(); needSats(); look.open(target); if (S.speed > 1) goTo(now(), 1); cover(at); listen();
}

let upWanted = null; const goUp = (km) => { needSats(); if (S.on) { const at = document.activeElement; up.open(km, now); cover(at); listen(); } else { upWanted = km; $('#up-go').disabled = !!S.spot && !satTries; } }; // pressed too early: it opens as soon as the satellites are there
const whereIs = (n) => (!n ? tr('at your spot') : /^Near /.test(n) ? tr('near {0}', town(n.slice(5))) : n === 'This place' ? tr('at this place') : tr('in {0}#a town', town(n)));
const layers = makeLayers({ box: $('#layers'), thingOf: (o) => S.things[o.i], go: goUp });
const up = makeUp({
  things: upThings, select: openThing, closed: () => { earth.map.triggerRepaint(); paintAll(); uncover(); },
  count: () => (S.over || []).filter((o) => { const v = earth.satAt(o.i); return v && Math.abs((Math.hypot(...v) - 1) * EARTH_KM - 35786) < 150; }).length, // satellites that stand still above your horizon
  place: () => (S.how === 'gps' && S.acc <= 200 ? tr('at your exact spot') : S.how === 'typed' ? tr('at {0}', `${S.spot.lat.toFixed(3)}, ${S.spot.lon.toFixed(3)}`) : whereIs(S.town)),
});
const reminder = makeRemind(), sharing = makeShare(), account = makeAccount({ keep, save, stops: FREE < Infinity, changed: (inside) => marks.changed(inside), more: (t) => marks.all(t) });
// A view that fills the screen: the page behind it rests, and afterwards the keyboard is back where it was.
let opener = null; const behind = (off) => { for (const k of ['map', 'top', 'find', 'tools', 'time', 'tabs', 'scroll']) $('#' + k).inert = off; };
function cover(at) { opener = at; behind(true); if (look.isOpen) look.focus(); }
function uncover() { behind(false); if (opener && opener.isConnected && opener.offsetParent) opener.focus({ preventScroll: true }); opener = null; }
// The Back button of a phone closes what is open before it leaves the page. One extra step in the history stands for "something is open".
let going = false; const step = () => !!(history.state && history.state.open);
function backStep() { if (going) return; const open = look.isOpen || up.isOpen || $('#search').open || account.open || reminder.isOpen || sharing.isOpen || !!S.sel; if (open && !step()) history.pushState({ open: true }, ''); else if (!open && step()) { going = true; history.back(); } }
function backPressed() {
  unlink();
  const own = going; going = false; if (!own && !step()) { if (account.open) account.close(); else if (reminder.isOpen) reminder.close(); else if (sharing.isOpen) sharing.close(); else if (look.isOpen) look.close(); else if (up.isOpen) up.close(); else if ($('#search').open) $('#search').close(); else if (S.sel) $(S.sel.kind === 'put' ? '#put-x' : marks.owns(S.sel) ? '#mark-x' : '#card-x').click(); }
  backStep();
}
const marks = makeMarks({ S, keep, account, select, leave, back, near, free, pad, flyTo, earth: () => earth, tags: () => refreshTags(), exact: (tell) => exact(false, tell), openSearch, stand, tab, inSight });
const flights = air.makeFlights({
  keep, now: () => real(), wanted: () => live() && !resting() && (page === 'planes' || (!!S.sel && S.sel.kind === 'plane')), rows: (ol) => { const l = lister(ol); return (list, words, tap) => l(list, (o) => { const w = words(o); return { ...w, thing: planeThing(w.plane) }; }, tap); },
  inSight, changed: () => { S.planes.list = mix(S.planes.list); trails(); ships(); if (page === 'planes' && !S.sel) flights.paint(real()); else if (S.sel && S.sel.kind === 'plane') { paintCard(); paintFollow(); } },
  open: (p, how) => { S.planes.list = mix(S.planes.list); trails(); if (how === 'link') link.k = 'plane ' + p.hex; select({ kind: 'plane', hex: p.hex }, 'whole'); }, kept: () => !!account.me,
});
const brand = logo(); $('#brand').append(brand.el); $('#brand').onclick = () => brand.roll(); document.title = tr("{0}: what's flying over you", NAME);
controls(); if (hurry && !wide()) document.documentElement.classList.add('hurry');
S.layer = LAYER[begin]; // a link to another page doesn't ask for planes
await firstSpot();
setPage(begin); if (link.to === 'page') { link.to = ''; bare(); }
earth = noMap(true); ({ Earth } = await mapProgram); openEarth(); mapHere(); if (S.sel) select(S.sel, true); /* somebody was quicker than the map */ comeBack(); if (hurry) hurryUp(); else relax(); if (page === 'planes') { flights.listen(); sheet().then(needSats, needSats); seen.then(() => setTimeout(needSats, 6000)); } else needSats(); getLaunches(); linkedFlight(); clockCheck(); requestAnimationFrame(loop);
function follow(h) { if (h !== '#login') return; if (!account.me) account.login(); history.replaceState(null, '', location.pathname); } // from the page where one chose a new password
addEventListener('popstate', backPressed); new MutationObserver(backStep).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['hidden', 'open'] }); backStep();
follow(location.hash); addEventListener('hashchange', () => follow(location.hash));
if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistrations().then((l) => { for (const r of l) r.unregister(); for (const k of ['sky-bell', 'sky-bell-at']) localStorage.removeItem(k); }).catch(() => {}); // there was a message in the evening once: its helper leaves every device that comes back
marks.load(); account.fresh(); setInterval(() => { if (!document.hidden && account.me) { account.fresh(); if (Date.now() - marks.M.at > 240000) marks.load(); } }, 60000);
setInterval(getClouds, 30 * 60000); setInterval(() => { if (!document.hidden) askPasses(); }, 30 * 60000);
// Launch times: every ten minutes, every two around a launch.
setInterval(() => { if (!document.hidden && Date.now() - launchedAt > (S.launches.some((l) => timed(l) && Math.abs(Date.now() - l.t) < 36e5) ? 2 : 10) * 60000 - 5000) getLaunches(); }, 60000);
document.documentElement.classList.toggle('twelve', W.TWELVE); document.body.classList.add('ready'); window.over = { S, earth: () => earth, wide: () => fleet, select, goTo, goLive, look, marks, account, tab, layers, up, get page() { return page; } };
