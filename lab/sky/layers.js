// What is over your head, sorted by height, like the board in a lift: each floor with the pictures of what is there right now.
// A tap rides up to it (up.js).
import { inside } from './things.js';
import * as W from './words.js';

const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const set = (e, x) => { if (e.textContent !== x) e.textContent = x; };
const FLOORS = [
  { id: 'far', lo: 30000, hi: 1e9, go: 35786, b: 'TV and weather', t: '36,000 km', pic: 'tv' },
  { id: 'nav', lo: 2000, hi: 30000, go: 20200, b: 'GPS and others', t: '20,000 km', pic: 'navigation' },
  { id: 'mid', lo: 650, hi: 2000, go: 1200, b: 'OneWeb, weather', t: '650 to 2,000 km', pic: 'oneweb' },
  { id: 'low', lo: 100, hi: 650, go: 480, b: 'Starlink, cameras', t: 'Under 650 km', pic: 'starlink' },
  { id: 'air', lo: 0, hi: 100, go: 10.6, b: 'Planes', t: 'Up to 13 km', pic: 'a320' },
];
const MOST = 3;

export function makeLayers({ box, S, thingOf, go }) {
  const rows = FLOORS.map((f) => {
    const b = el('button', 'lay ' + f.id), x = el('span'), p = el('span', 'pics'), n = el('i'); b.type = 'button'; x.append(el('b', '', f.b), el('span', '', f.t)); b.append(x, p, n); b.onclick = () => go(f.go); box.append(b);
    return { ...f, r: b, p, n, key: '' };
  });
  return {
    set(sats, planes) { // everything over your head
      for (const o of rows) {
        const air = o.id === 'air', l = air ? planes : sats.filter((q) => q.high >= o.lo && q.high < o.hi), kinds = new Map(); for (const q of l) { const k = thingOf(q); kinds.set(k, (kinds.get(k) || 0) + 1); }
        const top = [...kinds].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, MOST).map((q) => q[0]), key = top.join() || '-'; set(o.n, air && S.planes.state !== 'live' ? '' : W.nf(l.length)); o.r.classList.toggle('none', !l.length);
        if (key !== o.key) { o.key = key; o.p.replaceChildren(...(top.length ? top : [o.pic]).map((k) => inside(k, 42, 38))); }
      }
    },
  };
}
