// Takes the tables out of the site's own modules, so that the stream names planes and satellites exactly as the site does.
import fs from 'fs';
const S = process.argv[2]; globalThis.document = { documentElement: { lang: 'en', dataset: {} }, querySelectorAll: () => [], querySelector: () => null }; globalThis.navigator ??= { userAgent: '' }; globalThis.location = { pathname: '/' }; globalThis.addEventListener = () => {}; globalThis.localStorage = { getItem: () => null, setItem() {} };
const words = fs.readFileSync(S + '/words.js', 'utf8'), things = fs.readFileSync(S + '/things.js', 'utf8'), about = fs.readFileSync(S + '/about.js', 'utf8');
const grab = (src, name) => { const i = src.search(new RegExp(`const ${name} = `)); let j = src.indexOf('=', i) + 1, d = 0, q = '', k = j; for (; ; k++) { const c = src[k]; if (q) { if (c === '\\') k++; else if (c === q) q = ''; continue; } if (c === '/' && src[k + 1] === '/') { k = src.indexOf('\n', k); continue; } if (c === '/' && '[,( '.includes(src[k - 1]) && src[k + 1] !== '/') { let b = false; for (k++; src[k] !== '/' || b; k++) { if (src[k] === '\\') k++; else if (src[k] === '[') b = true; else if (src[k] === ']') b = false; } continue; } if ('\'"`'.includes(c)) q = c; else if ('[{('.includes(c)) d++; else if (']})'.includes(c)) d--; else if (c === ';' && !d) break; } return src.slice(j, k); };
const tr = (s) => s, ev = (x) => new Function('tr', 'return (' + x + ')')(tr), rx = (l) => l.map((q) => [q[0].source, ...q.slice(1)]);
const out = {
  type: rx(ev(grab(words, 'TYPE'))), line: ev(grab(words, 'LINE')), fleet: rx(ev(grab(words, 'FLEET'))), stage: rx(ev(grab(words, 'STAGE'))),
  ticket: Object.fromEntries(/const TICKET = new Map\('([^']+)'/.exec(words)[1].split(' ').map((c) => [c.slice(0, 3), c.slice(3)])),
  sat: rx(ev(grab(things, 'SAT'))), plane: rx(ev(grab(things, 'PLANE'))), sats: ev(grab(things, 'SATS')), planes: ev(grab(things, 'PLANES')), more: rx(ev(grab(about, 'MORE'))),
};
const D = new Intl.DisplayNames(['en'], { type: 'region' }); out.land = Object.fromEntries([...new Set(fs.readFileSync(S + '/data/cities.txt', 'utf8').split('\n').map((l) => (l.split('|')[1] || '').toUpperCase()).filter((c) => /^[A-Z]{2}$/.test(c)))].map((c) => [c, D.of(c)]));
out.logo = /const LETTERS = '([^']+)'/.exec(fs.readFileSync(S + '/brand.js', 'utf8'))[1];
fs.writeFileSync(process.argv[3], JSON.stringify(out)); for (const k in out) console.log(k, Array.isArray(out[k]) ? out[k].length : Object.keys(out[k]).length);
