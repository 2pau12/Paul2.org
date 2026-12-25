// The pages about what passes over somebody: "When can I see the space station tonight?" (station.html), "A row of lights in the sky?" (starlink.html) and "What was that light in the sky?" (light.html).
// The orbits come from our server. sats-worker.js works out on this device what one really sees from the place, and when: in the dark, in sunlight up there and bright enough, the same rule as on the map.
import { $, el, set, page, together, load, place } from './near.js';
(async () => {
  const [{ wind, way, cap, day, onDay: liftOff, hm, whereWords, satWords, satStd }, { cloudAt, cloudWords }, { tr }, { satThing, picture, inside }, { makeRemind }] = await load('words', 'truth', 'tongue', 'things', 'remind');
  const HOUR = 36e5, [BACK, AHEAD, MOST] = { station: [.2, 192, 6], starlink: [4, 72, 5], light: [2, 0, 8] }[page]; // hours: how far it looks back and ahead. How many are listed
  const STILL = { Venus: tr('Venus'), Jupiter: tr('Jupiter'), Mars: tr('Mars'), Saturn: tr('Saturn') }; // no stars, but these four get mistaken for something that flies
  let spot = null, ready = false, broken = false, list = null, all = 0, many = false, rows = [], sky = [], clouds = null, start = 0, asked = 0, got = {};
  const now = () => Date.now(), key = () => `${spot.lat} ${asked}`, reminder = makeRemind();

  /* ---------- the orbits ---------- */
  const worker = new Worker('sats-worker.js', { type: 'module' });
  worker.onmessage = ({ data: m }) => {
    if (m.is === 'loaded') { ready = true; broken = false; ask(); } else if (m.is === 'bodies' && m.key === key()) { sky = m.list; paint(); }
    else if (m.is === 'passes') { const [k, ...of] = m.key.split(' '); if (!spot || of.join(' ') !== key()) return; got[k] = m.list; if (m.rows) rows = m.rows; if (Object.keys(got).length === wanted().length) { list = pick(); draw(); } } else if (m.is === 'error') { broken = true; paint(); }
  };
  worker.onerror = () => { broken = true; paint(); };
  const wanted = () => ({ station: [['stations', { ids: [25544, 48274], path: true }]], starlink: [['rows', { rows: true, path: true }]], light: [['bright', {}], ['rows', { rows: true }]] })[page];
  function ask() {
    if (!ready || !spot) return; asked = now(); got = {}; const at = { lat: spot.lat, lon: spot.lon, h: 0 };
    for (const [k, q] of wanted()) worker.postMessage({ do: 'passes', ...at, ...q, key: `${k} ${key()}`, bright: true, from: now() - BACK * HOUR, hours: BACK + AHEAD, high: page === 'station' ? 12 : 18 });
    if (page === 'light') worker.postMessage({ do: 'bodies', ...at, t: now(), key: key() });
  }
  async function orbits() {
    try { const r = await fetch('live/sats.gz'); if (!r.ok) throw new Error(String(r.status)); const b = await r.arrayBuffer(); worker.postMessage({ do: 'load', data: b }, [b]); } catch { if (!ready) { broken = true; paint(); setTimeout(orbits, 15000); } }
  }
  async function weather() { // hour by hour for the next days, for the rough area, as on the map
    const here = spot; try { const r = await fetch(`now/clouds?lat=${Math.round(here.lat * 10) / 10}&lon=${Math.round(here.lon * 10) / 10}`); const j = await r.json(); if (spot === here && j.t) { clouds = j.t; draw(); } } catch { /* then without the clouds */ }
  }

  async function launches() { // when are there new ones?
    try { const r = await fetch('live/launches.json'), j = await r.json(), l = j.list.find((x) => /starlink/i.test(x.n) && x.t > now() && x.t < now() + 144 * HOUR && /^(SEC|MIN|HR|DAY)$/.test(x.exact)); if (l) { start = l.t; paint(); } } catch { /* then it only says that there will be one */ }
  }

  /* ---------- the list ---------- */
  // Which ones, in which order. What has just been comes first on the page about the light, the next one on the others.
  const isRow = (p) => rows.some((r) => r.i === p.i), faint = (p) => (isRow(p) ? -9 : satStd(p.name) + 5 * Math.log10(p.top.km / 1000));
  function pick() {
    const found = Object.values(got).flat().filter((p, i, a) => a.findIndex((q) => q.i === p.i && Math.abs(q.start.t - p.start.t) < 6e4) === i).sort((a, b) => a.start.t - b.start.t);
    if (page !== 'light') return found; const seen = found.filter((p) => p.start.t < now()); all = seen.length; return seen.sort((a, b) => faint(a) - faint(b)).slice(0, many ? 60 : MOST).sort((a, b) => b.start.t - a.start.t); // the brightest ones
  }
  const ROW = tr('A row of new Starlink satellites'), named = (p) => (isRow(p) ? ROW : /^ISS( \(|$)/.test(p.name) ? tr('Space station') : satWords(p.name, '', '').title), thing = (p) => satThing(p.name, '');
  const long = (p) => `${way(p)}, ${Math.max(1, Math.round((p.end.t - p.start.t) / 6e4))}\u00a0min`, high = (p) => (p.top.alt > 75 ? tr('right over you') : tr('{0}° up at most', Math.round(p.top.alt))), onDay = (p) => cap(day(p.start.t, now(), true)), sure = (p) => !isRow(p); // the time of new ones is never exact: they are still climbing
  function row(p) {
    const t = el('time', '', hm(p.start.t)), later = p.end.t > now(), sort = later && cloudWords(cloudAt(clouds, p.top.t)); if (!sure(p)) t.prepend(el('small', '', tr('about'))); if (page !== 'light') t.append(el('small', '', onDay(p)));
    return el('li', later ? '' : 'past', t, el('div', 'txt', el('b', '', named(p)), el('span', '', long(p)), el('p', '', el('span', '', cap(high(p))), ' ', sort ? el('span', '', sort) : '')), el('div', 'pic', picture(thing(p), innerWidth < 480 ? 46 : 74)));
  }
  function draw() {
    if (!list) return paint(); const next = list.filter((p) => p.end.t > now()), old = page === 'station' ? [] : list.filter((p) => p.end.t <= now()), show = page === 'light' ? list : [...old.slice(-1), ...next].slice(0, MOST);
    $('#live-l').replaceChildren(...show.map(row)); const more = $('#more-b'); if (more) more.hidden = many || all <= MOST; const b = $('#remind-b'), e = next[0]; first = e || null; if (b) { b.hidden = !e; if (e) b.onclick = () => reminder.open({ t: e.start.t, till: e.end.t, a: tr('Look up: {0}', named(e)), b: `${long(e)}, ${high(e)}` }, `${onDay(e)}, ${hm(e.start.t)}`, inside(thing(e), 190, 104)); }
    paint();
  }
  // Where it is while it passes: between two points of its way, ten seconds apart
  function at(p, t) { const k = p.path ? p.path.findIndex((x) => x.t > t) : -1; if (k < 1) return null; const a = p.path[k - 1], b = p.path[k], f = (t - a.t) / (b.t - a.t); return { alt: a.alt + (b.alt - a.alt) * f, az: a.az + (((b.az - a.az + 540) % 360) - 180) * f }; }
  let drawn = null, first = null; // the planets that are listed, and the pass the reminder is for
  function paint() {
    const t = now(), h = $('#live-h'), s = $('#live-s'); $('#live').classList.toggle('on', !!list); if (first && first.end.t <= t) { first = null; return draw(); }
    if (!list) { set(h, broken ? tr("The satellites didn't load") : tr('Working it out.')); return set(s, ''); }
    const over = list.find((p) => p.start.t <= t && p.end.t > t), next = list.find((p) => p.start.t > t), last = list.filter((p) => p.end.t <= t).pop(), r = over && at(over, t); $('#live').classList.toggle('now', !!over && page !== 'light');
    if (page === 'light') {
      const sun = sky.find((b) => b.name === 'Sun'); set(h, all ? tr('{0} bright {0?satellite|satellites} flew over you in the last two hours', all) : tr('No bright satellite flew over you in the last two hours')); set(s, all > list.length ? tr('These were the brightest.') : all || !sun ? '' : sun.alt > -6 ? tr('By day the sky is too bright for them. After dark this list fills up.') : tr('In the middle of the night the satellites fly through the shadow of the Earth. In the evening and before sunrise this list fills up.'));
      const still = sky.filter((b) => STILL[b.name] && b.alt > 2 && sun.alt < (b.name === 'Venus' ? 0 : -5)); $('#still').hidden = !still.length; if (drawn !== sky) { drawn = sky; $('#still-l').replaceChildren(...still.map((b) => el('li', '', el('div', '', el('b', '', STILL[b.name]), el('span', '', whereWords(b)))))); } return;
    }
    if (over) { set(h, tr('Look now')); return set(s, tr('{0}, until {1}', r ? whereWords(r) : named(over), hm(over.end.t))); }
    if (page === 'starlink' && last) { set(h, tr('At {0} a row of new Starlink satellites flew over you', hm(last.start.t))); return set(s, next ? tr('The next one: {0}, {1}', day(next.start.t, t, true), hm(next.start.t)) : ''); }
    if (next) { set(h, together(`${onDay(next)}, ${sure(next) ? '' : tr('about') + ' '}${hm(next.start.t)}`)); return set(s, tr('Look {0}', wind(next.start.az).to)); }
    set(h, page === 'station' ? tr("You can't see it from here in the next eight days") : tr('No row of lights flies over you in the next three days')); set(s, page === 'station' ? tr('It passes by day or stays in the shadow of the Earth. That changes after some days.') : start ? tr('The next Starlink satellites are planned to lift off {0}. After that there can be a new row.', liftOff(start)) : tr('After the next launch there can be a new row. Look again soon.'));
  }

  place((s) => { spot = s; list = null; clouds = null; $('#live-l').replaceChildren(); ask(); paint(); if (page !== 'light') weather(); });
  const more = $('#more-b'); if (more) more.onclick = () => { many = true; list = pick(); draw(); };
  orbits(); if (page === 'starlink') launches(); setInterval(paint, 1000); setInterval(() => { if (!document.hidden) ask(); }, 10 * 6e4); document.addEventListener('visibilitychange', () => { if (!document.hidden && now() - asked > 3e5) ask(); });
})();
