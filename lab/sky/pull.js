// The card over the map is pulled up and down with a finger. Browsers do that by themselves, but on the iPhone some don't, because the space above the card lets
// every touch through to the map (WebKit bug 183870; app.css has a way around it). So the pull is watched: when the finger moves and the card stays where it is,
// the card is moved from here, from then on.
export function pull(card, sheet, { active, rests }) { // active(): is it over the map? rests(): where it likes to stop
  let t = null, own = false, frame = 0; const most = () => card.scrollHeight - card.clientHeight, room = (dy) => (dy < 0 ? card.scrollTop < most() - 1 : card.scrollTop > 0);
  function glide(v) { // it rolls on for a moment; close to a resting place it goes there
    let to = Math.max(0, Math.min(most(), card.scrollTop + v * 330)); for (const r of rests()) if (Math.abs(to - r) < innerHeight * .1) to = Math.min(r, most());
    const from = card.scrollTop, t0 = performance.now(), step = () => { const k = Math.exp((t0 - performance.now()) / 160), on = Math.abs(from - to) * k > .5; card.scrollTop = on ? to + (from - to) * k : to; if (on) frame = requestAnimationFrame(step); }; frame = requestAnimationFrame(step);
  }
  const speed = (l) => { const a = l[0], b = l[l.length - 1]; return b[0] - a[0] > 4 && performance.now() - b[0] < 90 ? (a[1] - b[1]) / (b[0] - a[0]) : 0; };
  function take(q) { own = true; card.style.scrollSnapType = 'none'; sheet.addEventListener('touchmove', keep, { passive: false }); if (q.up) glide(q.v); else if (q === t) { q.mine = true; q.y = q.last; q.top = card.scrollTop; } }
  addEventListener('pointerdown', () => cancelAnimationFrame(frame), { passive: true, capture: true }); // whatever is touched next, it stops
  const keep = (e) => { if (t && t.mine && e.cancelable) e.preventDefault(); }; // nothing else happens with this touch: no tap at its end, no bouncing page
  sheet.addEventListener('touchstart', (e) => {
    const q = e.touches[0]; t = e.touches.length === 1 && active() ? { x: q.clientX, y: q.clientY, last: q.clientY, top: card.scrollTop, log: [[performance.now(), q.clientY]] } : null;
  }, { passive: true });
  sheet.addEventListener('touchmove', (e) => {
    if (!t) return; const f = e.touches[0], dy = f.clientY - t.y; if (e.touches.length > 1 || (!t.mine && Math.abs(f.clientX - t.x) > Math.max(12, Math.abs(dy)))) { t = null; return; }
    t.last = f.clientY; t.log.push([performance.now(), f.clientY]); if (t.log.length > 5) t.log.shift();
    if (t.mine) card.scrollTop = t.top - dy; else if (own) { if (Math.abs(dy) > 5) { t.mine = true; t.y += Math.sign(dy) * 5; card.scrollTop = t.top - (f.clientY - t.y); } } else if (!t.asked && Math.abs(dy) > 14 && room(dy)) {
      const q = t; q.asked = true; const still = () => card.scrollTop === q.top; setTimeout(() => still() && requestAnimationFrame(() => setTimeout(() => still() && take(q), 60)), 130); // a busy phone may only be late, so it is asked twice
    }
  }, { passive: true });
  const end = () => { if (!t) return; const q = t; t = null; q.up = true; q.v = speed(q.log); if (q.mine) glide(q.v); };
  sheet.addEventListener('touchend', end); sheet.addEventListener('touchcancel', end);
}
