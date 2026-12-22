// Reads the satellite pack made by tools/pack-live.mjs (columns of numbers, then names).
import * as S from './vendor/satellite.js';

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
export function recOf(p, i) {
  return S.json2satrec({
    NORAD_CAT_ID: String(p.id[i]), EPOCH: new Date(epochOf(p, i)).toISOString(), MEAN_MOTION: p.mm[i] / 1e8, ECCENTRICITY: p.ec[i] / 1e8,
    INCLINATION: p.inc[i] / 1e4, RA_OF_ASC_NODE: p.ra[i] / 1e4, ARG_OF_PERICENTER: p.ap[i] / 1e4, MEAN_ANOMALY: p.ma[i] / 1e4, BSTAR: p.bs[i],
    MEAN_MOTION_DOT: 0, MEAN_MOTION_DDOT: 0, ELEMENT_SET_NO: 0, REV_AT_EPOCH: 0, EPHEMERIS_TYPE: 0, CLASSIFICATION_TYPE: 'U',
  });
}
// "2026-291A" -> 2026
export const yearOf = (cospar) => +String(cospar).slice(0, 4) || null;
