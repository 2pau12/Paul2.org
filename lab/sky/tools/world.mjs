// Makes art/world: the map of the whole Earth from far away (zoom 0 to 4), with nothing in it but what earth.js draws there: borders, seas, ice, and the
// names of countries and cities in the page's languages. 341 small files instead of OpenFreeMap's, which have up to 700 KB each, because of the names in 80 languages.
// So somebody on a phone who looks at the whole Earth waits for 50 KB and not for 4 MB.
// node lab/sky/tools/world.mjs     Needed again only when mapStyle() in earth.js shows something new from far away; then raise WORLD in tiles.mjs.
// Data: OpenStreetMap, put into tiles by OpenFreeMap and OpenMapTiles, under the Open Database License. The files made here are under it too.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { ODD } from '../tiles.mjs';

const OUT = new URL('../art/world/', import.meta.url), MOST = 4, SHOWN = { // from which zoom on, which things, and what is said about them: the same as in mapStyle()
  boundary: [0, (q) => q.admin_level === 2 && q.maritime !== 1, ['admin_level']],
  place: [2, (q, z) => q.class === 'country' || (z > 2 && q.class === 'city'), ['class', 'rank']],
  water: [3, (q) => q.brunnel !== 'tunnel', []],
  landcover: [4, (q) => q.class === 'ice', ['class']],
};
const SPEAKS = ['en', 'de', 'nl', 'fr', 'ro']; // the languages of the page; a name that is the same in several of them is only stored once
const called = (q, l) => { const n = q['name:' + l], home = q['name:latin'] || q.name; return !n || (ODD[l] || []).includes(n) ? home : l === 'en' ? n : n.replace(/(;|, | \().*/, ''); }; // "Cuenca, Ecuador": the comma is only for encyclopedias
const text = new TextDecoder(), join = (l) => Buffer.concat(l);
const num = (x) => { const o = []; while (x > 127) { o.push((x & 127) | 128); x = Math.floor(x / 128); } o.push(x); return Buffer.from(o); };
const field = (n, b) => join([num(n * 8 + 2), num(b.length), b]);

function* fields(b) {
  let i = 0; const read = () => { let x = 0, s = 1, c; do { c = b[i++]; x += (c & 127) * s; s *= 128; } while (c > 127); return x; };
  while (i < b.length) { const at = i, t = read(), k = t & 7; let v; if (k === 0) v = read(); else { const n = k === 2 ? read() : k === 5 ? 4 : 8; v = b.subarray(i, i + n); i += n; } yield [Math.floor(t / 8), v, b.subarray(at, i)]; }
}
const list = (b) => { const o = []; let x = 0, s = 1; for (const c of b) { x += (c & 127) * s; s *= 128; if (c < 128) { o.push(x); x = 0; s = 1; } } return o; };
const value = (b) => { for (const [n, v] of fields(b)) return n === 1 ? text.decode(v) : n === 3 ? v.readDoubleLE() : n === 2 ? v.readFloatLE() : n === 6 ? (v % 2 ? -(v + 1) / 2 : v / 2) : v; };

function small(tile, z) {
  const out = [];
  for (const [n, layer] of fields(tile)) {
    if (n !== 3) continue; const all = [...fields(layer)], name = text.decode(all.find((f) => f[0] === 1)[1]), [from, shown, keys] = SHOWN[name] || [99]; if (z < from) continue;
    const K = all.filter((f) => f[0] === 3).map((f) => text.decode(f[1])), V = all.filter((f) => f[0] === 4).map((f) => value(f[1])), mine = [], values = new Map(), things = [];
    for (const [, b] of all.filter((f) => f[0] === 2)) {
      const F = [...fields(b)], q = {}, t = list((F.find((f) => f[0] === 2) || [0, []])[1]); for (let i = 0; i < t.length; i += 2) q[K[t[i]]] = V[t[i + 1]]; if (!shown(q, z)) continue;
      const say = Object.fromEntries(keys.filter((k) => q[k] !== undefined).map((k) => [k, q[k]])); if (name === 'place') for (const l of SPEAKS) say['name:' + l] = called(q, l);
      const pairs = Object.entries(say).flatMap(([k, v]) => { if (!mine.includes(k)) mine.push(k); if (!values.has(v)) values.set(v, values.size); return [num(mine.indexOf(k)), num(values.get(v))]; });
      things.push(field(2, join([...(pairs.length ? [field(2, join(pairs))] : []), ...F.filter((f) => f[0] === 3 || f[0] === 4).map((f) => f[2])])));
    }
    if (things.length) out.push(field(3, join([...all.filter((f) => f[0] === 1 || f[0] === 15).map((f) => f[2]), ...things, ...mine.map((k) => field(3, Buffer.from(k))), ...[...values.keys()].map((v) => field(4, typeof v === 'string' ? field(1, Buffer.from(v)) : join([num(32), num(v)]))), ...all.filter((f) => f[0] === 5).map((f) => f[2])])));
  }
  return join(out);
}

const { tiles: [address] } = await (await fetch('https://tiles.openfreemap.org/planet')).json(), todo = []; let before = 0, after = 0, largest = 0;
for (let z = 0; z <= MOST; z++) for (let x = 0; x < 2 ** z; x++) for (let y = 0; y < 2 ** z; y++) todo.push([z, x, y]);
const count = todo.length; rmSync(OUT, { recursive: true, force: true });
await Promise.all([0, 1, 2, 3].map(async () => {
  for (let q; (q = todo.shift());) {
    const [z, x, y] = q, r = await fetch(address.replace('{z}', z).replace('{x}', x).replace('{y}', y)); if (!r.ok && r.status !== 404) throw new Error(`${q}: ${r.status}`);
    const b = r.ok ? Buffer.from(await r.arrayBuffer()) : Buffer.alloc(0), o = small(b, z); before += b.length; after += o.length; largest = Math.max(largest, o.length);
    mkdirSync(new URL(`${z}/${x}/`, OUT), { recursive: true }); writeFileSync(new URL(`${z}/${x}/${y}.pbf`, OUT), o);
  }
}));
console.log(`${count} tiles, ${(before / 1e6).toFixed(1)} MB before, ${(after / 1e6).toFixed(2)} MB now, the largest has ${(largest / 1e3).toFixed(0)} KB`);
