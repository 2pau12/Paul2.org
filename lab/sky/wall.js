// What the two looks of the board have in common, large letters (board.js) and the sky (ceiling.js): the place and the card that asks for it, the planes, the satellites,
// the bar with the button that changes the look, a screen that doesn't go dark, and the counts that say whether people really use them.
// Each look has an address of its own, but both pages hold the same things: what only one look needs has the class of-board or of-ceiling.
// Old TVs and tablets run it too, so this file and all it loads do without the newest words of JavaScript: tools/tv.mjs says where one slipped in.
import { makeSpot, life } from './ground.js';
import { read, townOf } from './flight.js';
import { planeWords, hm, cap } from './words.js';
import { tr, town } from './tongue.js';
import { logo } from './brand.js';
import { search, loadTowns, townsReady } from './search.js';
import { zoneCity } from './zone.js';
import { count } from './count.js';

const VERSION = 2; // goes up together with board/version.txt when screens that are on already have to start again, see the end
export const $ = (s) => document.querySelector(s), el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
export const set = (e, x) => { if (e.textContent !== x) e.textContent = x; }, fill = (e, ...x) => { e.textContent = ''; e.append(...x); };
export const keep = { get: (k) => { try { return JSON.parse(localStorage.getItem('sky-' + k)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('sky-' + k, JSON.stringify(v)); } catch { /* private window */ } } };
const ALONE = 6e5; // ms without a touch after which nobody seems to stand in front of it
export let spot = null, demo = '', planes = [], heard = 0, tried = false; // demo: the town it shows to somebody who hasn't picked one. guest: the place stands in the address (?at=), as in a link that somebody shares. heard: when the last answer about planes came. tried: whether one came or failed since the place is known
let face = null, guest = false, lag = 0, touched = Date.now(), since = Date.now(), seen = 0; // face: the look that is on: { name, title, app (its name on a home screen), late (somebody looks at it at midnight, too), busy(hour): where there is a lot to see at this hour of the day in London, moved(): another place, or just put on, news(): newer planes, paint(): every second, sats(message): from the worker }. since: when it was put on. seen: seconds in which there was something to see over the own place
export const now = () => Date.now() + lag, watched = () => { if (!demo && !document.hidden) seen++; };
const root = document.documentElement, body = document.body; root.classList.add('up'); $('#brand').append(logo().el);
const tick = () => { set($('#clock'), hm(new Date(now()))); if (demo) root.style.setProperty('--bar', $('#bar').offsetHeight + 'px'); face.paint(); };

/* ---------- the two looks ---------- */
// The one of this address begins. The other one is loaded when somebody wants to see it: then the place, the planes and the full screen stay, and the address changes, so that the same look comes back
// after a new start. From the home screen it always starts at the same address (home), so there the look is remembered.
const looks = {}, home = root.dataset.page, app = navigator.standalone || ['standalone', 'fullscreen'].some((m) => matchMedia(`(display-mode: ${m})`).matches); let tries = 0;
export const worn = (name) => !!face && face.name === name;
export function begin(f) {
  looks[f.name] = f; if (face) return wear(f);
  face = f; start(); tick(); setInterval(tick, 1000); if (app && keep.get('look-' + home) === other()) swap();
}
const other = () => (worn('board') ? 'ceiling' : 'board');
function wear(f) {
  face = f; since = Date.now(); seen = 0; root.dataset.page = f.name; document.title = f.title; f.moved(); f.news(); f.paint();
  $('link[rel=manifest]').href = `${f.name}/${f.name}.webmanifest`; $('meta[name=apple-mobile-web-app-title]').content = f.app;
  if (app) keep.set('look-' + home, f.name); else history.replaceState(null, '', `${f.name}/${location.search}`);
}
function swap() {
  const to = other(); if (looks[to]) return wear(looks[to]);
  import(`./${to}.js${tries ? '?' + tries : ''}`).catch((e) => { tries++; if (e instanceof SyntaxError) location.href = `${to}/${location.search}`; }); // it doesn't fit anymore to what was loaded weeks ago: then the whole page. Without a connection it stays as it is, and the next try has to have another address
}
$('#swap').onclick = swap;

/* ---------- the place ---------- */
// Both keep one place of their own, so that a tablet on the wall doesn't follow what somebody looks at on the map.
function place(lat, lon, show = '') {
  demo = show; spot = makeSpot(lat, lon); planes = []; heard = 0; tried = false; body.classList.toggle('demo', !!show); $('#set').hidden = !show; load(); face.moved(); face.paint(); if (!show) awake();
}
const settle = (lat, lon) => { guest = false; keep.set('board', { lat: +lat.toFixed(5), lon: +lon.toFixed(5) }); place(lat, lon); once('place'); };
function start() {
  const at = /^(-?[\d.]+),(-?[\d.]+)$/.exec(new URLSearchParams(location.search).get('at') || ''), good = (p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lon), own = keep.get('board'), map = keep.get('spot');
  if (at && Math.abs(at[1]) <= 90 && Math.abs(at[2]) <= 180) { guest = true; return place(+at[1], +at[2]); } if (good(own)) return place(own.lat, own.lon); if (good(map)) return settle(map.lat, map.lon); // from the map one comes with a place
  // Nobody has used it on this device yet: it shows what it does over the city of the time zone, and asks for a town.
  body.classList.add('demo'); $('#set').hidden = false; zoneCity().then((z) => { if (spot) return; if (z) place(z.lat, z.lon, town(z.town)); else busiest(); });
}
export let last = false; export const busiest = () => { last = true; const [lat, lon, name, land] = face.busy(new Date().getUTCHours()); place(lat, lon, town(name, land)); }; // there is always something to see
const q = $('#town-q');
function find() {
  const x = q.value.trim(), list = $('#town-l'); set($('#town-m'), ''); if (x.length < 2) return fill(list);
  loadTowns().then(() => {
    if (q.value.trim() !== x) return; if (!townsReady()) return set($('#town-m'), tr("The towns didn't load. Try again in a moment."));
    const hit = search(x, { only: true, town: (t, name, land) => ({ name, land, lat: t.lat, lon: t.lon }), point: (lat, lon) => ({ name: `${lat}, ${lon}`, land: '', lat, lon }) }).list.slice(0, 5);
    if (!hit.length) set($('#town-m'), tr('No town with this name. Try a larger one nearby.'));
    fill(list, ...hit.map((h) => { const e = el('li'), b = el('button', '', h.name); b.type = 'button'; if (h.land) b.append(el('span', '', h.land)); b.onclick = () => settle(h.lat, h.lon); e.append(b); return e; }));
  });
}
q.oninput = find; q.onfocus = loadTowns; $('#set').onsubmit = (e) => { e.preventDefault(); const b = $('#town-l button'); if (b) b.click(); };
$('#here').onclick = () => {
  const no = () => set($('#town-m'), tr("This browser can't share your location. Search for your town instead.")); if (!navigator.geolocation) return no(); set($('#town-m'), tr('Asking your device'));
  navigator.geolocation.getCurrentPosition((p) => settle(p.coords.latitude, p.coords.longitude), no, { enableHighAccuracy: true, timeout: 20000 });
};
$('#move').onclick = () => { show('#set', $('#set').hidden); if (!$('#set').hidden) { q.value = ''; find(); q.focus(); } };
$('#lit').hidden = !!navigator.wakeLock || !matchMedia('(hover: none)').matches;
// The keyboard of a phone lies over the page: the card moves up above it.
const view = window.visualViewport, low = $('#low'), fit = () => { const up = document.activeElement === q && innerHeight - view.height > 100; body.classList.toggle('typing', up); low.style.bottom = up ? 'auto' : ''; low.style.top = up ? view.offsetTop + 'px' : ''; low.style.height = up ? view.height + 'px' : ''; };
if (view) { view.addEventListener('resize', fit); view.addEventListener('scroll', fit); q.addEventListener('blur', () => setTimeout(fit, 50)); }

/* ---------- planes ---------- */
// While somebody is there it asks like the map does. Alone it is a screen that stays on (board=1): our server says how long it may wait, because our requests are few. In between planes are moved on along their course.
let timer = 0;
async function load() {
  clearTimeout(timer); const here = spot, alone = demo || Date.now() - touched > ALONE, h = new Date().getHours(), night = face.late ? h > 0 && h < 6 : h < 6 || h > 22; let wait = 30000;
  try {
    const r = await fetch(`/now/planes?lat=${Math.round(here.lat * 2) / 2}&lon=${Math.round(here.lon * 2) / 2}${alone ? '&board=1' : ''}`); if (!r.ok) throw new Error(String(r.status)); // only the rough area, as on the map
    const j = await r.json(); if (spot !== here) return; if (j.ok) { planes = read(j, j.planes, 0); for (const p of planes) p.wide = true; lag = j.now - Date.now(); heard = Date.now(); } wait = Math.max(j.wait || 0, !alone || !j.ok ? 30000 : night && !demo ? 24e4 : 6e4); // wide: moved on for up to five minutes. At night hardly anybody looks
  } catch { wait = 60000; } if (spot !== here) return;
  tried = true; clearTimeout(timer); timer = setTimeout(load, wait); face.news();
}
export const fresh = (p) => now() - p.at < Math.min(life(p), 3e5), goes = (p) => (p.from && p.to ? [townOf(p.from), townOf(p.to)] : null);
export const lineOf = (p) => { const w = planeWords(p), line = w.line || cap(w.what); return !w.number ? w.title : w.number.indexOf(line.toUpperCase()) ? `${line} ${w.number}` : w.number; }; // not "TAP TAP232Y"

/* ---------- satellites ---------- */
// The worker of the map works out where they are, for both looks. Older browsers can't start it: then there are planes and stars.
let worker = null; export let ready = false; // ready: it has the orbits
export const tell = (m) => { if (worker) worker.postMessage(m); };
export function orbits() {
  if (worker) return; try { worker = new Worker('sats-worker.js', { type: 'module' }); } catch (e) { return; } worker.onerror = (e) => e.preventDefault(); worker.onmessage = ({ data }) => { if (data.is === 'loaded') ready = true; face.sats(data); };
  const get = async () => { try { const r = await fetch('/live/sats.gz'); if (!r.ok) throw new Error(String(r.status)); const b = await r.arrayBuffer(); worker.postMessage({ do: 'load', data: b }, [b]); setTimeout(get, 6 * 36e5); } catch (e) { setTimeout(get, 6e5); } }; get();
}

/* ---------- a screen that stays on ---------- */
const awake = () => { if (navigator.wakeLock && spot && !demo && !document.hidden) navigator.wakeLock.request('screen').catch(() => {}); };
document.addEventListener('visibilitychange', () => { awake(); if (!document.hidden && spot) load(); });
setInterval(() => { const m = Math.floor(Date.now() / 6e4) % 4; $('#all').style.transform = `translate(${[0, 6, 6, 0][m]}px, ${[0, 0, 5, 5][m]}px)`; }, 6e4); // moves a little, so that nothing burns into the screen
const show = (card, x) => { $(card).hidden = !x; }, close = () => { if (!demo) show('#set', false); };
let quiet = 0; const busy = () => { touched = Date.now(); body.classList.add('moved'); clearTimeout(quiet); quiet = setTimeout(() => body.classList.remove('moved'), 5000); };
for (const k of ['pointermove', 'pointerdown', 'touchstart', 'keydown']) addEventListener(k, busy, { passive: true }); busy();
addEventListener('click', (e) => { if (!low.contains(e.target)) close(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
const whole = root.requestFullscreen || root.webkitRequestFullscreen, leave = document.exitFullscreen || document.webkitExitFullscreen; // TVs from 2020 and old iPads know only the second name
if (!(document.fullscreenEnabled || document.webkitFullscreenEnabled) || !whole) $('#full').hidden = true; // an iPhone has no such thing: there the page goes on the Home Screen
$('#full').onclick = () => { const p = document.fullscreenElement || document.webkitFullscreenElement ? leave.call(document) : whole.call(root); if (p) p.catch(() => {}); };

/* ---------- how they are used ---------- */
// Only counts, see count.js: how many pick a place, leave it on for an hour, and still use it after a week and after a month. Each look counts for itself, and nobody is asked anything.
// In its first hours, on December 25, 2026, it asked whether people would pay for it. Whoever said yes (told.yes, told['ceiling-yes']) was promised that this page tells them when that is possible.
const first = keep.get('board-first') || Date.now(), told = keep.get('board-told') || {}, DAY = 864e5; keep.set('board-first', first);
function once(what) { const own = face.name === 'board' ? what : `${face.name}-${what}`; if (told[own]) return; told[own] = 1; keep.set('board-told', told); count(`${face.name}-${what}`, true); }
setInterval(() => {
  if (demo || guest || document.hidden) return; const t = Date.now(); if (t - since > 36e5) once('hour');
  if (seen > 60) { if (t - first > 7 * DAY) once('week'); if (t - first > 30 * DAY) once('month'); }
}, 5000);

/* ---------- a newer version ---------- */
// It stays open for weeks. Four times a day it looks whether it has to start again. Not every change of the page is worth that: afterwards somebody may have to press "Full screen" again.
setInterval(() => { fetch('board/version.txt', { cache: 'no-store' }).then((r) => (r.ok ? r.text() : 0)).then((v) => { if (+v > VERSION && Date.now() - touched > ALONE) location.reload(); }).catch(() => { /* no connection */ }); }, 6 * 36e5);
