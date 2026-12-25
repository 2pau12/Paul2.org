// The board and its other look, the sky, have to run on televisions from 2020 on and on old iPads. Their browsers are old (Chromium 68 and up, Safari 12) and one new word anywhere leaves the whole screen black.
// This walks through everything the two pages load and says where one slipped in: node --expose-internals lab/sky/tools/tv.mjs
import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
import { kept } from './kept.mjs';
const HERE = new URL('..', import.meta.url), read = (f) => readFileSync(new URL(f, HERE), 'utf8'), { parse, tokenizer } = createRequire(import.meta.url)('internal/deps/acorn/acorn/dist/acorn');
let bad = 0; const wrong = (...x) => { bad++; console.log(...x); }, lineOf = (s, i) => s.slice(0, i).split('\n').length;

// Words that came later than those browsers (theme.js adds globalThis). A line that checks for them first is fine, like: if (!Array.prototype.at) ...
const LATE = /\.(at|flat|flatMap|replaceAll|matchAll|findLast|findLastIndex|toSorted|toReversed|toSpliced|replaceChildren|allSettled|any|hasOwn|fromEntries|randomUUID|checkVisibility)\s*\(|\b(structuredClone|queueMicrotask|OffscreenCanvas|DecompressionStream|ResizeObserver)\b/g;
const seen = new Map(), todo = []; for (const f of ['board/index.html', 'ceiling/index.html']) for (const m of [...read(f).matchAll(/<script[^>]*\bsrc="([^"]+)"/g), ...read(f).matchAll(/data-run="([^"]+)"/g)]) todo.push([m[1], f]);
for (const l of ['de', 'nl', 'fr', 'ro']) todo.push([`tongues/${l}.js`, 'start.js']);
todo.push(['small.js', 'small.html']); for (const m of read('small.js').matchAll(/\bget\(('[^)]*')\)/g)) for (const n of m[1].matchAll(/'(\w+)'/g)) todo.push([n[1] + '.js', 'small.js']); // the small map on other people's websites: their visitors have old phones, too
while (todo.length) {
  const [f, by] = todo.shift(); if (seen.has(f)) continue; seen.set(f, by); if (!existsSync(new URL(f, HERE))) { wrong(`${by} loads ${f}, which isn't there`); continue; }
  const s = read(f).replace(/\bimport(?=\(|\.meta)/g, 'imporT'); // import() and import.meta are old enough (Chromium 64, Safari 11.1), but this reader counts them among the newer words
  try { parse(s, { ecmaVersion: 2019, sourceType: 'module' }); } catch (e) { wrong(`${f}:${e.loc.line}: ${s.slice(e.pos, e.pos + 40).split('\n')[0]}   (${e.message.replace(/ \(.*/, '')}, loaded by ${by})`); continue; }
  const code = [...tokenizer(s, { ecmaVersion: 2019, sourceType: 'module' })], text = code.map((t) => [t.start, t.end]); // without comments
  for (const t of code) if (t.type.label === 'regexp' && /\(\?<[=!]/.test(t.value.pattern)) wrong(`${f}:${lineOf(s, t.start)}: /${t.value.pattern}/ looks behind itself, iPads before 2023 can't`);
  for (const m of s.matchAll(LATE)) {
    const n = lineOf(s, m.index), line = s.split('\n')[n - 1], w = m[1] || m[2], at = m.index + (m[1] ? 1 : 0); if (!text.some(([a, b]) => a === at && b === at + w.length)) continue;
    if (!new RegExp(`typeof ${w}|!Array\\.prototype\\.${w}|window\\.${w}`).test(line)) wrong(`${f}:${n}: ${w}, newer than those browsers (loaded by ${by})`);
  }
  for (const m of s.matchAll(/^\s*(?:import|export)\b[^'"\n]*?\bfrom '\.\/([^']+)'|^import '\.\/([^']+)'/gm)) todo.push([m[1] || m[2], f]);
}

// The same for how it looks: a measure they don't know makes them leave out the whole line, so it may only stand inside @supports or after an older one.
for (const sheet of ['board.css', 'small.css']) {
const css = read(sheet).replace(/\/\*[\s\S]*?\*\//g, (x) => x.replace(/[^\n]/g, ' ')), asked = []; let depth = 0;
for (const m of css.matchAll(/@supports[^{]*\{|[{}]/g)) { if (m[0][0] === '@') asked.push([m.index, 0, depth++]); else if (m[0] === '{') depth++; else { depth--; for (const a of asked) if (!a[1] && a[2] === depth) a[1] = m.index; } }
for (const m of css.matchAll(/\b(min|max|clamp|env)\(|(?<![-\w])(inset|gap|aspect-ratio|translate|scale|rotate)\s*:|:(is|where|has)\(|\d(dvh|svh|lvh|cqw|cqi)\b/g)) if (m[1] === 'clamp' || (!asked.some(([a, b]) => m.index > a && m.index < b) && !/@media[^{]*$/.test(css.slice(0, m.index)))) wrong(`${sheet}:${lineOf(css, m.index)}: ${m[0]}`);
}

// Both looks are one page with two addresses: what stands in the one has to stand in the other, or the button between them finds nothing to show.
const bodyOf = (f) => /<body>[\s\S]*<\/body>/.exec(read(f))[0].replace(/data-run="[^"]*"/, ''), [one, two] = ['board/index.html', 'ceiling/index.html'].map((f) => bodyOf(f).split('\n')); one.forEach((l, i) => { if (l !== two[i]) wrong(`board/index.html and ceiling/index.html differ: ${l.trim().slice(0, 70)}`); }); if (one.length !== two.length) wrong('board/index.html and ceiling/index.html differ in length');

const v = /const VERSION = (\d+)/.exec(read('wall.js'))[1], file = read('board/version.txt').trim(); if (v !== file) wrong(`wall.js is version ${v}, board/version.txt says ${file}: with a higher number there, boards would start again and again`);
console.log(`${seen.size} files: ${[...seen.keys()].join(', ')}`); kept(wrong); if (bad) { console.log(bad, 'to look at'); process.exit(1); }
