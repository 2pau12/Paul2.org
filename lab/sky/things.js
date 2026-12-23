// What each thing looks like. The pictures come from our own 3D models (tools/models), built in real proportions.
const SATS = ['starlink', 'starlink1', 'bluebird', 'oneweb', 'navigation', 'tv', 'photos', 'weather', 'science', 'phone', 'military', 'stage', 'cube', 'other', 'iss', 'tiangong', 'ball', 'sphere'];
const PLANES = ['a320', 'a321', 'b737', 'e190', 'crj', 'biz', 'a330', 'a340', 'a350', 'b777', 'b787', 'b747', 'a380', 'atr', 'dash8', 'light', 'light_low', 'heli', 'glider', 'balloon'];
export const ICONS = [...SATS, ...PLANES], COLS = 8, ROWS = Math.ceil(ICONS.length / COLS); // their order in icons.webp
const TURNS = 9, SHAPE = 216 / 400; // a plane is a row of nine: from flying away (0 degrees) to coming towards you (180)
// width and height of the pictures
const SIZE = { starlink: [720, 483], starlink1: [487, 715], bluebird: [721, 355], oneweb: [722, 354], navigation: [719, 218], tv: [719, 299], photos: [710, 475], weather: [723, 317], science: [705, 499], phone: [722, 248], military: [721, 473], stage: [721, 362], cube: [715, 582], other: [700, 320], iss: [912, 961], tiangong: [620, 960], ball: [720, 720], sphere: [722, 722], falcon: [511, 641], heavy: [517, 641], starship: [512, 641], electron: [512, 641], march: [511, 641], ariane: [515, 641], soyuz: [515, 641], small: [512, 641] };
// How large on the map and in lists, next to each other. Not to scale: a television satellite is 36 m wide, a small one 30 cm.
const BIG = { iss: 1.75, tiangong: 1.5, tv: 1.2, starlink: 1.15, navigation: 1.1, military: 1.1, weather: 1.05, starlink1: .85, stage: .85, cube: .62, ball: .6, sphere: .6, a320: .95, a321: 1.02, b737: .95, e190: .9, crj: .88, biz: .72, a330: 1.2, a340: 1.2, a350: 1.22, b777: 1.28, b787: 1.18, b747: 1.28, a380: 1.36, atr: .82, dash8: .88, light: .6, light_low: .6, heli: .62, glider: .74, balloon: .7 };
export const big = (name) => BIG[name] || 1;
export const isPlane = (name) => PLANES.includes(name);

const SAT = [
  [/^(ISS OBJECT|SZ-)/, 'other'], [/^ISS|^POISK|^NAUKA/, 'iss'], [/^CSS|TIANHE|WENTIAN|MENGTIAN/, 'tiangong'], [/ R\/B/, 'stage'], [/^HST/, 'science'], [/^(LAGEOS|LARES|LARETS|STARLETTE|STELLA|AJISAI|WESTPAC)|\(ETALON/, 'ball'], [/^(CALSPHERE|LCS|RIGIDSPHERE)/, 'sphere'],
  [/^STARLINK-\d{5}/, 'starlink'], [/^(STARLINK|QIANFAN)/, 'starlink1'], [/^(SPACEMOBILE|BLUEBIRD)/, 'bluebird'], [/^ONEWEB/, 'oneweb'], [/^(IRIDIUM|GLOBALSTAR)/, 'phone'],
  [/^(FLOCK|LEMUR|SITRO|TIANQI(?!N)|KINEIS|ASTROCAST|SPACEBEE|CONNECTA|BRO-|HAWK-|GEESAT|YAM-|CENTISPACE|TOMORROW-|GHGSAT|NUSAT|GRUS|TIANMU|YUNYAO|ION SCV|LYNK)/, 'cube'], [/^(XMM|CXO|INTEGRAL|THEMIS|PROBA|CLUSTER|MMS|SWIFT|FGRST|TESS)/, 'science'], [/^(VIASAT|HYLAS|JUPITER|SKY MUSTER|EUTELSAT K|HULIANWAN GAO)/, 'tv'],
];
const KIND = { navigation: 'navigation', tv: 'tv', weather: 'weather', photos: 'photos', phone: 'other', military: 'military', rocket: 'stage' };
export function satThing(name, kind) { const f = SAT.find((q) => q[0].test(name)); return f ? f[1] : KIND[kind] || 'other'; }

// The type a plane sends (four letters, the same all over the world) -> the model that looks like it.
const PLANE = [
  [/^A38/, 'a380'], [/^(B74|BLCF)/, 'b747'], [/^(A34|IL9|A124|A225|C17$|C5M|IL76|K35|B52|E3)/, 'a340'], [/^(A33|A30|A31|A3ST|B76)/, 'a330'], [/^A35/, 'a350'], [/^B77/, 'b777'], [/^B78/, 'b787'],
  [/^(A21N|A321|B75)/, 'a321'], [/^(A318|A319|A320|A19N|A20N|C919|MC2)/, 'a320'], [/^(B73|B3[789]M|B3XM|P8$)/, 'b737'], [/^(E17|E19|E29|E75|BCS|SU95|A148|A158|RJ\d|B46)/, 'e190'],
  [/^(CRJ|E13|E14|E45|MD[89]|B71|F70|F100|DC9|T134|T154|YK4|AJ27)/, 'crj'], [/^DH8/, 'dash8'],
  [/^(AT[47]\d|C295|CN35|C27J|C130|C30J|A400|AN[0-9]|SF34|SB20|E120|D328|D228|DHC|SH3|L410|F50|F27|P3|IL18)/, 'atr'],
  [/^(C25|C5\d|C6[58]|C7[05]|CL[36]|GL[EF57]|GA[5-8]C|G1\d\d|G2\d\d|GALX|ASTR|LJ|FA\d|F900|F2TH|E35L|E5|H25|HA4T|HDJT|PC24|PRM1|BE40|SF50|EA50|WW24)/, 'biz'],
  [/^(C1[5-9]\d|C2[01]\d|P68|GA8|KODI|AN2$|PC6|BN2|MAUL|HUSK|PA18|AA1|EV97|CH7)/, 'light'],
  [/^(P28|P32|P46|PA|SR2|DA[456]|DV2|M20|BE|B350|B190|TB[MO0-9]|RV|PC12|PC21|PC7|PC9|AA5|DR|SW[34]|JS|P180|G115|T6|EXTR|E300)/, 'light_low'],
  [/^(EC\d|H1[2-7]|H60|AS[35]\d|R44|R22|R66|B06|B4[0-9]|B505|A109|A119|A139|A149|A169|A189|S76|S92|MI\d|GAZL|NH90|UH|CH4|EH10|BK17)/, 'heli'],
];
export function planeThing(p) {
  const own = { A7: 'heli', B1: 'glider', B2: 'balloon' }[p.cat]; if (own) return own; const f = PLANE.find((q) => q[0].test(p.type || ''));
  return f ? f[1] : { A1: 'light', A2: 'biz', A4: 'a321', A5: 'b777', A6: 'biz' }[p.cat] || 'a320';
}
export function rocketThing(name) {
  return /^Falcon Heavy/i.test(name) ? 'heavy' : /^Falcon/i.test(name) ? 'falcon' : /^Starship/i.test(name) ? 'starship' : /^Electron/i.test(name) ? 'electron' : /^Soyuz/i.test(name) ? 'soyuz'
    : /^(Long March|Chang Zheng|CZ-)/i.test(name) ? 'march' : /^(Ariane|Vulcan|Atlas|H3|H-II|New Glenn|LVM|GSLV|PSLV|Angara|Proton|SLS|Space Launch)/i.test(name) ? 'ariane' : 'small';
}

const at = (name) => `art/things/${name}.webp${name === 'icons' ? '?' + ICONS.length : ''}`; // the number: with new pictures in it, browsers must not use the old sheet
// One picture, w pixels wide. A plane can be turned: 0 = flies away from you, 90 = to the right, 180 = towards you.
export function picture(name, w) {
  const plane = isPlane(name), e = document.createElement(plane ? 'span' : 'img'), [a, b] = plane ? [1, SHAPE] : SIZE[name]; e.className = 'thing'; e.w = w; e.h = Math.round(w * b / a);
  if (!plane) { e.alt = ''; e.decoding = 'async'; e.draggable = false; e.width = w; e.height = e.h; e.src = at(name); return e; }
  const s = e.style; let was = ''; s.width = w + 'px'; s.height = e.h + 'px'; s.backgroundImage = `url(${at(name)})`; s.backgroundSize = `${w * TURNS}px ${e.h}px`;
  e.face = (deg) => { const d = ((deg + 540) % 360 + 360) % 360 - 180, k = Math.round(Math.abs(d) / (180 / (TURNS - 1))), key = k + (d < 0 ? '-' : '+'); if (key === was) return; was = key; s.backgroundPosition = `${-k * w}px 0`; s.transform = d < 0 ? 'scaleX(-1)' : ''; };
  e.face(90); return e;
}
const shapeOf = (name) => (isPlane(name) ? SHAPE : SIZE[name][1] / SIZE[name][0]);
export const fit = (name, w, h) => { const k = shapeOf(name), a = Math.round(Math.min(w, h / k)); return [a, Math.round(a * k)]; }; // as large as it gets in a box
export const inside = (name, w, h) => picture(name, fit(name, w, h)[0]);

// The same pictures for a canvas. Both say whether the picture was there already.
const kept = new Map();
function loaded(name) { let im = kept.get(name); if (!im) { im = new Image(); im.src = at(name); kept.set(name, im); } return im.complete && im.naturalWidth ? im : null; }
export function drawAbove(x, name, px, py, w, turn) { // from above or below, turned the way it flies
  const im = loaded('icons'), i = ICONS.indexOf(name), c = im && im.naturalWidth / COLS; if (!im) return false; x.save(); x.translate(px, py); x.rotate(turn); x.drawImage(im, i % COLS * c, Math.floor(i / COLS) * c, c, c, -w / 2, -w / 2, w, w); x.restore(); return true;
}
export function drawPlane(x, name, px, py, w, deg, tilt) { // from the side, the way it is turned to you
  const im = loaded(name); if (!im) return false; const d = ((deg + 540) % 360 + 360) % 360 - 180, k = Math.round(Math.abs(d) / (180 / (TURNS - 1))), a = im.naturalWidth / TURNS, h = w * SHAPE; x.save(); x.translate(px, py); x.rotate(tilt); if (d < 0) x.scale(-1, 1); x.drawImage(im, k * a, 0, a, im.naturalHeight, -w / 2, -h / 2, w, h); x.restore(); return true;
}

// All small pictures from above for the map, and the same again a little fatter: that makes the line around them.
export async function icons() {
  const im = new Image(); im.src = at('icons'); await im.decode(); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d'), r = 4.4;
  for (let k = 0; k < 20; k++) x.drawImage(im, Math.cos(k / 20 * 2 * Math.PI) * r, Math.sin(k / 20 * 2 * Math.PI) * r); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  return { body: im, rim: c };
}
