// The board: what flies over this place, one plane at a time, by itself, for a screen that stays on all day. Its place, its bar and the planes come from wall.js.
// Old TVs and tablets run it too, so this file and all it loads do without the newest words of JavaScript: tools/tv.mjs says where one slipped in.
import { planeLook, planeOver, overhead, norm360 } from './ground.js';
import { planeWords, wind, nf, hm, cap } from './words.js';
import { tr, locale } from './tongue.js';
import { planeThing, inside } from './things.js';
import { $, el, set, fill, begin, spot, demo, planes, heard, tried, last, busiest, now, fresh, goes, lineOf, watched } from './wall.js';

const NEAR = 60, STAY = 25000, AHEAD = 900; // km: farther away isn't "over you" in any sense; ms a plane stays on the board at least; seconds the list looks ahead
let on = null, since = 0, station = null;

/* ---------- which plane ---------- */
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
  const d = new Date(now()), deaf = Date.now() - heard > 32e4; if (!spot) return; const best = deaf ? null : choose(d); if (demo && tried && !best && !last) return busiest(); // nothing over the city of the time zone: then where there is more
  $('#now').hidden = !best; $('#calm').hidden = !!best;
  if (best) { paintPlane(best, d); watched(); } else { shown = ''; set($('#calm-t'), !tried ? tr('Listening for planes') : deaf ? tr('No connection to the planes') : tr('Quiet sky')); set($('#calm-s'), !tried ? '' : deaf ? tr('It tries again by itself.') : tr('No plane within {0} km right now.', reach())); }
  if (!demo) paintNext(d);
}
addEventListener('resize', () => { shown = ''; paint(); });
begin({ name: 'board', busy: (h) => (h > 5 && h < 22 ? [51.5, -.12, 'London', 'GB'] : [40.72, -73.95, 'New York', 'US']), moved() { on = null; station = null; next = '-'; if (!demo) { orbits(); passes(); } }, news: paint, paint });
