// From the ground up to 36,000 km and more: everything that is above you right now, at its real height, in one long scroll.
// Left is west, right is east, the dashed line is straight up from you. Everything moves as it really does.
import { big, inside } from './things.js';
import * as W from './words.js';
import { tr } from './tongue.js';

const $ = (s) => document.querySelector(s), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const set = (e, x) => { if (e.textContent !== x) e.textContent = x; }, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const GAP = 10, WORDS = 52, YOU = 84, RULER = 70, MOON = 384400; // pixels above and below a picture, for the words under it, for the person on the ground, and for the ruler on the left
// The scale: how many pixels of empty way there are up to a height. Every thing and every note adds the room it needs. In that room the height stands still: two at the same height hang one over the other, and next to both the ruler says the same.
const AIR = [[.002, 0], [.33, 60], [.828, 130], [4, 500], [8.849, 760], [12.6, 880], [18, 1080], [25, 1240], [35, 1410], [41.4, 1550], [90, 1810], [100, 1880], [180, 2040], [327, 2240], [650, 2360], [2000, 2520], [6371, 2850], [12742, 3180], [18000, 3480], [26000, 3680], [34500, 4010], [37000, 4110], [41000, 4370], [150000, 5200]];
const between = (l, v, a = 0, b = 1) => { if (v <= l[0][a]) return l[0][b]; let i = 1; while (i < l.length - 1 && l[i][a] < v) i++; const p = l[i - 1], q = l[i]; return p[b] + (q[b] - p[b]) * clamp((v - p[a]) / (q[a] - p[a] || 1), 0, 1); };
const NOTES = [
  [.33, tr('The Eiffel Tower ends here'), tr('{0} m', 330)], [.828, tr('The tallest building ends here'), tr('Burj Khalifa in Dubai, {0} m', 828)], [4, tr('Skydivers jump from here'), tr('About {0} km', 4)], [8.849, tr('The top of Mount Everest'), tr('{0} m', 8849)],
  [18, tr('Concorde flew this high'), tr('{0} km, faster than sound', 18)], [25, tr('The ozone layer'), tr('It holds back most of the UV light from the sun')], [35, tr('Weather balloons get this high'), tr('After about two hours. Then they burst.')], [41.4, tr('The highest parachute jump'), 'Alan Eustace, 2014'],
  [90, tr('Shooting stars light up here'), tr('Most are no bigger than a grain of sand')], [100, tr('Space begins here'), tr('{0} km up', 100)], [180, tr('The northern lights'), tr('They glow between {0} and {1} km', 100, 300)], [327, tr('The first person in space flew this high'), tr('Yuri Gagarin, 1961')],
  [2000, tr('The low orbits end here'), tr('One lap takes about two hours')], [6371, tr('Gravity is a quarter as strong here'), tr('{0} km', 6371)], [12742, tr('The whole Earth would fit below you'), tr('{0} km', 12742)],
];
// The same with feet and miles: how high exactly, and the words that hold a number
const IN_MILES = { .33: [.33, '1,083 ft'], .828: [.828, 'Burj Khalifa in Dubai, 2,717 ft'], 4: [3.9624, 'About 13,000 ft'], 8.849: [8.849, '29,032 ft'], 18: [18.288, '60,000 ft, faster than sound'], 25: [24.9936], 35: [35.052], 41.4: [41.419], 100: [100, '62 miles up'], 180: [180, 'They glow between 60 and 190 miles'], 6371: [6371, '3,959 miles'], 12742: [12742, '7,918 miles'] };
const ZONES = [[.05, tr('On the ground')], [3.5, tr('Small planes and helicopters')], [13, tr('Where planes fly')], [50, tr('Only balloons get here')], [100, tr('Shooting stars burn up')], [330, tr('Too low for satellites')], [445, tr('Space stations')], [600, tr('Starlink and small satellites')], [2000, tr('Cameras, weather, old rockets')], [18000, tr('Almost nothing here')], [26000, tr('Navigation satellites')], [34000, tr('Almost nothing here')], [1e9, tr('Television and weather')]];
const FLOORS = [[tr('You'), 0], [tr('Planes'), 10.6], [tr('Space'), 100], [tr('Station'), 420], ['Starlink', 480], ['GPS', 20200], [tr('TV'), 35786]];
// Round numbers for the ruler: kilometres, or feet up to 150,000 of them and miles from there on. The second number is how many kilometres one of them has
const STEPS = [.1, .2, .5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000], stepsAt = (h) => (!W.miles ? [STEPS, 1] : h < 45.7 ? [[200, 500, 1000, 2000, 5000, 10000, 20000, 50000], 3.048e-4] : [STEPS.slice(3), 1.609344]);
const PERSON = 'M9.700 3.100C9.500 1.300 10.900 -.1 12.700 -.1C14.500 -.1 15.800 1.300 15.700 3.100C15.600 4.900 14.200 6.200 12.500 6.100C10.900 6.000 9.900 4.800 9.700 3.100ZM8.900 7.300C10.200 6.700 12.200 6.900 13.300 7.600L17.700 5.700L16.200 2.700L17.500 2.000L19.700 6.300L14.300 9.900L14.000 16.500L15.300 26.600L12.900 27.000L10.900 18.300L8.200 27.000L5.900 26.500L7.500 16.500L7.400 11.200L5.600 13.300L6.100 17.300L4.500 17.500L3.500 12.600Z';
export const highText = (km) => W.high(km, true);

// things(): what is above you now, each { id, thing, title, sub, km, on: worth a look, off: not over you now, at(t) -> { u: -1 west to 1 east, deg: which way a plane turns to you }, go }
export function makeUp({ things, count, place, select, closed }) {
  const root = $('#up'), sc = $('#up-s'), box = $('#up-c'), cv = $('#up-r'), x = cv.getContext('2d'), sign = $('#up-n'), zone = $('#up-z'), nav = $('#up-f'), still = matchMedia('(prefers-reduced-motion: reduce)');
  let open = false, clock = null, nodes = [], list = [], scale = [[0, 0], [1, 1]], ticks = [], top = 41000, wide = 0, high = 0, eye = 0, ground = 0, km = 0, ride = null, last = 0, touched = 0, fingers = 0, drawn = '';
  let old = null; // the scale before the last change, while it still moves over to the new one
  const pixels = () => ground - sc.scrollTop - eye, mid = () => (RULER + wide) / 2; // how far up the middle of the screen is. mid: straight up from you
  const yOf = (h) => { const b = between(scale, h); if (!old) return b; const f = old.f; return b * f + (between(old.scale, h) + old.shift) * (1 - f); };

  /* ---------- where everything hangs ---------- */
  function fit() {
    const d = Math.min(3, devicePixelRatio || 1); wide = box.clientWidth; high = sc.clientHeight; eye = Math.round(high * .5); cv.width = Math.round(wide * d); cv.height = Math.round(high * d); cv.style.width = wide + 'px'; cv.style.height = high + 'px'; cv.style.left = box.getBoundingClientRect().left - root.getBoundingClientRect().left + 'px'; x.setTransform(d, 0, 0, d, 0, 0); drawn = '';
  }
  const over = (k) => nodes[k - 1].km > nodes[k].km && highText(nodes[k - 1].km) !== highText(nodes[k].km); // two with the same number don't change places all the time
  function build() { // the way up, from the ground: air, and the room for each thing
    for (let i = 1; i < nodes.length; i++) for (let k = i; k && over(k); k--) [nodes[k - 1], nodes[k]] = [nodes[k], nodes[k - 1]];
    let sum = YOU, k = 0, h = 0; const p = [[0, 0]];
    for (const n of nodes) { h = Math.max(h, n.km); while (k < AIR.length && AIR[k][0] < h) { p.push([AIR[k][0], AIR[k][1] + sum]); k++; } n.air = between(AIR, h); p.push([h, n.air + sum]); sum += n.dn; n.to = n.air + sum; sum += n.up; p.push([h, n.air + sum]); n.own = between(AIR, n.km); }
    scale = p; ticks = []; const end = h, next = (h, room) => { const y = between(AIR, h), [steps, one] = stepsAt(h), at = (q) => Math.round((Math.floor(h / one / q + 1e-6) + 1) * q * 10) / 10 * one; return at(steps.find((q) => between(AIR, at(q)) - y >= room) || steps[steps.length - 1]); }, large = new Set(); // round numbers: small lines, and large ones that are far enough apart to be read
    for (h = 0; h < end; h = next(h, 62)) large.add(h); for (h = 0; h < end; h = next(h, 12)) ticks.push({ h, y: between(scale, h), large: large.delete(h) }); for (const q of large) ticks.push({ h: q, y: between(scale, q), large: true }); ticks.sort((a, b) => a.h - b.h);
    const words = nodes.map((n) => [n.to + (n.note ? 9 : 0), 20]); for (const size of [true, false]) for (const q of ticks) if (q.h && q.large === size && words.every(([y, room]) => Math.abs(y - q.y) >= Math.max(room, size ? 22 : 40))) { q.said = true; words.push([q.y, 0]); } // every thing says its own height, the round numbers stand where there is room
    ground = nodes[nodes.length - 1].to + eye; box.style.height = ground + high - eye + 'px'; $('#up-g').style.top = ground + 'px';
  }
  // Something came or went: the rest makes room, but what one looks at stays where it is.
  function settle(first) {
    const t = performance.now(), here = first ? 0 : pixels(); let a = { v: 0, to: 0 }; for (const n of nodes) if (!n.gone && Math.abs(n.v - here) < Math.abs(a.v - here)) a = n;
    const was = a.to, scaleWas = scale; nodes = nodes.filter((n) => { if (!n.gone || t - n.gone < 650) return true; n.e.remove(); return false; });
    for (const o of list) if (!nodes.some((n) => n.id === o.id)) nodes.push(node(o));
    build(); if (first) { for (const n of nodes) n.v = n.to; sc.scrollTop = ground - eye; return; }
    const shift = a.to - was; for (const n of nodes) n.v = n.v === undefined ? n.to : n.v + shift; sc.scrollTop = ground - eye - here - shift; old = { scale: scaleWas, shift, t, f: 0 };
  }
  function note(h, a, b) { const e = el('div', 'mk'), n = { id: 'n' + h, note: true, e, km: h, up: 12 }; e.append(el('b', '', a), el('span', '', b)); box.append(e); size(n); nodes.push(n); }
  function size(n) { if (n.note) { n.lw = Math.max(...[...n.e.children].map((q) => q.offsetWidth)); n.high = n.e.offsetHeight; n.dn = n.high + 12; } else n.reach = Math.max(16, (wide - RULER - n.pic.w) / 2 - 2); }
  function node(o) {
    const e = el('button', 'it'), t = el('b'), s = el('span'), w = el('span', 'w'), k = o.off ? .62 : 1, big2 = /^(iss|tiangong)$/.test(o.thing) ? 1.9 : 1; e.type = 'button';
    const pic = inside(o.thing, clamp(Math.min(wide * .43, 250) * big(o.thing) * k, 56, (wide - RULER) * .86), (wide > 600 ? 185 : 128) * big2 * k); w.append(t, s); e.append(pic, w); box.append(e); pic.style.left = -pic.w / 2 + 'px'; pic.style.top = -pic.h / 2 + 'px'; w.style.top = pic.h / 2 + 6 + 'px';
    const n = { id: o.id, e, t, s, w, pic, off: !!o.off, km: o.km, up: pic.h / 2 + GAP, dn: pic.h / 2 + WORDS + GAP, born: performance.now() }; e.onclick = () => select(n.o.go, close); size(n); say(n, o); return n;
  }
  function say(n, o) { n.o = o; n.km = o.km; set(n.t, o.title); if (n.sub !== o.sub) { n.sub = o.sub; n.s.textContent = o.sub; n.lw = 0; } n.e.classList.toggle('on', !!o.on); n.e.classList.toggle('off', !!o.off); }
  function refresh() { // once a second
    if (!open) return; const t = performance.now(), have = new Map(nodes.map((n) => [n.id, n])); list = things(); let change = false;
    for (const o of list) { const n = have.get(o.id); if (n && n.off === !!o.off) { say(n, o); n.gone = 0; have.delete(o.id); if (Math.abs(between(AIR, o.km) - n.own) > 2) change = true; } else change = true; if (n && n.off !== !!o.off) n.id = 'was ' + n.id; }
    for (const n of have.values()) if (!n.note) { n.gone ||= t; change = true; }
    for (let i = 1; i < nodes.length; i++) change ||= over(i);
    if (change && !ride && !fingers && t - touched > 200) settle(); // never while one is scrolling
  }

  /* ---------- drawing ---------- */
  function ruler(t) {
    const st = Math.round(sc.scrollTop), key = [st, wide, high, document.documentElement.dataset.theme].join(), live = !!old || nodes.some((n) => n.seen && n.o && !n.o.off); if (key === drawn && !live) return; drawn = key;
    const c = getComputedStyle(root), ink = c.getPropertyValue('--ink'), faint = c.getPropertyValue('--faint'), line = c.getPropertyValue('--line'), y = (h) => ground - yOf(h) - st, end = nodes[nodes.length - 1].km; x.clearRect(0, 0, wide, high);
    x.strokeStyle = faint; x.globalAlpha = .7; x.lineWidth = 1; x.setLineDash([2, 5]); x.lineDashOffset = -(st % 7); x.beginPath(); x.moveTo(mid(), Math.max(-7, y(end))); x.lineTo(mid(), Math.min(high, y(0) - 78)); x.stroke(); x.setLineDash([]); x.globalAlpha = 1;
    x.textBaseline = 'middle'; const line1 = (y, to, color) => { x.strokeStyle = color; x.beginPath(); x.moveTo(0, Math.round(y) + .5); x.lineTo(to, Math.round(y) + .5); x.stroke(); };
    x.font = '520 12px Archivo, sans-serif'; x.fillStyle = faint; const own = new Set(nodes.filter((n) => n.seen && !n.gone).map((n) => highText(n.km))); for (const q of ticks) { const a = y(q.h); if (a < -20) break; if (a > high + 20) continue; line1(a, q.large || q.said ? 12 : 6, q.large || q.said ? faint : line); if (q.said && !own.has(highText(q.h))) x.fillText(highText(q.h), 16, a); }
    x.font = '640 12px Archivo, sans-serif'; for (const n of nodes) { // the height of each thing, right next to it
      if (!n.seen || n.gone) continue; const at = n.sy - (n.note ? 9 : 0); if (at < -20 || at > high + 20) continue; x.globalAlpha = n.note ? 1 : n.a; x.fillStyle = n.note || n.off ? faint : ink; if (!n.note) line1(at, 12, x.fillStyle); x.fillText(highText(n.km), 16, at);
    } x.globalAlpha = 1;
    // where each one came from in the last seconds
    x.lineCap = 'round'; x.lineWidth = 2; x.globalAlpha = .28;
    for (const n of nodes) { if (!n.seen || !n.o || n.o.off || n.gone) continue; const q = n.o.at(t - 24000); if (!q) continue; const x0 = mid() + q.u * n.reach; if (Math.abs(n.x - x0) < 6) continue; const g = x.createLinearGradient(x0, 0, n.x, 0); g.addColorStop(0, 'transparent'); g.addColorStop(1, ink); x.strokeStyle = g; x.beginPath(); x.moveTo(x0, n.sy); x.lineTo(n.x, n.sy); x.stroke(); } x.globalAlpha = 1;
  }
  function frame(ts) {
    if (!open) return; requestAnimationFrame(frame); const dt = Math.min(80, ts - last); last = ts;
    if (sc.clientHeight !== high || box.clientWidth !== wide) { const here = pixels(), a = nodes.reduce((b, n) => (Math.abs(n.v - here) < Math.abs(b.v - here) ? n : b), { v: 0, to: 0 }), far = here - a.v; fit(); for (const n of nodes) size(n); build(); old = null; for (const n of nodes) n.v = n.to; sc.scrollTop = ground - eye - a.to - far; }
    if (old) { old.f = 1 - Math.exp(-(ts - old.t) / 160); if (old.f > .995) old = null; }
    if (ride) { const f = clamp((ts - ride.t) / ride.ms, 0, 1), q = f < .5 ? 4 * f ** 3 : 1 - (-2 * f + 2) ** 3 / 2; sc.scrollTop = ground - eye - (ride.a + (ride.b - ride.a) * q); if (f === 1) ride = null; }
    const st = sc.scrollTop, t = clock(), here = pixels(), it = nodes.find((n) => !n.gone && here > n.v - n.dn && here < n.v + n.up); km = it ? it.km : Math.max(0, between(scale, here, 1, 0)); if (km < .004) km = 0; set(sign, highText(km)); set(zone, ZONES.find((z) => km <= z[0])[1]);
    const k = km < .3 ? 0 : FLOORS.reduce((a, f, i) => { const q = i ? Math.abs(Math.log(km / f[1])) : 9; return q < a.q ? { q, i } : a; }, { q: .32, i: -1 }).i; if (nav.k !== k) { nav.k = k; [...nav.children].forEach((b, i) => (i === k ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'))); }
    for (const n of nodes) {
      n.v += (n.to - n.v) * (1 - Math.exp(-dt / 160)); const y = ground - n.v; n.sy = y - st; const see = n.sy > -220 && n.sy < high + 220; if (see !== n.seen) { n.seen = see; n.e.style.visibility = see ? 'visible' : 'hidden'; } if (!see) continue;
      if (n.note) { if (n.py !== y) { n.py = y; n.e.style.transform = `translateY(${y.toFixed(1)}px)`; } continue; }
      const p = n.o.at(t) || { u: 0 }; n.x = mid() + p.u * n.reach; if (p.deg !== undefined && n.pic.face) n.pic.face(p.deg);
      n.e.style.transform = `translate(${n.x.toFixed(2)}px,${y.toFixed(1)}px)`; const a = n.gone ? clamp(1 - (ts - n.gone) / 600, 0, 1) : clamp((ts - n.born) / 500, 0, 1); if (n.a !== a) { n.a = a; n.e.style.opacity = a; }
      n.lw ||= n.w.offsetWidth; const s = clamp(n.x, RULER + n.lw / 2, wide - 10 - n.lw / 2) - n.x; if (Math.abs(s - (n.ls ?? 1e9)) > .3) { n.ls = s; n.w.style.transform = `translateX(calc(-50% + ${s.toFixed(1)}px))`; }
    }
    ruler(t);
  }
  function go(h) { // to a height, or to the thing that is closest to it
    let b = h ? between(scale, h) : 0, best = null; if (h) for (const n of nodes) { const q = Math.abs(Math.log(n.km / h)); if (!n.gone && q < .25 && (!best || q < best.q)) best = { q, n }; } if (best) b = best.n.to; const a = pixels();
    if (still.matches) { sc.scrollTop = ground - eye - b; return; } ride = { a, b, t: performance.now(), ms: clamp(500 + Math.abs(b - a) * .32, 700, 3600) };
  }

  /* ---------- opening and closing ---------- */
  function start(h, now) {
    clock = now; open = true; root.hidden = false; document.documentElement.classList.add('upped'); fit(); list = things(); old = null; ride = null; fingers = 0; for (const n of nodes) n.e.remove(); nodes = []; for (const [k, a, b] of NOTES) { const [h, c] = (W.miles && IN_MILES[k]) || [k]; note(h, a, c || b); }
    top = Math.max(41000, ...list.map((o) => o.km * 1.03)); const n = count(); if (n) note(35786, tr('One lap takes a whole day here'), tr('So they stay above the same place. {0} of them stand in your sky, and TV dishes point at some of them.', n)); note(top, tr('The Moon is {0} times farther away', Math.round(MOON / top)), tr('That was everything above you'));
    set($('#up-w'), place()); settle(true); last = performance.now(); requestAnimationFrame(frame); sc.focus({ preventScroll: true }); if (h) go(h);
  }
  function close() { if (!open) return; open = false; ride = null; root.hidden = true; document.documentElement.classList.remove('upped'); for (const n of nodes) n.e.remove(); nodes = []; closed(); }
  const stop = () => { ride = null; touched = performance.now(); }; for (const k of ['wheel', 'pointerdown']) sc.addEventListener(k, stop, { passive: true }); sc.addEventListener('keydown', (e) => { if (/^(Arrow|Page|Home|End| )/.test(e.key)) stop(); });
  for (const k of ['touchstart', 'touchend', 'touchcancel']) sc.addEventListener(k, (e) => { fingers = e.touches.length; stop(); }, { passive: true }); sc.addEventListener('scroll', () => { if (!ride) touched = performance.now(); }, { passive: true });
  for (const [b, h] of FLOORS) { const e = el('button', '', b); e.type = 'button'; e.onclick = () => go(h); nav.append(e); } $('#up-x').onclick = close; $('#up-b').onclick = () => go(10.6);
  { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 -1 24 28'); s.setAttribute('width', 60); s.setAttribute('height', 70); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', PERSON); s.append(p); $('#up-g').prepend(s); }
  return { open: start, close, refresh, get isOpen() { return open; }, get km() { return km; }, get nodes() { return nodes; }, kmAt: (st) => between(scale, ground - st - eye, 1, 0), at: (n) => between(scale, n.to, 1, 0) };
}
