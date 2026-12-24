// The board: what flies over this place, one plane at a time, by itself, for a screen that stays on all day.
// It asks our server only for the planes of its area, like the map does, but less often, and never for single flights: those questions are few.
import { makeSpot, planeLook, planeOver, overhead, norm360 } from './engine.js';
import { read, townOf } from './flight.js';
import { planeWords, wind, nf, hm, cap } from './words.js';
import { tr } from './tongue.js';
import { logo } from './brand.js';
import { planeThing, inside } from './things.js';

const $ = (s) => document.querySelector(s), el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const set = (e, x) => { if (e.textContent !== x) e.textContent = x; };
const EVERY = 30000, NEAR = 60, STAY = 25000, AHEAD = 900; // ms between two questions; km: farther away isn't "over you" in any sense; ms a plane stays on the board at least; seconds the list looks ahead
let spot = null, planes = [], heard = 0, tried = false, on = null, since = 0, station = null, lag = 0;
const now = () => Date.now() + lag;

$('#brand').append(logo().el);

/* ---------- the place ---------- */
function place(lat, lon) { spot = makeSpot(lat, lon, 0); $('#ask').hidden = true; load(); passes(); }
function start() {
  const at = /^(-?[\d.]+),(-?[\d.]+)$/.exec(new URLSearchParams(location.search).get('at') || ''); if (at) return place(+at[1], +at[2]);
  let last = null; try { last = JSON.parse(localStorage.getItem('sky-spot')); } catch { /* private window */ }
  if (last && Number.isFinite(last.lat) && Number.isFinite(last.lon)) return place(last.lat, last.lon);
  set($('#calm-t'), tr('Where is this screen?')); $('#ask').hidden = false;
}
$('#ask').onclick = () => navigator.geolocation.getCurrentPosition((p) => place(p.coords.latitude, p.coords.longitude), () => set($('#calm-s'), tr("This browser can't share your location. Search for your town instead.")), { enableHighAccuracy: true, timeout: 20000 });

/* ---------- planes ---------- */
let timer = 0;
async function load() {
  clearTimeout(timer); let wait = EVERY;
  try {
    const r = await fetch(`/now/planes?lat=${Math.round(spot.lat * 2) / 2}&lon=${Math.round(spot.lon * 2) / 2}`); if (!r.ok) throw new Error(String(r.status)); // only the rough area, as on the map
    const j = await r.json(); if (j.ok) { planes = read(j, j.planes, 0); lag = j.now - Date.now(); heard = Date.now(); }
  } catch { wait = 60000; }
  tried = true; timer = setTimeout(load, wait); paint();
}
const lineOf = (p) => { const w = planeWords(p); return w.number ? `${w.line || cap(w.what)} ${w.number}` : w.title; };
const goes = (p) => (p.from && p.to ? [townOf(p.from), townOf(p.to)] : null);

function choose(d) {
  const seen = planes.filter((p) => now() - p.at < 90000).map((p) => ({ p, r: planeLook(p, d, spot) })).filter((q) => q.r.alt > 3 && q.r.km < NEAR).sort((a, b) => b.r.alt - a.r.alt); // the highest in the sky first
  const old = on && seen.find((q) => q.p.hex === on), best = seen[0]; if (!best) { on = null; return null; }
  if (old && old !== best && (Date.now() - since < STAY || best.r.alt < old.r.alt + 12)) return old; // it doesn't jump to and fro between two
  if (best.p.hex !== on) { on = best.p.hex; since = Date.now(); } return best;
}

/* ---------- the space station: the next time one can really see it here ---------- */
const worker = new Worker('sats-worker.js', { type: 'module' }); let ready = false;
worker.onmessage = ({ data: m }) => { if (m.is === 'loaded') { ready = true; passes(); } else if (m.is === 'passes') station = m.list.sort((a, b) => a.start.t - b.start.t).find((x) => x.end.t > now()) || null; };
const orbits = async () => { try { const r = await fetch('/live/sats.gz'); if (!r.ok) throw new Error(String(r.status)); const b = await r.arrayBuffer(); worker.postMessage({ do: 'load', data: b }, [b]); setTimeout(orbits, 6 * 36e5); } catch { setTimeout(orbits, 6e5); } };
function passes() { if (ready && spot) worker.postMessage({ do: 'passes', key: 'board', ids: [25544], lat: spot.lat, lon: spot.lon, h: 0, from: now(), hours: 48, bright: true }); }
orbits(); setInterval(passes, 36e5);

/* ---------- on the screen ---------- */
let shown = '', pic = null;
function paintPlane({ p, r }, d) {
  const w = planeWords(p), way = goes(p), over = overhead(p, d, spot), key = p.hex + (way ? way.join() : '');
  set($('#say'), over ? tr('Over your head now') : tr('Look {0}', wind(r.az).to));
  if (key !== shown) {
    shown = key; const box = $('#way'); if (way) box.replaceChildren(el('small', '', way[0]), way[1]); else box.replaceChildren(w.line || cap(w.what));
    const n = Math.max(way ? way[1].length : 0, way ? way[0].length * .42 : (w.line || w.what).length); box.style.setProperty('--big', n > 13 ? 6.2 : n > 9 ? 7.4 : 9.4);
    const wide = innerWidth > innerHeight; pic = inside(planeThing(p), innerWidth * (wide ? .4 : .62), innerHeight * .34); $('#pic').replaceChildren(pic);
  }
  if (pic.face) pic.face(norm360(r.track - r.az)); set($('#who'), (!way && w.line && w.number ? w.number : lineOf(p)) + (w.line ? ', ' + w.what : ''));
  const facts = [[tr('Height'), nf(Math.round(r.m / 100) * 100) + ' m'], [tr('Distance'), (r.km < 10 ? nf(r.km, 1) : nf(Math.round(r.km))) + ' km'], [tr('Speed'), nf(Math.round(p.kt * 1.852 / 10) * 10) + ' km/h']];
  const box = $('#facts'); if (box.children.length !== facts.length) box.replaceChildren(...facts.map(() => { const e = el('div'); e.append(el('dt'), el('dd')); return e; })); facts.forEach(([a, b], i) => { set(box.children[i].children[0], a); set(box.children[i].children[1], b); });
}
function paintNext(d) {
  const soon = planes.filter((p) => p.hex !== on && now() - p.at < 90000 && !overhead(p, d, spot)).map((p) => ({ p, o: planeOver(p, d, spot) })).filter((q) => q.o && q.o.t < AHEAD).sort((a, b) => a.o.t - b.o.t).slice(0, station ? 2 : 3), out = soon.map(({ p, o }) => [tr('Over you in {0} min', Math.max(1, Math.round(o.t / 60))), goes(p) ? tr('{0} to {1}', ...goes(p)) : lineOf(p), '']);
  if (station) { const live = station.start.t <= now(), t = station.start.t; out.push([live ? tr('Look now') : tr("Space station, if it's clear"), `${new Date(t).toDateString() === d.toDateString() ? hm(t) : new Date(t).toLocaleDateString(document.documentElement.lang, { weekday: 'long' }) + ' ' + hm(t)}, ${wind(station.start.az)}`, 'sky']); }
  $('#next').replaceChildren(...out.map(([a, b, c]) => { const e = el('li', c); e.append(el('b', '', a), el('span', '', b)); return e; }));
}
function paint() {
  const d = new Date(now()); set($('#clock'), hm(d)); if (!spot) return; const best = Date.now() - heard < 180000 ? choose(d) : null; $('#now').hidden = !best; $('#calm').hidden = !!best;
  if (best) paintPlane(best, d); else if (tried) { shown = ''; const deaf = Date.now() - heard > 180000; set($('#calm-t'), deaf ? tr('No connection to the planes') : tr('Quiet sky')); set($('#calm-s'), deaf ? tr('It tries again by itself.') : tr('No plane within {0} km right now.', NEAR)); }
  paintNext(d);
}
setInterval(paint, 1000);

/* ---------- a screen that stays on ---------- */
const awake = () => { if (navigator.wakeLock && !document.hidden) navigator.wakeLock.request('screen').catch(() => {}); }; awake(); document.addEventListener('visibilitychange', () => { awake(); if (!document.hidden && spot) load(); });
setInterval(() => { const m = Math.floor(Date.now() / 6e4) % 4; $('#all').style.transform = `translate(${[0, 6, 6, 0][m]}px, ${[0, 0, 5, 5][m]}px)`; }, 6e4); // moves a little, so that nothing burns into the screen
let quiet = 0; addEventListener('pointermove', () => { document.body.classList.add('moved'); clearTimeout(quiet); quiet = setTimeout(() => document.body.classList.remove('moved'), 3000); });
$('#full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}));
start();
