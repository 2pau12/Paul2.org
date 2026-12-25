// The search: satellites, planes, rockets, towns with the names people really use for them, and plain coordinates.
import { tr, lang, town as own } from './tongue.js';

const SAME = { ß: 'ss', ø: 'o', ł: 'l', đ: 'd', ı: 'i', æ: 'ae', œ: 'oe' }; // the same list is in tools/towns.py
export const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[ßøłđıæœ]/g, (c) => SAME[c]);
// As people type it: "cluj napoca" and "Cluj-Napoca" are the same, "st gallen" and "St. Gallen" too, and an iPhone writes its own apostrophe.
const soft = (s) => plain(s).replace(/[-_ ]+/g, ' ').replace(/\./g, '').replace(/[’‘ʼ`´]/g, "'"), loose = (s) => soft(s.replace(/\s+/g, ' ')).trim();
const same = (s) => s, tight = (s) => s.replace(/[ ']/g, ''); // tight: written together or apart, "newyork", "my name is jeff", "star link"

/* ---------- towns: data/cities.txt, the largest first ---------- */
let towns = null, coming = null, failed = 0;
export const townsReady = () => !!towns;
export function loadTowns() {
  if (Date.now() - failed < 15000) return Promise.resolve();
  return coming = coming || fetch('data/cities.txt').then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.text(); }).then((text) => {
    const keys = soft(text).split('\n'), all = [];
    text.split('\n').forEach((l, i) => { const c = l.split('|'), k = keys[i].split('|'); if (c.length > 3) { const land = c[1].toUpperCase(), n = own(c[0], land), st = k[0].replace(/^(saint|sankt|sint) /, 'st '), saint = st === k[0] ? st.replace(/^st /, 'saint ') : st; all.push({ n, en: `${c[0]}|${land}`, c: land, part: c[1] >= 'a', lat: +c[2], lon: +c[3], k: k[0], own: n === c[0] ? '' : loose(n), more: c[4] || '', also: (k[4] ? ',' + k[4] : '') + (saint === k[0] ? '' : ',' + saint) }); } }); towns = all; // "st gallen" is Sankt Gallen, "saint louis" St. Louis
  }).catch(() => { coming = null; failed = Date.now(); }); // a little later it tries again
}
const names = (() => { try { return new Intl.DisplayNames([lang], { type: 'region' }); } catch { return null; } })(), country = (c) => (names ? names.of(c) : c);
// The town a place belongs to, for people who don't read coordinates. null: not known yet.
export function townAt(lat, lon) {
  if (!towns) return null; let b = null; const k = Math.cos(lat * Math.PI / 180);
  for (const t of towns) { const y = t.lat - lat; if (t.part || y > .45 || y < -.45) continue; const x = ((t.lon - lon + 540) % 360 - 180) * k, d = x * x + y * y; if (d < .16 && (!b || d < b.d)) b = { d, t }; }
  return b && { name: b.t.n, en: b.t.en, country: country(b.t.c), km: Math.sqrt(b.d) * 111.2 };
}
// How well something fits: 0 exactly, 1 it starts like this, 2 one of its words does, 3 somewhere inside, -1 not at all
function fits(text, q) {
  const k = text.indexOf(q); if (k === 0) return text.length === q.length ? 0 : 1;
  if (k < 0) return q.includes(' ') && q.split(' ').every((w) => text.startsWith(w) || text.includes(' ' + w)) ? 2 : -1; // "gps 46" finds "GPS satellite 46"
  return text.includes(' ' + q) || text.includes('(' + q) ? 2 : 3;
}
function findTowns(q, T) { // T: how both sides are compared, same or tight
  const hit = [];
  (towns || []).forEach((t, i) => {
    let r = fits(T(t.k), q), as = ''; if (t.own) { const o = fits(T(t.own), q); if (o >= 0 && (r < 0 || o < r)) r = o; }
    if ((r < 0 || r > 1) && t.also) { const l = T(t.also), a = l.indexOf(',' + q); if (a >= 0) { const end = l.indexOf(',', a + 1); r = (end < 0 ? l.length : end) - a - 1 === q.length ? 0 : q.length < 4 ? 2 : 1; as = t.more.split(',')[l.slice(0, a + 1).split(',').length - 2]; } }
    if (r < 0 && q.length > 5 && T === same) { // the end is a little different: "geneve", "bucharesti", "firenze" where the list only has "Firenz"
      const near = (k, name) => name.startsWith(k) && name.length < q.length + 2, a = q.slice(0, -1), b = q.slice(0, -2), at = t.also.indexOf(',' + a);
      if (near(a, t.k) || (at >= 0 && near(a, t.also.slice(at + 1).split(',', 1)[0])) || t.also.includes(',' + b + ',') || t.also.endsWith(',' + b)) r = 1;
    }
    if (r >= 0) hit.push({ r, i, name: as && loose(as) !== t.own ? `${t.n} (${as})` : t.n, t });
  });
  return hit.sort((a, b) => a.r - b.r || a.i - b.i);
}

/* ---------- satellites: by the name in the catalogue, the name on this page, or the number ---------- */
let book = null, of = null;
// What people call them, by number. At Spire the staff may choose the names, and somebody wrote ketchup without the t.
const CALLED = { 60471: ['ketchup', 'tomato ketchup', 'tomato'], 62712: ['jeff'], 63355: ['spicy'] };
const meant = (q) => (/^(international|space ?st)/.test(q) ? loose(tr('Space station (ISS)')) : /^tiangong/.test(q) ? loose(tr('Chinese space station')) : q);
const MANY = /^(starlink|oneweb|kuiper|leo|qianfan|hulianwan|flock|lemur|jilin|yaogan|globalstar|orbcomm|iridium)/; // their names say it all
function findSats(S, q, title, skip, T) {
  if (of !== S.sats) { of = S.sats; book = S.sats.names.map((n, i) => { const a = loose(n), t = MANY.test(a) ? a : loose(title(i).title), more = CALLED[S.sats.ids[i]] || []; return t === a ? [a, ...more] : [a, t, ...more]; }); }
  const hit = [], best = [...(S.stations || []), S.hubble], number = /^\d{3,6}$/.test(q) ? S.sats.ids.indexOf(+q) : -1, seen = new Set();
  for (let i = 0; i < S.sats.n; i++) { if (skip(i)) continue; let r = -1; for (const t of book[i]) { const k = fits(T(t), q); if (k >= 0 && (r < 0 || k < r)) r = k; } if (i === number) r = 0; if (r >= 0) hit.push({ r: best.includes(i) ? 0 : r, i, first: best.includes(i) || i === number, big: /^(starlink|gps|galileo|oneweb|navstar|gsat)/.test(book[i][0]), long: book[i][0].length }); }
  return hit.sort((a, b) => b.first - a.first || a.r - b.r || a.long - b.long || (book[a.i][0] < book[b.i][0] ? -1 : 1)).slice(0, 40).filter((h) => { const t = title(h.i).title; return !seen.has(t) && seen.add(t); });
}

// "gps", "starlink satellites", "satellites gps": all of a family are meant, not a certain one. family() of app.js knows them.
const all = (q, family) => family && family(q.replace(/^satel\w* /, '').replace(/ s(a(t\w*)?)?$/, ''));

// The one satellite that a link names, as in oradaro.com/?find=mynameisjeff. -1: none is called that.
export function satNamed(text, { S, title, skip, family }) {
  const f = all(loose(text), family); if (f && f.list.length) return f.list[0];
  for (const T of [same, tight]) { const q = T(meant(loose(text))), h = q.length > 2 && findSats(S, q, title, skip, T)[0]; if (h) return h.i; }
  return -1;
}

/* ---------- the list ---------- */
// parts: what the page knows. Each row: { r: how well it fits, big: people are likely to mean it, pic, name, sub, go }
export function search(text, { S, title, skip, family, planes, rockets, sat, town, point, only }) {
  const at = text.trim().match(/^(-?\d{1,2}(?:[.,]\d+)?)\s*[,; ]\s*(-?\d{1,3}(?:[.,]\d+)?)$/); if (at) { const a = +at[1].replace(',', '.'), b = +at[2].replace(',', '.'); if (Math.abs(a) <= 90 && Math.abs(b) <= 180) return { list: [point(a, b)] }; }
  let note = ''; const look = (raw, T = same) => {
    const q = T(loose(raw)), out = [], many = !only && S.sats && all(q, family); note = many ? many.note : ''; if (q.length < (T === same ? 2 : 4)) return out; const short = q.length < 3 ? 1 : 3; // two letters: only beginnings
    if (!only) {
      const some = (list, most) => list.map((x) => ({ x, r: Math.min(...x.keys.map((k) => { const f = fits(T(loose(k || '')), q); return f < 0 ? 9 : f; }), x.way && fits(T(loose(x.way)), q) >= 0 ? 2.5 : 9) })).filter((h) => h.r <= short).sort((a, b) => a.r - b.r).slice(0, most).forEach((h) => out.push({ r: h.r, w: 1, ...h.x.row() }));
      some(planes, 4); some(rockets, 3); // a plane that flies to Paris comes after Paris
      if (many) many.list.forEach((i) => out.push({ r: 0, w: 0, ...sat(i, true) })); else if (S.sats) findSats(S, T(meant(q)), title, skip, T).filter((h) => h.r <= short).slice(0, 6).forEach((h) => out.push({ r: h.r, w: h.first ? 0 : h.big ? 1 : 3, ...sat(h.i) }));
    }
    let n = 0; for (const h of findTowns(q, T)) { if (h.r > short || n >= (only ? 10 : 6) || (h.r > 1 && n > 3)) break; n++; out.push({ r: h.r, w: h.i < 400 ? 1 : 2, ...town(h.t, h.name, country(h.t.c)) }); }
    return out.map((o, i) => [o.r * 10 + o.w, i, o]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((o) => o[2]).slice(0, many ? 24 : 14);
  };
  let list = look(text); if (!list.length || list[0].r > 2) { const l = look(text, tight); if (l.length && (!list.length || l[0].r < 2)) list = l; } if (list.length) return { list, note }; // "laquila" is L'Aquila before it is a piece of Villaquilambre
  // Nothing: a slip of the finger, or a name with another ending. Shorter and shorter until something fits.
  for (let q = text.trim(); q.length > 4;) { q = q.slice(0, -1); const close = look(q).slice(0, 6); if (close.length) return { list: close, close: true }; }
  return { list: [] };
}
