// Which texts are missing in the other languages? node tools/tongues.mjs [de|nl|fr|ro] [--list]
// The English text in the code is the key: tr('...'), word('...'), mixed('...'), and everything that stands in the pages themselves.
// It also says which translations nobody uses any more, and where a {0} got lost. --list prints the texts as a file to fill in.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { kept } from './kept.mjs';
const HERE = new URL('..', import.meta.url), read = (f) => readFileSync(new URL(f, HERE), 'utf8'), ask = process.argv.slice(2), list = ask.includes('--list');
const texts = new Map(), add = (x, where) => { if (!texts.has(x)) texts.set(x, where); };

const LITERAL = /\b(?:tr|word|mixed)\(\s*('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*")/g, OTHER = /(?<![\w.])(?:tr|word|mixed)\(\s*(?!['"])[^)\s]/g;
let bad = 0; const wrong = (...x) => { bad++; console.log(...x); };
for (const f of readdirSync(HERE).filter((f) => f.endsWith('.js') && !['tongue.js', 'start.js', 'sw.js', 'theme.js'].includes(f)).sort()) {
  const s = read(f); for (const m of s.matchAll(LITERAL)) add(Function(`return ${m[1]}`)(), f);
  for (const m of s.matchAll(OTHER)) wrong(`${f}: a text that is not written right there: ${s.slice(m.index, m.index + 60).split('\n')[0]}`);
}
const plain = (x) => x.replace(/&amp;/g, '&').replace(/&nbsp;/g, '\u00a0').replace(/&quot;/g, '"');
for (const f of ['index.html', 'confirm.html', 'calendar.html', 'lost.html', 'board/index.html', 'ceiling/index.html']) {
  const all = read(f), title = f !== 'index.html' && /<title>([^<]+)/.exec(all), s = all.slice(all.indexOf('<body')).replace(/<(script|noscript|option)\b[\s\S]*?<\/\1>/g, '');
  if (title) add(plain(title[1]), f); for (const m of s.matchAll(/>([^<]+)</g)) { const x = plain(m[1]).trim(); if (/[a-z]{2}/i.test(x)) add(x, f); } for (const m of s.matchAll(/ (?:aria-label|placeholder)="([^"]+)"/g)) add(plain(m[1]), f);
}
if (list) { let was = ''; for (const [x, f] of texts) { if (f !== was) console.log(`\n  // ${was = f}`); console.log(`  ${JSON.stringify(x)}: '',`); } process.exit(0); }

const holes = (x) => [...new Set([...x.matchAll(/\{(\d)(?!\?)/g)].map((m) => m[1]))].sort().join(), SAME = /^(#.*|[^a-z]*)$/i;
for (const l of ['de', 'nl', 'fr', 'ro']) {
  if (ask.length && !ask.includes(l)) continue; if (!existsSync(new URL(`tongues/${l}.js`, HERE))) { wrong(`${l}: there is no tongues/${l}.js`); continue; }
  const book = (await import(new URL(`tongues/${l}.js`, HERE))).default, missing = [...texts].filter(([x]) => typeof book[x] !== 'string' || !book[x]);
  for (const [x, f] of missing) wrong(`${l}: missing (${f}): ${x}`);
  const keys = [...read(`tongues/${l}.js`).matchAll(/^ {2}("(?:[^"\\]|\\.)*"): /gm)].map((m) => m[1]); for (const x of keys.filter((k, i) => keys.indexOf(k) !== i)) wrong(`${l}: this stands there twice: ${x}`);
  for (const [x, y] of Object.entries(book)) {
    if (x[0] === '@') continue; if (!texts.has(x)) { wrong(`${l}: nobody uses this: ${x}`); continue; }
    if (holes(x) !== holes(y) && !/#less$/.test(x)) wrong(`${l}: {0} and so on: ${x} -> ${y}`); if (/^\s|\s$/.test(y)) wrong(`${l}: a space too many: ${y}`);
    if (/[.!?]$/.test(x) !== /[.!?]$/.test(y)) wrong(`${l}: the full stop: ${x} -> ${y}`); if (x.split('|').length > 3 && x.split('|').length !== y.split('|').length) wrong(`${l}: the forms of the word: ${x} -> ${y}`);
    if (/[—–]\s/.test(y) && !/[—–]\s/.test(x) && !/\{\d\} – \{\d\}/.test(y)) wrong(`${l}: a dash: ${y}`);
  }
  console.log(`${l}: ${Object.keys(book).filter((x) => x[0] !== '@').length} of ${texts.size} texts, ${Object.keys(book).filter((x) => x[0] === '@').length} names`);
}
// The text pages have a file of their own in each language: the same headings, paragraphs and links in the same order, and the same day at the top.
const DAY = /(\d{1,2})\.? (?:de )?(\p{L}+) (\d{4})/u, MONTH = { January: 'Januar januari janvier ianuarie', February: 'Februar februari février februarie', March: 'März maart mars martie', April: 'April april avril aprilie', May: 'Mai mei mai mai', June: 'Juni juni juin iunie', July: 'Juli juli juillet iulie', August: 'August augustus août august', September: 'September september septembre septembrie', October: 'Oktober oktober octobre octombrie', November: 'November november novembre noiembrie', December: 'Dezember december décembre decembrie' };
for (const f of ['privacy', 'rules', 'credits', 'tv', 'projector', 'plane', 'helicopter', 'station', 'starlink', 'light', 'rocket', 'eclipse', 'astronauts', 'moon', 'beluga']) {
  const shape = (s) => [...s.slice(s.indexOf('<main>'), s.indexOf('<nav')).matchAll(/<(h1|h2|p|li|b|button|a|nav)\b/g)].map((m) => m[1]).join(' '), en = read(f + '.html'), day = DAY.exec(en);
  for (const [i, l] of ['de', 'nl', 'fr', 'ro'].entries()) {
    if (ask.length && !ask.includes(l)) continue; const at = `${l}/${f}.html`; if (!existsSync(new URL(at, HERE))) { wrong(`${at} is missing`); continue; }
    const s = read(at), d = DAY.exec(s); if (!s.includes(`<html lang="${l}"`) || !s.includes(`<b lang="${l}">`)) wrong(`${at}: its language`);
    const own = l === 'ro' && f === 'privacy' ? 2 : 0; // the Romanian one names the authority of Romania, too
    if (own ? shape(s).length !== shape(en).length + own : shape(s) !== shape(en)) wrong(`${at}: not built like the English page`);
    if (day && !(d && d[1] === day[1] && d[3] === day[3] && MONTH[day[2]].split(' ')[i] === d[2])) wrong(`${at}: another day than the English page`);
  }
}
kept(wrong); if (bad) { console.log(bad, 'to look at'); process.exit(1); }
