// The pictures that WhatsApp, iMessage and others show under a shared link (1200 x 630), taken from the page's own drawing programs:
//   node tools/sharekit.mjs http://127.0.0.1:8141/          all of it goes into art/share
//   node tools/sharekit.mjs http://127.0.0.1:8141/ kit      only the kit, when the words change (only our server reads it, so it keeps its name)
// <thing>.jpg  a satellite, plane or rocket of its own. No words, so one picture is enough for all languages.
// kit.json, kit.bin  what server/p2sky.py needs to paint somebody's sky: the paper, the words in five languages, digits, letters and every satellite from above.
// Browsers and messengers keep art/ for a week: a picture that changes needs a new name, so raise PICTURES here and in p2sky.py (the folder is called after it).
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
const { chromium } = createRequire(import.meta.url)('playwright'), page = process.argv[2] || 'http://127.0.0.1:8141/', only = process.argv[3], PICTURES = 1, OUT = new URL(`../art/share/${PICTURES}/`, import.meta.url);
// one, a few (only in Romanian), many. The time stands below, so there is no "right now": whoever gets the link reads it later.
const WORDS = {
  en: ['satellite is over me', 'satellites are over me'], de: ['Satellit ist über mir', 'Satelliten sind über mir'], nl: ['satelliet is boven mij', 'satellieten zijn boven mij'],
  fr: ['satellite est au-dessus de moi', 'satellites sont au-dessus de moi'], ro: ['satelit este deasupra mea', 'sateliți sunt deasupra mea', 'de sateliți sunt deasupra mea'],
};
const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 900, height: 700 }, bypassCSP: true })).newPage(); await p.goto(new URL('lost.html', page).href);
const made = await p.evaluate(async ([WORDS, only]) => {
  const T = await import('/things.js'), { drawLogo } = await import('/brand.js'), W = 1200, H = 630, YELLOW = '#ffc629', BLACK = '#0f1012', DISC = [884, 315, 270], LEFT = 56, WIDE = 530, DIGIT = 124, SMALL = 29;
  const f = new FontFace('Archivo', 'url(/fonts/archivo.woff2)', { weight: '100 900', stretch: '62% 125%' }), g = new FontFace('Archivo', 'url(/fonts/archivo-ext.woff2)', { weight: '100 900', stretch: '62% 125%', unicodeRange: 'U+100-2BA, U+1E00-1EFF' }); for (const q of [f, g]) document.fonts.add(await q.load());
  const sheet = (w, h) => { const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = YELLOW; x.fillRect(0, 0, w, h); x.fillStyle = BLACK; x.textBaseline = 'alphabetic'; return [c, x]; };
  const letters = (x, size, weight, wide) => { x.font = `${weight} ${size}px Archivo`; x.fontStretch = wide ? 'semi-expanded' : 'normal'; x.letterSpacing = `${(-size * (wide ? .022 : 0)).toFixed(1)}px`; };
  const disc = (x, a, b, r) => { x.fillStyle = BLACK; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); };
  const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode(...u8.subarray(i, i + 32768)); return btoa(s); };
  const mask = (x, a, b, w, h) => { const d = x.getImageData(a, b, w, h).data, o = new Uint8Array(w * h); for (let i = 0; i < o.length; i++) o[i] = Math.max(0, Math.min(255, Math.round((255 - d[i * 4]) / 240 * 255))); return { shape: [h, w], data: b64(o) }; }; // how black each point is
  const arrays = {}, say = { disc: DISC, left: LEFT, digit: DIGIT, small: SMALL }, pictures = {};
  { const [, x] = sheet(W, H); drawLogo(x, LEFT, 54, 300, BLACK, YELLOW, DISC[0], DISC[1]); disc(x, ...DISC); arrays.paper = mask(x, 0, 0, W, H); }
  say.words = {}; for (const [lang, forms] of Object.entries(WORDS)) forms.forEach((t, i) => { // as large as they fit into three lines
    const [, x] = sheet(WIDE + 20, 220), broken = (wide) => { const l = ['']; for (const w of t.split(' ')) { const k = l.length - 1, q = l[k] ? `${l[k]} ${w}` : w; if (l[k] && x.measureText(q).width > wide) l.push(w); else l[k] = q; } return l; }, widest = (l) => Math.max(...l.map((q) => x.measureText(q).width));
    let size = 62, lines; for (; ; size -= 2) { letters(x, size, 740, true); lines = broken(WIDE); if (widest(lines) <= WIDE && lines.length <= (size > 48 ? 2 : 3)) break; } for (let w = WIDE; w > 100; w -= 6) { const l = broken(w); if (l.length > lines.length || widest(l) > w) break; lines = l; } // no single word is left over for the last line
    lines.forEach((l, n) => x.fillText(l, 4, size * .8 + n * size * 1.12)); arrays[`${lang}${i}`] = mask(x, 0, 0, WIDE + 20, 220); say.words[`${lang}${i}`] = [size, lines];
  });
  { const [, x] = sheet(200, DIGIT * 1.3); letters(x, DIGIT, 740, true); const base = Math.round(DIGIT * .92); say.digits = [...'0123456789'].map((d) => { x.fillStyle = YELLOW; x.fillRect(0, 0, 200, 200); x.fillStyle = BLACK; x.fillText(d, 10, base); const w = x.measureText(d).width; arrays['d' + d] = mask(x, 0, 0, Math.ceil(w) + 20, Math.round(DIGIT * 1.24)); return w; }); }
  { const [, x] = sheet(80, 48), all = [...new Set('0123456789:.,-APM abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZéûäöüșțăâî')]; letters(x, SMALL, 580); say.letters = {}; for (const c of all) { x.fillStyle = YELLOW; x.fillRect(0, 0, 80, 48); x.fillStyle = BLACK; x.fillText(c, 8, 34); const w = x.measureText(c).width; say.letters[c] = w; if (c !== ' ') arrays['s' + c] = mask(x, 0, 0, Math.ceil(w) + 16, 48); } }
  { await T.ready('icons'); const s = 112; say.icon = s; for (const n of T.ICONS.filter((q) => !T.isPlane(q))) { const c = Object.assign(document.createElement('canvas'), { width: s, height: s }), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; T.drawAbove(x, n, s / 2, s / 2, s, 0); arrays['i' + n] = { shape: [s, s, 4], data: b64(new Uint8Array(x.getImageData(0, 0, s, s).data.buffer)) }; } }
  const ROCKETS = ['falcon', 'heavy', 'starship', 'electron', 'soyuz', 'march', 'ariane', 'small'];
  for (const n of [...T.ICONS, ...ROCKETS].filter((q) => !only || only === q)) {
    const [c, x] = sheet(W, H), cx = 600, r = 275, rocket = ROCKETS.includes(n); x.imageSmoothingQuality = 'high'; disc(x, cx, 315, r); await T.ready(n);
    if (T.isPlane(n)) T.drawPlane(x, n, cx, 315, r * 2.5, 68, 0); else { const [w, h] = T.fit(n, r * (rocket ? 1.9 : 2.3), r * (rocket ? 2.1 : 1.72)); x.drawImage(await T.ready(n), cx - w / 2, 315 - h / 2, w, h); }
    drawLogo(x, LEFT, 54, 250, BLACK, YELLOW, cx, 315); pictures[n] = c.toDataURL('image/jpeg', .84).split(',')[1];
  }
  return { arrays, say, pictures };
}, [WORDS, only]);
await b.close(); if (!only) rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true }); let sum = 0;
for (const [n, d] of Object.entries(made.pictures)) { const q = Buffer.from(d, 'base64'); sum += q.length; writeFileSync(new URL(n + '.jpg', OUT), q); }
if (only && only !== 'kit') process.exit(0); const parts = [], where = {}; let at = 0; for (const [n, a] of Object.entries(made.arrays)) { const q = Buffer.from(a.data, 'base64'); where[n] = [a.shape, at]; at += q.length; parts.push(q); }
const bin = deflateSync(Buffer.concat(parts), { level: 9 }); writeFileSync(new URL('kit.bin', OUT), bin); writeFileSync(new URL('kit.json', OUT), JSON.stringify({ ...made.say, where })); console.log(`${Object.keys(made.pictures).length} pictures, ${Math.round(sum / 1024)} KB; the kit has ${parts.length} parts, ${Math.round(bin.length / 1024)} KB`, JSON.stringify(made.say.words));
