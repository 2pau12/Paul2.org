// The pages "What plane is flying over me right now?" (plane.html) and "What helicopter is flying over me right now?" (helicopter.html): what is near somebody, live, and which way to look.
import { $, el, set, page, together, load as get, place } from './near.js';
const heli = page === 'helicopter', NEAR = heli ? 40 : 150, MOST = 6; // km: what counts as near. Planes: as far as the map shows at first, so that both say the same number
(async () => {
  const [{ planeLook, overhead, planeOver, norm360, life, shown, sure }, { read, route }, { planeWords, whereWords, far, high, inTime }, { tr }, { planeThing, picture }, { HELI, flies }] = await get('ground', 'flight', 'words', 'tongue', 'things', 'rotor');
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
      const j = await r.json(); if (spot !== here) return; if (j.ok) { planes = read(j, j.planes, 0); lag = j.now - Date.now(); heard = Date.now(); } wait = !j.ok && j.slow ? Math.max(j.wait, 500) : Math.max(j.wait || 0, 15000); // slow and nothing yet: many people look at once, and the planes of a new place come in a moment
    } catch { wait = 30000; }
    if (spot === here) { clearTimeout(timer); timer = setTimeout(load, wait); paint(); }
  }

  /* ---------- the list ---------- */
  const rows = new Map();
  function row(o) {
    let e = rows.get(o.p.hex); const w = planeWords(o.p), thing = planeThing(o.p);
    if (!e) { e = el('li'); e.pic = picture(thing, innerWidth < 480 ? 58 : 84); e.t = el('b'); e.s = el('span'); e.l = el('span'); e.h = el('span'); e.c = el('span'); e.d = el('i'); e.append(el('div', 'pic', e.pic), el('div', 'txt', e.t, e.s, el('p', '', e.l, ' ', e.h, ' ', e.c)), e.d); rows.set(o.p.hex, e); }
    if (e.pic.face) e.pic.face(norm360((o.r.track === undefined ? o.p.track || 0 : o.r.track) - o.r.az));
    const who = heli ? flies(o.p.flight, o.p.reg) : '', type = heli && HELI[o.p.type]; // a helicopter: who flies it comes first, if its call sign says so
    set(e.t, who || type || w.title); set(e.s, heli ? (who && type) || '' : route(o.p) || w.id); if (heli) set(e.c, w.number ? tr('Call sign {0}', w.number) : o.p.reg ? tr('Registration {0}', o.p.reg) : w.id);
    set(e.l, whereWords(o.r)); set(e.h, `${tr('Height')} ${high(o.r.m / 1000)}`); set(e.d, o.over ? tr('over you') : far(o.r.ground)); e.classList.toggle('on', o.over); return e;
  }
  function paint() {
    if (!spot) return; const t = new Date(now()), h = $('#live-h'), s = $('#live-s'), deaf = heard && Date.now() - heard > 9e4 && !rests();
    const all = planes.filter((p) => t - p.at < (p.slow ? shown(p) : Math.min(life(p), 12e4)) && p.ft > (heli ? 0 : 300) && (!heli || planeThing(p) === 'heli')).map((p) => { const r = planeLook(p, t, spot); return { p, r, over: (!p.slow || sure(p, +t)) && overhead(p, t, spot) }; }), near = all.filter((o) => o.r.ground < NEAR && o.r.alt > 0);
    const n = near.filter((o) => o.over).length, next = heli || n ? null : planes.map((p) => (!p.slow || sure(p, +t)) && planeOver(p, t, spot)).filter((x) => x && x.t < 1800).sort((a, b) => a.t - b.t)[0], close = all.slice().sort((a, b) => a.r.ground - b.r.ground)[0], old = Math.max(0, ...near.filter((o) => o.p.slow).map((o) => t - o.p.at)); // slow: many people look at once
    $('#live').classList.toggle('on', !!heard && !deaf && !rests());
    set(h, together(rests() ? tr('The live view is paused') : !heard ? tr('Listening for planes') : heli ? (near.length ? tr('{0} {0?helicopter|helicopters} within {1} km right now', near.length, NEAR) : tr('No helicopter within {0} km right now', NEAR)).replace(`${NEAR} km`, far(NEAR)) : n ? `${n} ${tr('{0?plane is|planes are} over your head right now', n)}` : near.length ? `${near.length} ${tr('{0?plane is|planes are} flying near you right now', near.length)}` : tr('No plane is near you right now')));
    set(s, rests() ? tr('Nobody has touched this page for a while. Touch or click it anywhere and the planes come back.') : deaf ? tr('No connection to the planes') : !heard ? '' : next ? tr('The next one is over you {0}.', inTime(Math.max(6e4, next.t * 1000))) : !near.length && close ? tr('The closest one is {0} away.', far(close.r.ground)) : old > 15e4 ? tr('Positions are up to {0} min old.', Math.ceil(old / 6e4)) : '');
    near.sort((a, b) => (heli ? a.r.ground - b.r.ground : b.r.alt - a.r.alt)); if (Date.now() - ordered > 5000 || !order.length) { order = near.map((o) => o.p.hex); ordered = Date.now(); } else near.sort((a, b) => (order.indexOf(a.p.hex) + 1 || 99) - (order.indexOf(b.p.hex) + 1 || 99)); // not a new order every second
    const now6 = near.slice(0, MOST).map(row), ol = $('#live-l'); if (now6.length !== ol.children.length || now6.some((e, i) => ol.children[i] !== e)) ol.replaceChildren(...now6); for (const k of rows.keys()) if (!near.some((o) => o.p.hex === k)) rows.delete(k);
  }

  place((s) => { spot = s; planes = []; heard = 0; order = []; load(); paint(); });
  setInterval(paint, 1000);
})();
