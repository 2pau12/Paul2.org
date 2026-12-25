// The small movements of the page. Whoever asked their device for less motion gets none of them.
// And nobody gets them on a PC that draws without its graphics card: there every movement only makes the page wait.
const asked = matchMedia('(prefers-reduced-motion: reduce)'); let still = false;
export const less = { get matches() { return still || asked.matches; } }, none = () => { still = true; document.documentElement.classList.add('still'); };
const SOFT = 'cubic-bezier(.2, .75, .3, 1)', SPRING = 'cubic-bezier(.3, 1.7, .5, 1)';
export const move = (e, frames, ms, more) => (less.matches || !e || !e.animate || document.hidden ? null : e.animate(frames, { duration: ms, easing: SOFT, ...more }));
const HERE = { opacity: 1, transform: 'none' };

/* ----- a number on a yellow sign turns over like the boards at an airport: only the figures that change ----- */
// The real number stands there from the first moment, also for a voice that reads the page out. The flaps only lie over it, and their figures are written by the style sheet.
export function board(sign, to, first) {
  const was = sign.textContent; if (was === to && !first) return; for (const q of [...sign.children]) q.remove(); sign.textContent = to; if (less.matches || document.hidden || !sign.animate || !sign.offsetParent) return;
  const box = sign.getBoundingClientRect(), r = document.createRange(), old = (first ? '' : was).padStart(to.length).slice(-to.length); let n = 0;
  for (let i = 0; i < to.length; i++) if (/\d/.test(to[i]) && old[i] !== to[i]) {
    r.setStart(sign.firstChild, i); r.setEnd(sign.firstChild, i + 1); const q = r.getBoundingClientRect(), f = document.createElement('i'); f.className = 'flap'; f.setAttribute('aria-hidden', 'true'); f.style.left = q.left - box.left + 'px'; f.style.width = q.width + 'px';
    sign.append(f); flap(f, first ? [...'0123456789'.slice(0, +to[i] + 1).padStart(2)] : [old[i], to[i]], n++ * 70);
  }
}
function flap(f, figures, wait) { // the upper half of the old figure falls, and is the lower half of the new one when it lands
  const half = (c) => { const e = document.createElement('i'); e.className = c; f.append(e); return e; }, up = half('u'), low = half('l'), fall = half('u'), land = half('l'), DARK = { filter: 'brightness(.72)' }; let k = 0;
  const turn = () => {
    if (++k === figures.length) return f.remove(); const ms = k === figures.length - 1 ? 240 : 60; up.dataset.n = land.dataset.n = figures[k]; low.dataset.n = fall.dataset.n = figures[k - 1];
    fall.animate([{ transform: 'rotateX(0deg)' }, { transform: 'rotateX(-90deg)', ...DARK }], { duration: ms / 2, delay: wait, easing: 'ease-in', fill: 'both' });
    land.animate([{ transform: 'rotateX(90deg)', ...DARK }, { transform: 'rotateX(0deg)' }], { duration: ms / 2, delay: wait + ms / 2, easing: 'ease-out', fill: 'both' }).onfinish = turn; wait = 0;
  };
  turn();
}

/* ----- the signs in the bar do what they stand for ----- */
const gone = (x, y, at) => ({ transform: `translate(${x}px, ${y}px)`, opacity: 0, offset: at }), SIGNS = {
  planes: [560, [HERE, { ...gone(17, -17, .42), easing: 'steps(1, end)' }, gone(-17, 17, .43), HERE]], // it flies out at the top and comes back in from below
  rockets: [760, [HERE, { transform: 'translate(-2px, 2px)', opacity: 1, offset: .2 }, { ...gone(20, -20, .5), easing: 'steps(1, end)' }, gone(-13, 13, .51), HERE]], // so does this one, but first it gathers strength
  sats: [900, [{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }]],
  more: [620, [{ transform: 'none' }, { transform: 'rotate(-15deg)' }, { transform: 'rotate(12deg)' }, { transform: 'none' }]], // somebody looks around with them
};
export const sign = (e, k) => { const q = SIGNS[k]; if (q && e) move(e, q[1], q[0]); };

/* ----- something comes onto the page ----- */
export const page = (e, side) => move(e, [{ opacity: 0, transform: `translateX(${side * 14}px)` }, HERE], 150);
export const row = (e, i) => move(e, [{ opacity: 0, transform: 'translateY(6px)' }, HERE], 160, { delay: Math.min(i, 7) * 12, fill: 'backwards' });
export const pop = (e) => move(e, [{ scale: '.55', opacity: 0 }, { scale: '1', opacity: 1 }], 340, { easing: SPRING });
const FROM = { plane: 'translateY(-20px) scale(.5)', rocket: 'translate(-38px, 46px)', sat: 'translate(24px, -20px) rotate(16deg) scale(.84)' }; // it flies towards you, it lifts off, it drifts in
export function card(box, pic, kind) {
  if (FROM[kind]) move(pic, [{ opacity: 0, transform: FROM[kind] }, HERE], 380); let i = 0; for (const e of box.children) if (e !== pic && e.offsetHeight && i < 9) move(e, [{ opacity: .5, transform: 'translateY(6px)' }, HERE], 150, { delay: i++ * 8, fill: 'backwards' });
}
