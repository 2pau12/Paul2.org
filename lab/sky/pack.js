// Reads the satellite pack made by tools/pack-live.mjs (columns of numbers, then names).
import * as S from './vendor/satellite-2.js';

export const KINDS = ['other', 'station', 'internet', 'navigation', 'weather', 'photos', 'phone', 'tv', 'military', 'science', 'rocket'];

export async function unzip(buf) {
  if (typeof DecompressionStream === 'function') {
    const s = new Response(buf).body.pipeThrough(new DecompressionStream('gzip'));
    return new Response(s).arrayBuffer();
  }
  const { gunzipSync } = await import('./vendor/gunzip.js');
  const u = gunzipSync(new Uint8Array(buf));
  return u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
}

export function readPack(ab) {
  const u = new Uint8Array(ab), dv = new DataView(ab);
  if (String.fromCharCode(u[0], u[1], u[2], u[3]) !== 'SKY1') throw new Error('not a satellite pack');
  const n = dv.getUint32(4, true), made = dv.getUint32(8, true) * 1000, base = dv.getUint32(12, true) * 1000;
  let at = 16;
  const col = (float) => {
    const b = new Uint8Array(4 * n);
    for (let k = 0; k < 4; k++) for (let i = 0; i < n; i++) b[i * 4 + k] = u[at + k * n + i];
    at += 4 * n;
    return float ? new Float32Array(b.buffer) : new Uint32Array(b.buffer);
  };
  const p = { n, made, id: col(), ep: col(), mm: col(), ec: col(), inc: col(), ra: col(), ap: col(), ma: col(), bs: col(true), base };
  p.flag = u.subarray(at, at + n); at += n;
  const lines = new TextDecoder().decode(u.subarray(at)).split('\n');
  p.name = lines.map((l) => l.split('\t')[0]); p.cospar = lines.map((l) => l.split('\t')[1]);
  return p;
}
export const epochOf = (p, i) => p.base + p.ep[i] * 10;
// The same as S.json2satrec, without writing 17,000 dates as text and reading them again: a quarter less work until a slow phone knows them all.
export function recOf(p, i) {
  const ms = epochOf(p, i), d = new Date(ms), year = d.getUTCFullYear(), RAD = Math.PI / 180;
  const r = {
    error: 0, satnum: String(p.id[i]), epochyr: year % 100, epochdays: (ms - Date.UTC(year, 0, 1)) / 864e5 + 1, ndot: 0, nddot: 0, bstar: p.bs[i], inclo: p.inc[i] / 1e4 * RAD, nodeo: p.ra[i] / 1e4 * RAD,
    ecco: p.ec[i] / 1e8, argpo: p.ap[i] / 1e4 * RAD, mo: p.ma[i] / 1e4 * RAD, no: p.mm[i] / 1e8 / (1440 / (2 * Math.PI)), jdsatepoch: ms / 864e5 + 2440587.5,
  };
  S.init(r, 'i'); return r;
}
// "2026-291A" -> 2026
export const yearOf = (cospar) => +String(cospar).slice(0, 4) || null;
