// Which way does the phone point? From its angles, its gyroscope and its compass.
import { RAD, DEG, clamp, norm360, diff180 } from './engine.js';

// From the phone's own angles to three directions (x north, y east, z up): right, up and forward of the screen.
export function basisOf(alpha, beta, gamma, screen = 0) {
  const a = alpha * RAD, b = beta * RAD, g = gamma * RAD, cA = Math.cos(a), sA = Math.sin(a), cB = Math.cos(b), sB = Math.sin(b), cG = Math.cos(g), sG = Math.sin(g);
  let r = [cG * sA + cA * sB * sG, cA * cG - sA * sB * sG, -cB * sG], u = [cA * cB, -cB * sA, sB]; const f = [-(sA * sG - cA * cG * sB), -(cG * sA * sB + cA * sG), -(cB * cG)];
  if (screen) { const s = screen * RAD, c = Math.cos(s), n = Math.sin(s), R = r, U = u; r = R.map((v, i) => v * c + U[i] * n); u = U.map((v, i) => v * c - R[i] * n); } // screen turned on its side
  return { r, u, f };
}
export const turn = (v, deg) => { const c = Math.cos(deg * RAD), s = Math.sin(deg * RAD); return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]]; }; // clockwise seen from above
const way = (v) => norm360(Math.atan2(v[1], v[0]) * DEG), level = (v) => Math.hypot(v[0], v[1]);
// How far has one set of directions to be turned to become the other? All three axes have a say, so it works in every position of the phone.
export function between(from, to) { let s = 0, c = 0; for (const k of ['r', 'u', 'f']) { const a = from[k], b = to[k]; s += a[0] * b[1] - a[1] * b[0]; c += a[0] * b[0] + a[1] * b[1]; } return norm360(Math.atan2(s, c) * DEG); }

// The gyroscope feels every turn exactly, but it starts anywhere. The compass knows north, but it trembles, it comes late,
// and metal pulls it aside, in every direction by another amount. So the compass is heard in all the directions the phone
// has pointed to, and what differs from one direction to the next is told apart from north itself.
const PARTS = 12, LONG = 90, SURE = 4; // directions of 30 degrees; seconds until half of what was heard is forgotten; seconds until a direction counts half, because for a while a compass is wrong in the same way
export function makeNorth() {
  let part, off, odd, was, acc;
  const reset = () => { part = Array.from({ length: PARTS }, () => ({ w: 0, x: 0, y: 0, hx: 0, hy: 0 })); off = null; odd = 0; acc = null; };
  function solve() { // o = c + a * cos(h) + b * sin(h): c is north, a and b are what the metal does
    let w0 = 0, wc = 0, ws = 0, cc = 0, ss = 0, sc = 0, d0 = 0, dc = 0, ds = 0, ref = off;
    for (const p of part) if (p.w > 1e-6) {
      const o = Math.atan2(p.y, p.x) * DEG, h = Math.atan2(p.hy, p.hx), w = p.w / (p.w + SURE), c = Math.cos(h), s = Math.sin(h); ref ??= o; const d = diff180(o, ref);
      w0 += w; wc += w * c; ws += w * s; cc += w * c * c; ss += w * s * s; sc += w * s * c; d0 += w * d; dc += w * d * c; ds += w * d * s;
    }
    if (!w0) return off; cc += .3; ss += .3; // the metal's share is held small as long as only few directions are known
    const D = w0 * (cc * ss - sc * sc) - wc * (wc * ss - sc * ws) + ws * (wc * sc - cc * ws); if (Math.abs(D) < 1e-9) return norm360(ref + d0 / w0);
    return norm360(ref + (d0 * (cc * ss - sc * sc) - wc * (dc * ss - sc * ds) + ws * (dc * sc - cc * ds)) / D);
  }
  function hear(o, h, w, dt) { // o: what the compass says about the gyroscope's start, h: where it was heard, w: how good that is, dt: seconds
    if (off !== null && Math.abs(diff180(o, off)) > 50) { odd += w * dt; if (odd > 2.5) { const a = acc; reset(); acc = a; } else return; } else odd = Math.max(0, odd - dt * w * 2); // it has changed its mind for good: begin again
    const fade = Math.exp(-dt * Math.LN2 / LONG); for (const p of part) { p.w *= fade; p.x *= fade; p.y *= fade; p.hx *= fade; p.hy *= fade; }
    const p = part[Math.floor(norm360(h) / (360 / PARTS)) % PARTS], k = w * dt; p.w += k; p.x += k * Math.cos(o * RAD); p.y += k * Math.sin(o * RAD); p.hx += k * Math.cos(h * RAD); p.hy += k * Math.sin(h * RAD);
    const c = solve(); off = off === null ? c : norm360(off + diff180(c, off) * Math.min(1, dt * 4)); // it glides there
  }
  const slow = (b, t) => { // while the phone turns quickly the compass is behind: then it counts less. Gives the weight and the seconds since the last time.
    const dt = was ? clamp((t - was.t) / 1000, 0, .25) : .016, speed = was && dt > .002 ? Math.acos(clamp(b.f[0] * was.f[0] + b.f[1] * was.f[1] + b.f[2] * was.f[2], -1, 1)) * DEG / dt : 0; was = { f: b.f, t }; return [1 / (1 + (speed / 12) ** 2), dt];
  };
  reset();
  return {
    get off() { return off; }, get acc() { return acc; }, reset() { reset(); was = null; }, get seen() { return part.filter((p) => p.w > .2).length; },
    // An iPhone: its angles start anywhere, and with each of them comes the heading of the compass. That means the top of the phone, or its back once it stands up.
    // Tilted towards you both differ by half a turn, so the answer that fits north as it is known so far is taken. The first ones come while you still read the screen, where both agree.
    phone(b, heading, accuracy = 12, t) {
      const [calm, dt] = slow(b, t); if (!heading && !accuracy) return; // until the compass has found itself it says nothing but zeros
      const good = !(accuracy < 0), first = good && acc === 99; if (!good && acc !== null && acc < 99) return; // it only guesses: a good answer isn't given up for that
      const top = norm360(heading - way(b.u)), back = norm360(heading - way(b.f)); let o, k;
      if (off === null) { o = Math.abs(b.u[2]) < .75 ? top : back; k = 1; } else { const a = Math.abs(diff180(top, off)), c = Math.abs(diff180(back, off)); [o, k] = a <= c ? [top, level(b.u)] : [back, level(b.f)]; }
      if (first) { const old = off; reset(); if (b.f[2] > 0 && old !== null) o = Math.abs(diff180(top, old)) <= Math.abs(diff180(back, old)) ? top : back; } // the first good answer replaces all guesses; held up already, the guess still tells the top from the back
      acc = good ? accuracy : 99; if (k < .3) return; // too steep to tell
      hear(o, heading, calm * k * (good ? clamp(12 / Math.max(accuracy, 6), .1, 2) ** 2 : .02), dt);
    },
    // Android: one sensor with the compass, one with only the gyroscope.
    pair(whole, own, t) { const [calm, dt] = slow(own, t), f = level(whole.f) > .4 ? whole.f : whole.u; hear(between(own, whole), way(f), calm, dt); },
  };
}
