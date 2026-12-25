// "When is the next rocket launch?" (rocket.html): the next one, counted down in the visitor's own time, the ones after it and the last ones that flew.
// Our server asks for the times every 20 minutes, and every few minutes around a launch. Whether one can see it from somewhere, this device works out by itself.
import { $, el, set, load, place, clockOff } from './near.js';
(async () => {
  const [{ far, wind }, { toPlace, seeRocket }, { makeSpot }, { tr }, { rocketThing, inside }, { makeRemind }, launch] = await load('words', 'truth', 'engine', 'tongue', 'things', 'remind', 'launch');
  const MIN = 6e4, NEXT = 6, reminder = makeRemind(); let all = [], broken = false, spot = null, asked = 0, skew = 0, main = null, was = '';
  const now = () => Date.now() + skew, idOf = (l) => l && (l.uid || l.n);

  async function ask() {
    asked = Date.now(); try { const r = await fetch('live/launches.json', { cache: 'no-cache' }); if (!r.ok) throw new Error(String(r.status)); all = (await r.json()).list; broken = false; } catch { broken = !all.length; if (broken) setTimeout(ask, 15000); }
    draw();
  }

  /* ---------- the one that counts: the rocket that flies right now, or else the next one that still has to lift off ---------- */
  function pick() { const t = now(), l = launch.soon(all, t); return l.find((q) => launch.isFlying(q, t)) || l.find((q) => !launch.isTimed(q) || q.t > t - 25 * MIN || launch.isHeld(q)) || null; }
  const isDue = (l) => launch.isTimed(l) && l.t <= now() && !launch.isOff(l) && !launch.isHeld(l); // it should lift off now, but nobody has said yet that it did
  const when = (l) => [launch.launchDay(l), [].concat(launch.launchTime(l)).join(' ')].filter(Boolean).join(', '), thing = (l) => rocketThing(launch.rocketName(l));
  function fact(name, ...more) { const x = more.filter(Boolean); if (!x.length) return ''; const d = el('div', '', el('dt', '', name), el('dd', '', ...x)); return d; }
  function draw() {
    const t = now(), l = main = pick(), flies = !!l && launch.isFlying(l, t), held = !!l && launch.isHeld(l), timed = !!l && launch.isTimed(l), h = $('#live-h'), due = !!l && isDue(l), st = l && launch.status(l, t);
    was = `${idOf(l)} ${due}`; $('#live').classList.toggle('now', flies || due); $('#live').classList.toggle('on', !!all.length); $('#lift-p').hidden = $('#lift-f').hidden = !l; paintSight(); tick();
    set(h, !l ? (broken ? tr("The launch times didn't load. The page keeps trying.") : all.length ? tr('No rocket is planned for the next days') : tr('Looking for the next rockets')) : flies ? tr('A rocket is flying right now') : held ? tr('The countdown of the next rocket is stopped') : due ? tr('A rocket lifts off about now') : when(l));
    $('#live-s').replaceChildren(...(l ? [el('b', '', launch.rocketName(l)), el('span', '', tr('From {0}', launch.padShort(l)))] : []));
    const b = $('#remind-b'); b.hidden = !(l && timed && l.t > t && !held); lists(t); if (!l) return; const f = launch.films(l, t), name = launch.rocketName(l), pic = $('#lift-p'); if (pic.name !== thing(l)) { pic.name = thing(l); pic.replaceChildren(inside(thing(l), 90, 112)); }
    $('#lift-f').replaceChildren(...[fact(tr('What it carries'), launch.onBoard(l)), flies ? '' : fact(tr('Is it on time?'), [held ? '' : st.head, st.say].filter(Boolean).join(' ')), fact(tr('Live video'), f.when, f.when && f.vid.length ? ' ' : '', ...launch.links(l, f).flatMap((a) => [a, ' ']))].filter(Boolean));
    b.onclick = () => reminder.open({ t: l.t, a: tr('{0} lifts off', name), b: `${launch.cargo(l) ? launch.cargo(l) + '. ' : ''}${tr('It lifts off from {0}.', launch.padName(l))} ${tr('Launch times change often, so look again before it starts.')}` }, when(l), inside(thing(l), 190, 104));
  }

  /* ---------- the countdown ---------- */
  const UNITS = [[864e5, (n) => tr('{0?day|days}', n)], [36e5, (n) => tr('{0?hour|hours}', n)], [MIN, (n) => tr('{0?minute|minutes}', n)], [1000, (n) => tr('{0?second|seconds}', n)]], cells = UNITS.map(() => el('div', '', el('b'), el('span')));
  $('#count').append(...cells);
  function tick() {
    const l = main, t = now(), box = $('#count'); if (l && was !== `${idOf(pick())} ${isDue(l)}`) return draw(); // it has just lifted off, or the next one counts from here on
    const runs = !!l && !launch.isHeld(l) && !isDue(l) && launch.launchTime(l), flies = !!l && launch.isFlying(l, t); box.hidden = $('#count-w').hidden = !runs; if (!runs) return; set($('#count-w'), flies ? tr('Time since lift-off') : tr('Lifts off in'));
    let ms = Math.max(0, flies ? t - l.t : l.t - t); const exact = launch.isTimed(l); // when only the hour is known, seconds would promise too much
    UNITS.forEach(([long, name], i) => { const n = Math.floor(ms / long); ms -= n * long; cells[i].hidden = (i === 0 && !n) || (i === 3 && !exact); set(cells[i].firstChild, i ? String(n).padStart(2, '0') : String(n)); set(cells[i].lastChild, name(n)); });
  }

  /* ---------- the lists: the next ones after it and the last ones ---------- */
  function row(l, t) {
    const st = launch.status(l, t), clock = [].concat(launch.launchTime(l) || launch.launchDay(l)), time = el('time', '', clock.pop()); if (clock.length) time.prepend(el('small', '', clock[0])); time.append(el('small', '', launch.launchTime(l) ? launch.launchDay(l) : tr('time not set')));
    return el('li', '', time, el('div', 'txt', el('b', '', launch.rocketName(l)), el('span', '', tr('From {0}', launch.padShort(l))), st.short ? el('span', '', st.short) : ''), el('div', 'pic', inside(thing(l), 52, 58)));
  }
  function lists(t) {
    const next = launch.soon(all, t).filter((l) => l !== main).slice(0, NEXT - 1), past = launch.lately(all, t); $('#then').hidden = !next.length; $('#live-l').replaceChildren(...next.map((l) => row(l, t))); $('#flown').hidden = !past.length; $('#flown-l').replaceChildren(...past.map((l) => row(l, t)));
  }

  /* ---------- can one see it from the place? ---------- */
  function sight(l) { const p = toPlace(spot, l.lat, l.lon); return { l, ...p, ...seeRocket(p.km, p.az, l.t, spot) }; }
  function paintSight() {
    if (!spot || !all.length) return; const t = now(), next = launch.soon(all, t).filter((l) => !launch.isOff(l) && l.t > t).slice(0, NEXT).map(sight), first = next.find((x) => x.yes), one = main && sight(main);
    $('#see-s').replaceChildren(...(first ? [el('b', '', `${launch.rocketName(first.l)}, ${when(first.l)}`), `${first.why}. ${tr('Look {0}', wind(first.az).to)}.`] : one ? [tr('None of the next rockets can be seen from here. The nearest one lifts off {0} away.', far(Math.min(...[one, ...next].map((x) => x.km))))] : []));
  }

  place((s) => { spot = makeSpot(s.lat, s.lon); paintSight(); }); ask(); setInterval(tick, 1000); setInterval(() => { if (!document.hidden) draw(); }, MIN); clockOff().then((ms) => { skew = ms; draw(); });
  const old = () => Date.now() - asked > (all.some((l) => launch.isTimed(l) && Math.abs(now() - l.t) < 36e5) ? 2 : 10) * MIN - 5000, again = () => { if (!document.hidden && old()) ask(); }; setInterval(again, MIN); document.addEventListener('visibilitychange', again);
})();
