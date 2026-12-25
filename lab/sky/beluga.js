// "Where is the Beluga right now?" (beluga.html): where each of Airbus's whale planes is, where they flew, and how close one came to the visitor's place.
// Everything comes from two files that our server writes (whales_job in server/p2sky.py): a small one with the last days, new every minute while one is in the air, and the older flights. The distances to the place are worked out on this device.
import { $, el, set, load, place, clockOff, together } from './near.js';
(async () => {
  const [{ nf, far, high, speed, hm, day, cap }, { tr, town }, { apart }, { insist }] = await load('words', 'tongue', 'flight', 'things');
  const RAD = Math.PI / 180, MIN = 6e4, NEW = 6, CALLED = { CEG: 'Broughton' }, ROWS = 8, FONT = '620 14px Archivo, system-ui, sans-serif'; // NEW: so many belong to the kind that flies today, the others only stand here when they flew. CALLED: the factory is known by this name, not its runway
  let j = null, older = [], broken = false, asked = 0, skew = 0, spot = null, only = '', all = false, coast = null, film = null, v = null, w = 0, h = 0, dpr = 1;
  const now = () => Date.now() + skew, km = (ft) => ft * 3.048e-4, name = (c) => { const p = j.ports[c]; return p ? town(CALLED[c] || p.town, p.land) : ''; }, date = (t) => cap(day(t, now())), short = (t) => cap(day(t, now(), true));

  async function ask() {
    const take = async (n) => { const r = await fetch(`live/${n}.json`, { cache: 'no-cache' }); if (!r.ok) throw new Error(String(r.status)); return r.json(); }; asked = Date.now();
    try { const [o, b] = await Promise.all([take('beluga'), take('beluga-old').then((b) => b.flights, () => older)]); older = b; j = read({ ...o, flights: [...o.flights, ...b.filter((f) => f[1] < o.cut)] }); broken = false; v = null; } catch { broken = !j; if (broken) setTimeout(ask, 15000); }
    draw();
  }
  function read(o) { // flights, the newest first: { n: which plane, up, down (0: it is still in the air), from, to, call, way: [{ lat, lon, t, ft }] }
    const flights = o.flights.map(([n, up, down, from, to, call, v]) => ({ n, up: up * 1000, down: down * 1000, from, to, call, way: Array.from({ length: v.length / 4 }, (_, i) => ({ lat: v[i * 4] / 1000, lon: v[i * 4 + 1] / 1000, t: (up + (v[i * 4 + 2] < 0 ? -1 - v[i * 4 + 2] : v[i * 4 + 2])) * 1000, ft: v[i * 4 + 3] })) }));
    const planes = o.planes.map(([hex, reg, x], n) => ({ n, hex, reg, last: flights.find((f) => f.n === n), here: x && { call: x[0], lat: x[1], lon: x[2], ft: x[3], kt: x[4], track: x[5], fpm: x[6], t: x[7], from: x[8], to: x[9] } })).filter((p) => p.n < NEW || p.last || p.here);
    return { ...o, flights, planes };
  }
  const where = (p) => { const s = Math.max(0, Math.min(240, (now() - p.t) / 1000)) * p.kt * .000514444, a = p.track * RAD; return { lat: p.lat + s * Math.cos(a) / 111.195, lon: p.lon + s * Math.sin(a) / 111.195 / Math.cos(p.lat * RAD) }; }; // it flies on between two signals
  const long = (way) => way.reduce((s, p, i) => (i ? s + apart(way[i - 1].lat, way[i - 1].lon, p.lat, p.lon) : 0), 0), route = (a, b) => (name(a) && name(b) ? tr('{0} to {1}', name(a), name(b)) : name(a) ? tr('from {0}', name(a)) : name(b) ? tr('to {0}', name(b)) : '');
  const mix = (p, q, s) => ({ lat: p.lat + (q.lat - p.lat) * s, lon: p.lon + (q.lon - p.lon) * s, t: p.t + (q.t - p.t) * s, ft: p.ft + (q.ft - p.ft) * s });
  function nearest(way, o) { // where a way comes closest to a place: { km, lat, lon, t, ft, i: behind which of its points }
    let best = null; const c = Math.cos(o.lat * RAD), at = (p) => [(p.lon - o.lon) * 111.195 * c, (p.lat - o.lat) * 111.195];
    way.forEach((q, i) => { const p = way[Math.max(0, i - 1)], [ax, ay] = at(p), [bx, by] = at(q), dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, s = l ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l)) : 0, d = Math.hypot(ax + dx * s, ay + dy * s); if (!best || d < best.d) best = { ...mix(p, q, s), d, i }; });
    return best && { ...best, km: apart(o.lat, o.lon, best.lat, best.lon) };
  }
  function lands(p) { // when it should be there: it takes as long as the last time
    const f = p.last && !p.last.down ? p.last : null, same = f && j.flights.filter((q) => q.down && q.from === p.here.from && q.to === p.here.to).map((q) => q.down - q.up).sort((a, b) => a - b); if (!same || !same.length) return 0; const t = f.up + same[same.length >> 1]; return t > now() + 2 * MIN ? t : 0;
  }
  // The way it will probably take from here on: that of the earlier flight on this route which fits best so far. Tried on 44 real flights: where that way came closer than 30 km to a town, 9 of 10 passed it within 50 km, mostly 2 minutes off.
  // like: false = there is no such flight, it is only a straight line to the place where it's going
  function ahead(p, q) {
    const goal = j.ports[p.here.to]; if (!goal) return null; const been = [q, ...(p.last && !p.last.down ? p.last.way.slice(-4) : [])], dist = (o) => apart(o.lat, o.lon, goal.lat, goal.lon), go = dist(q);
    const f = j.flights.filter((o) => o.down && o.from === p.here.from && o.to === p.here.to && o.way.length > 3).map((o) => [o, been.reduce((s, b) => s + nearest(o.way, b).km, 0)]).sort((a, b) => a[1] - b[1])[0], like = !!f && nearest(f[0].way, q).km < 40;
    const way = [q, ...(like ? f[0].way.filter((o) => dist(o) < go - 15) : []), goal], all = long(way), end = lands(p) || now() + all / Math.max(400, p.here.kt * 1.852) * 36e5; let s = 0;
    return { like, way: way.map((o, i) => { if (i) s += apart(way[i - 1].lat, way[i - 1].lon, o.lat, o.lon); return { lat: o.lat, lon: o.lon, ft: 0, t: now() + (end - now()) * (all ? s / all : 0) }; }) };
  }

  /* ---------- the map ---------- */
  const map = $('#ways'), x = map.getContext('2d'), ground = document.createElement('canvas'), merc = (lat) => Math.log(Math.tan(Math.PI / 4 + lat * RAD / 2)) / RAD, whale = ['whale-side', 'whale-old'].map((n) => { const im = new Image(); insist(im, `art/${n}.webp`); im.onload = () => paint(); return im; }), face = (n) => whale[n < NEW ? 0 : 1];
  (function outlines() { fetch('data/west.json').then((r) => r.json()).then((o) => { coast = o.rings.map((r) => { let a = 0, b = 0; const out = []; for (let i = 0; i < r.length; i += 2) { a += r[i]; b += r[i + 1]; out.push([a / 100, merc(b / 100)]); } return out; }); v = null; paint(); }, () => setTimeout(outlines, 8000)); })();
  function view(flying) { // everything they flew over, with room for the names
    const l = [...['TLS', 'XFW', 'CEG', 'SNR'].map((c) => j.ports[c]).filter(Boolean), ...j.flights.flatMap((f) => [j.ports[f.from], j.ports[f.to], ...f.way]).filter(Boolean), ...flying]; if (l.length < 2) l.push({ lat: 43.63, lon: 1.36 }, { lat: 53.53, lon: 9.84 });
    let [x0, x1, y0, y1] = [180, -180, 99, -99]; for (const p of l) { const m = merc(p.lat); x0 = Math.min(x0, p.lon); x1 = Math.max(x1, p.lon); y0 = Math.min(y0, m); y1 = Math.max(y1, m); }
    const k = Math.min((w - 90) / Math.max(4, x1 - x0), (h - 70) / Math.max(4, y1 - y0)), my = (m) => h / 2 - 6 - (m - (y0 + y1) / 2) * k; v = { x: (lon) => w / 2 + (lon - (x0 + x1) / 2) * k, y: (lat) => my(merc(lat)), my, over: null };
    // the places, the busiest first. Each name looks for a side where nothing stands yet, with room for a whale below it
    const count = {}; for (const f of j.flights) for (const c of [f.from, f.to]) if (j.ports[c]) count[c] = (count[c] || 0) + 1; v.spots = Object.keys(count).sort((a, b) => count[b] - count[a]).map((c) => ({ c, text: name(c), a: v.x(j.ports[c].lon), b: v.y(j.ports[c].lat) })); const boxes = v.spots.map((s) => [s.a - 4, s.b - 4, 8, 8]); x.setTransform(1, 0, 0, 1, 0, 0); x.font = FONT;
    for (const s of v.spots) {
      const W = s.W = Math.max(x.measureText(s.text).width, 52), H = 31, free = ([p, q]) => (p < 6 || q < 4 || p + W > w - 6 || q + H > h - 4 ? 1e4 : 0) + boxes.reduce((sum, [e, f, m, i]) => sum + Math.max(0, Math.min(p + W + 3, e + m) - Math.max(p - 3, e)) * Math.max(0, Math.min(q + H + 1, f + i) - Math.max(q - 1, f)), 0);
      [s.p, s.q] = [[s.a + 9, s.b - 8], [s.a - 9 - W, s.b - 8], [s.a - W / 2, s.b + 8], [s.a - W / 2, s.b - 9 - H], [s.a + 7, s.b + 5], [s.a - 7 - W, s.b + 5], [s.a + 7, s.b - 5 - H], [s.a - 7 - W, s.b - 5 - H]].map((p) => [p, free(p)]).reduce((m, p) => (p[1] < m[1] ? p : m))[0]; boxes.push([s.p, s.q, W, H]);
    }
  }
  function line(g, pts) { g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](v.x(p.lon), v.y(p.lat))); g.stroke(); }
  function under(done) { // the land and the ways of the flights that are over. After forty days there are hundreds of them, so each one is painted only once
    const g = ground.getContext('2d');
    if (!v.over || done.length < v.over.size) {
      ground.width = map.width; ground.height = map.height; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#07080a'; g.fillRect(0, 0, w, h); g.lineJoin = g.lineCap = 'round'; v.over = new Set();
      if (coast) { g.beginPath(); for (const ring of coast) { ring.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](v.x(p[0]), v.my(p[1]))); g.closePath(); } g.fillStyle = '#1d2025'; g.fill(); g.lineWidth = 1; g.strokeStyle = '#31353c'; g.stroke(); }
      g.lineWidth = 1.4; g.strokeStyle = '#fff'; g.globalAlpha = Math.max(.12, Math.min(.4, 9 / Math.max(1, j.flights.length)));
    }
    for (const f of done) if (!v.over.has(f)) { v.over.add(f); line(g, f.way); }
  }
  const cut = {}; // each whale with its dark rim, ready to be put down: in two sizes, looking to either side
  function swim(n, cx, cy, size, left) {
    const im = face(n), id = [whale.indexOf(im), size, left, dpr].join(); if (!im.complete || !im.naturalWidth) return; const W = size + 16, H = size * im.naturalHeight / im.naturalWidth + 16, at = (p) => Math.round(p * dpr) / dpr;
    if (!cut[id]) { const c = cut[id] = document.createElement('canvas'), g = c.getContext('2d'); c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); g.scale(c.width / W, c.height / H); g.translate(W / 2, H / 2); if (left) g.scale(-1, 1); g.shadowColor = '#07080a'; g.shadowBlur = 5 * dpr; g.drawImage(im, -size / 2, 8 - H / 2, size, H - 16); }
    x.drawImage(cut[id], at(cx - W / 2), at(cy - H / 2), W, H);
  }
  function paint() {
    const r = map.clientWidth, k = Math.min(3, devicePixelRatio || 1); if (!r || !j) return; if (r !== w || k !== dpr || h !== map.clientHeight) { w = r; h = map.clientHeight; dpr = k; map.width = Math.round(w * k); map.height = Math.round(h * k); v = null; }
    const T = film ? film.t : now(), last = (n) => j.flights.find((f) => f.n === n && f.down && f.down <= T); // film: an earlier day once more, otherwise right now
    const flying = film ? j.flights.filter((f) => f.up <= T && f.down > T && f.way.length > 1).map((f) => { const i = Math.max(1, f.way.findIndex((p) => p.t > T)), p = f.way[i - 1], q = f.way[i], o = mix(p, q, Math.max(0, Math.min(1, (T - p.t) / Math.max(1, q.t - p.t)))); return { ...o, n: f.n, left: q.lon < p.lon, was: [...f.way.slice(0, i), o] }; })
      : j.planes.filter((p) => p.here).map((p) => { const q = where(p.here); return { ...q, n: p.n, left: Math.sin(p.here.track * RAD) < 0, was: p.last && !p.last.down ? [...p.last.way.filter((o) => o.t < p.here.t), q] : [], next: (ahead(p, q) || {}).way }; });
    if (!v) view(flying); const done = j.flights.filter((f) => f.down && f.down <= T); if (!v.over || v.over.size !== done.length) under(done); x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(ground, 0, 0); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.lineJoin = x.lineCap = 'round';
    x.strokeStyle = '#ffc629'; for (const q of flying) { x.lineWidth = 2.4; line(x, q.was); if (q.next) { x.lineWidth = 1.6; x.setLineDash([1, 6]); line(x, q.next); x.setLineDash([]); } }
    if (spot) { const a = v.x(spot.lon), b = v.y(spot.lat); if (a > 4 && a < w - 4 && b > 4 && b < h - 4) { x.beginPath(); x.arc(a, b, 4, 0, 7); x.fillStyle = '#2fb457'; x.fill(); x.lineWidth = 1.5; x.strokeStyle = '#fff'; x.stroke(); } }
    const home = {}; for (const p of j.planes) { const f = flying.some((q) => q.n === p.n) ? null : last(p.n); if (f && j.ports[f.to]) (home[f.to] = home[f.to] || []).push(p.n); }
    x.font = FONT; x.textBaseline = 'top'; x.textAlign = 'left'; const write = (t, a, b) => { x.lineWidth = 4; x.strokeStyle = 'rgba(7,8,10,.85)'; x.strokeText(t, a, b); x.fillStyle = '#fff'; x.fillText(t, a, b); };
    for (const s of v.spots) { // below each name stand those on the ground: one whale, and how many
      x.beginPath(); x.arc(s.a, s.b, 3.4, 0, 7); x.fillStyle = '#fff'; x.fill(); x.lineWidth = 2; x.strokeStyle = '#07080a'; x.stroke(); const right = s.p + s.W < s.a; write(s.text, right ? s.p + s.W - x.measureText(s.text).width : s.p, s.q);
      const l = home[s.c]; if (l) { const n = l.length > 1 ? nf(l.length) : '', u = 38 + (n ? 5 + x.measureText(n).width : 0), c = right ? s.p + s.W - u : s.p; swim(Math.min(...l), c + 19, s.q + 24, 38, false); if (n) write(n, c + 43, s.q + 17); }
    }
    for (const q of flying) swim(q.n, v.x(q.lon), v.y(q.lat), 60, q.left);
    if (film) { const t = `${cap(day(T, now(), true))}, ${hm(T)}`; x.font = '680 15px Archivo, system-ui, sans-serif'; const W = x.measureText(t).width; x.fillStyle = '#ffc629'; x.fillRect(w - W - 32, h - 40, W + 20, 28); x.fillStyle = '#0f1012'; x.fillText(t, w - W - 22, h - 33.5); tell(flying.length, T); }
  }
  // While it plays the heading counts along. The box above the map keeps its height, so that nothing below it moves
  function tell(n, t) { const d = day(t, now()); if (film.told === n + d) return; film.told = n + d; set($('#live-h'), n ? tr('{0} {0?Beluga|Belugas} in the air', n) : tr('No Beluga in the air')); set($('#live-s'), together(tr('{0}, in fast motion', cap(d)))); hold(); }
  function hold() { const e = $('#told'); e.style.minHeight = Math.max(parseFloat(e.style.minHeight) || 0, e.getBoundingClientRect().height) + 'px'; }
  /* Their last flights once more: the newest ten or so, in about half a minute. The time runs over the nights in a moment. beluga.html#watch begins with it when none is in the air */
  function play() {
    const l = j.flights.filter((f) => f.down && f.way.length > 1), first = l[Math.min(l.length - 1, 11)], up = (t) => l.some((f) => f.up - 5 * MIN <= t && f.down + 5 * MIN > t); let from = new Date(first.up).setHours(0, 0, 0, 0); from = Math.min(...l.filter((f) => f.up >= from).map((f) => f.up)) - 10 * MIN; const to = l[0].down + 20 * MIN;
    let air = 0; for (let t = from; t < to; t += 5 * MIN) if (up(t)) air += 5 * MIN; const pace = air / 28e3; let before = 0; hold(); film = { t: from }; draw();
    requestAnimationFrame(function step(ms) { if (!film) return; const d = before ? Math.min(100, ms - before) : 0; before = ms; film.t += d * pace * (up(film.t) ? 1 : 14); if (film.t >= to) { film = null; return draw(); } paint(); requestAnimationFrame(step); });
  }

  const seen = () => $('#ways').scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); // the button stands above the map: as far down as needed to see all of it

  /* ---------- the words ---------- */
  function row(p) {
    const f = p.last, e = p.here, title = (t) => el('b', '', t), box = el('div', 'txt'), say = (t) => { if (t) box.append(el('span', '', together(t))); };
    const old = p.n >= NEW ? tr('One of the older kind, BelugaST') : '';
    if (e) { const t = lands(p); box.append(title(cap(route(e.from, e.to) || tr('in the air')))); say(p.reg + (f && !f.down ? ', ' + tr('since {0}', hm(f.up)) : '')); p.at = el('span'); box.append(p.at); if (t) say(tr('It should land at about {0}.', hm(Math.round(t / 3e5) * 3e5))); say(old); const a = el('a', '', tr('Show it on the map')); a.href = './?flight=' + encodeURIComponent(p.reg); box.append(a); }
    else if (f) { box.append(title(name(f.to) ? tr('In {0}', name(f.to)) : tr('On the ground# a plane'))); say(cap(tr('since {0}, {1}', day(f.down, now(), true), hm(f.down)))); say([p.reg, name(f.from) && tr('from {0}', name(f.from))].filter(Boolean).join(', ')); say(old); }
    else { box.append(title(tr('On the ground# a plane'))); say(cap(tr('at least since {0}', day(Date.parse(j.since + 'T12:00Z'), now())))); say(p.reg); }
    const im = el('img'); im.src = face(p.n).src; im.width = 104; im.height = 30; im.alt = ''; return el('li', e ? 'on' : '', el('div', 'pic', im), box);
  }
  const lasted = (ms) => { const m = Math.round(ms / MIN); return m < 60 ? tr('{0} min', m) : tr('{0} h {1} min', Math.floor(m / 60), m % 60); };
  const flown = (f) => el('li', '', el('time', '', hm(f.up), el('small', '', short(f.up))), el('div', 'txt', el('b', '', cap(route(f.from, f.to) || tr('Unknown'))), el('span', '', together([j.planes.find((p) => p.n === f.n).reg, f.down ? lasted(f.down - f.up) : tr('in the air')].join(', ')))));
  function moving() { for (const p of j.planes) if (p.here && p.at) set(p.at, together(`${high(km(p.here.ft))}, ${speed(p.here.kt * 1.852, 5)}`)); }
  function draw() {
    const head = $('#live-h'), sub = $('#live-s'); $('#live').classList.toggle('on', !!j); if (!j) return set(head, broken ? tr("The list didn't load. The page keeps trying.") : tr('Looking for them.'));
    const up = j.planes.filter((p) => p.here), last = j.flights.find((f) => f.down && name(f.to)), count = j.flights.length, sum = j.flights.reduce((s, f) => s + long(f.way), 0), since = j.since && day(Date.parse(j.since + 'T12:00Z'), now());
    if (!film) { $('#told').style.minHeight = ''; set(head, up.length ? tr('{0} {0?Beluga is|Belugas are} in the air right now', up.length) : tr('No Beluga is in the air right now')); set(sub, together(up.length > 2 ? '' : up.length ? up.map((p) => route(p.here.from, p.here.to)).filter(Boolean).map((r) => cap(r) + '.').join(' ') : last ? tr('The last one landed in {0}: {1}, {2}.', name(last.to), day(last.down, now()), hm(last.down)) : '')); }
    set($('#flown'), count ? together(tr('{0} {0?flight|flights} since {1}, {2} in all.', count, since, far(sum)) + (sum > 42100 ? ' ' + tr('That is {0} times around the Earth.', nf(sum / 40075, 1)) : '')) : '');
    $('#whales').replaceChildren(...[...up, ...j.planes.filter((p) => !p.here).sort((a, b) => (b.last ? b.last.down : 0) - (a.last ? a.last.down : 0))].map(row)); const l = j.flights; $('#then').hidden = !l.length; $('#flown-l').replaceChildren(...l.slice(0, all ? 200 : ROWS).map(flown)); const b = $('#more-b'); b.hidden = all || l.length <= ROWS; set(b, tr('Show all {0} flights', nf(Math.min(200, l.length)))); b.onclick = () => { all = true; draw(); }; const again = $('#again'); again.hidden = !!up.length || count < 3; again.classList.toggle('on', !!film); set(again, film ? tr('Stop') : tr('Watch their last flights')); again.onclick = () => { if (film) { film = null; draw(); } else { play(); seen(); } };
    set($('#asked'), tr('Last look: {0}.', hm(j.looked))); near(); moving(); paint();
  }
  function near() {
    if (!spot || !j) return; const l = j.flights.filter((f) => f.way.length).map((f) => ({ ...nearest(f.way, spot), f })).sort((a, b) => a.km - b.km), c = l[0], n = l.filter((q) => q.km < 50).length, list = $('#live-l'), box = $('#see-s'), out = []; if (!c) { set(box, ''); return list.replaceChildren(); }
    for (const p of j.planes) if (p.here) { // the one that is close right now, or comes soon
      const q = where(p.here), d = apart(spot.lat, spot.lon, q.lat, q.lon), a = ahead(p, q), e = a && a.like && nearest(a.way, spot); if (e && e.km < 30 && e.t > now() + 3 * MIN) out.push(tr('If it flies like last time, {0} comes close at about {1}.', p.reg, hm(Math.round(e.t / 3e5) * 3e5))); else if (d < 80) out.push(tr('{0} is {1} away right now.', p.reg, far(Math.max(1, Math.round(d)))));
    }
    const when = [day(c.t, now()), hm(c.t)], near = far(Math.max(1, Math.round(c.km))), text = c.km > 300 ? tr('None came close: the nearest one was still {0} away. They fly between factories in western Europe.', far(Math.round(c.km / 10) * 10)) : [only ? tr('The closest one passed {0} from {1}: {2}, {3}, {4} up.', near, only, ...when, high(km(c.ft))) : tr('The closest one passed {0} from you: {1}, {2}, {3} up.', near, ...when, high(km(c.ft))), n > 1 ? tr('{0} {0?flight|flights} came closer than {1}.', n, far(50)) : ''].filter(Boolean).join(' ');
    box.replaceChildren(...out.map((t) => el('b', '', together(t))), together(text));
    list.replaceChildren(...(c.km > 300 ? [] : l.slice(1, 5).filter((q) => q.km < 100)).map((q) => el('li', '', el('time', '', hm(q.t), el('small', '', short(q.t))), el('div', 'txt', el('b', '', together(tr('{0} away', far(Math.max(1, Math.round(q.km)))))), el('span', '', together([route(q.f.from, q.f.to), high(km(q.ft))].filter(Boolean).join(', ')))))));
  }

  place((s, t) => { spot = s; only = t; if (j) { near(); paint(); } }); ask().then(() => { if (location.hash === '#watch' && !$('#again').hidden) { play(); seen(); } }); clockOff().then((ms) => { skew = ms; if (ms && j) draw(); });
  setInterval(() => { if (!document.hidden && !film && j && j.planes.some((p) => p.here)) paint(); }, 1000); setInterval(() => { if (!document.hidden && j && j.planes.some((p) => p.here)) near(); }, 2e4); setInterval(() => { if (!document.hidden && !film && j && Date.now() - asked > (j.planes.some((p) => p.here) ? 58e3 : 18e4)) ask(); }, 5000);
  addEventListener('resize', paint); if (document.fonts) document.fonts.ready.then(() => { v = null; paint(); }); document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - asked > 55e3) ask(); });
})();
