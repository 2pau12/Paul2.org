// The board: what flies over this place, one plane at a time, by itself, for a screen that stays on all day.
// Old TVs and tablets run it too, so this file and all it loads do without the newest words of JavaScript: tools/tv.mjs says where one slipped in.
import { makeSpot, planeLook, planeOver, overhead, norm360, life } from './ground.js';
import { read, townOf } from './flight.js';
import { planeWords, wind, nf, hm, cap } from './words.js';
import { tr, town, locale } from './tongue.js';
import { logo } from './brand.js';
import { planeThing, inside } from './things.js';
import { search, loadTowns, townsReady } from './search.js';
import { zoneCity } from './zone.js';
import { count } from './count.js';

const VERSION = 1; // goes up together with board/version.txt when boards that are on already have to start again, see the end
const $ = (s) => document.querySelector(s), el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const set = (e, x) => { if (e.textContent !== x) e.textContent = x; }, fill = (e, ...x) => { e.textContent = ''; e.append(...x); };
const keep = { get: (k) => { try { return JSON.parse(localStorage.getItem('sky-' + k)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('sky-' + k, JSON.stringify(v)); } catch { /* private window */ } } };
const NEAR = 60, STAY = 25000, AHEAD = 900, ALONE = 6e5; // km: farther away isn't "over you" in any sense; ms a plane stays on the board at least; seconds the list looks ahead; ms without a touch after which nobody seems to stand in front of it
let spot = null, demo = '', planes = [], heard = 0, tried = false, on = null, since = 0, station = null, lag = 0, touched = Date.now(), seen = 0; // demo: the town it shows to somebody who hasn't picked one; seen: seconds with a plane over the own place
const now = () => Date.now() + lag, body = document.body;
document.documentElement.classList.add('up'); $('#brand').append(logo().el);

/* ---------- the place ---------- */
// The board keeps its own place, so that a tablet on the wall doesn't follow what somebody looks at on the map.
function place(lat, lon, show = '') {
  demo = show; spot = makeSpot(lat, lon); planes = []; heard = 0; tried = false; on = null; station = null; next = '-'; body.classList.toggle('demo', !!show); $('#set').hidden = !show; load(); paint(); if (!show) { orbits(); passes(); awake(); }
}
const settle = (lat, lon) => { keep.set('board', { lat: +lat.toFixed(5), lon: +lon.toFixed(5) }); place(lat, lon); once('place'); };
function start() {
  const at = /^(-?[\d.]+),(-?[\d.]+)$/.exec(new URLSearchParams(location.search).get('at') || ''), good = (p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lon), own = keep.get('board'), map = keep.get('spot');
  if (at && Math.abs(at[1]) <= 90 && Math.abs(at[2]) <= 180) return place(+at[1], +at[2]); if (good(own)) return place(own.lat, own.lon); if (good(map)) return settle(map.lat, map.lon); // from the map one comes with a place
  // Nobody knows this board yet: it shows what it does over the city of its time zone, and asks for a town.
  body.classList.add('demo'); $('#set').hidden = false; zoneCity().then((z) => { if (spot) return; if (z) place(z.lat, z.lon, town(z.town)); else busiest(); });
}
let last = false; const busiest = () => { last = true; const h = new Date().getUTCHours(); if (h > 5 && h < 22) place(51.5, -.12, town('London', 'GB')); else place(40.72, -73.95, town('New York', 'US')); }; // there is always something to see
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
$('#move').onclick = () => { show('#ask', false); show('#set', $('#set').hidden); if (!$('#set').hidden) { q.value = ''; find(); q.focus(); } };
$('#lit').hidden = !!navigator.wakeLock || !matchMedia('(hover: none)').matches;
// The keyboard of a phone lies over the page: the card moves up above it.
const view = window.visualViewport, low = $('#low'), fit = () => { const up = document.activeElement === q && innerHeight - view.height > 100; body.classList.toggle('typing', up); low.style.bottom = up ? 'auto' : ''; low.style.top = up ? view.offsetTop + 'px' : ''; low.style.height = up ? view.height + 'px' : ''; };
if (view) { view.addEventListener('resize', fit); view.addEventListener('scroll', fit); q.addEventListener('blur', () => setTimeout(fit, 50)); }

/* ---------- planes ---------- */
// While somebody is there it asks like the map does. Alone it is a board (board=1): our server says how long it may wait, because our requests are few and it stays on all day. In between planes are moved on along their course.
let timer = 0;
async function load() {
  clearTimeout(timer); const here = spot, alone = demo || Date.now() - touched > ALONE, h = new Date().getHours(); let wait = 30000;
  try {
    const r = await fetch(`/now/planes?lat=${Math.round(here.lat * 2) / 2}&lon=${Math.round(here.lon * 2) / 2}${alone ? '&board=1' : ''}`); if (!r.ok) throw new Error(String(r.status)); // only the rough area, as on the map
    const j = await r.json(); if (spot !== here) return; if (j.ok) { planes = read(j, j.planes, 0); for (const p of planes) p.wide = true; lag = j.now - Date.now(); heard = Date.now(); } wait = Math.max(j.wait || 0, !alone || !j.ok ? 30000 : !demo && (h < 6 || h > 22) ? 24e4 : 6e4); // wide: moved on for up to five minutes. At night hardly anybody looks
  } catch { wait = 60000; } if (spot !== here) return;
  tried = true; clearTimeout(timer); timer = setTimeout(load, wait); paint();
}
const fresh = (p) => now() - p.at < Math.min(life(p), 3e5), lineOf = (p) => { const w = planeWords(p); return w.number ? `${w.line || cap(w.what)} ${w.number}` : w.title; }, goes = (p) => (p.from && p.to ? [townOf(p.from), townOf(p.to)] : null);
const reach = () => (demo ? 30 : NEAR), rank = (o) => o.r.alt + (demo && goes(o.p) ? 100 : 0); // the highest in the sky first. For somebody who sees the board for the first time one with a known route
function choose(d) {
  const all = planes.filter(fresh).map((p) => ({ p, r: planeLook(p, d, spot) })).filter((o) => o.r.alt > 3 && o.r.km < reach()).sort((a, b) => rank(b) - rank(a));
  const old = on && all.find((o) => o.p.hex === on), best = all[0]; if (!best) { on = null; return null; }
  if (old && old !== best && (Date.now() - since < STAY || rank(best) < rank(old) + 12)) return old; // it doesn't jump to and fro between two
  if (best.p.hex !== on) { on = best.p.hex; since = Date.now(); } return best;
}

/* ---------- the space station: the next time one can really see it here ---------- */
let worker = null, ready = false; // older browsers can't start it: then there are only planes
function orbits() {
  if (worker) return; try { worker = new Worker('sats-worker.js', { type: 'module' }); } catch { return; } worker.onerror = (e) => e.preventDefault();
  worker.onmessage = ({ data: m }) => { if (m.is === 'loaded') { ready = true; passes(); } else if (m.is === 'passes' && spot && m.key === String(spot.lat)) station = m.list.sort((a, b) => a.start.t - b.start.t).find((x) => x.end.t > now()) || null; };
  const get = async () => { try { const r = await fetch('/live/sats.gz'); if (!r.ok) throw new Error(String(r.status)); const b = await r.arrayBuffer(); worker.postMessage({ do: 'load', data: b }, [b]); setTimeout(get, 6 * 36e5); } catch { setTimeout(get, 6e5); } }; get(); setInterval(passes, 36e5);
}
function passes() { if (ready && spot && !demo) worker.postMessage({ do: 'passes', key: String(spot.lat), ids: [25544], lat: spot.lat, lon: spot.lon, h: 0, from: now(), hours: 48, bright: true }); }

/* ---------- on the screen ---------- */
let shown = '', pic = null, next = '-';
function paintPlane({ p, r }, d) {
  const w = planeWords(p), way = goes(p), key = p.hex + (way ? way.join() : '');
  set($('#say'), demo ? tr('Over {0} right now', demo) : overhead(p, d, spot) ? tr('Over your head now') : tr('Look {0}', wind(r.az).to));
  if (key !== shown) {
    shown = key; const box = $('#way'); if (way) fill(box, el('small', '', way[0]), way[1]); else fill(box, w.line || cap(w.what));
    const n = Math.max(way ? way[1].length : 0, way ? way[0].length * .42 : (w.line || w.what).length); box.style.setProperty('--big', /\S{16}/.test(box.lastChild.data) ? 5 : n > 13 ? 6.2 : n > 9 ? 7.4 : 9.4); // Thiruvananthapuram
    const wide = innerWidth > innerHeight; pic = inside(planeThing(p), innerWidth * (wide ? .4 : .62), innerHeight * (demo ? wide ? .2 : .13 : .34)); fill($('#pic'), pic);
  }
  if (pic.face) pic.face(norm360(r.track - r.az)); set($('#who'), (!way && w.line && w.number ? w.number : lineOf(p)) + (w.line ? ', ' + w.what : ''));
  const facts = [[tr('Height'), nf(Math.round(r.m / 100) * 100) + ' m'], [tr('Distance'), (r.km < 10 ? nf(r.km, 1) : nf(Math.round(r.km))) + ' km'], [tr('Speed'), nf(Math.round(p.kt * 1.852 / 10) * 10) + ' km/h']];
  const box = $('#facts'); if (box.children.length !== facts.length) fill(box, ...facts.map(() => { const e = el('div'); e.append(el('dt'), el('dd')); return e; })); facts.forEach(([a, b], i) => { set(box.children[i].children[0], a); set(box.children[i].children[1], b); });
}
function paintNext(d) {
  const soon = planes.filter((p) => p.hex !== on && fresh(p) && !overhead(p, d, spot)).map((p) => ({ p, o: planeOver(p, d, spot) })).filter((x) => x.o && x.o.t < AHEAD).sort((a, b) => a.o.t - b.o.t).slice(0, station ? 2 : 3), out = soon.map(({ p, o }) => [tr('Over you in {0} min', Math.max(1, Math.round(o.t / 60))), goes(p) ? tr('{0} to {1}', ...goes(p)) : lineOf(p), '']);
  if (station) { const t = station.start.t; out.push([t <= now() ? tr('Look now') : tr("Space station, if it's clear"), `${new Date(t).toDateString() === d.toDateString() ? hm(t) : new Date(t).toLocaleDateString(locale, { weekday: 'long' }) + ' ' + hm(t)}, ${wind(station.start.az)}`, 'sky']); if (station.end.t < now()) { station = null; passes(); } }
  const key = out.join('|'); if (key === next) return; next = key; fill($('#next'), ...out.map(([a, b, c]) => { const e = el('li', c); e.append(el('b', '', a), el('span', '', b)); return e; }));
}
function paint() {
  const d = new Date(now()), deaf = Date.now() - heard > 32e4; set($('#clock'), hm(d)); if (!spot) return; const best = deaf ? null : choose(d); if (demo && tried && !best && !last) return busiest(); // nothing over the city of the time zone: then where there is more
  $('#now').hidden = !best; $('#calm').hidden = !!best;
  if (best) { paintPlane(best, d); if (!demo && !document.hidden) seen++; } else { shown = ''; set($('#calm-t'), !tried ? tr('Listening for planes') : deaf ? tr('No connection to the planes') : tr('Quiet sky')); set($('#calm-s'), !tried ? '' : deaf ? tr('It tries again by itself.') : tr('No plane within {0} km right now.', reach())); }
  if (!demo) paintNext(d);
}
setInterval(paint, 1000); addEventListener('resize', () => { shown = ''; paint(); });

/* ---------- a screen that stays on ---------- */
const awake = () => { if (navigator.wakeLock && spot && !demo && !document.hidden) navigator.wakeLock.request('screen').catch(() => {}); };
document.addEventListener('visibilitychange', () => { awake(); if (!document.hidden && spot) load(); });
setInterval(() => { const m = Math.floor(Date.now() / 6e4) % 4; $('#all').style.transform = `translate(${[0, 6, 6, 0][m]}px, ${[0, 0, 5, 5][m]}px)`; }, 6e4); // moves a little, so that nothing burns into the screen
const show = (card, x) => { $(card).hidden = !x; }, close = () => { show('#ask', false); if (!demo) show('#set', false); };
let quiet = 0; const busy = () => { touched = Date.now(); body.classList.add('moved'); clearTimeout(quiet); quiet = setTimeout(() => body.classList.remove('moved'), 5000); };
for (const k of ['pointermove', 'pointerdown', 'touchstart', 'keydown']) addEventListener(k, busy, { passive: true }); busy();
addEventListener('click', (e) => { if (e.target.isConnected && !low.contains(e.target)) close(); }); // an answer that was tapped is gone from the page already, and its thanks stay
addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
const root = document.documentElement, whole = root.requestFullscreen || root.webkitRequestFullscreen, leave = document.exitFullscreen || document.webkitExitFullscreen; // TVs from 2020 and old iPads know only the second name
if (!(document.fullscreenEnabled || document.webkitFullscreenEnabled) || !whole) $('#full').hidden = true; // an iPhone has no such thing: there the page goes on the Home Screen
$('#full').onclick = () => { const p = document.fullscreenElement || document.webkitFullscreenElement ? leave.call(document) : whole.call(root); if (p) p.catch(() => {}); };

/* ---------- the test: is it worth something to people? ---------- */
// Only counts, see count.js: how many pick a place, leave the board on for an hour, still use it after a week, and would pay.
const first = keep.get('board-first') || Date.now(), told = keep.get('board-told') || {}, note = (k, v) => { told[k] = v; keep.set('board-told', told); }; keep.set('board-first', first);
function once(what) { if (told[what]) return; note(what, 1); count('board-' + what, true); }
const ask = $('#ask'), buy = $('#buy'), WEEK = 7 * 864e5; buy.hidden = !!told.answer;
buy.onclick = () => { show('#set', false); show('#ask', ask.hidden); if (!ask.hidden) $('#ask button').focus(); };
ask.onclick = (e) => {
  const say = e.target.dataset.say; if (!say) return; note('answer', 1); once(say); buy.hidden = true;
  fill(ask, el('h2', '', tr('Thank you')), el('p', '', say === 'no' ? tr('Enjoy the board while the test runs.') : tr('As soon as that is possible, this board tells you. Until then it stays free.'))); setTimeout(() => show('#ask', false), 7000);
};
// By itself it asks only twice: when somebody has seen planes for a minute, and one evening after a week. Without an answer the question goes away again.
const opened = Date.now(); setInterval(() => {
  if (demo || document.hidden) return; const t = Date.now(), h = new Date().getHours(), times = told.asked || 0; if (t - opened > 36e5) once('hour'); if (t - first > WEEK && seen > 60) once('week');
  if (told.answer || !$('#set').hidden || seen < 60 || !(times === 0 || (times === 1 && t - first > WEEK && h > 16 && h < 22))) return; note('asked', times + 1); show('#ask', true); setTimeout(() => { if (!told.answer) show('#ask', false); }, times ? 18e5 : 9e4);
}, 5000);
start();

/* ---------- a newer board ---------- */
// It stays open for weeks. Four times a day it looks whether it has to start again. Not every change of the page is worth that: afterwards somebody may have to press "Full screen" again.
setInterval(() => { fetch('board/version.txt', { cache: 'no-store' }).then((r) => (r.ok ? r.text() : 0)).then((v) => { if (+v > VERSION && Date.now() - touched > ALONE) location.reload(); }).catch(() => { /* no connection */ }); }, 6 * 36e5);
