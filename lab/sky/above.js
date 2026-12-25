// The pages "What plane is flying over me right now?" (plane.html) and "What helicopter is flying over me right now?" (helicopter.html): what is near somebody, live, and which way to look.
import { $, el, set, page, together, load as get, place } from './near.js';
const heli = page === 'helicopter', NEAR = heli ? 40 : 60, MOST = 6; // km: what is listed at all
// what helicopters are called, by the type they send
const HELI = { AS50: 'Airbus H125', AS55: 'Airbus AS355', EC20: 'Airbus H120', EC30: 'Airbus H130', EC35: 'Airbus H135', EC45: 'Airbus H145', EC55: 'Airbus H155', EC75: 'Airbus H175', EC25: 'Airbus H225', AS32: 'Airbus Super Puma', AS65: 'Airbus Dauphin', B105: 'Bo 105', BK17: 'BK 117', A109: 'Leonardo AW109', A119: 'Leonardo AW119', A139: 'Leonardo AW139', A169: 'Leonardo AW169', A189: 'Leonardo AW189', EH10: 'Leonardo AW101', B06: 'Bell 206', B407: 'Bell 407', B412: 'Bell 412', B212: 'Bell 212', B222: 'Bell 222', B427: 'Bell 427', B429: 'Bell 429', B430: 'Bell 430', B505: 'Bell 505', B47G: 'Bell 47', R22: 'Robinson R22', R44: 'Robinson R44', R66: 'Robinson R66', H60: 'Sikorsky Black Hawk', S61: 'Sikorsky S-61', S76: 'Sikorsky S-76', S92: 'Sikorsky S-92', H47: 'Boeing Chinook', H64: 'Boeing Apache', H500: 'MD 500', MD52: 'MD 520N', EXPL: 'MD Explorer', G2CA: 'Cabri G2', GAZL: 'Gazelle', NH90: 'NH90', MI8: 'Mil Mi-8' };
(async () => {
  const [{ planeLook, overhead, planeOver, norm360, life }, { read, route }, { planeWords, whereWords, far, nf, inTime }, { tr }, { planeThing, picture }] = await get('ground', 'flight', 'words', 'tongue', 'things');
  let spot = null, planes = [], lag = 0, heard = 0, timer = 0, touched = Date.now(), order = [], ordered = 0;
  const now = () => Date.now() + lag;

  /* ---------- the planes ---------- */
  // Only while somebody is there: our requests are few. After ten minutes without a touch the list rests.
  const rests = () => Date.now() - touched > 6e5;
  for (const k of ['pointermove', 'pointerdown', 'keydown', 'scroll']) addEventListener(k, () => { const r = rests(); touched = Date.now(); if (r) load(); }, { passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { touched = Date.now(); load(); } });
  async function load() {
    clearTimeout(timer); if (!spot || document.hidden || rests()) return; const here = spot; let wait = 20000;
    try {
      const r = await fetch(`now/planes?lat=${Math.round(here.lat * 2) / 2}&lon=${Math.round(here.lon * 2) / 2}`); if (!r.ok) throw new Error(String(r.status)); // only the rough area, as on the map
      const j = await r.json(); if (spot !== here) return; if (j.ok) { planes = read(j, j.planes, 0); lag = j.now - Date.now(); heard = Date.now(); } wait = Math.max(j.wait || 0, 15000);
    } catch { wait = 30000; }
    if (spot === here) { clearTimeout(timer); timer = setTimeout(load, wait); paint(); }
  }

  /* ---------- the list ---------- */
  const rows = new Map();
  function row(o) {
    let e = rows.get(o.p.hex); const w = planeWords(o.p), thing = planeThing(o.p);
    if (!e) { e = el('li'); e.pic = picture(thing, innerWidth < 480 ? 58 : 84); e.t = el('b'); e.s = el('span'); e.l = el('span'); e.h = el('span'); e.d = el('i'); e.append(el('div', 'pic', e.pic), el('div', 'txt', e.t, e.s, el('p', '', e.l, ' ', e.h)), e.d); rows.set(o.p.hex, e); }
    if (e.pic.face) e.pic.face(norm360((o.r.track === undefined ? o.p.track || 0 : o.r.track) - o.r.az));
    set(e.t, (heli && HELI[o.p.type]) || w.title); set(e.s, heli ? [w.number && tr('Call sign {0}', w.number), o.p.reg && tr('Registration {0}', o.p.reg)].filter(Boolean).join(', ') || w.id : route(o.p) || w.id); set(e.l, whereWords(o.r)); set(e.h, `${tr('Height')} ${o.r.m < 1000 ? nf(Math.round(o.r.m / 10) * 10) + ' m' : nf(o.r.m / 1000, 1) + ' km'}`); set(e.d, o.over ? tr('over you') : far(o.r.ground)); e.classList.toggle('on', o.over); return e;
  }
  function paint() {
    if (!spot) return; const t = new Date(now()), h = $('#live-h'), s = $('#live-s'), deaf = heard && Date.now() - heard > 9e4 && !rests();
    const all = planes.filter((p) => t - p.at < Math.min(life(p), 12e4) && p.ft > (heli ? 0 : 300) && (!heli || planeThing(p) === 'heli')).map((p) => { const r = planeLook(p, t, spot); return { p, r, over: overhead(p, t, spot) }; }), near = all.filter((o) => o.r.ground < NEAR && o.r.alt > (heli ? 0 : 3));
    const n = near.filter((o) => o.over).length, next = heli || n ? null : planes.map((p) => planeOver(p, t, spot)).filter((x) => x && x.t < 1800).sort((a, b) => a.t - b.t)[0], close = all.slice().sort((a, b) => a.r.ground - b.r.ground)[0];
    $('#live').classList.toggle('on', !!heard && !deaf && !rests());
    set(h, together(rests() ? tr('The planes are taking a break') : !heard ? tr('Listening for planes') : heli ? (near.length ? tr('{0} {0?helicopter|helicopters} within {1} km right now', near.length, NEAR) : tr('No helicopter within {0} km right now', NEAR)) : n ? `${n} ${tr('{0?plane is|planes are} over your head right now', n)}` : tr('No plane is over your head right now')));
    set(s, rests() ? tr('Nobody has touched this page for a while. Touch or click it anywhere and they come back.') : deaf ? tr('No connection to the planes') : !heard ? '' : next ? tr('The next one is over you {0}.', inTime(Math.max(6e4, next.t * 1000))) : !near.length && close ? tr('The closest one is {0} away.', far(close.r.ground)) : '');
    near.sort((a, b) => (heli ? a.r.ground - b.r.ground : b.r.alt - a.r.alt)); if (Date.now() - ordered > 5000 || !order.length) { order = near.map((o) => o.p.hex); ordered = Date.now(); } else near.sort((a, b) => (order.indexOf(a.p.hex) + 1 || 99) - (order.indexOf(b.p.hex) + 1 || 99)); // not a new order every second
    const now6 = near.slice(0, MOST).map(row), ol = $('#live-l'); if (now6.length !== ol.children.length || now6.some((e, i) => ol.children[i] !== e)) ol.replaceChildren(...now6); for (const k of rows.keys()) if (!near.some((o) => o.p.hex === k)) rows.delete(k);
  }

  place((s) => { spot = s; planes = []; heard = 0; order = []; load(); paint(); });
  setInterval(paint, 1000);
})();
