// The map comes in square tiles. OpenFreeMap's carry the name of every town in 80 languages, up to 1.5 MB in one tile, and the page shows a hundredth
// of that. Read as they are, they filled an iPhone with several hundred megabytes. Here everything the page doesn't use is taken out before the map
// reads them. It runs in the map's own worker (see earth.js), so the page itself isn't held up.
// The address of a tile starts with thin:// and ends with what is needed, for example ?place=2,name,class&water=3 (from zoom 2 on, with its name and class).
const text = new TextDecoder(), wishes = new Map();

function wishesOf(q) {
  if (!wishes.has(q)) wishes.set(q, new Map([...new URLSearchParams(q)].map(([layer, v]) => { const [from, ...keys] = v.split(','); return [layer, { from: +from, keys }]; })));
  return wishes.get(q);
}

// Numbers in a tile: seven bits in a byte, the eighth says that more follow.
class Writer {
  constructor(n) { this.b = new Uint8Array(n); this.n = 0; }
  room(n) { if (this.n + n <= this.b.length) return; const b = new Uint8Array(Math.max(this.b.length * 2, this.n + n)); b.set(this.b); this.b = b; }
  num(x) { this.room(10); while (x > 127) { this.b[this.n++] = (x & 127) | 128; x = Math.floor(x / 128); } this.b[this.n++] = x; }
  bytes(b) { this.room(b.length); this.b.set(b, this.n); this.n += b.length; }
  get all() { return this.b.subarray(0, this.n); }
}

// A tile is a list of layers (field 3). A layer has its name (1), things (2), keys (3), values (4), and two more numbers.
// A thing says what is known about it with pairs of numbers: which key, which value (its field 2).
export function thin(data, zoom, wish) {
  const b = new Uint8Array(data), out = new Writer(b.length >> 2); let i = 0;
  const num = () => { let x = 0, s = 1, c; do { c = b[i++]; x += (c & 127) * s; s *= 128; } while (c > 127); return x; };
  const skip = (kind) => { if (kind === 0) num(); else if (kind === 2) { const n = num(); i += n; } else i += kind === 5 ? 4 : 8; };
  while (i < b.length) {
    const start = i, tag = num(); if (tag !== 26) { skip(tag & 7); continue; }
    const size = num(), end = i + size, things = [], keys = [], values = [], rest = []; let name = '', w = null;
    while (i < end) {
      const at = i, f = num(); if (f !== 10 && f !== 18 && f !== 26 && f !== 34) { skip(f & 7); rest.push(b.subarray(at, i)); continue; }
      const n = num(), from = i; i += n;
      if (f === 18) things.push(from, i); else if (f === 34) values.push(at, i); else if (f === 26) { keys.push(text.decode(b.subarray(from, i))); rest.push(b.subarray(at, i)); } else {
        name = text.decode(b.subarray(from, i)); w = wish.get(name); if (!w || zoom < w.from) { w = null; break; } rest.push(b.subarray(at, i));
      }
    }
    if (w) {
      const keep = keys.map((k) => w.keys.includes(k));
      if (!keep.includes(false)) out.bytes(b.subarray(start, end)); else {
        const o = new Writer(1 << 14), one = new Writer(256), pairs = new Writer(64), now = new Int32Array(values.length / 2).fill(-1), used = []; // now: the new number of a value
        for (const x of rest) o.bytes(x); // the keys all stay, so their numbers do too
        for (let k = 0; k < things.length; k += 2) {
          one.n = pairs.n = 0; i = things[k];
          while (i < things[k + 1]) {
            const at = i, f = num(); if (f !== 18) { skip(f & 7); one.bytes(b.subarray(at, i)); continue; }
            for (const till = num() + i; i < till;) { const key = num(), v = num(); if (keep[key]) { if (now[v] < 0) now[v] = used.push(v) - 1; pairs.num(key); pairs.num(now[v]); } }
          }
          if (pairs.n) { one.num(18); one.num(pairs.n); one.bytes(pairs.all); } o.num(18); o.num(one.n); o.bytes(one.all);
        }
        for (const v of used) o.bytes(b.subarray(values[v * 2], values[v * 2 + 1]));
        out.num(26); out.num(o.n); out.bytes(o.all);
      }
    }
    i = end;
  }
  return out.b.slice(0, out.n).buffer;
}

// Many people write the names in the map's data. These are old or clumsy, nobody says them today: such a place keeps the name it has at home (Craiova, not Krajowa).
export const ODD = {
  de: 'Laibach,Kischinau,Klausenburg,Kronstadt,Temeswar,Hermannstadt,Großwardein,Krajowa,Barchau,Neumarkt am Mieresch,Reschitza,Sathmar,Frauenbach,Karlsburg,Diemrich,Jassy,Suczawa,Fünfkirchen,Raab,Marburg,Altsohl,Kaschau,Eperies,Sillein,Iglau,Pardubitz,Ostrau,Bromberg,Gdingen,Gleiwitz,Resche,Grünberg in Schlesien,Graudenz,Lyck,Mitau,Skutari,Stadt San Marino,Stadt Vigo,Pamplona-Stadt,Burgos Stadt,Neufreiburg,Zona Metropolitana de Monterrey,Heroica Matamoros'.split(','),
  nl: 'Riemen,Kales,Daveren,Iraklion,Kalamáta,Bozen,Bollnäs (stad),Kingston upon Hull,Stoke-upon-Trent,Santiago de Compostella,Buitenzorg,Pasoeroean,Djember,Tjirebon,Modjokerto,Banjoewangi,Koepang,Bandar Maharani,Kaysone Phomvihane,Agglomeratie Monterrey'.split(','),
  fr: 'Cos,Résovie,Ville de Burgos,Ville de Saint-Marin,Hof-sur-Saale,Ioánnina,Pýrgos,Sitía,Calarasi,Stoke-upon-Trent,Alexandrette,Juárezville,Érié,villa Mercedes'.split(','),
  ro: 'Tunisia,Comuna Stavanger,Comuna Alta,Provincia Mardin,Provincia Amasya,Cașovia,Solnoca,Pola,Bazargic,Barysaŭ,Orașul San Marino,Klagenfurt am Wörthersee,Kingston upon Hull,Tōkyō'.split(','),
};

// From far away the tiles come from our own server, made small beforehand (tools/world.mjs). get: how the map itself would fetch a tile.
export const FAR = 4; // up to this zoom
const WORLD = 2; // goes up by one when they change, because browsers keep them for a week
export const loader = (get) => async (request, abort) => {
  const [address, q] = request.url.split('?'), url = address.replace(/^thin:/, 'https:'), [, z, x, y] = /(\d+)\/(\d+)\/(\d+)\.\w+$/.exec(url);
  if (z <= FAR) try { return await get({ ...request, url: new URL(`/art/world/${z}/${x}/${y}.pbf?${WORLD}`, import.meta.url).href }, abort); } catch (e) { if (abort && abort.signal.aborted) throw e; } // not there: then the large one
  const r = await get({ ...request, url }, abort); return r.data ? { ...r, data: thin(r.data, +z, wishesOf(q)) } : r;
};

if (typeof self !== 'undefined' && self.addProtocol) self.addProtocol('thin', loader(self.makeRequest)); // in the map's worker
