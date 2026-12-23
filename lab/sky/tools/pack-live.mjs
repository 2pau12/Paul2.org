#!/usr/bin/env node
// Packs the data that changes: every active satellite and the rocket launches.
// Runs a few times a day (.github/workflows/sky-data.yml). The page reads the result.
//   node pack-live.mjs <output folder> [folder with files downloaded before]
// Rules of the sources: CelesTrak at most one download per update (2 hours), Launch Library 15 requests an hour.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const [out, local] = process.argv.slice(2);
if (!out) { console.error('usage: pack-live.mjs <output folder> [folder with downloads]'); process.exit(1); }
fs.mkdirSync(out, { recursive: true });

async function get(name, url) {
  if (local && fs.existsSync(path.join(local, name))) return fs.readFileSync(path.join(local, name), 'utf8');
  const r = await fetch(url, { headers: { 'User-Agent': 'sky-data/1 (a few downloads a day)' } });
  const t = await r.text();
  if (!r.ok) throw new Error(`${name}: ${r.status} ${t.slice(0, 120)}`);
  if (local) fs.writeFileSync(path.join(local, name), t);
  return t;
}
function csv(text) {
  const lines = text.trim().split(/\r?\n/), head = lines[0].split(',');
  if (!head.includes('MEAN_MOTION')) throw new Error('not satellite data: ' + text.slice(0, 120));
  return lines.slice(1).map((l) => { const c = l.split(','); return Object.fromEntries(head.map((h, i) => [h, c[i]])); });
}

/* ---------- satellites ---------- */
// What a satellite is for, as far as its name tells. The order counts.
export const KINDS = ['other', 'station', 'internet', 'navigation', 'weather', 'photos', 'phone', 'tv', 'military', 'science', 'rocket'];
const RULES = [
  [/^(ISS \(|CSS \(|SHENZHOU|TIANZHOU|SOYUZ|PROGRESS|CREW DRAGON|DRAGON|CYGNUS|POISK|NAUKA|TIANHE|WENTIAN|MENGTIAN|HAVEN|STARLINER|HTV)/, 'station'],
  [/ R\/B/, 'rocket'],
  [/^(STARLINK|ONEWEB|KUIPER|LEO-\d{4}|AMAZON(?!AS|IA)|QIANFAN|HULIANWAN|GUOWANG|SPACEMOBILE|BLUEBIRD|O3B|RASSVET|ASTRANIS|HYLAS|JUPITER|SKY MUSTER|VIASAT|EUTELSAT K)/, 'internet'],
  [/^(NAVSTAR|GPS|GSAT0|GALILEO|BEIDOU|IRNSS|NVS|QZS)|GLONASS|\(GALILEO|COSMOS \d+ \(7/, 'navigation'],
  [/^(NOAA|GOES|METEOSAT|METOP|HIMAWARI|FENGYUN|METEOR-M|ELEKTRO|INSAT-3D|JPSS|SUOMI|DMSP|MTG|MSG|EWS|TIANMU|YUNYAO|YUNHAI|GEMS|ARKTIKA-M|ARCTIC WEATHER|TOMORROW-|WSF-M)/, 'weather'],
  [/^(FLOCK|SKYSAT|PELICAN|TANAGER|WORLDVIEW|LEGION|GEOEYE|PLEIADES|SPOT|LANDSAT|SENTINEL|ICEYE|CAPELLA|UMBRA|JILIN|GAOFEN|SUPERVIEW|NUSAT|RESURS|KOMPSAT|CARTOSAT|TERRA$|AQUA$|RADARSAT|TERRASAR|TANDEM|COSMO-SKYMED|SAOCOM|ALOS|BIOMASS|BLACKSKY|GLOBAL-|AMAZONIA|BEIJING-|ZIYUAN|HUANJING|KANOPUS-V|GOKTURK|GRUS|PRISMA$|ENMAP|EROS |DUBAISAT|KHALIFASAT|MOHAMMED VI|PERUSAT|SSOT$|VNREDSAT|THEOS|KAZEOSAT|RESOURCESAT|CBERS|TIANHUI|SPACEEYE|NEONSAT|IRIDE|HOTSAT|BALKAN|STRIX|QPS-SAR|CSG-|PAZ$|RCM-|NISAR$|NOVASAR|RISAT|PIESAT|LUDI TANCE)/, 'photos'],
  [/^(IRIDIUM|GLOBALSTAR|ORBCOMM|INMARSAT|THURAYA|GONETS|SPACEBEE|TIANQI(?!N)|KINEIS|ASTROCAST|LYNK|TIANTONG|GEESAT|SATELIOT|FOSSASAT|HUBBLE|SKYTERRA|TERRESTAR|CONNECTA IOT)/, 'phone'],
  [/^(INTELSAT|EUTELSAT|SES|ASTRA|HOTBIRD|HOT BIRD|TELSTAR|ECHOSTAR|DIRECTV|GALAXY|AMC|NSS|TURKSAT|ARABSAT|NILESAT|HISPASAT|AMAZONAS|JCSAT|ASIASAT|APSTAR|CHINASAT|ZHONGXING|EXPRESS|YAMAL|THOR|HELLAS|BULGARIASAT|ANIK|NIMIQ|SIRIUS|XM-|SXM-|STAR ONE|BSAT|KOREASAT|MEASAT|THAICOM|OPTUS|SUPERBIRD|YAHSAT|AL YAH|ES.HAIL|AZERSPACE|RASCOM|BADR|VINASAT|AMOS-|ABS-|GSAT-\d|TELKOM|NUSANTARA|ARSAT-|TKSAT|KAZSAT|ALCOMSAT|NIGCOMSAT|ANGOSAT|BANGABANDHU|BELINTERSAT|LAOSAT|PAKSAT|QUETZSAT|SKY MEXICO|HORIZONS)/, 'tv'],
  [/^(USA |COSMOS(?! \d+ \(ETALON)|YAOGAN|SHIYAN|SHIJIAN|SJ-|SBIRS|AEHF|WGS|MUOS|LUCH(?!-5[ABV])|HELIOS \d|CSO|SICRAL|SYRACUSE|SKYNET|OFEQ|SDA|PRAETORIAN SDA|TRANCHE|NROL|TJS|GSSAP|UFO |FLTSATCOM|SPAINSAT|COMSATBW|SAR-LUPE|MERIDIAN|HBTSS|SBSS|TACSAT|LES-|OPS )|\(USA \d/, 'military'],
  [/^(HST|CHEOPS|XMM|CXO|CHANDRA|SWIFT|FERMI|FGRST|TESS|NUSTAR|IXPE|INTEGRAL|HINODE|SDO|IRIS$|XRISM|HXMT|ASTROSAT|SMAP|SMOS|CRYOSAT|ICESAT|GRACE|JASON|SWOT|AEOLUS|EARTHCARE|OCO|PACE$|EINSTEIN|SVOM|ACS3|AJISAI|LAGEOS|LARES|LARETS|STARLETTE|STELLA|WESTPAC|SPHEREX|PROBA|CALSPHERE|LCS|RIGIDSPHERE|THEMIS|MMS |POLAR$|TIMED|SORCE|AURA$|GPM|DAMPE|XPOSAT|ASO-S|SMILE$|PUNCH|TRACERS|EZIE|SCISAT|ASTRO-H|ARASE|HISAKI|REIMEI|CASSIOPE|CFOSAT|ZHANGHENG|TANSAT|GOSAT|MICROCARB|TIANQIN|MATS$|PANDORA$|SWARM|ENVISAT|MIDORI|SARAL)|\(ETALON/, 'science'],
];
const kindOf = (n, laps) => { for (const [re, k] of RULES) if (re.test(n) && (k !== 'tv' || (laps > .9 && laps < 1.1))) return KINDS.indexOf(k); return 0; }; // a television satellite goes round once a day

const active = csv(await get('active.csv', 'https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=csv'));
const visual = csv(await get('visual.csv', 'https://celestrak.org/NORAD/elements/gp.php?GROUP=visual&FORMAT=csv'));
if (active.length < 8000 || visual.length < 60) throw new Error(`too few satellites: ${active.length}, ${visual.length}`);
const bright = new Set(visual.map((o) => o.NORAD_CAT_ID));
const all = new Map(); for (const o of [...active, ...visual]) all.set(o.NORAD_CAT_ID, o);
const now = Date.now(), epoch = (o) => Date.parse(o.EPOCH + 'Z');
const list = [...all.values()].filter((o) => { const age = (now - epoch(o)) / 864e5; return age < 21 && age > -14; }).sort((a, b) => a.NORAD_CAT_ID - b.NORAD_CAT_ID);
const n = list.length, base = Math.floor(Math.min(...list.map(epoch)) / 1000) - 10;

// Numbers column by column, each column split into its four bytes: that packs much smaller.
const col = (f, float) => {
  const b = Buffer.alloc(4 * n), v = new DataView(b.buffer, b.byteOffset, b.length);
  list.forEach((o, i) => (float ? v.setFloat32(i * 4, f(o), true) : v.setUint32(i * 4, Math.round(f(o)), true)));
  const s = Buffer.alloc(4 * n);
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) s[k * n + i] = b[i * 4 + k];
  return s;
};
const head = Buffer.alloc(16); head.write('SKY1', 0); head.writeUInt32LE(n, 4); head.writeUInt32LE(Math.floor(now / 1000), 8); head.writeUInt32LE(base, 12);
const parts = [head,
  col((o) => +o.NORAD_CAT_ID), col((o) => (epoch(o) - base * 1000) / 10), col((o) => o.MEAN_MOTION * 1e8), col((o) => o.ECCENTRICITY * 1e8),
  col((o) => o.INCLINATION * 1e4), col((o) => o.RA_OF_ASC_NODE * 1e4), col((o) => o.ARG_OF_PERICENTER * 1e4), col((o) => o.MEAN_ANOMALY * 1e4), col((o) => +o.BSTAR, true),
  Buffer.from(list.map((o) => (bright.has(o.NORAD_CAT_ID) ? 128 : 0) | kindOf(o.OBJECT_NAME, +o.MEAN_MOTION))),
  Buffer.from(list.map((o) => o.OBJECT_NAME.trim() + '\t' + o.OBJECT_ID).join('\n'), 'utf8')];
const pack = zlib.gzipSync(Buffer.concat(parts), { level: 9 });
fs.writeFileSync(path.join(out, 'sats.gz'), pack);
const count = {}; list.forEach((o) => { const k = KINDS[kindOf(o.OBJECT_NAME, +o.MEAN_MOTION)]; count[k] = (count[k] || 0) + 1; });
console.log(`satellites ${n}, bright ${bright.size}, ${(pack.length / 1024).toFixed(0)} KB`, JSON.stringify(count));

/* ---------- rockets ---------- */
const slim = (r) => {
  const pad = r.pad || {}, loc = pad.location || {};
  return {
    n: r.name, id: r.launch_designator || null, t: Date.parse(r.net), exact: (r.net_precision || {}).abbrev || '', state: (r.status || {}).abbrev || '',
    rocket: ((r.rocket || {}).configuration || {}).full_name || '', by: (r.launch_service_provider || {}).name || '', from: loc.name || '', pad: pad.name || '',
    lat: +(+pad.latitude).toFixed(3), lon: +(+pad.longitude).toFixed(3), what: ((r.mission || {}).description || '').replace(/\s+/g, ' ').slice(0, 420), orbit: (((r.mission || {}).orbit) || {}).name || '',
  };
};
const next = JSON.parse(await get('ll.json', 'https://ll.thespacedevs.com/2.3.0/launches/upcoming/?limit=30&mode=normal')).results.map(slim);
const past = JSON.parse(await get('ll-past.json', 'https://ll.thespacedevs.com/2.3.0/launches/previous/?limit=25&mode=normal')).results.map(slim);
const seen = new Set(), launches = [...past.reverse(), ...next].filter((l) => l.t && Number.isFinite(l.lat) && !seen.has(l.n + l.t) && seen.add(l.n + l.t));
fs.writeFileSync(path.join(out, 'launches.json'), JSON.stringify({ made: now, list: launches }));
console.log('launches', launches.length);
