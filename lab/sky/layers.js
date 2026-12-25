// What is over your head, sorted by height, like the board in a lift: each floor with the pictures of what is there right now.
// A tap rides up to it (up.js).
import { inside } from './things.js';
import * as W from './words.js';
import { tr } from './tongue.js';

const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const set = (e, x) => { if (e.textContent !== x) e.textContent = x; };
const FLOORS = [
  { id: 'far', lo: 30000, hi: 1e9, go: 35786, b: tr('TV and weather'), t: tr('{0} km', 36000), mi: '22,000 miles', pic: 'tv' },
  { id: 'nav', lo: 2000, hi: 30000, go: 20200, b: tr('GPS and others'), t: tr('{0} km', 20000), mi: '12,500 miles', pic: 'gps3' },
  { id: 'mid', lo: 650, hi: 2000, go: 1200, b: tr('OneWeb, weather'), t: tr('{0} to {1} km', 650, 2000), mi: '400 to 1,200 miles', pic: 'oneweb' },
  { id: 'low', lo: 100, hi: 650, go: 480, b: tr('Starlink, cameras'), t: tr('Under {0} km', 650), mi: 'Under 400 miles', pic: 'starlink' },
];
const MOST = 3;

export function makeLayers({ box, thingOf, go }) {
  const rows = FLOORS.map((f) => {
    const b = el('button', 'lay ' + f.id), x = el('span'), p = el('span', 'pics'), n = el('i'); b.type = 'button'; x.append(el('b', '', f.b), el('span', '', W.miles ? f.mi : f.t)); b.append(x, p, n); b.onclick = () => go(f.go); box.append(b);
    return { ...f, r: b, p, n, key: '' };
  });
  return {
    set(sats) { // everything over your head
      for (const o of rows) {
        const l = sats.filter((q) => q.high >= o.lo && q.high < o.hi), kinds = new Map(); for (const q of l) { const k = thingOf(q); kinds.set(k, (kinds.get(k) || 0) + 1); }
        const top = [...kinds].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, MOST).map((q) => q[0]), key = top.join() || '-'; set(o.n, W.nf(l.length)); o.r.classList.toggle('none', !l.length);
        if (key !== o.key) { o.key = key; o.p.replaceChildren(...(top.length ? top : [o.pic]).map((k) => inside(k, 42, 38))); }
      }
    },
  };
}
