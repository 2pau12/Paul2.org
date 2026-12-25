// "When pigs fly." Here they do: at oradaro.com/pigs, or when somebody types it into the search, every plane on the map turns into a small pig with a wing.
// Only the picture and a few words change. Each pig is a real plane in its real place, and its card says which one. Loaded when somebody wants it.
import { tr } from './tongue.js';
import { count } from './count.js';
import { farm, icons } from './things.js';

const SIGN = 'M5.9 3.8Q3.8 3.4 3.7 3.7Q3.6 4.1 4.4 4.6Q5.2 5.2 5.5 5.8Q5.9 6.4 6.4 6.6Q6.9 6.8 6.7 7.2Q6.5 7.5 6.8 7.8Q7.1 8 6.5 8.6Q5.8 9.2 5 8.9Q4.3 8.5 3.8 8.1Q3.4 7.7 2.9 8Q2.3 8.3 2.5 8.5Q2.6 8.7 2.8 8.6Q3 8.4 3.3 8.6Q3.6 8.7 3.5 9.3Q3.3 9.9 3.5 10.1Q3.6 10.3 3.9 10.3Q4.1 10.3 4.3 9.9Q4.5 9.5 4.7 9.7Q5 9.9 4.8 11.1Q4.6 12.2 4.8 12.9Q4.9 13.6 5.3 14.3Q5.7 14.9 5.7 17.4Q5.6 19.9 6 20.1Q6.4 20.3 7.1 20.2Q7.8 20.1 8.1 19.5Q8.2 18.9 8.8 19.1Q9.4 19.4 10.1 19.3Q10.8 19.2 11 19Q11.1 18.7 11.1 18Q11 17.3 11.4 17.4Q11.8 17.4 12 18.1Q12.1 18.9 12.1 19.7Q12 20.5 12.2 20.8Q12.4 21.1 12.9 21.3Q13.4 21.4 13.9 21.3Q14.5 21.1 14.7 20.6Q14.9 20.1 15.7 20.2Q16.5 20.3 16.9 20.2Q17.4 20.1 17.5 19.6Q17.6 19.2 17.5 18.5Q17.3 17.9 17.3 16.7Q17.3 15.5 19 14.7Q20.6 14 21.4 14Q22.2 14 22.6 13.5Q23 13 23 12.2Q23 11.3 22.8 11Q22.5 10.7 22.2 10.6Q21.9 10.5 22.1 10.3Q22.2 10 22.1 9.7Q22.1 9.3 20.7 8.5Q19.4 7.7 19.6 7Q19.8 6.4 20.9 6.9Q21.9 7.3 21.7 6.8Q21.5 6.2 21 5.8Q20.5 5.4 20 5.4Q19.6 5.3 18.4 5.9Q17.2 6.5 17 6.3Q16.9 6.1 16.2 6Q15.6 5.9 15.2 5.3Q14.8 4.7 14.2 4.2Q13.5 3.6 11.6 3.2Q9.6 2.7 9.4 2.9Q9.2 3.1 9.2 3.2Q9.3 3.4 9.8 3.9Q10.3 4.4 10.4 4.9Q10.6 5.5 11 5.8Q11.5 6 11.2 6.3Q10.9 6.5 10.3 5.9Q9.7 5.2 8.9 4.8Q8.1 4.3 5.9 3.8ZM18.1 10.6a0.8 0.8 0 1 0 1.6 0a0.8 0.8 0 1 0 -1.6 0ZM21.3 12.3a0.5 0.8 0 1 0 1 0a0.5 0.8 0 1 0 -1 0Z'; // for the page in the bar, drawn after the pig itself
const LINK = 'https://oradaro.com/pigs', el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };

// h: { earth: () => the map, seen: () => is a plane on the screen, closer: () => does the map come closer first, all: () => paint everything that shows planes, still: () => nothing may move by itself, hand: () => is this a phone, down: () => bring the map into sight }
export function makePigs(h) {
  const box = el('div'), send = el('button', 'main', tr('Send this to somebody who said “when pigs fly”')), say = el('p', 'dim'), away = el('button', 'text', tr('Show the planes again')), title = document.title, tab = document.querySelector('#tabs [data-tab=planes]'), name = tab.querySelector('span'), was = name.textContent, sign = tab.querySelector('path'), plane = ['d', 'transform', 'fill-rule'].map((k) => [k, sign.getAttribute(k)]);
  let picture = null, timer = 0, told = false; box.id = 'pigs'; say.hidden = true; say.setAttribute('role', 'status'); for (const b of [send, away]) b.type = 'button'; box.append(send, say, away);
  const text = tr('You said “when pigs fly”. They do, right now:');
  send.onclick = async () => {
    const sent = () => { if (!told) count('pigs-share', true); told = true; };
    if (h.hand() && navigator.share) try { await navigator.share({ text, url: LINK }); return sent(); } catch (e) { if (e.name === 'AbortError') return; } // they changed their mind
    let ok = true; try { await navigator.clipboard.writeText(LINK); } catch { const a = el('span', '', LINK); say.replaceChildren(a); say.hidden = false; getSelection().selectAllChildren(a); ok = document.execCommand('copy'); }
    say.hidden = false; say.textContent = ok ? `${tr('Copied')}. ${tr('Now paste it wherever you like.')}` : LINK; if (ok) sent();
  };
  const label = (text, l) => { name.textContent = name.dataset.t = text; for (const [k, v] of l) if (v === null) sign.removeAttribute(k); else sign.setAttribute(k, v); };
  const place = (at) => { if (location.pathname !== at) try { history.replaceState(history.state, '', at); } catch { /* the address stays as it is */ } };
  addEventListener('popstate', () => { if (self.on) place('/pigs'); }); // closing a card or the search takes one step back
  // They turn as soon as there are planes to be seen: at first one has to see that these are planes.
  function turn(on, n = 0) {
    clearTimeout(timer); const m = h.earth().map; if (on && n < 40 && (!picture || m.isMoving() || !h.seen() || h.closer())) { timer = setTimeout(turn, 200, on, n + 1); return; }
    timer = setTimeout(() => { if (!h.earth().none) h.earth().pigs(on, picture, h.still()); farm.on = on; h.all(); place(on ? '/pigs' : '/'); }, on ? 450 : 0);
  }
  const self = {
    on: false, box,
    start() {
      if (self.on) return; self.on = true; document.documentElement.dataset.pigs = ''; document.title = tr('When pigs fly'); label(tr('Pigs'), [['d', SIGN], ['transform', null], ['fill-rule', 'evenodd']]);
      icons('pig', 15).then((p) => { picture = { ...p, shape: p.body.naturalHeight / p.body.naturalWidth * 3 }; }); turn(true); h.all();
    },
    stop() { self.on = false; delete document.documentElement.dataset.pigs; document.title = title; label(was, plane); say.hidden = true; h.down(); turn(false); },
    over: (n) => tr('{0?pig is|pigs are} over your head right now', n), near: (n) => tr('{0?pig is|pigs are} flying near you right now', n), none: tr('No pig is over your head right now'), wait: tr('Listening for pigs'), zoom: tr('Zoom in to see pigs on the map.'),
    look: (n, dark, veil) => (veil === 'fog' ? tr('Fog hides {0?it|them} right now.', n) : veil === 'clouds' ? tr('Clouds hide {0?it|them} right now.', n) : dark ? tr('Look for {0?its|their} blinking lights.', n) : tr('From down here {0?it looks like a plane|they look like planes}.', n)),
  };
  away.onclick = () => self.stop(); return self;
}
