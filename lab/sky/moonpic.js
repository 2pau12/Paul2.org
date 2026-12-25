// The Moon as it stands in the sky at the moment of a crossing (moon.js), seen from the middle of the strip: turned and lit as it is then, and the station flies over it in its true size.
// Both are NASA's own photo of December 2, 2017, when the station crossed the Moon over Pennsylvania (NASA/Joel Kowsky, NHQ201712020001).
// And the words that the page about it (crossing.js) and the card on the map (app.js) share.
import { far, hms, nf, whereWords, wind } from './words.js';
import { tr } from './tongue.js';
const RAD = Math.PI / 180, PHOTO = { r: 356 / 720, away: 410, wide: .555, part: 85 / 2710, to: Math.atan2(.755, -.656) }; // the Moon's radius in the picture. Then: km to the station, the Moon's width in degrees, how much of it the outline's picture covers, which way it flew
const pics = {}, pic = (n) => pics[n] || (pics[n] = new Promise((yes, no) => { const i = new Image(); i.onload = () => yes(i); i.onerror = () => { delete pics[n]; no(new Error(n)); }; i.src = `/art/${n}.webp`; }));
const paper = (n) => Object.assign(document.createElement('canvas'), { width: n, height: n });

// Its face, n pixels wide. m: { north: which way its own north points, tilt: which side the Sun shines on, both clockwise from straight up in degrees, lit: how much of it shines }
async function face(m, n) {
  const c = paper(n), x = c.getContext('2d', { willReadFrequently: true }), k = n / (2 * PHOTO.r); x.translate(n / 2, n / 2); x.rotate(m.north * RAD); x.drawImage(await pic('moon'), -k / 2, -k / 2, k, k);
  const d = x.getImageData(0, 0, n, n), p = d.data, a = Math.acos(Math.max(-1, Math.min(1, 2 * m.lit - 1))), sx = Math.sin(a) * Math.sin(m.tilt * RAD), sy = Math.sin(a) * Math.cos(m.tilt * RAD), sz = Math.cos(a);
  for (let j = 0, i = 0; j < n; j++) for (let l = 0; l < n; l++, i += 4) { // how its dusty ground really throws the light back: the full Moon is equally bright everywhere, and towards the night it fades
    const u = (l + .5) * 2 / n - 1, v = 1 - (j + .5) * 2 / n, q = 1 - u * u - v * v, edge = (1 - Math.hypot(u, v)) * n / 2; if (edge < 1) p[i + 3] *= Math.max(0, edge); if (q <= 0) continue; const z = Math.sqrt(q), s = u * sx + v * sy + z * sz, f = s <= 0 ? 0 : Math.min(1.1, Math.sqrt(2 * s / (s + z))); p[i] *= f; p[i + 1] *= f; p[i + 2] *= f; if (f < .1) p[i + 3] *= f * 10; // its night is as black as the sky around it
  }
  x.putImageData(d, 0, 0); return c;
}

// In the shadow of the Earth the station is black in front of the Moon, as in the photo. When the Sun shines on it, it is brighter than the Moon's grey dust
function lit(iss) { const c = paper(iss.width), x = c.getContext('2d'); x.drawImage(iss, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); return c; }

// Shows one crossing on a canvas, again and again. c: from crossings() in moon.js. Gives back { slow(times), stop() }
export async function show(canvas, c, { slow = 8, still = false, lens = true } = {}) {
  const w = canvas.clientWidth || canvas.size || 300, h = canvas.clientHeight || w, k = Math.min(3, devicePixelRatio || 1), R = Math.min(w, h) * .41, mx = w / 2, my = h / 2, x = canvas.getContext('2d'); canvas.width = Math.round(w * k); canvas.height = Math.round(h * k);
  const [moon, dark] = await Promise.all([face(c.moon, Math.round(R * 2 * k)), pic('moon-iss')]), iss = c.shine ? lit(dark) : dark, vx = c.path[2] - c.path[0], vy = -(c.path[3] - c.path[1]), v = Math.hypot(vx, vy), size = 2 * R * PHOTO.part * (PHOTO.away / c.sat) * (PHOTO.wide / (2 * c.moon.r)), turn = Math.atan2(vy, vx) - PHOTO.to, far = 1.5 / v; // far: seconds from the middle to the end of the picture
  const station = (g, px, py, s) => { g.save(); g.translate(px, py); g.rotate(turn); g.drawImage(iss, -s / 2, -s / 2, s, s); g.restore(); };
  const Q = Math.min(w, h) * .15, lx = w - Q - 12, ly = h - Q - 12, Z = 7; let times = slow, id = 0, from = performance.now(), over = false;
  function draw(t) { // t: seconds before or after the middle
    const px = mx + vx * t * R, py = my + vy * t * R, on = Math.abs(t) * v < 1; x.setTransform(k, 0, 0, k, 0, 0); x.fillStyle = '#07080a'; x.fillRect(0, 0, w, h); x.drawImage(moon, mx - R, my - R, R * 2, R * 2);
    x.strokeStyle = x.fillStyle = '#ffc629'; x.lineWidth = 1.6; x.beginPath(); const ux = vx / v, uy = vy / v, at = (f, s = 0) => [mx + ux * f * R - uy * s, my + uy * f * R + ux * s]; x.moveTo(...at(-1.42)); x.lineTo(...at(-1.09)); x.moveTo(...at(1.09)); x.lineTo(...at(1.36)); x.stroke(); x.beginPath(); x.moveTo(...at(1.44)); x.lineTo(...at(1.34, 4.5)); x.lineTo(...at(1.34, -4.5)); x.fill(); // where it comes from and where it goes
    if (on) station(x, px, py, size); else if (c.shine) { x.beginPath(); x.arc(px, py, 1.5, 0, 7); x.fillStyle = '#fff'; x.fill(); }
    if (lens && w > 200) { x.save(); x.beginPath(); x.arc(lx, ly, Q, 0, 7); x.fillStyle = '#07080a'; x.fill(); x.save(); x.clip(); x.translate(lx, ly); x.scale(Z, Z); x.translate(-px, -py); x.drawImage(moon, mx - R, my - R, R * 2, R * 2); station(x, px, py, size); x.restore(); x.lineWidth = 2; x.strokeStyle = '#fff'; x.stroke(); x.restore(); }
  }
  const tick = (now) => { const all = 2 * far * times * 1000, t = (now - from) % (all + 900); if (!document.hidden) draw(Math.min(1, t / all) * 2 * far - far); if (!over) id = requestAnimationFrame(tick); };
  if (still) draw(0); else id = requestAnimationFrame(tick);
  return { slow(n) { times = n; from = performance.now(); }, stop() { over = true; cancelAnimationFrame(id); }, draw };
}

/* ---------- the words ---------- */
export const facts = (c, sky) => [[tr('Where to look'), whereWords(c.moon)], [tr('Weather'), sky], [tr('The strip'), tr('{0} wide', far(c.half * 2))], [tr('Its middle'), `${c.lat.toFixed(4)}, ${c.lon.toFixed(4)}`]].filter((f) => f[1]);
export const sight = (c) => (c.shine ? tr('A bright point flies up to the Moon. The Sun shines on the station, so in front of the Moon it is a small bright shape.') : tr('Nothing before and nothing after: the station is in the shadow of the Earth. You only see it in front of the Moon, as a small dark shape.'));
export const takes = (c) => tr('{0} seconds in front of the Moon.', nf(c.secs, 2));
// For the calendar, which rings ten minutes before: so it begins twenty minutes early, and there is time to get there. The place itself stays on this device
export const reminder = (c) => ({ t: c.t - 12e5, till: c.t + 6e4, a: tr('{0}: the space station crosses the Moon', hms(c.t)), b: `${tr('Look {0}', wind(c.moon.az).to)}. ${tr('Before you leave, look at oradaro.com once more: the strip can still move a little.')}` });
