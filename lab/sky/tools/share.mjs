// The picture that a shared link shows (share.jpg, 1200 x 630), taken from the page itself: node tools/share.mjs http://127.0.0.1:8141/ share.jpg
// The one of the board shows a real plane over a real place: node tools/share.mjs 'http://127.0.0.1:8141/board/?at=50.03,8.55' board/share.jpg
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright'), [, , page = 'http://127.0.0.1:8141/', to = 'share.jpg'] = process.argv, W = 1200, H = 630, TEXT = 604; // the satellites begin to the right of the words
const b = await chromium.launch(), c = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, bypassCSP: true, colorScheme: 'dark' }), p = await c.newPage();
const write = async () => { // drawn at twice the size, then made smaller: finer letters
  const png = await p.screenshot(), q = await c.newPage(); await q.goto('about:blank');
  writeFileSync(to, Buffer.from(await q.evaluate(async ([u, w, h]) => { const i = new Image(); i.src = u; await i.decode(); const k = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = k.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, w, h); return k.toDataURL('image/jpeg', .87).split(',')[1]; }, ['data:image/png;base64,' + png.toString('base64'), W, H]), 'base64'));
};
if (/\/board\//.test(page)) { await p.goto(page); await p.waitForSelector('#way small', { timeout: 60000 }); await p.waitForTimeout(6500); await write(); await b.close(); process.exit(0); }
await p.goto(page); await p.waitForFunction(() => window.over && over.S.on, null, { timeout: 60000 }); await p.waitForTimeout(6500);
await p.addStyleTag({ content: `
  body > :not(#map, #share) { display: none !important; } #map { clip-path: inset(0 0 0 ${TEXT}px); }
  #share { position: fixed; inset: 0 auto 0 64px; display: flex; flex-direction: column; justify-content: center; align-items: flex-start; color: #fff; font-family: Archivo; }
  #share .logo { height: 46px; margin: 0 0 62px; } #share .ink { fill: #fff; } #share .hole { fill: #06070a; }
  #share h1 { margin: 0; font-size: 77px; line-height: 1.04; font-weight: 780; font-stretch: 112%; letter-spacing: -.022em; white-space: nowrap; } #share mark { display: inline-block; margin: 14px 0 0 -4px; padding: 0 16px 5px; border-radius: 12px; background: #ffc629; color: #0b0c0e; }
  #share p { margin: 36px 0 0; font-size: 29px; line-height: 1.32; font-weight: 520; color: #c9cdd6; }` });
await p.evaluate(async (left) => {
  const { logo } = await import('/brand.js'), el = (n, ...x) => { const e = document.createElement(n); e.append(...x); return e; }, br = () => el('br'), d = el('div'), l = logo(); d.id = 'share';
  d.append(l.el, el('h1', 'What’s flying', br(), 'over you', br(), el('mark', 'right now?')), el('p', 'Satellites, space stations,', br(), 'planes and rockets, live.')); document.body.append(d); for (let i = 0; i < 90; i++) l.look(900, 330);
  const m = over.earth().map; for (const y of m.getStyle().layers) if (y.source === 'osm' || y.source === 'mine') m.setLayoutProperty(y.id, 'visibility', 'none'); // only the pictures of NASA: no borders, so no credit is needed on it
  over.S.touched = true; const t = new Date(); t.setUTCHours(15, 20, 0, 0); over.goTo(+t, 1); // evening over Europe: day on one side, the lights of the towns on the other
  m.jumpTo({ center: [22, 24], zoom: 2, padding: { left, top: 0, right: 0, bottom: 0 } });
}, TEXT);
await p.waitForTimeout(5000); await write(); await b.close();
