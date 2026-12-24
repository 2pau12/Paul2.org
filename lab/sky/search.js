// The search: satellites, planes, rockets, towns with the names people really use for them, and plain coordinates.
import { tr, lang, town as own } from './tongue.js';

const SAME = { ß: 'ss', ø: 'o', ł: 'l', đ: 'd', ı: 'i', æ: 'ae', œ: 'oe' }; // the same list is in tools/towns.py
export const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[ßøłđıæœ]/g, (c) => SAME[c]);
const loose = (s) => plain(s).replace(/[-_\s]+/g, ' ').trim();

/* ---------- towns: data/cities.txt, the largest first ---------- */
let towns = null, coming = null, failed = 0;
export const townsReady = () => !!towns;
export function loadTowns() {
  if (Date.now() - failed < 15000) return Promise.resolve();
  return coming = coming || fetch('data/cities.txt').then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.text(); }).then((text) => {
    const keys = plain(text).split('\n'), all = [];
    text.split('\n').forEach((l, i) => { const c = l.split('|'), k = keys[i].split('|'); if (c.length > 3) { const land = c[1].toUpperCase(), n = own(c[0], land); all.push({ n, en: `${c[0]}|${land}`, c: land, part: c[1] >= 'a', lat: +c[2], lon: +c[3], k: k[0], own: n === c[0] ? '' : plain(n), more: c[4] || '', also: k[4] ? ',' + k[4] : '' }); } }); towns = all;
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
  return text.includes(' ' + q) || text.includes('(' + q) || text.includes('-' + q) ? 2 : 3;
}
function findTowns(q) {
  const hit = [];
  (towns || []).forEach((t, i) => {
    let r = fits(t.k, q), as = ''; if (t.own) { const o = fits(t.own, q); if (o >= 0 && (r < 0 || o < r)) r = o; }
    if ((r < 0 || r > 1) && t.also) { const a = t.also.indexOf(',' + q); if (a >= 0) { const end = t.also.indexOf(',', a + 1); r = (end < 0 ? t.also.length : end) - a - 1 === q.length ? 0 : q.length < 4 ? 2 : 1; as = t.more.split(',')[t.also.slice(0, a + 1).split(',').length - 2]; } }
    if (r < 0 && q.length > 5) { // the end is a little different: "geneve", "bucharesti", "firenze" where the list only has "Firenz"
      const near = (k, name) => name.startsWith(k) && name.length < q.length + 2, a = q.slice(0, -1), b = q.slice(0, -2), at = t.also.indexOf(',' + a);
      if (near(a, t.k) || (at >= 0 && near(a, t.also.slice(at + 1).split(',', 1)[0])) || t.also.includes(',' + b + ',') || t.also.endsWith(',' + b)) r = 1;
    }
    if (r >= 0) hit.push({ r, i, name: as && plain(as) !== t.own ? `${t.n} (${as})` : t.n, t });
  });
  return hit.sort((a, b) => a.r - b.r || a.i - b.i);
}

/* ---------- satellites: by the name in the catalogue, the name on this page, or the number ---------- */
let book = null, of = null;
const MANY = /^(starlink|oneweb|kuiper|leo|qianfan|hulianwan|flock|lemur|jilin|yaogan|globalstar|orbcomm|iridium)/; // their names say it all
function findSats(S, q, title, skip) {
  if (of !== S.sats) { of = S.sats; book = S.sats.names.map((n, i) => { const a = loose(n), t = MANY.test(a) ? a : loose(title(i).title); return t === a ? [a] : [a, t]; }); }
  const hit = [], best = [...(S.stations || []), S.hubble], number = /^\d{3,6}$/.test(q) ? S.sats.ids.indexOf(+q) : -1, seen = new Set();
  for (let i = 0; i < S.sats.n; i++) { if (skip(i)) continue; let r = -1; for (const t of book[i]) { const k = fits(t, q); if (k >= 0 && (r < 0 || k < r)) r = k; } if (i === number) r = 0; if (r >= 0) hit.push({ r: best.includes(i) ? 0 : r, i, first: best.includes(i) || i === number, big: /^(starlink|gps|galileo|oneweb|navstar|gsat)/.test(book[i][0]), long: book[i][0].length }); }
  return hit.sort((a, b) => b.first - a.first || a.r - b.r || a.long - b.long || (book[a.i][0] < book[b.i][0] ? -1 : 1)).slice(0, 40).filter((h) => { const t = title(h.i).title; return !seen.has(t) && seen.add(t); });
}

/* ---------- the list ---------- */
// parts: what the page knows. Each row: { r: how well it fits, big: people are likely to mean it, pic, name, sub, go }
export function search(text, { S, title, skip, planes, rockets, sat, town, point, only }) {
  const at = text.trim().match(/^(-?\d{1,2}(?:[.,]\d+)?)\s*[,; ]\s*(-?\d{1,3}(?:[.,]\d+)?)$/); if (at) { const a = +at[1].replace(',', '.'), b = +at[2].replace(',', '.'); if (Math.abs(a) <= 90 && Math.abs(b) <= 180) return { list: [point(a, b)] }; }
  const look = (raw) => {
    const q = loose(raw), p = plain(raw).trim(), out = []; if (q.length < 2) return out; const short = q.length < 3 ? 1 : 3; // two letters: only beginnings
    if (!only) {
      const some = (list, most) => list.map((x) => ({ x, r: Math.min(...x.keys.map((k) => { const f = fits(loose(k || ''), q); return f < 0 ? 9 : f; }), x.way && fits(loose(x.way), q) >= 0 ? 2.5 : 9) })).filter((h) => h.r <= short).sort((a, b) => a.r - b.r).slice(0, most).forEach((h) => out.push({ r: h.r, w: 1, ...h.x.row() }));
      some(planes, 4); some(rockets, 3); // a plane that flies to Paris comes after Paris
      if (S.sats) findSats(S, /^(international|space st)/.test(q) ? loose(tr('Space station (ISS)')) : /^tiangong/.test(q) ? loose(tr('Chinese space station')) : q, title, skip).filter((h) => h.r <= short).slice(0, 6).forEach((h) => out.push({ r: h.r, w: h.first ? 0 : h.big ? 1 : 3, ...sat(h.i) }));
    }
    let n = 0; for (const h of findTowns(p)) { if (h.r > short || n >= (only ? 10 : 6) || (h.r > 1 && n > 3)) break; n++; out.push({ r: h.r, w: h.i < 400 ? 1 : 2, ...town(h.t, h.name, country(h.t.c)) }); }
    return out.map((o, i) => [o.r * 10 + o.w, i, o]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((o) => o[2]).slice(0, 14);
  };
  const list = look(text); if (list.length) return { list };
  // Nothing: a slip of the finger, or a name with another ending. Shorter and shorter until something fits.
  for (let q = text.trim(); q.length > 4;) { q = q.slice(0, -1); const close = look(q).slice(0, 6); if (close.length) return { list: close, close: true }; }
  return { list: [] };
}
