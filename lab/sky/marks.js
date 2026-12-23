// Markers: places anywhere on Earth. Our server watches the sky over them while their owner is away (server/p2sky.py).
import * as W from './words.js';
import { onGlobe } from './earth.js';
import { call, trouble } from './account.js';
import { tr, town, locale } from './tongue.js';

const $ = (s) => document.querySelector(s);
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const set = (e, x) => { if (e.textContent !== x) e.textContent = x; };
const draw = (n, a) => { const e = document.createElementNS('http://www.w3.org/2000/svg', n); for (const k in a) e.setAttribute(k, a[k]); return e; };

// A marker is one of the two eyes of the logo, put on a point: it keeps looking at the sky over its place.
export function pin() {
  const s = draw('svg', { viewBox: '-14 -37 28 39', class: 'pin', 'aria-hidden': 'true' }), p = draw('circle', { cx: 0, cy: -23, r: 5.7, class: 'pupil' });
  s.append(draw('path', { d: 'M-1.7 -2.800Q0 0 1.700 -2.800L10.240 -16.740A12 12 0 1 0 -10.240 -16.740Z', class: 'body' }), p);
  const look = (x, y) => { const d = Math.hypot(x, y) || 1; p.style.transform = `translate(${(x / d * 4.7).toFixed(1)}px,${(y / d * 4.7).toFixed(1)}px)`; }; look(0, -1); return { el: s, look };
}

const midnight = (t) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
const daysAgo = (t) => Math.round((midnight(Date.now()) - midnight(t)) / 864e5);
const dayName = (t) => { const k = daysAgo(t); return k <= 0 ? tr('today') : k === 1 ? tr('yesterday') : new Date(t).toLocaleDateString(locale, k < 7 ? { weekday: 'long' } : { day: 'numeric', month: 'long' }); };
const since = (t) => (daysAgo(t) <= 0 ? tr('since {0}', W.hm(t)) : tr('since {0}, {1}', dayName(t), W.hm(t)));
const planes = (n) => tr('{0} {0?plane|planes}', n);
// "23 planes and a space station pass", or only the satellites when there was nothing else
function words(n) {
  const a = []; if (n.planes) a.push(planes(n.planes)); if (n.stations) a.push(n.stations === 1 ? tr('a space station pass') : tr('{0} space station passes', n.stations));
  return a.length === 2 ? tr('{0} and {1}', ...a) : a.length ? a[0] : n.sats ? tr('{0} {0?satellite|satellites}', n.sats) : '';
}
const hours = (s) => (s < 5400 ? tr('{0} {0?minute|minutes}', Math.max(1, Math.round(s / 60))) : tr('{0} {0?hour|hours}', Math.round(s / 3600)));

// h: what the page lends to its markers (see app.js)
export function makeMarks(h) {
  const { S, keep, account, select } = h, M = { list: [], most: 5, days: 14, state: '', at: 0, draft: keep.get('draft', null), one: null }, tz = () => '?tz=' + -new Date().getTimezoneOffset();
  const token = () => account.me && account.me.token, find = (id) => M.list.find((m) => m.id === id);
  const take = (d) => { M.list = d.marks; M.most = d.most; M.days = d.days; M.state = 'ok'; M.at = Date.now(); paintList(); h.tags(); };
  const say = (t, at) => { // at: what was tapped on the card of a marker, the words come right under it
    for (const q of ['#marks-msg', '#put-msg', '#mark-msg']) { const e = $(q); if (at && q === '#mark-msg') at.after(e); set(e, t || ''); e.hidden = !t; } if (t && at) h.inSight($('#mark-msg'));
  };
  function gone(id) { M.list = M.list.filter((m) => m.id !== id); M.one = null; select(null); h.tab('places'); paintList(); h.tags(); load(); say(tr('This marker is gone. It was removed on another device.')); }

  async function load() {
    const me = account.me; if (!me) { M.list = []; M.one = null; M.state = ''; paintList(); h.tags(); return; }
    const r = await call('/now/marks' + tz(), { token: me.token }); if (!account.me || account.me.id !== me.id) return;
    if (r.ok) take(r.data); else if (r.status === 401) account.out(); else { M.state = 'off'; paintList(); }
  }
  const full = () => tr('You already have {0} markers. Remove one first.', M.most);
  async function ask(path, o, at) { // one change on the server; the answer is the new list
    const r = await call('/now/marks' + path + tz(), { ...o, token: token() }); if (r.ok) { say(''); take(r.data); return r.data; }
    if (r.status === 401) { account.out(); account.login(); } if (r.status === 404 && M.one) gone(M.one.id); else say(r.status === 409 ? full() : trouble(r, r.status === 401 ? tr('Your login has run out. Log in, then try again.') : tr("That didn't work. Try again.")), at); return null;
  }

  /* ----- a new marker: the map moves, the marker stands still in the middle ----- */
  const big = pin(); big.el.classList.add('big'); $('#pin').append(big.el);
  function begin(at) {
    say(''); if (account.me && M.list.length >= M.most) { select(null); h.tab('places'); return say(full()); }
    $('#put-n').value = ''; h.leave(); select({ kind: 'put' }); const z = h.earth().map.getZoom();
    if (at) h.flyTo({ center: [at.lon, at.lat], zoom: Math.max(z, 13), pitch: 0, duration: 1000 }); else if (z < 9) h.flyTo({ center: [S.spot.lon, S.spot.lat], zoom: S.how === 'gps' ? 14 : 10, pitch: 0, bearing: 0, duration: 1200 });
  }
  function paintPut() {
    const f = h.free(), c = h.earth().map.getCenter(), n = h.near(c.lat, c.lng); $('#pin').style.transform = `translate(${f.side + f.w / 2}px,${f.top + f.h / 2}px)`;
    set($('#put-w'), h.earth().map.getZoom() < 7 ? tr('Zoom in to find the exact place.') : n ? W.placed(n) : tr('Far away from any town.')); $('#put-n').placeholder = n ? n.name : tr('Home, school, grandma');
  }
  async function put() {
    const c = h.earth().map.getCenter(), n = h.near(c.lat, c.lng), d = { name: $('#put-n').value.trim() || (n ? n.name : tr('My marker')), lat: +c.lat.toFixed(5), lon: +(((c.lng + 540) % 360) - 180).toFixed(5) };
    $('#put-n').blur(); if (!account.me) { M.draft = d; keep.set('draft', d); h.back(); h.tab('places'); paintList(); h.tags(); return account.join({ name: d.name }); }
    const b = $('#put-go'); b.disabled = true; await plant(d); b.disabled = false;
  }
  async function plant(d) { const r = await ask('', { body: d }); if (!r) return; M.draft = null; keep.set('draft', null); const m = r.marks[r.marks.length - 1]; select({ kind: 'mark', id: m.id }, true); paintList(); }
  const drop = () => { M.draft = null; keep.set('draft', null); paintList(); h.tags(); };

  /* ----- your markers in the list of the page ----- */
  function paintList() {
    const me = account.me, ol = $('#marks-l'), d = M.draft; ol.replaceChildren(); set($('#marks-h'), M.list.length || d ? tr('Your markers') : tr('Mark a place'));
    const p = $('#marks-p'); p.hidden = !!(M.list.length || d); set(p, me && M.state === 'off' ? tr("Your markers can't be reached right now.") : tr('Put a marker on your home, your school or anywhere else on Earth. It keeps watching while you are away. When you come back, you see what flew over.'));
    const row = (name, sub, yes) => { const li = el('li'), b = el('button'), x = el('span'); b.type = 'button'; x.append(el('b', '', name), el('span', yes ? 'yes' : '', sub)); b.append(pin().el, x); li.append(b); ol.append(li); return [li, b]; };
    if (d) { const [li, b] = row(d.name, me ? tr('Not saved yet.') : tr('Create a free account to keep it.'), true), k = el('button', 'text', tr('Keep it')), x = el('button', 'text', tr('Drop it')), box = el('div', 'acts'); k.type = x.type = 'button'; b.onclick = () => h.flyTo({ center: [d.lon, d.lat], zoom: 13, duration: 1000 }); k.onclick = () => (account.me ? plant(d) : account.join({ name: d.name })); x.onclick = drop; box.append(k, x); li.append(box); }
    for (const m of M.list) { const w = words(m.new), [, b] = row(m.name, w ? `${W.cap(w)} ${since(Math.max(m.seen, m.made))}` : tr('Watching {0}', since(m.made)), !!w); b.onclick = () => select({ kind: 'mark', id: m.id }, true); }
    const nb = $('#marks-new'); set(nb, M.list.length || d ? tr('Put another marker') : tr('Put a marker')); nb.hidden = !!me && M.list.length >= M.most; $('#marks-in').hidden = !!me || !!d;
    for (const b of document.querySelectorAll('.acc')) set(b, me ? tr('Account') : tr('Log in')); paintNews();
  }
  // What happened while you were away, on top of everything else.
  function paintNews() {
    const l = M.list.filter((m) => Date.now() - Math.max(m.seen, m.made) > 20 * 60000 && words(m.new)), n = l.reduce((a, m) => ({ planes: a.planes + m.new.planes, stations: a.stations + m.new.stations, sats: a.sats + m.new.sats }), { planes: 0, stations: 0, sats: 0 }), box = $('#news'), was = box.hidden;
    box.hidden = !l.length; document.documentElement.classList.toggle('news', !!l.length); if (l.length) { set($('#news-t'), l.length === 1 ? tr('While you were away, {0} had {1} above it.', l[0].name, words(n)) : tr('While you were away, {0} of your places had {1} above them.', l.length, words(n))); $('#news-b').onclick = () => (l.length === 1 ? select({ kind: 'mark', id: l[0].id }, true) : h.tab('places')); }
    if (was !== box.hidden && h.earth()) h.pad();
  }

  /* ----- one marker ----- */
  async function open(id) {
    const m = find(id); if (!m) return select(null); say(''); M.one = { id, m, log: [], more: false, from: Math.max(m.seen, m.made), got: false }; paintMark(true); await fetchLog(id);
    if (M.one && M.one.id === id && M.one.got) { const r = await call(`/now/marks/${id}/seen${tz()}`, { method: 'POST', token: token() }); if (r.ok) take(r.data); }
  }
  async function fetchLog(id, before) {
    const r = await call(`/now/marks/${id}${tz()}${before ? '&before=' + before : ''}`, { token: token() }), o = M.one; if (!o || o.id !== id) return; if (r.status === 401) { account.out(); return select(null); } if (r.status === 404) return gone(id);
    if (!r.ok) { const t = trouble(r, tr("That didn't work. Try again.")); if (before) return say(t, $('#mark-more')); if (!o.got) o.bad = t; return paintMark(true); } if (before) say('');
    const old = before ? o.log : []; o.log = [...old, ...r.data.log]; o.more = r.data.more; if (!o.got || !before) { const first = !o.got; o.got = true; if (first) { o.new = r.data.mark.new; o.from = Math.max(r.data.mark.seen, r.data.mark.made); } o.by = r.data.mark.by; } o.bad = ''; o.at = Date.now(); paintMark(true);
  }
  function day(box, q, m, from) { // a day in numbers, and how much of it the planes could really be followed
    const all = (Math.min(Date.now(), from + 864e5) - Math.max(from, m.made)) / 1000, l = [q.planes && planes(q.planes), q.stations && tr('{0} {0?station pass|station passes}', q.stations), q.sats && tr('{0} {0?satellite|satellites} high above it', q.sats)].filter(Boolean);
    box.append(el('p', 'dim', `${l.join(', ')}.${all > 1800 && q.watched < all * .85 ? ' ' + tr('Planes could be followed for {0} of {1}.', hours(q.watched), hours(all)) : ''}`));
  }
  function planeRow(p) {
    const w = W.planeWords(p), up = p.m < 1000 ? W.nf(Math.round(p.m / 10) * 10) + ' m' : W.nf(p.m / 1000, 1) + ' km';
    return [w.title, [...(p.way ? [w.flight, tr('{0} to {1}', ...p.way.map(town))] : [tr('Flight {0}', w.flight)]), tr('{0} up', up), p.km < .7 ? tr('right over it') : tr('{0} km away', W.nf(p.km, p.km < 10 ? 1 : 0)), ...(p.way ? [] : [tr('flying {0.to}', W.wind(p.to))])].join(', ')];
  }
  const stationRow = (p) => [/^ISS/.test(p.name) ? tr('Space station') : tr('Chinese space station'), tr('{0}° up at the highest, {1} min', p.up, Math.max(1, Math.round((p.till - p.from) / 60000)))];
  function paintMark(whole) {
    const o = M.one; if (!o) return; const m = find(o.id) || o.m; set($('#mark-t'), m.name); const n = h.near(m.lat, m.lon); set($('#mark-w'), n ? W.placed(n) : `${m.lat.toFixed(3)}, ${m.lon.toFixed(3)}`); if (!whole) return;
    const e = o.new, box = $('#mark-log'), fresh = Date.now() - m.made < 20 * 60000 && !o.log.length, s = $('#mark-s'), w = o.got && !fresh ? words(e) : '';
    set(s, o.bad || (!o.got ? tr('One moment.') : fresh ? tr('It is watching from now on. Come back later and see what flew over.') : w ? `${W.cap(w)} ${since(o.from)}.` : tr('Nothing new {0}.', since(o.from)))); s.classList.toggle('yes', !!w);
    box.replaceChildren(); let last = '', ol = null;
    for (const p of o.log) {
      const d = new Date(p.t), key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (key !== last) { last = key; const q = (o.by || []).find((x) => x.day === key); box.append(el('h2', '', W.cap(dayName(p.t)))); if (q) day(box, q, m, midnight(p.t)); ol = el('ol', 'times'); box.append(ol); }
      const li = el('li'), x = el('div'), [a, b] = p.kind === 'station' ? stationRow(p) : planeRow({ ...p, hex: p.key }); x.append(el('b', '', a), el('span', '', b)); li.append(el('time', p.t > o.from ? 'yes' : '', W.hm(p.t)), x); ol.append(li);
    }
    $('#mark-more').hidden = !o.more;
  }
  function rename() {
    const o = M.one, i = $('#mark-i'), t = $('#mark-t'), b = $('#mark-name'), on = i.hidden; if (!o) return; i.hidden = !on; t.hidden = on; b.textContent = on ? tr('Save the name') : tr('Rename');
    if (on) { i.value = (find(o.id) || o.m).name; i.focus(); i.select(); } else if (i.value.trim() && i.value.trim() !== t.textContent) { set(t, i.value.trim()); ask('/' + o.id, { body: { name: i.value.trim() } }, b.parentElement).then(() => paintMark()); }
  }
  let sure = 0;
  async function remove() {
    const b = $('#mark-del'), o = M.one; if (Date.now() - sure > 5000) { sure = Date.now(); b.textContent = tr('Tap again: it goes, with everything it has seen'); setTimeout(() => { b.textContent = tr('Remove this marker'); }, 5000); return; }
    sure = 0; b.disabled = true; const r = await ask('/' + o.id, { method: 'DELETE' }, b); b.disabled = false; b.textContent = tr('Remove this marker'); if (r) h.back();
  }

  /* ----- for the map ----- */
  const all = () => [...M.list, ...(M.draft ? [{ id: 0, ...M.draft }] : [])];
  function tags() {
    return all().map((m) => ({ id: 'm' + m.id, cls: 'mark' + (S.sel && S.sel.kind === 'mark' && S.sel.id === m.id ? ' pick' : ''), a: m.name, b: m.new && m.new.planes ? tr('{0} new', m.new.planes) : '', v: () => onGlobe(m.lat, m.lon), top: 4, pic: pin }));
  }
  const where = () => all().map((m) => ({ lat: m.lat, lon: m.lon, n: m.name, pin: true }));
  function under(pt) { for (const m of all()) { const p = h.earth().at(onGlobe(m.lat, m.lon)); if (p && !p.hidden && Math.abs(p.x - pt.x) < 17 && pt.y > p.y - 36 && pt.y < p.y + 8) return m.id ? { kind: 'mark', id: m.id } : { kind: 'draft' }; } return null; }
  // Everything for the marker that was picked, and the one that is being put. shown: the picked thing changed.
  function paint(o, shown) {
    if (o.kind === 'put') return paintPut(); if (!M.one || M.one.id !== o.id || shown) { $('#mark-i').hidden = true; $('#mark-t').hidden = false; $('#mark-name').textContent = tr('Rename'); return void open(o.id); }
    paintMark(); if (M.one.at && Date.now() - M.one.at > 60000 && !document.hidden) { M.one.at = Date.now(); if (M.one.log.length <= 200) fetchLog(o.id); }
  }
  $('#marks-new').onclick = () => begin(); $('#marks-in').onclick = () => account.login();
  $('#put-x').onclick = h.back; $('#put-go').onclick = put; $('#put-n').onkeydown = (e) => { if (e.key === 'Enter' && !W.typing(e)) put(); }; $('#put-me').onclick = () => { say(''); h.exact(say); }; $('#put-find').onclick = h.openSearch;
  $('#mark-x').onclick = h.back; $('#mark-name').onclick = rename; $('#mark-i').onkeydown = (e) => { if (e.key === 'Enter' && !W.typing(e)) rename(); }; $('#mark-del').onclick = remove; $('#mark-more').onclick = async (e) => { e.target.disabled = true; await fetchLog(M.one.id, M.one.log[M.one.log.length - 1].t); e.target.disabled = false; };
  $('#mark-go').onclick = () => { const m = find(M.one.id); h.stand(m.lat, m.lon, m.name); };
  for (const b of document.querySelectorAll('.acc')) b.onclick = () => (account.me ? account.mine() : account.login());
  return {
    M, load, begin, tags, where, under, paint, owns: (o) => !!o && (o.kind === 'mark' || o.kind === 'put'), at: (o) => (o.kind === 'mark' ? find(o.id) || (M.one && M.one.m) : null), lift: (up) => $('#pin').classList.toggle('up', up),
    async changed(inside) { M.one = null; say(''); if (S.sel && S.sel.kind === 'mark') select(null); await load(); if (inside && M.draft) await plant(M.draft); },
    async all(t) { const r = await call('/now/marks' + tz(), { token: t }); if (!r.ok) return null; for (const m of r.data.marks) { m.log = []; for (let before = 0, more = true; more;) { const q = await call(`/now/marks/${m.id}${tz()}${before ? '&before=' + before : ''}`, { token: t }); if (!q.ok) return null; m.log.push(...q.data.log); more = q.data.more; before = q.data.log.length ? q.data.log[q.data.log.length - 1].t : 0; } } return r.data.marks; },
  };
}
