// Real outlines, in metres, seen from above: half of each aircraft from the nose to the tail, mirrored.
// [x, y] is a corner; [x, y, r] is a corner rounded over r metres.
const HALF = {
  jet: { // Airbus A320 family
    body: [[0, 0, 1.6], [1.5, 1.2, 1.4], [1.98, 4.6, 2.5], [1.98, 12.1, .3], [17.0, 20.0, .5], [17.2, 21.5, .3], [6.6, 18.5, .4], [1.98, 18.7, .3], [1.98, 26.5, 5], [1.05, 32.0, .2], [6.1, 34.7, .4], [6.2, 36.0, .3], [.75, 35.6, .2], [.25, 37.4, .3], [0, 37.6]],
    pods: [[4.55, 11.3, 2.4, 4.6, 1]],
  },
  wide: { // Boeing 777, Airbus A330 and A350
    body: [[0, 0, 2.6], [2.4, 1.9, 2.2], [3.0, 7.0, 3], [3.0, 21.5, .5], [13.2, 29.4, 2], [31.6, 42.2, 1.6], [32.4, 45.2, .4], [28.5, 43.0, 1.5], [11.4, 35.3, .8], [3.0, 35.4, .5], [3.0, 47.5, 8], [1.7, 56.8, .4], [9.8, 61.6, .6], [10, 63.8, .5], [1.2, 62.7, .3], [.45, 66.4, .4], [0, 66.8]],
    pods: [[8.6, 20.6, 4.1, 7.6, 1.8]],
  },
  jumbo: { // Boeing 747 and Airbus A380
    body: [[0, 0, 3], [2.7, 2.2, 2.4], [3.6, 8.0, 4], [3.6, 21.5, .5], [34.0, 47.0, .8], [34.6, 50.5, .4], [13.2, 39.8, .8], [3.6, 40.2, .5], [3.6, 52, 8], [2.0, 60.4, .4], [12.6, 67.0, .7], [12.8, 69.6, .5], [1.4, 67.7, .3], [.5, 71.8, .4], [0, 72.2]],
    pods: [[10.2, 22.0, 3.9, 7.2, 1.7], [21.0, 31.2, 3.7, 6.8, 1.6]],
  },
  prop: { // ATR 72, Dash 8
    body: [[0, 0, 1.2], [1.1, 1.0, 1], [1.43, 3.4, 1.4], [1.43, 11.3, .2], [5.4, 11.4, .3], [13.4, 12.0, .4], [13.5, 13.6, .3], [5.4, 13.9, .3], [1.43, 14.0, .2], [1.43, 18.8, 5], [.62, 24.2, .2], [3.6, 24.6, .3], [3.65, 26.0, .3], [.55, 26.2, .2], [.2, 27.1, .2], [0, 27.2]],
    pods: [[3.45, 8.9, 1.25, 6.2, .5], [2.1, 8.7, 3.95, .34, .16]],
  },
  light: { // Cessna 172
    body: [[0, 0, .3], [.34, .16, .2], [.52, .9, .5], [.56, 1.95, .1], [5.45, 2.15, .3], [5.5, 3.25, .2], [2.6, 3.56, .3], [.56, 3.58, .1], [.52, 4.2, 1], [.2, 6.7, .1], [1.66, 6.85, .2], [1.7, 7.75, .2], [.18, 7.85, .1], [.1, 8.2, .1], [0, 8.28]],
    pods: [[-.95, .02, 1.9, .1, .05]],
  },
  glider: {
    body: [[0, 0, .3], [.3, .7, .5], [.33, 1.9, .1], [8.9, 2.45, .2], [9.0, 2.95, .1], [.33, 2.95, .1], [.16, 3.9, .8], [.1, 6.0, .1], [1.25, 6.1, .1], [1.28, 6.5, .1], [.09, 6.55, .1], [0, 6.8]], pods: [],
  },
};
const n = (v) => +v.toFixed(4);
function rounded(pts, k, ox, oy) { // closed outline with softened corners
  const P = pts.map(([x, y, r]) => [(x - ox) * k, (y - oy) * k, (r || 0) * k]); let d = '';
  P.forEach((p, i) => {
    const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length], la = Math.hypot(a[0] - p[0], a[1] - p[1]) || 1, lb = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1, r = Math.min(p[2], la * .48, lb * .48);
    const s = [p[0] + (a[0] - p[0]) / la * r, p[1] + (a[1] - p[1]) / la * r], e = [p[0] + (b[0] - p[0]) / lb * r, p[1] + (b[1] - p[1]) / lb * r];
    d += `${i ? 'L' : 'M'}${n(s[0])} ${n(s[1])}Q${n(p[0])} ${n(p[1])} ${n(e[0])} ${n(e[1])}`;
  });
  return d + 'Z';
}
function craft({ body, pods }) { // -> path that fits a box from -0.5 to 0.5
  const w = Math.max(...body.map((p) => p[0])) * 2, h = Math.max(...body.map((p) => p[1])), k = 1 / Math.max(w, h), oy = h / 2;
  const right = body, left = body.slice(1, -1).reverse().map(([x, y, r]) => [-x, y, r]);
  let d = rounded([...right, ...left], k, 0, oy);
  for (const [x, y, pw, ph, r] of pods) for (const s of x < 0 ? [1] : [1, -1]) { const a = s > 0 ? x : -x - pw; d += rounded([[a, y, r], [a + pw, y, r], [a + pw * .86, y + ph, r * .5], [a + pw * .14, y + ph, r * .5]], k, 0, oy); }
  return d;
}
const box = (x, y, w, h) => `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}Z`;
export const SHAPES = {
  jet: craft(HALF.jet), wide: craft(HALF.wide), jumbo: craft(HALF.jumbo), prop: craft(HALF.prop), light: craft(HALF.light), glider: craft(HALF.glider),
  // four blades in motion, cabin, tail boom, tail rotor
  heli: (() => { let d = rounded([[0, -.27, .05], [.06, -.24, .05], [.085, -.12, .08], [.075, .02, .06], [.026, .1, .05], [.018, .4, 0], [.075, .41, .01], [.075, .45, .01], [.016, .455, 0], [0, .48, .01], [-.016, .455, 0], [-.075, .45, .01], [-.075, .41, .01], [-.018, .4, 0], [-.026, .1, .05], [-.075, .02, .06], [-.085, -.12, .08], [-.06, -.24, .05]], 1, 0, 0);
    for (const a of [28, 118, 208, 298]) { const c = Math.cos(a / 57.2958), s = Math.sin(a / 57.2958), q = (x, y) => [x * c - y * s, x * s + y * c - .07]; d += rounded([q(.02, -.013), q(.46, -.019), q(.46, .019), q(.02, .013)], 1, 0, 0); } return d; })(),
  balloon: 'M0 -.48C.26 -.48 .37 -.3 .37 -.13C.37 .07 .17 .2 .085 .31L-.085 .31C-.17 .2 -.37 .07 -.37 -.13C-.37 -.3 -.26 -.48 0 -.48ZM-.07 .37L.07 .37L.058 .48L-.058 .48Z',
  // the long beam with its eight wings and the row of modules across it
  station: (() => { let d = box(-.5, -.0135, 1, .027); for (const a of [-.49, -.355, .255, .39]) d += box(a, -.325, .1, .285) + box(a, .04, .1, .285); return d + box(-.031, -.25, .062, .47) + box(-.12, -.19, .24, .05) + box(-.02, .22, .04, .09) + box(-.175, .035, .055, .15) + box(.12, .035, .055, .15); })(),
  tiangong: box(-.035, -.32, .07, .52) + box(-.36, -.16, .72, .066) + box(-.5, -.3, .15, .35) + box(.35, -.3, .15, .35) + box(-.21, .09, .165, .05) + box(.045, .09, .165, .05),
  rocket: 'M0 -.5C.032 -.468 .046 -.43 .046 -.385L.046 -.3L.036 -.275L.036 .4L.088 .47L.088 .5L.036 .478L.026 .5L-.026 .5L-.036 .478L-.088 .5L-.088 .47L-.036 .4L-.036 -.275L-.046 -.3L-.046 -.385C-.046 -.43 -.032 -.468 0 -.5Z',
};
// Satellites, seen from the side of their wings, in rough proportion: body, wings with their gaps, dishes.
const wings = (from, n, w, h, gap) => { let d = ''; for (let k = 0; k < n; k++) for (const s of [1, -1]) { const x = from + k * (w + gap); d += box(s > 0 ? x : -x - w, -h / 2, w, h); } return d; };
Object.assign(SHAPES, {
  internet: box(-.075, -.05, .15, .1) + box(-.5, -.0725, .405, .145) + box(.095, -.0725, .405, .145), // Starlink: a flat body between two long wings
  navigation: box(-.085, -.1, .17, .2) + box(-.12, -.012, .24, .024) + wings(.12, 2, .175, .17, .02) + 'M-.06 .1L-.035 .16L.035 .16L.06 .1Z',
  tv: box(-.07, -.095, .14, .19) + box(-.1, -.009, .2, .018) + wings(.1, 4, .088, .13, .012) + 'M-.075 -.105C-.16 -.105 -.2 -.16 -.2 -.215C-.13 -.225 -.08 -.18 -.075 -.105ZM.075 -.105C.16 -.105 .2 -.16 .2 -.215C.13 -.225 .08 -.18 .075 -.105Z',
  photos: 'M-.09 -.21L.09 -.21L.09 .13L-.09 .13ZM-.065 .15L.065 .15L.08 .23L-.08 .23Z' + box(-.42, -.14, .29, .15) + box(.13, -.14, .29, .15) + box(-.13, -.075, .26, .02),
  weather: box(-.1, -.13, .2, .26) + box(.1, -.012, .07, .024) + box(.17, -.1, .15, .2) + box(.335, -.1, .15, .2) + 'M-.1 -.03L-.2 -.09L-.2 .09L-.1 .03ZM-.05 .13L-.03 .22L.03 .22L.05 .13Z',
  science: 'M-.1 -.33L.1 -.33L.1 .1L.13 .13L.13 .31L-.13 .31L-.13 .13L-.1 .1ZM.1 -.35L.19 -.46L.21 -.44L.12 -.33Z' + box(-.36, -.13, .2, .38) + box(.16, -.13, .2, .38) + box(-.16, .04, .32, .022), // like the Hubble telescope
  stage: 'M-.105 -.42Q0 -.5 .105 -.42L.105 .26L-.105 .26ZM-.06 .28L.06 .28L.13 .47Q0 .5 -.13 .47Z', // the top part of a rocket with its nozzle
  other: box(-.11, -.11, .22, .22) + wings(.13, 1, .23, .15, 0) + box(-.13, -.012, .26, .024) + box(-.09, -.29, .016, .18) + box(.074, -.29, .016, .18),
});
export const satShape = (name, kind) => (/ R\/B/.test(name) || kind === 'rocket' ? 'stage' : kind === 'phone' || kind === 'military' || kind === 'station' ? 'other' : SHAPES[kind] ? kind : 'other');
export const SLOTS = ['jet', 'wide', 'jumbo', 'prop', 'light', 'heli', 'glider', 'balloon', 'station', 'tiangong'];
// All outlines in one picture for the globe: red = body, green = dark rim around it.
export function sheet(px = 96) {
  const c = document.createElement('canvas'); c.width = px * SLOTS.length; c.height = px; const x = c.getContext('2d');
  SLOTS.forEach((s, i) => { const p = new Path2D(SHAPES[s]), k = px * .82; x.save(); x.translate(px * (i + .5), px * .5); x.scale(k, k); x.lineJoin = 'round'; x.lineWidth = .085; x.strokeStyle = '#0f0'; x.stroke(p); x.fillStyle = '#ff0'; x.fill(p); x.restore(); });
  return c;
}
export function svg(name, size, turn = 0) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  s.setAttribute('viewBox', '-.5 -.5 1 1'); s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', SHAPES[name]); if (turn) p.setAttribute('transform', `rotate(${turn})`); s.append(p); return s;
}
