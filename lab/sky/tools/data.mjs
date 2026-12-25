// What the page can't name or show yet: planes that really fly right now, satellites, rockets. Looks at a few busy parts of the world (one question each, adsb.lol).
//   node lab/sky/tools/data.mjs [folder or address with sats.gz and launches.json, default http://127.0.0.1:8141/live]
import fs from 'node:fs';
const store = { getItem: () => null, setItem() {} }; Object.assign(globalThis, { document: { documentElement: { lang: 'en', dataset: {} }, createElement: () => ({ style: {}, dataset: {} }) }, Image: class {}, localStorage: store, sessionStorage: store, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }) });
const { satThing, planeThing, rocketThing } = await import('../things.js'), { satWords, planeWords } = await import('../words.js'), { unzip, readPack, KINDS, yearOf } = await import('../pack.js');
const from = process.argv[2] || 'http://127.0.0.1:8141/live', read = async (n) => (/^http/.test(from) ? Buffer.from(await (await fetch(`${from}/${n}`)).arrayBuffer()) : fs.readFileSync(`${from}/${n}`)), nap = (ms) => new Promise((r) => setTimeout(r, ms));
const count = () => { const m = new Map(); return { add: (k, eg) => { const v = m.get(k) || { n: 0, eg }; v.n++; m.set(k, v); }, top: (n) => [...m].sort((a, b) => b[1].n - a[1].n).slice(0, n).map(([k, v]) => `${k} ${v.n}${v.eg ? ` (${v.eg})` : ''}`).join(', ') || 'none', size: () => m.size }; };

/* planes */
const PLACES = { 'Middle Europe': [50, 10], London: [51.5, -.5], Bucharest: [44.6, 26.1], 'New York': [40.7, -74], Chicago: [41.9, -87.9], 'Los Angeles': [34, -118.2], Dubai: [25.2, 55.3], Tokyo: [35.6, 139.8], Sydney: [-33.9, 151.2], 'Sao Paulo': [-23.5, -46.6] };
const noName = count(), noPicture = count(), noLine = count(), noType = count(); let all = 0;
for (const [town, [lat, lon]] of Object.entries(PLACES)) {
  try {
    const r = await fetch(`https://api.adsb.lol/v2/point/${lat}/${lon}/250`, { headers: { 'User-Agent': 'data-check' } }); if (!r.ok) throw new Error(r.status);
    for (const p of (await r.json()).ac || []) {
      if (p.alt_baro === 'ground' || p.lat == null) continue; all++; const type = p.t || '', flight = (p.flight || '').trim(), as = (cat) => ({ type, cat, flight: '', reg: p.r, hex: p.hex }), say = `${flight || p.r || p.hex}, ${p.category || '?'}, ${p.desc || ''}`;
      if (!type) { noType.add(p.category || '?', say); continue; }
      if (planeWords(as('A1')).what !== planeWords(as('A5')).what) noName.add(type, say); if (planeThing(as('A1')) !== planeThing(as('A5'))) noPicture.add(type, say);
      if (/^[A-Z]{3}\d/.test(flight) && !planeWords({ type, cat: 'A3', flight }).line) noLine.add(flight.slice(0, 3), `${flight}, ${type}`);
    }
  } catch (e) { console.log(`${town}: no planes (${e.message})`); } await nap(1100);
}
console.log(`PLANES: ${all} in the air at ${Object.keys(PLACES).length} places\n  types without a name: ${noName.top(25)}\n  types without a picture of their own: ${noPicture.top(25)}\n  airlines without a name: ${noLine.top(40)}\n  planes that don't say their type: ${noType.top(8)}`);

/* satellites */
const b = await read('sats.gz'), P = readPack(await unzip(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))), kinds = count(), family = count(), fresh = count(), mute = count(), year = new Date().getUTCFullYear();
for (let i = 0; i < P.n; i++) {
  const k = KINDS[P.flag[i] & 127], name = P.name[i], t = satThing(name, k), f = name.replace(/[\s-]*\(.*$/, '').replace(/[- ]?\d.*$/, '') || name; kinds.add(k); if (t === 'other') { family.add(f, name); if (yearOf(P.cospar[i]) === year && !/^OBJECT|TBA/.test(name)) fresh.add(f, name); }
  try { const w = satWords(name, k); if (!w || !JSON.stringify(w).length) mute.add(f, name); } catch (e) { mute.add(`${f}: ${e.message}`, name); }
}
console.log(`SATELLITES: ${P.n} (${kinds.top(20)})\n  largest families that only have the general picture: ${family.top(25)}\n  of this year among them: ${fresh.top(25)}\n  without words: ${mute.top(8)}`);

/* rockets */
const { made, list } = JSON.parse(await read('launches.json')), now = Date.now(), small = count(), dumb = count(), late = [];
for (const x of list) { if (rocketThing(x.rocket) === 'small') small.add(x.rocket); if (!x.what) dumb.add(x.rocket, x.n); if (x.t < now - 6 * 3600e3 && !/Success|Failure|Partial/.test(x.state) && /SEC|MIN|HR/.test(x.exact)) late.push(`${x.n} (${x.state})`); if (x.t > now && x.t - now < 3 * 86400e3 && !x.rk) late.push(`${x.n}: nothing about the rocket`); }
console.log(`ROCKETS: ${list.length}, ${Math.round((now - made) / 60000)} minutes old\n  shown with the general small rocket: ${small.top(12)}\n  without a word about what flies: ${dumb.top(12)}\n  to look at: ${late.join(', ') || 'none'}`);
process.exit(0);
