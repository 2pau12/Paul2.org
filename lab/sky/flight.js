// One flight: from where to where, since when, and about when it lands. And the flights somebody follows.
// Our server knows the route (a public list, used only when the plane really flies that way) and the track of the last hours. The landing is worked out here from distance and speed.
import { RAD, clamp, planeNow, onGlobe } from './ground.js';
import { hm, planeWords } from './words.js';
import { tr, town, locale } from './tongue.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const set = (e, x) => { if (e.textContent !== x) e.textContent = x; };
export const PLANE = 'M12 .900c1.100 0 1.850 1.300 1.850 3.100v4.500l8.350 5.300v2.500l-8.350-2.550v4.750l2.550 1.950v2L12 21.300l-4.400 1.150v-2l2.550-1.950v-4.750L1.800 16.300v-2.500l8.350-5.300V4c0-1.800.750-3.100 1.850-3.100Z'; // nose up
export const apart = (a, b, c, d) => 12742 * Math.asin(Math.min(1, Math.sqrt(Math.sin((c - a) * RAD / 2) ** 2 + Math.cos(a * RAD) * Math.cos(c * RAD) * Math.sin((d - b) * RAD / 2) ** 2))); // km over the ground
export const townOf = (a) => town(a.town, a.land), port = (a) => (a.name ? `${townOf(a)} ${a.name}` : townOf(a));
export const route = ({ from, to }) => (from && to ? (from.town === to.town ? tr('{0} to {1}', port(from), port(to)) : tr('{0} to {1}', townOf(from), townOf(to))) : '');
// The planes in an answer of our server. lag: how far this device's clock is ahead of the server's.
export const read = (j, list, lag) => list.map((p) => ({ slow: !!j.slow, hex: p[0], flight: p[1], reg: p[2], type: p[3], cat: p[4], lat: p[5], lon: p[6], ft: p[7], kt: p[8], track: p[9], fpm: p[10], turn: (j.turns && j.turns[p[0]]) || 0, at: p[11] + lag, from: j.ports && j.ports[p[12]], to: j.ports && j.ports[p[13]] }));

/* ---------- when does it land? ---------- */
// Tried with 629 moments of recorded flights that it was not made with: 4 minutes off on average, 8 of 10 within 6 minutes, more on long flights. So the page says "about" and rounds.
const PROP = /^(AT[47]|DH8|C30|C130|SF34|E120|D328|JS[34]|L410|BE|C1[2-9]\d|C2[01]\d|P28|PA|SR2|PC1|DA4)/;
export function minutes(p, km) {
  const tiny = p.cat === 'A1', prop = tiny || PROP.test(p.type || ''), gs = p.kt * 1.852, v = tiny ? Math.max(gs, 120) : Math.max(gs, p.ft > (prop ? 13000 : 24000) ? 300 : prop ? 520 : 830); // low: it still climbs or comes down already, so what such a plane flies up there
  const end = tiny ? Math.min(150, v) : prop ? 250 : 290, last = prop ? 100 : 200, way = km * 1.08 + 20 * Math.min(1, km / 60), slow = v * .95 - end, x = Math.min(way, last); // planes don't fly straight, and get slower and slower over the last 200 km
  return (way > last ? (way - last) / v * 60 : 0) + (slow > 1 ? last / slow * Math.log(1 + slow * x / (last * end)) : x / end) * 60 + (p.ft < 24000 && p.fpm > 300 && km > 150 ? 5 * (1 - p.ft / 30000) : 0);
}
export function roughly(ms) {
  const m = ms / 6e4, k = m < 15 ? 1 : m < 150 ? 5 : 10, r = Math.max(1, Math.round(m / k) * k), h = Math.floor(r / 60); return !h ? `${r} min` : r % 60 ? tr('{0} h {1} min', h, r % 60) : tr('{0} h', h);
}
const other = (t, now) => { const d = (x) => new Date(x).toDateString(); return d(t) === d(now) ? '' : d(t) === d(now + 864e5) ? ', ' + tr('tomorrow') : d(t) === d(now - 864e5) ? ', ' + tr('yesterday') : ', ' + new Date(t).toLocaleDateString(locale, { weekday: 'long' }); };
export const clock = (t, now, fine) => { const k = t - now > 9e6 ? 6e5 : 3e5, r = fine ? t : Math.round(t / k) * k; return hm(r) + other(r, now); };

/* ---------- what is known of a plane's flight ---------- */
const known = new Map(), lands = new Map(); // by the number of the plane
export function ask(p, done) { // once per flight, and again every five minutes while somebody looks at it
  const old = known.get(p.hex), same = old && old.call === p.flight; if (same && (old.busy || Date.now() - old.asked < (old.ok && !old.later ? 3e5 : 3e4))) return;
  const k = { ...(same ? old : {}), call: p.flight, asked: Date.now(), busy: true }; known.delete(p.hex); known.set(p.hex, k); if (known.size > 80) known.delete(known.keys().next().value);
  fetch(`/now/flight?hex=${encodeURIComponent(p.hex)}`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }).then((j) => { if (j.call === k.call) Object.assign(k, { ok: true, later: j.later, from: j.from, to: j.to, up: j.up, about: j.about, way: j.way }); }).catch(() => { /* asked again in half a minute */ }).finally(() => { k.busy = false; done(); });
}
export function flightOf(p, now) {
  const k = known.get(p.hex), own = k && k.ok && k.call === p.flight ? k : null, f = { from: own ? own.from : p.from, to: own ? own.to : p.to, up: own && own.up, about: own && own.about, way: (own && own.way) || [], busy: !own && !!k && k.busy }; if (!f.to) return f;
  const t = Math.min(now, p.at + (p.mine || p.wide || p.slow ? 3e5 : 12e4)), q = planeNow(p, new Date(t)), km = f.km = apart(q.lat, q.lon, f.to.lat, f.to.lon), gone = f.from ? apart(f.from.lat, f.from.lon, q.lat, q.lon) : km; f.done = clamp(gone / Math.max(1, gone + km), 0, 1);
  const m = minutes(p, km), at = t + m * 6e4, old = lands.get(p.hex); f.at = old && old.to === f.to.code && Math.abs(old.at - at) < Math.min(4, 1 + m * .1) * 6e4 ? old.at : at; lands.set(p.hex, { to: f.to.code, at: f.at }); // it only changes when it is clearly another time
  f.landing = now - p.at < 18e4 && (km < 8 || (km < 40 && p.ft < 4500 && p.fpm < 200)); f.late = now > f.at + 6e5; return f;
}

/* ---------- on the card ---------- */
const svg = (d) => { const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); s.append(p); return s; };
// Two airports, a line between them, and the plane where it is now.
export function paintTrip(box, f, now) {
  const both = f && f.from && f.to; box.hidden = !both; if (!both) return; const key = f.from.code + f.to.code;
  if (box.key !== key) {
    box.key = key; const a = el('div'), z = el('div'), mid = el('div'), line = el('i'); line.append(el('s'), svg(PLANE)); mid.append(line); box.at = line; box.a = el('span'); box.z = el('span'); box.left = el('span', 'left'); mid.append(box.left);
    a.append(el('b', '', f.from.code), el('span', 'town', port(f.from)), box.a); z.append(el('b', '', f.to.code), el('span', 'town', port(f.to)), box.z); box.textContent = ''; box.append(a, mid, z); box.setAttribute('aria-label', tr('From {0} to {1}', port(f.from), port(f.to)));
  }
  const left = f.over ? tr('landed') : f.late ? '' : f.landing ? tr('landing now') : f.at - now < 9e4 ? tr('about to land') : tr('{0} left', roughly(f.at - now)); set(box.left, left); box.left.hidden = !left; box.at.style.setProperty('--p', f.over ? 1 : f.done.toFixed(3)); set(box.a, !f.up ? '' : f.about ? tr('took off about {0}', clock(f.up, now)) : tr('took off {0}', clock(f.up, now, true))); set(box.z, f.over ? tr('landed about {0}', clock(f.over, now)) : f.late ? '' : tr('lands about {0}', clock(f.at, now, f.at - now < 9e5)));
}
// What is said when one end isn't known.
export const halfWay = (f, now) => (f.to ? (f.from ? '' : tr('It flies to {0}.', port(f.to))) : f.busy ? tr('Looking up where it flies to.') : !f.from || !f.up ? tr("Where it flies to isn't known.") : f.about ? tr("It took off from {0} about {1}. Where it flies to isn't known.", port(f.from), clock(f.up, now)) : tr("It took off from {0} at {1}. Where it flies to isn't known.", port(f.from), clock(f.up, now, true)));
// Along the ground from one place to another, in small steps. high(s): km above the ground after the part s of the way.
function arc(a, b, high) {
  const p = onGlobe(...a), q = onGlobe(...b), w = Math.acos(clamp(p[0] * q[0] + p[1] * q[1] + p[2] * q[2], -1, 1)), n = Math.max(1, Math.ceil(w * 6371 / 120)), out = [];
  for (let i = 1; i <= n; i++) { const s = i / n, x = w < 1e-6 ? 1 - s : Math.sin((1 - s) * w) / Math.sin(w), y = w < 1e-6 ? s : Math.sin(s * w) / Math.sin(w), h = 1 + high(s) / 6371; out.push([0, 1, 2].map((k) => (p[k] * x + q[k] * y) * h)); } return out;
}
// The way it came, as it was recorded, faint where nobody heard it. And the shortest way on.
export function lines(p, f, now) {
  const q = planeNow(p, new Date(now)), here = [q.lat, q.lon], km = q.m / 1000, way = f.way.map(([a, b, ft, gap]) => ({ at: [a, b], km: (ft || 0) * 3.048e-4, gap })), flown = [], faint = []; if (way.length) way.push({ at: here, km, gap: 0 });
  if (way.length && f.from && apart(...way[0].at, f.from.lat, f.from.lon) < 15) way.unshift({ at: [f.from.lat, f.from.lon], km: 0 });
  way.forEach((w, i) => { const o = way[i - 1], l = o ? arc(o.at, w.at, (s) => o.km + (w.km - o.km) * s) : [onGlobe(...w.at, w.km)]; for (const x of l) { flown.push(x); faint.push(o && w.gap ? .3 : 1); } });
  return { flown: flown.length > 1 ? flown : null, fade: (s) => faint[Math.min(faint.length - 1, Math.ceil(s * (faint.length - 1)))], rest: f.to && !f.over ? [onGlobe(...here, km), ...arc(here, [f.to.lat, f.to.lon], (s) => km * Math.min(1, (1 - s) * f.km / 180))] : null };
}
// The middle of the whole way and how far it is across, to have all of it on the map.
export function wholeWay(p, f) {
  const a = f.from ? onGlobe(f.from.lat, f.from.lon) : onGlobe(p.lat, p.lon), b = f.to ? onGlobe(f.to.lat, f.to.lon) : onGlobe(p.lat, p.lon), m = [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; return { mid: Math.hypot(...m) < .05 ? onGlobe(p.lat, p.lon) : m, km: Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 6371 };
}

/* ---------- flights somebody follows ---------- */
export function makeFlights(h) { // h: { keep, now, wanted, rows, open, inSight, changed, kept }
  const q = (s) => document.querySelector(s), form = q('#fly-f'), input = q('#fly-q'), msg = q('#fly-m'), hits = h.rows(q('#fly-h')), list = h.rows(q('#fly-l'));
  const over = (e, t) => (e.down ? t - e.down > 3 * 36e5 : t - e.p.at > 2 * 36e5 && (!e.at || t - e.at > 3 * 36e5)); // landed three hours ago, or lost
  let mine = [], timer = 0, next = 0, looking = false, found = [], stale = 27e4; // stale: so long after its last signal a plane that is followed is still shown on the map
  const whole = (e) => !!e && !!e.p && /^~?[0-9a-f]{6}$/.test(e.hex) && e.p.hex === e.hex && typeof e.p.flight === 'string' && ['lat', 'lon', 'ft', 'kt', 'at'].every((k) => Number.isFinite(e.p[k])), kept = h.keep.get('flights', []); if (Array.isArray(kept)) mine = kept.filter((e) => whole(e) && !over(e, h.now()));
  let guest = null; // the flight somebody looked up and doesn't follow: as long as its card is open it is known like the others, but it is in no list and never saved
  const every = () => (guest ? [guest, ...mine] : mine), save = () => h.keep.set('flights', mine), of = (hex) => every().find((e) => e.hex === hex), has = (hex) => mine.some((e) => e.hex === hex);
  const nameOf = (e) => { const w = planeWords(e.p), n = (e.p.flight || '').slice(3); return e.typed || (w.line && n ? `${w.line} ${n}` : e.p.flight || e.p.reg || w.title); };
  const entry = (p, typed) => ({ hex: p.hex, typed: typed || '', p, from: p.from, to: p.to, at: 0, down: 0 });
  function add(p, typed) { let e = of(p.hex); if (e && typed) e.typed = typed; if (has(p.hex)) return; if (!e) e = entry(p, typed); if (e === guest) guest = null; mine.unshift(e); mine.length = Math.min(mine.length, 8); save(); listen(); }
  function drop(hex) { mine = mine.filter((e) => e.hex !== hex); save(); h.changed(); }
  function leave(hex) { if (!guest || guest.hex === hex) return false; guest = null; return true; } // another card opens, or none
  // Whoever has an account follows what they looked up, until it lands. For everybody else, and for the link of a friend, it just opens.
  function show(p, typed, how) { if (h.kept() && how !== 'link') add(p, typed); else if (!has(p.hex)) { guest = entry(p, typed); listen(); } h.open(p, how || true); }
  // Newer numbers from anywhere: the area on the map, or the question about these planes alone.
  function take(all, t) {
    let hit = false; const again = new Set(); // planes that are on their next flight: the one that was followed is over
    for (const e of every()) {
      const p = all.find((x) => x.hex === e.hex && x.at > e.p.at + 500), since = p && p.at - (e.down || e.p.at); if (!p) continue; hit = true;
      if (since > 18e5 && (e.down || (p.flight && e.p.flight && p.flight !== e.p.flight))) again.add(e); else { e.p = { ...p, from: p.from || e.from, to: p.to || e.to }; e.down = 0; e.lost = false; }
    }
    if (again.size) mine = mine.filter((e) => !again.has(e)); if (again.has(guest)) guest = null;
    for (const e of every()) { const f = flightOf(e.p, t); if (f.from) e.from = f.from; if (f.to) e.to = f.to; e.at = f.to ? f.at : 0; if (!e.down && f.to && t - e.p.at > 24e4 && e.p.ft < 9000 && f.km < 45) e.down = Math.min(t, f.at); } // its last signal came from right before the runway
    if (hit) save();
  }
  const listen = () => { clearTimeout(timer); timer = setTimeout(refresh, Math.max(0, next - Date.now())); };
  async function refresh() {
    clearTimeout(timer); const t = h.now(), n = mine.length; mine = mine.filter((e) => !over(e, t)); if (mine.length !== n) { save(); h.changed(); } const all = every(), want = all.filter((e) => !e.down && t - e.p.at > 4e4); if (!all.length) return;
    if (document.hidden || !h.wanted() || !want.length) { timer = setTimeout(refresh, 4000); return; } next = Date.now() + 6e4;
    try {
      const r = await fetch('/now/flights?hex=' + want.map((e) => e.hex).join(',')); if (!r.ok) throw new Error(String(r.status)); const j = await r.json(), lag = h.now() - j.now;
      take(read(j, j.list, lag), h.now()); for (const x of j.down || []) { const e = of(x); if (e && !e.down) { const k = flightOf(e.p, h.now()); e.down = k.to && k.at < h.now() ? k.at : h.now(); } } for (const e of want) e.lost = (j.lost || []).includes(e.hex); save(); const wait = clamp(j.wait || 18e4, 5e4, 72e4); next = Date.now() + wait; stale = clamp(wait + 9e4, 18e4, 3e5);
    } catch { /* tried again in a minute */ } h.changed(); listen();
  }
  function side(e, t) { // the right end of a row
    if (e.down) return [tr('landed'), '', false]; const f = flightOf(e.p, t), heard = t - e.p.at < stale || !e.lost; if (f.landing) return [tr('landing'), tr('now'), true]; if (f.to && !f.late) return [roughly(f.at - t), tr('left'), false]; return heard ? [tr('in the air'), '', false] : [tr('no signal'), f.late ? '' : tr('since {0}', hm(e.p.at)), false];
  }
  function paint(t) {
    list(mine.map((e) => ({ id: e.hex, e })), ({ e }) => { const [val, small, on] = side(e, t); return { name: nameOf(e), sub: route(e) || planeWords(e.p).title, val, small, on, dir: undefined, plane: e.p, face: 65 }; }, ({ e }) => h.open(e.p, true));
    hits(found.map((p) => ({ id: p.hex, p })), ({ p }) => { const [val, small, on] = side({ p, down: 0, lost: false }, t); return { name: planeWords(p).line ? `${planeWords(p).line} ${p.flight.slice(3)}` : p.flight || p.reg, sub: route(p) || planeWords(p).title, val, small, on, dir: undefined, plane: p, face: 65 }; }, ({ p }) => { tell(''); show(p, ''); });
  }
  function tell(text, planes = []) { found = planes; set(msg, text); msg.hidden = !text; h.changed(); }
  function answer(text, planes) { // it has to be seen: the keyboard goes, and the page moves up to it
    tell(text, planes); if (matchMedia('(hover: none)').matches) input.blur(); h.inSight(msg, q('#fly-h'));
  }
  // A flight number, a registration, or what the plane calls itself on the radio. how: 'link' when a friend sent it.
  async function find(text, how) {
    const s = text.toUpperCase().replace(/[^A-Z0-9-]/g, ''), say = s; if (looking) return; if (s.length < 3 || s.length > 9 || !/[A-Z]/.test(s) || !/\d|-/.test(s)) return answer(tr('A flight number has letters and digits, like RO391. It is on the ticket.'));
    looking = true; tell(tr('Looking for {0}', say)); form.classList.add('busy');
    try {
      const r = await fetch('/now/find?q=' + encodeURIComponent(s)); if (!r.ok) throw new Error(String(r.status)); const j = await r.json(), lag = h.now() - j.now, list = read(j, j.list, lag), like = read(j, j.like, lag), way = j.from && j.to ? [port(j.from), port(j.to)] : null;
      if (list.length === 1) { tell(''); input.value = ''; input.blur(); return show(list[0], say, how); }
      if (list.length) return answer(tr('Several planes use this number. Which one is yours?'), list);
      if (!j.ok) return answer(tr("That can't be looked up right now. Try again in a minute."));
      if (how === 'link' && !like.length) return answer(tr("{0} isn't in the air right now. Maybe it has landed already, or it hasn't taken off yet.", say));
      if (like.length && way) return answer(tr('No plane calls itself {0} right now. Airlines often use another number on the radio. {1?This one flies|These fly} from {2} to {3} at the moment:', say, like.length, ...way), like);
      answer(way ? tr("{0} isn't in the air right now. It flies from {1} to {2}. Try again when it has taken off.", say, ...way) : tr('No plane with the number {0} is in the air right now. Look at the number again, or tap the plane on the map.', say));
    } catch { answer(navigator.onLine === false ? tr('You are offline, so nothing can be looked up.') : tr("That can't be looked up right now. Try again in a minute.")); } finally { looking = false; form.classList.remove('busy'); }
  }
  form.onsubmit = (e) => { e.preventDefault(); find(input.value); }; input.oninput = () => { if (!input.value && !looking) tell(''); }; listen();
  return { of, has, add, drop, leave, take, paint, find, listen, get list() { return every(); }, get stale() { return stale; } };
}
