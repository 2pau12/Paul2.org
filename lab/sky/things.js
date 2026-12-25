// What each thing looks like. The pictures come from our own 3D models (tools/models), built in real proportions.
const SATS = [
  'starlink', 'starlink1', 'flat', 'oneweb', 'globalstar', 'o3b', 'tv', 'bigdish', 'tdrs', 'beidou', 'dove', 'lemur', 'camera', 'iceye', 'umbra', 'landsat', 'terra',
  'chandra', 'xmm', 'fermi', 'swift', 'tess', 'integral', 'swarm', 'cryosat', 'military', 'stub', 'gps2r', 'gps2f', 'gps3', 'galileo', 'glonassm', 'glonassk', 'gonets',
  'goes', 'himawari', 'msg', 'mtg', 'metop', 'jpss', 'sentinel1', 'sentinel2', 'sentinel3', 'sentinel6', 'aqua', 'swot', 'grace', 'nisar', 'smap', 'bluebird', 'photos',
  'weather', 'hubble', 'iridium', 'stage', 'cube', 'other', 'iss', 'tiangong', 'ball', 'sphere', 'dragon', 'soyuz_ship', 'progress', 'shenzhou', 'tianzhou', 'cygnus',
];
const PLANES = ['a320', 'a321', 'b737', 'e190', 'crj', 'biz', 'a330', 'a340', 'a350', 'b777', 'b787', 'b747', 'a380', 'atr', 'dash8', 'light', 'light_low', 'heli', 'glider', 'balloon', 'beluga'];
export const ICONS = [...SATS, ...PLANES], COLS = 8, ROWS = Math.ceil(ICONS.length / COLS); // their order in icons.webp
const TURNS = 9, SHAPE = 216 / 400; // a plane is a row of nine: from flying away (0 degrees) to coming towards you (180)
// width and height of the pictures
const SIZE = { starlink: [720, 483], starlink1: [489, 721], flat: [722, 459], oneweb: [722, 246], globalstar: [695, 261], o3b: [692, 275], tv: [721, 310], bigdish: [590, 328], tdrs: [720, 692], beidou: [682, 190], dove: [631, 722], lemur: [649, 720], camera: [722, 337], iceye: [718, 545], umbra: [721, 530], landsat: [652, 722], terra: [698, 535], chandra: [613, 426], xmm: [628, 471], fermi: [721, 407], swift: [655, 565], tess: [689, 528], integral: [667, 381], swarm: [703, 287], cryosat: [724, 445], military: [722, 256], stub: [722, 496], gps2r: [686, 336], gps2f: [722, 204], gps3: [722, 296], galileo: [722, 222], glonassm: [721, 343], glonassk: [704, 276], gonets: [671, 627], goes: [723, 433], himawari: [712, 586], msg: [720, 598], mtg: [700, 339], metop: [723, 295], jpss: [683, 222], sentinel1: [721, 207], sentinel2: [710, 405], sentinel3: [721, 328], sentinel6: [693, 436], aqua: [712, 589], swot: [720, 390], grace: [696, 349], nisar: [721, 470], smap: [556, 699], bluebird: [721, 355], photos: [710, 475], weather: [723, 317], hubble: [705, 499], iridium: [722, 248], stage: [721, 362], cube: [715, 581], other: [700, 320], iss: [912, 960], tiangong: [620, 961], ball: [721, 721], sphere: [722, 722], dragon: [721, 428], soyuz_ship: [623, 485], progress: [623, 485], shenzhou: [651, 630], tianzhou: [619, 529], cygnus: [642, 492], falcon: [511, 641], heavy: [517, 641], starship: [512, 641], electron: [512, 641], march: [511, 641], ariane: [515, 641], soyuz: [515, 641], small: [512, 641] };
// How large on the map and in lists, next to each other. Not to scale: a television satellite is 36 m wide, a small one 30 cm.
const BIG = {
  iss: 1.75, tiangong: 1.5, bigdish: 1.3, tdrs: 1.25, tv: 1.2, starlink: 1.15, chandra: 1.15, sentinel1: 1.15, nisar: 1.15, xmm: 1.1, integral: 1.1, goes: 1.1, metop: 1.1, swot: 1.1, gps2r: 1.05, gps2f: 1.05, gps3: 1.05, hubble: 1.05, military: 1.05, weather: 1.05, terra: 1.05, aqua: 1.05, flat: .95, landsat: .95, smap: .95, tianzhou: .95,
  oneweb: .88, gonets: .9, other: .9, shenzhou: .9, starlink1: .85, stage: .85, msg: .85, sentinel6: .85, cygnus: .85, cryosat: .8, dragon: .8, soyuz_ship: .8, progress: .8, swarm: .75, umbra: .74, iceye: .72, stub: .7, grace: .7, camera: .66, cube: .62, dove: .62, lemur: .62, ball: .6, sphere: .6,
  a320: .95, a321: 1.02, b737: .95, e190: .9, crj: .88, biz: .72, a330: 1.2, a340: 1.2, a350: 1.22, b777: 1.28, b787: 1.18, b747: 1.28, a380: 1.36, atr: .82, dash8: .88, light: .6, light_low: .6, heli: .62, glider: .74, balloon: .7, beluga: 1.36,
};
export const big = (name) => BIG[name] || 1;
// "When pigs fly" (pigs.js): then every plane is shown as a pig with a wing. Three pictures side by side: the wing up, half way and down.
export const farm = { on: false }; const PIG = 'art/pig/1.webp', PIGS = 3, PORK = 336 / 400;
export const isPlane = (name) => name === 'pig' || PLANES.includes(name);

// Which picture a satellite gets. The third says that it really is this one (or its twin). Without it the picture shows a relative that looks about the same, and the card says so.
const SAT = [
  [/^ISS OBJECT/, 'cube'], [/^SZ-/, 'shenzhou'], [/^ISS|^POISK|^NAUKA/, 'iss', 1], [/^CSS|TIANHE|WENTIAN|MENGTIAN/, 'tiangong', 1],
  [/^(CREW |CARGO )?DRAGON/, 'dragon', 1], [/^SOYUZ-/, 'soyuz_ship', 1], [/^PROGRESS/, 'progress', 1], [/^CYGNUS/, 'cygnus', 1], [/^SHENZHOU/, 'shenzhou', 1], [/^TIANZHOU/, 'tianzhou', 1],
  [/^SL-(?!16|4|6)\d+ R\/B/, 'stub'], [/ R\/B/, 'stage'], [/^HST/, 'hubble', 1], [/^CXO/, 'chandra', 1], [/^XMM/, 'xmm', 1], [/^FGRST/, 'fermi', 1], [/^SWIFT/, 'swift', 1], [/^TESS/, 'tess', 1], [/^INTEGRAL/, 'integral', 1],
  [/^(LAGEOS|LARES|LARETS|STARLETTE|STELLA|AJISAI|WESTPAC)|\(ETALON/, 'ball', 1], [/^(CALSPHERE|LCS|RIGIDSPHERE)/, 'sphere', 1],
  [/^STARLINK-\d{5}/, 'starlink', 1], [/^STARLINK/, 'starlink1', 1], [/^QIANFAN/, 'starlink1'], [/^(SPACEMOBILE|BLUEBIRD)/, 'bluebird', 1], [/^ONEWEB/, 'oneweb', 1], [/^IRIDIUM/, 'iridium', 1], [/^GLOBALSTAR/, 'globalstar', 1], [/^O3B FM/, 'o3b', 1], [/^O3B/, 'o3b'],
  [/^(MUOS|THURAYA|INMARSAT (4|6)|SKYTERRA|TERRESTAR|ECHOSTAR (21|G1|T1)|TIANTONG|MEXSAT 1|ALPHASAT|SXM|XM-|ACES)/, 'bigdish'], [/^TDRS [3-7]$/, 'tdrs', 1], [/^(TDRS|LUCH-5|TIANLIAN)/, 'tdrs'], [/^(VIASAT|HYLAS|JUPITER|SKY MUSTER|EUTELSAT K|HULIANWAN GAO|INMARSAT|ASTRANIS)/, 'tv'],
  [/^NAVSTAR (4[3-9]|5\d|6[0-4])\b/, 'gps2r', 1], [/^NAVSTAR (6[5-9]|7[0-6])\b/, 'gps2f', 1], [/^NAVSTAR (7[7-9]|[89]\d|1\d\d)\b/, 'gps3', 1], [/^NAVSTAR/, 'gps2f'], [/GALILEO|^GSAT0/, 'galileo', 1], [/\[GLONASS-M/, 'glonassm', 1], [/\[GLONASS-K2/, 'glonassk'], [/\[GLONASS-K/, 'glonassk', 1], [/GLONASS/, 'glonassm'], [/^(BEIDOU|QZS|IRNSS|NVS)/, 'beidou'], [/^GONETS/, 'gonets', 1],
  [/^GOES 1[6-9]/, 'goes', 1], [/^HIMAWARI/, 'himawari', 1], [/^(GOES|FENGYUN 4|INSAT-3D|ELEKTRO|GEO-KOMPSAT|EWS)/, 'himawari'], [/^METEOSAT-1[2-9]|^MTG-I/, 'mtg', 1], [/^MTG/, 'mtg'], [/^METEOSAT/, 'msg', 1], [/^FENGYUN 2/, 'msg'], [/^METOP-[ABC]$/, 'metop', 1], [/^NOAA 2[01]/, 'jpss', 1], [/^SUOMI NPP/, 'jpss'],
  [/^SENTINEL-1/, 'sentinel1', 1], [/^SENTINEL-2/, 'sentinel2', 1], [/^SENTINEL-3/, 'sentinel3', 1], [/^SENTINEL-6/, 'sentinel6', 1], [/^(AQUA|AURA)$/, 'aqua', 1], [/^TERRA$/, 'terra', 1], [/^LANDSAT [89]/, 'landsat', 1], [/^SWOT/, 'swot', 1], [/^GRACE/, 'grace', 1], [/^NISAR/, 'nisar', 1], [/^SMAP/, 'smap', 1], [/^SWARM/, 'swarm', 1], [/^CRYOSAT/, 'cryosat', 1],
  [/^FLOCK/, 'dove', 1], [/^LEMUR/, 'lemur', 1], [/^(ICEYE|STRIX)/, 'iceye'], [/^(UMBRA|CAPELLA|QPS-SAR)/, 'umbra'], [/^(SKYSAT|PELICAN|TANAGER|BLACKSKY|GLOBAL-|JILIN|NUSAT|GRUS|TIANYI|DEIMOS|KANOPUS|GHGSAT|HOTSAT|BALKAN)/, 'camera'],
  [/^(SITRO|TIANQI(?!N)|KINEIS|ASTROCAST|SPACEBEE|CONNECTA|BRO-|HAWK-|YAM-|TOMORROW-|TIANMU|YUNYAO|LYNK|FOSSASAT|TEVEL|SATELIOT|AEROCUBE|S-NET|NETSAT|CAS-|CUBESAT|RAPTOR)/, 'cube'], [/^(GEESAT|CENTISPACE|SDA|PRAETORIAN|LINGQIAO)/, 'flat'],
];
const KIND = { internet: 'flat', navigation: 'beidou', tv: 'tv', weather: 'weather', photos: 'photos', phone: 'other', military: 'military', rocket: 'stage' };
const sat = (name) => SAT.find((q) => q[0].test(name));
export function satThing(name, kind) { const f = sat(name); return f ? f[1] : KIND[kind] || 'other'; }
export const isLike = (name) => { const f = sat(name); return !(f && f[2]); }; // the picture only shows one that looks about the same

// The type a plane sends (four letters, the same all over the world) -> the model that looks like it.
const PLANE = [
  [/^(A337|A3ST)/, 'beluga'], [/^A38/, 'a380'], [/^(B74|BLCF)/, 'b747'], [/^(A34|IL9|IL76|A124|C17$|C5M|K35|[CR]135|B52|E3(TF|CF)?$|B70|DC8)/, 'a340'], [/^(A33|A30|A310|B76|MD11|DC10)/, 'a330'], [/^A35/, 'a350'], [/^B77/, 'b777'], [/^B78/, 'b787'],
  [/^(A21N|A321|B75|T204)/, 'a321'], [/^(A318|A319|A320|A19N|A20N|C919|MC2)/, 'a320'], [/^(B73|B3[789]M|B3XM|P8$)/, 'b737'], [/^(E17|E19|E29|E75|BCS|SU95|A148|A158|RJ\d|B46)/, 'e190'],
  [/^(CRJ|E13|E14|E45|MD[89]|B71|B72|F70|F100|DC9|T134|T154|YK4|AJ27)/, 'crj'], [/^DH8/, 'dash8'], [/^(AN2$|DHC[23])/, 'light'],
  [/^(AT[47]\d|C295|CN35|C212|C27J|C130|C160|C30J|A400|A140|AN[0-9]|SF34|SB20|E110|E120|D328|D228|DHC|DC3|SH3|L410|F50|F27|P3$|IL18|CL2)/, 'atr'],
  [/^(C25|C5\d|C6[58]|C7[05]|CL[36]|GL[EF567]|GA[5-8]C|G1\d\d|G2\d\d|GALX|ASTR|LJ|FA\d|F900|F2TH|E35L|E5|H25|HA4T|HDJT|PC24|PRM1|BE40|SF50|EA50|WW24|F(5|15|16|22|35)$|F18|EUFI|RFAL|SB39|TOR$|AJET|HAWK|A10$|L39|L159|M346|T38)/, 'biz'],
  [/^(C1[24]0|C1[5-9]\d|C(72|77|82)[RST]$|C20\d|C210|C33[67]|P68|P06T|GA8|KODI|PC6|BN2|MAUL|HUSK|PA(1[1-8]|2[02])|PI(AT|VI|SI)|AC(50|56|68|90|95)|G3$|CH7)/, 'light'],
  [/^(P28|P32|P46|PA|M[67]00$|SR2|S22T|DA[2456]|DV2|M20|BE|B350|B190|TB[MO0-9]|T(RIN|AMP)|RALL|RV|PC12|PC21|PC7|PC9|AA[15]|AC11|GA7$|EV97|DR|C[34]\d\d|AT\dT|SW[234]|JS|P180|G115|T6|TEX2|EXTR|E[23]00)/, 'light_low'],
  [/^(EC\d|H1[2-7]|H160|H269|H47|H5[03]|H6[04]|AS(32|3B|50|55|65)|R44|R22|R66|B06|B47[GJ]|B2[1-3]\d|B4[0-3]\d|B505|A109|A119|A139|A149|A169|A189|S61|S64|S76|S92|MI\d|KA\d|GAZL|NH90|EH10|UH1|AH1|AH64|BK17|EXPL|LAMA|ALO\d|LYNX|PUMA|TIGR|EN[24]8|G2CA|V22)/, 'heli'], [/^(GLID|DISC|VENT|ARCU|DUOD|NIMB|JANU|(AS|DG|LS)\d|Q[49]$)/, 'glider'], [/^(BALL|ZEPP|SHIP)/, 'balloon'],
];
export function planeThing(p, really) { // really: which plane it is, whatever it is shown as
  if (farm.on && !really) return 'pig'; const own = { A7: 'heli', B1: 'glider', B2: 'balloon' }[p.cat]; if (own) return own; const f = PLANE.find((q) => q[0].test(p.type || ''));
  return f ? f[1] : { A1: 'light', A2: 'biz', A4: 'a321', A5: 'b777', A6: 'biz' }[p.cat] || 'a320';
}
export function rocketThing(name) {
  return /^Falcon Heavy/i.test(name) ? 'heavy' : /^Falcon/i.test(name) ? 'falcon' : /^Starship/i.test(name) ? 'starship' : /^Electron/i.test(name) ? 'electron' : /^Soyuz/i.test(name) ? 'soyuz'
    : /^(Long March|Chang Zheng|CZ-)/i.test(name) ? 'march' : /^(Ariane|Vulcan|Atlas|H3|H-II|New Glenn|LVM|GSLV|PSLV|Angara|Proton|SLS|Space Launch)/i.test(name) ? 'ariane' : 'small';
}

const NEW = 4; // goes up by one when pictures change: browsers keep them for a week and must not show old ones
const at = (name) => (name === 'pig' ? PIG : `art/things/${name}.webp?${NEW}`);
// A picture that doesn't come (a tunnel, a lift) is asked for again: after 2, 4, 8 seconds and so on, and at once when the internet is back.
// For those that don't stand in the page. For the others theme.js does the same.
const late = new Set(); addEventListener('online', () => { for (const go of [...late]) go(); });
export function insist(im, url) {
  let n = 0, timer = 0; const go = () => { clearTimeout(timer); late.delete(go); im.src = url; };
  im.addEventListener('error', () => { im.late = true; if (n > 8) return; late.add(go); timer = setTimeout(go, 2000 * 2 ** n++); if (n === 4 && navigator.onLine && window.oops) window.oops('picture did not load: ' + url); });
  im.src = url; return im;
}
// One picture, w pixels wide. A plane can be turned: 0 = flies away from you, 90 = to the right, 180 = towards you.
export function picture(name, w) {
  if (name === 'pig') { const e = document.createElement('span'), s = e.style; e.className = 'thing pig'; e.w = w; e.h = Math.round(w * PORK); s.width = w + 'px'; s.height = e.h + 'px'; s.animationDelay = -Math.random().toFixed(2) + 's'; e.face = (deg) => { s.transform = leftwards(deg) ? 'scaleX(-1)' : ''; }; return e; } // app.css beats the wing
  const plane = isPlane(name), e = document.createElement(plane ? 'span' : 'img'), [a, b] = plane ? [1, SHAPE] : SIZE[name]; e.className = 'thing'; e.w = w; e.h = Math.round(w * b / a);
  if (!plane) { e.alt = ''; e.decoding = 'async'; e.draggable = false; e.width = w; e.height = e.h; e.src = at(name); return e; }
  const s = e.style; let was = ''; s.width = w + 'px'; s.height = e.h + 'px'; s.backgroundImage = `url(${at(name)})`; s.backgroundSize = `${w * TURNS}px ${e.h}px`;
  const im = image(name); if (!im.naturalWidth) im.addEventListener('load', () => { if (!im.late) return; s.backgroundImage = 'none'; void e.offsetWidth; s.backgroundImage = `url(${at(name)})`; }, { once: true }); // a background isn't asked for again by itself
  e.face = (deg) => { const d = ((deg + 540) % 360 + 360) % 360 - 180, k = Math.round(Math.abs(d) / (180 / (TURNS - 1))), key = k + (d < 0 ? '-' : '+'); if (key === was) return; was = key; s.backgroundPosition = `${-k * w}px 0`; s.transform = d < 0 ? 'scaleX(-1)' : ''; };
  e.face(90); return e;
}
const leftwards = (deg) => ((deg % 360) + 360) % 360 > 180, shapeOf = (name) => (name === 'pig' ? PORK : isPlane(name) ? SHAPE : SIZE[name][1] / SIZE[name][0]);
export const fit = (name, w, h) => { const k = shapeOf(name), a = Math.round(Math.min(w, h / k)); return [a, Math.round(a * k)]; }; // as large as it gets in a box
export const inside = (name, w, h) => picture(name, fit(name, w, h)[0]);

// The same pictures for a canvas. Both say whether the picture was there already.
const kept = new Map();
function image(name) { let im = kept.get(name); if (!im) { im = insist(new Image(), at(name)); kept.set(name, im); } return im; }
function loaded(name) { const im = image(name); return im.complete && im.naturalWidth ? im : null; }
export const ready = (name) => { const im = image(name); return new Promise((r) => (im.complete && im.naturalWidth ? r(im) : im.addEventListener('load', () => r(im), { once: true }))); };
function drawPig(x, px, py, w, left) { // a pig never lies on its back: it only looks to the left or to the right
  const im = loaded('pig'); if (!im) return false; const a = im.naturalWidth / PIGS, h = w * PORK, k = Math.floor(performance.now() / 150 + px * .01) % 4; x.save(); x.translate(px, py); if (left) x.scale(-1, 1); x.drawImage(im, (k > 2 ? 1 : k) * a, 0, a, im.naturalHeight, -w / 2, -h / 2, w, h); x.restore(); return true;
}
export function drawAbove(x, name, px, py, w, turn) { // from above or below, turned the way it flies
  if (name === 'pig') return drawPig(x, px, py, w, Math.sin(turn) < 0); const im = loaded('icons'), i = ICONS.indexOf(name), c = im && im.naturalWidth / COLS; if (!im) return false; x.save(); x.translate(px, py); x.rotate(turn); x.drawImage(im, i % COLS * c, Math.floor(i / COLS) * c, c, c, -w / 2, -w / 2, w, w); x.restore(); return true;
}
export function drawBelow(x, name, px, py, w, turn) { // a plane high over you, seen from below
  if (name === 'pig') return drawPig(x, px, py, w, Math.sin(turn) < 0); const im = loaded('under-' + name); if (!im) return drawAbove(x, name, px, py, w, turn); x.save(); x.translate(px, py); x.rotate(turn); x.drawImage(im, -w / 2, -w / 2, w, w); x.restore(); return true;
}
export function drawPlane(x, name, px, py, w, deg, tilt) { // from the side, the way it is turned to you
  if (name === 'pig') return drawPig(x, px, py, w, leftwards(deg)); const im = loaded(name); if (!im) return false; const d = ((deg + 540) % 360 + 360) % 360 - 180, k = Math.round(Math.abs(d) / (180 / (TURNS - 1))), a = im.naturalWidth / TURNS, h = w * SHAPE; x.save(); x.translate(px, py); x.rotate(tilt); if (d < 0) x.scale(-1, 1); x.drawImage(im, k * a, 0, a, im.naturalHeight, -w / 2, -h / 2, w, h); x.restore(); return true;
}

// All small pictures from above for the map, and the same again a little fatter: that makes the line around them.
export async function icons(name = 'icons', r = 4.4) {
  const im = new Image(); await new Promise((r) => { im.addEventListener('load', r, { once: true }); insist(im, at(name)); }); await im.decode(); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d');
  for (let k = 0; k < 20; k++) x.drawImage(im, Math.cos(k / 20 * 2 * Math.PI) * r, Math.sin(k / 20 * 2 * Math.PI) * r); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  return { body: im, rim: c };
}
