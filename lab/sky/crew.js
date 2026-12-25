// "How many people are in space right now?" (astronauts.html): who they are, how long they have been up there, and what lies below their stations at this moment.
// Our server asks for the list every few hours (get_crew in server/p2sky.py). The orbits and everything about the visitor's place are worked out on this device.
import { $, el, set, load, place, satellites, clockOff } from './near.js';
(async () => {
  const [{ nf, far, hm, day, cap, way }, { tr, lang, locale }, { inside, insist }, { sunFixed }] = await load('words', 'tongue', 'things', 'truth');
  const MIN = 6e4, DAY = 864e5, AHEAD = 93, opened = Date.now(); // AHEAD: minutes, once round the Earth
  const STATIONS = [ // at: what the list calls it
    { at: 'ISS', id: 25544, name: tr('International Space Station'), thing: 'iss', color: '#ffc629' },
    { at: 'Tiangong', id: 48274, name: tr('Tiangong, the Chinese space station'), thing: 'tiangong', color: '#fff' },
  ];
  let crew = null, broken = false, asked = 0, skew = 0, spot = null, ready = false, seen = null, lands = null;
  const now = () => Date.now() + skew;
  const called = {}, country = (code, name = '') => { if (!called[code]) try { called[code] = new Intl.DisplayNames([lang], { type: 'region' }).of(code); } catch { /* an older browser */ } return called[code] || name; };

  async function ask() {
    asked = Date.now(); try { const r = await fetch('live/crew.json', { cache: 'no-cache' }); if (!r.ok) throw new Error(String(r.status)); crew = await r.json(); broken = false; } catch { broken = !crew; if (broken) setTimeout(ask, 15000); }
    draw();
  }

  /* ---------- the orbits ---------- */
  const send = satellites((m) => {
    if (m.is === 'loaded') { ready = true; ways(); passes(); } else if (m.is === 'track') { STATIONS[m.key].way = m; paint(); } else if (m.is === 'passes' && spot && m.key === `${spot.lat} ${spot.lon}`) { seen = m.list.sort((a, b) => a.start.t - b.start.t); paintSight(); }
  });
  function ways() { if (ready) STATIONS.forEach((s, key) => send({ do: 'track', id: s.id, key, t: now(), from: -16, to: AHEAD + 25, n: 268 })); } // a point every half minute
  function passes() { seen = null; if (ready && spot) send({ do: 'passes', key: `${spot.lat} ${spot.lon}`, lat: spot.lat, lon: spot.lon, h: 0, ids: STATIONS.map((s) => s.id), bright: true, from: now(), hours: 192, high: 12 }); }
  // Where a station is: { lat, lon, km }, between two points of its way
  function at(way, t) {
    const n = way.v.length / 3 - 1, x = (t - way.t - way.from * MIN) / ((way.to - way.from) * MIN) * n, k = Math.floor(x), f = x - k; if (!(k >= 0 && k < n)) return null;
    const p = (i) => way.v.subarray(i * 3, i * 3 + 3), a = p(k), b = p(k + 1), [px, py, pz] = [0, 1, 2].map((i) => a[i] * (1 - f) + b[i] * f), long = (v) => Math.hypot(v[0], v[1], v[2]);
    return { lat: Math.asin(py / Math.hypot(px, py, pz)) * 180 / Math.PI, lon: Math.atan2(px, pz) * 180 / Math.PI, km: (long(a) * (1 - f) + long(b) * f - 1) * 6371 };
  }

  /* ---------- what lies below: a country or a sea (data/below.json) ---------- */
  const SIGNS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_', num = (r, i) => SIGNS.indexOf(r[i]) * 64 + SIGNS.indexOf(r[i + 1]);
  (function names() { fetch('data/below.json').then((r) => r.json()).then((j) => { lands = { seas: j.seas[lang] || j.seas.en, codes: j.lands.split(' '), rows: j.rows.split(' ') }; paint(); }, () => setTimeout(names, 8000)); })();
  function under({ lat, lon }) {
    const r = lands.rows[Math.max(0, Math.min(lands.rows.length - 1, Math.floor((52.5 - lat) * 2)))]; let x = Math.floor((lon + 180) * 2) % 720, i = 0;
    while (x >= num(r, i + 2)) { x -= num(r, i + 2); i += 4; } const n = num(r, i); return lands.seas[n] || country(lands.codes[n - lands.seas.length]);
  }
  function legs(way) { // everything it flies over, one after the other: { n: name, from, to }. The times are always the same ones, so the words below don't change their mind
    const out = []; for (let t = Math.ceil((way.t - MIN) / 5000) * 5000, p; (p = at(way, t)); t += 5000) { const n = under(p), last = out[out.length - 1]; if (last && last.n === n) last.to = t + 5000; else out.push({ n, from: t, to: t + 5000 }); }
    return out;
  }
  function belowIt(way, t) { // where it is, and what comes next. What it crosses in less than half a minute isn't worth a word
    way.legs = way.legs || legs(way); const here = under(at(way, t)), next = way.legs.find((l) => l.from > t && l.from < t + 60 * MIN && l.to - l.from >= MIN / 2 && l.n !== here);
    return cap(next ? tr('{0}, in {1} min {2}', here, Math.ceil((next.from - t) / MIN), next.n) : here);
  }

  /* ---------- the map: day and night, both stations and the way they take next ---------- */
  const map = $('#world'), x = map.getContext('2d'), NORTH = 82, SOUTH = -60, pic = {}, base = document.createElement('canvas'), shade = document.createElement('canvas'); let made = 0, w = 0, h = 0, dpr = 1;
  for (const n of ['day', 'night']) { const i = new Image(); i.onload = () => { pic[n] = i; made = 0; paint(); }; insist(i, `art/flat-${n}.webp`); }
  const px = (lon) => (lon + 180) / 360 * w, py = (lat) => (NORTH - lat) / (NORTH - SOUTH) * h;
  function world(t) {
    base.width = map.width; base.height = map.height; const b = base.getContext('2d'); b.imageSmoothingQuality = 'high'; b.drawImage(pic.night, 0, 0, base.width, base.height); made = t;
    const W = 240, H = 95, q = sunFixed(new Date(t)), [sx, sy, sz] = Array.isArray(q) ? q : [q.x, q.y, q.z], r = Math.hypot(sx, sy, sz), m = document.createElement('canvas'); m.width = W; m.height = H; const mx = m.getContext('2d'), d = mx.createImageData(W, H);
    for (let j = 0; j < H; j++) { const la = (NORTH - (j + .5) / H * (NORTH - SOUTH)) * Math.PI / 180; for (let i = 0; i < W; i++) { const lo = ((i + .5) / W * 360 - 180) * Math.PI / 180, up = (Math.cos(la) * (Math.cos(lo) * sx + Math.sin(lo) * sy) + Math.sin(la) * sz) / r; d.data[(j * W + i) * 4 + 3] = 255 * Math.max(0, Math.min(1, (up + .16) / .2)); } } // how high the Sun stands there: dusk lies in between
    mx.putImageData(d, 0, 0); shade.width = base.width; shade.height = base.height; const y = shade.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(m, 0, 0, shade.width, shade.height); y.globalCompositeOperation = 'source-in'; y.drawImage(pic.day, 0, 0, shade.width, shade.height); b.drawImage(shade, 0, 0);
  }
  function line(s, t) { // in pieces of four minutes, each a little fainter than the one before
    x.lineWidth = 1.8; x.lineCap = 'butt'; x.lineJoin = 'round'; x.strokeStyle = s.color;
    for (let from = -14; from < AHEAD; from += 4) {
      let old = null; x.globalAlpha = from < 0 ? .1 + .02 * (from + 16) : .95 - .75 * from / AHEAD; x.beginPath();
      for (let k = from; k <= Math.min(AHEAD, from + 4); k += .5) { const p = at(s.way, t + k * MIN); if (!p) continue; const q = [px(p.lon), py(p.lat)]; if (old && Math.abs(q[0] - old[0]) < w / 2) x.lineTo(...q); else x.moveTo(...q); old = q; }
      x.stroke();
    }
    x.globalAlpha = 1;
  }
  function dot(s, p, other) {
    const a = px(p.lon), b = py(p.lat), big = w > 480; x.beginPath(); x.arc(a, b, big ? 11 : 9, 0, 7); x.fillStyle = s.color; x.globalAlpha = .28; x.fill(); x.globalAlpha = 1; x.beginPath(); x.arc(a, b, big ? 5.5 : 4.5, 0, 7); x.fill(); x.lineWidth = 2; x.strokeStyle = '#0c0d10'; x.stroke();
    x.font = `680 ${big ? 15 : 13}px Archivo, system-ui, sans-serif`; const long = x.measureText(s.at).width, left = a + 14 + long > w - 4, low = other && Math.abs(px(other.lon) - a) < 90 && Math.abs(py(other.lat) - b) < 20 && (other.lat > p.lat || (other.lat === p.lat && s !== STATIONS[0])); // the names never lie on each other
    x.textAlign = left ? 'right' : 'left'; x.textBaseline = 'middle'; x.lineWidth = 3.5; x.lineJoin = 'round'; x.strokeStyle = 'rgba(6,8,12,.85)'; const to = [s.at, a + (left ? -13 : 13), Math.max(10, Math.min(h - 10, b + (low ? 12 : 0)))]; x.strokeText(...to); x.fillStyle = '#fff'; x.fillText(...to);
  }
  function paintMap(t, where) {
    const r = map.clientWidth, k = Math.min(3, devicePixelRatio || 1); if (!r || !pic.day || !pic.night) return;
    if (r !== w || k !== dpr) { w = r; dpr = k; h = w * 505 / 1280; map.width = Math.round(w * k); map.height = Math.round(h * k); made = 0; } if (Math.abs(t - made) > MIN) world(t);
    x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(base, 0, 0); x.setTransform(dpr, 0, 0, dpr, 0, 0); STATIONS.forEach((s, i) => { if (where[i]) line(s, t); });
    if (spot) { x.beginPath(); x.arc(px(spot.lon), py(spot.lat), 3.5, 0, 7); x.fillStyle = '#2fb457'; x.fill(); x.lineWidth = 1.5; x.strokeStyle = '#fff'; x.stroke(); }
    [1, 0].forEach((i) => { if (where[i]) dot(STATIONS[i], where[i], where[1 - i]); });
  }
  function paint() { // every second
    const t = now(), where = STATIONS.map((s) => s.way && at(s.way, t)); if (ready && where.some((p, i) => !p || t - STATIONS[i].way.t > 15 * MIN)) { if (t - (paint.last || 0) > 5000) { paint.last = t; ways(); } }
    paintMap(t, where);
    const fast = where[0] && Math.sqrt(398600 / (6371 + where[0].km)); set($('#flown'), fast ? tr('Since you opened this page, the space station has flown {0}.', far(Math.max(1, (Date.now() - opened) / 1000 * fast))) : '');
    STATIONS.forEach((s, i) => { const p = where[i]; if (!s.box || !p || !lands) return; s.box.all.hidden = false; set(s.box.below, belowIt(s.way, t)); set(s.box.high, far(p.km)); });
  }

  /* ---------- the people ---------- */
  const TIMES = ['', tr('first flight'), tr('second flight'), tr('third flight'), tr('fourth flight'), tr('fifth flight')], from = (p) => p.of.map(([code, name]) => country(code, name)).filter(Boolean).join(', ');
  function person(p, t) {
    const n = Math.max(0, Math.floor((t - p.up) / DAY)), all = p.f > 1 && p.all ? Math.floor(p.all + (t - crew.made) / DAY) : 0;
    return el('li', '', el('time', '', nf(n), el('small', '', tr('{0?day|days}', n))), el('div', 'txt', el('b', '', p.n), el('span', '', [from(p), TIMES[p.f]].filter(Boolean).join(', ')), all > n ? el('span', '', tr('{0} {0?day|days} in space in all', all)) : ''));
  }
  function group(name, list, t, s) {
    const box = el('div', 'more crew', el('div', 'head', el('div', '', el('h2', '', name), el('p', '', tr('{0} {0?person|people}', list.length))), s ? inside(s.thing, 96, 72) : ''));
    if (s) { s.box = { all: el('dl'), below: el('dd'), high: el('dd') }; s.box.all.hidden = true; s.box.all.append(el('div', '', el('dt', '', tr('Below it right now')), s.box.below), el('div', '', el('dt', '', tr('Height')), s.box.high)); box.append(s.box.all); }
    box.append(el('ol', '', ...list.sort((a, b) => a.up - b.up).map((p) => person(p, t)))); return box;
  }
  function flight(l) { // who flies up next. Often only the month is known
    const d = new Date(l.t), sharp = /^(SEC|MIN|HR|DAY)$/.test(l.exact), form = (o) => d.toLocaleDateString(locale, { ...o, timeZone: /^(SEC|MIN|HR)$/.test(l.exact) ? undefined : 'UTC' }), month = sharp || l.exact === 'M';
    return el('li', '', el('time', '', month ? cap(form(sharp ? { day: 'numeric', month: 'short' } : { month: 'short' })) : form({ year: 'numeric' }), month ? el('small', '', form({ year: 'numeric' })) : ''), el('div', 'txt', el('b', '', l.n), el('span', '', l.who.length ? l.who.join(', ') : tr('The names are not known yet.'))));
  }
  function draw() {
    const t = now(), n = crew && crew.list.length, box = $('#live-h'); $('#live').classList.toggle('on', !!crew);
    if (!crew) return set(box, broken ? tr("The list didn't load. The page keeps trying.") : tr('Counting them.'));
    box.classList.add('many'); box.replaceChildren(el('b', '', nf(n)), ' ', el('span', '', tr('{0?person is|people are} in space right now', n)));
    const groups = STATIONS.map((s) => [s.name, crew.list.filter((p) => p.at === s.at), s]), known = STATIONS.map((s) => s.at), others = [...new Set(crew.list.map((p) => p.at).filter((a) => a && !known.includes(a)))].map((a) => [a, crew.list.filter((p) => p.at === a)]), alone = [tr('On the way or on a flight of their own'), crew.list.filter((p) => !p.at)];
    STATIONS.forEach((s) => { s.box = null; }); $('#crews').replaceChildren(...[...groups, ...others, alone].filter((g) => g[1].length).map(([name, list, s]) => group(name, list, t, s)));
    const next = crew.next.filter((l) => l.t > t - DAY).slice(0, 3); $('#up').hidden = !next.length; $('#up-l').replaceChildren(...next.map(flight)); set($('#asked'), tr('This list is from {0}, {1}.', day(crew.made, t), hm(crew.made))); paint();
  }

  /* ---------- can one see them from the place? ---------- */
  function paintSight() {
    if (!spot || !seen) return; const t = now(), p = seen.find((q) => q.end.t > t), s = p && STATIONS.find((q) => q.id === p.id);
    $('#see-s').replaceChildren(...(p ? [el('b', '', `${cap(day(p.start.t, t, true))}, ${hm(p.start.t)}`), `${s.name}. ${way(p)}, ${Math.max(1, Math.round((p.end.t - p.start.t) / MIN))}\u00a0min.`] : [tr("You can't see them from here in the next eight days.")]));
  }

  place((s) => { spot = s; passes(); paint(); }); ask(); clockOff().then((ms) => { skew = ms; if (ms) { ways(); draw(); } });
  setInterval(() => { if (!document.hidden) paint(); }, 1000); setInterval(() => { if (!document.hidden) { draw(); paintSight(); } }, 10 * MIN); addEventListener('resize', paint); if (document.fonts) document.fonts.ready.then(paint);
  document.addEventListener('visibilitychange', () => { if (document.hidden) return; paint(); if (Date.now() - asked > 30 * MIN) ask(); }); setInterval(() => { if (!document.hidden) { ask(); passes(); } }, 60 * MIN);
})();
