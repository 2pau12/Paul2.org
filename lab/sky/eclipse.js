// "Solar eclipse on August 2, 2027: what will you see?" (eclipse.html): how much of the Sun disappears at the visitor's place, when, and how that looks.
// This device works it out by itself (shadow.js). Before that day it says what is to come, on the day it follows the clock, afterwards it says how it was.
import { $, el, set, load, place } from './near.js';
import { sunAt, course } from './shadow.js';
(async () => {
  const [{ hm, far, inTime, whereWords, cap }, { tr, town, locale }, { makeRemind }] = await load('words', 'tongue', 'remind');
  // Cities in the band where the Sun disappears completely. The ones with a 1 are only named to people who live close by
  const BAND = [['Cádiz', 36.53, -6.29], ['Marbella', 36.52, -4.89], ['Málaga', 36.72, -4.42], ['Tangier', 35.77, -5.8], ['Oujda', 34.68, -1.91, 1], ['Oran', 35.7, -.64, 1], ['Blida', 36.47, 2.83, 1], ['Sétif', 36.19, 5.41, 1], ['Batna', 35.56, 6.17, 1], ['Kairouan', 35.68, 10.1, 1], ['Sfax', 34.74, 10.76], ['Minya', 28.09, 30.76, 1], ['Sohag', 26.56, 31.69, 1], ['Luxor', 25.7, 32.64], ['Jeddah', 21.49, 39.19], ['Mecca', 21.43, 39.83], ['Abha', 18.22, 42.51, 1]];
  const now = () => Date.now(), reminder = makeRemind(), run = $('#run'), RAD = Math.PI / 180; let spot = null, way = null, hand = false, rolls = 0, shown = 0;
  const km = (a, lat, lon) => 6371 * Math.acos(Math.min(1, a.s * Math.sin(lat * RAD) + a.c * Math.cos(lat * RAD) * Math.cos((lon - a.lon) * RAD))), long = (ms) => { const s = Math.round(ms / 1000); return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`; };
  const part = (x) => (x >= 1 ? 100 : Math.min(99, Math.round(x * 100))), date = (t) => new Date(t).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  /* ---------- the picture: the Sun as one sees it through eclipse glasses, straight up is at the top ---------- */
  function draw(canvas, q) {
    const w = canvas.clientWidth || canvas.size || 200, k = Math.min(3, devicePixelRatio || 1), x = canvas.getContext('2d'); if (canvas.width !== Math.round(w * k)) canvas.width = canvas.height = Math.round(w * k); x.setTransform(k, 0, 0, k, 0, 0);
    const m = w / 2, r = w * .27, dark = q.covered >= 1, ball = (cx, cy, rad, fill) => { x.beginPath(); x.arc(cx, cy, rad, 0, 7); x.fillStyle = fill; x.fill(); }; x.fillStyle = dark ? '#141a2b' : '#07080a'; x.fillRect(0, 0, w, w);
    if (dark) { const g = x.createRadialGradient(m, m, r * .9, m, m, m * 1.05); g.addColorStop(0, 'rgba(255,252,244,.95)'); g.addColorStop(.14, 'rgba(236,240,255,.5)'); g.addColorStop(.45, 'rgba(200,214,255,.14)'); g.addColorStop(1, 'rgba(190,206,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, w); } // the Sun's own air. One only sees it now
    const g = x.createRadialGradient(m, m, r * .2, m, m, r); g.addColorStop(0, '#ffd863'); g.addColorStop(1, '#ffb81f'); if (!dark) ball(m, m, r, g); ball(m + q.x * r, m + q.y * r, q.moon * r, dark ? '#05060a' : '#101216');
  }
  function show(t) { shown = t; const q = sunAt(spot.lat, spot.lon, t); draw($('#disc'), q); set($('#run-t'), hm(t)); set($('#run-p'), q.covered >= 1 ? tr('The whole Sun is covered') : tr('{0}% of the Sun is covered', part(q.covered))); set($('#run-w'), whereWords(q)); run.style.setProperty('--at', `${(t - way.from) / (way.till - way.from) * 100}%`); }
  const timeOf = (v) => way.from + (way.till - way.from) * v / 1000; function slide(t) { run.value = Math.round((t - way.from) / (way.till - way.from) * 1000); show(t); }
  run.oninput = () => { if (!way) return; hand = true; cancelAnimationFrame(rolls); show(timeOf(+run.value)); };
  function roll() { // once from the first touch to the most, so that one sees what the slider is for
    cancelAnimationFrame(rolls); const a = performance.now(), still = matchMedia('(prefers-reduced-motion: reduce)').matches; if (still || document.hidden) return slide(way.top);
    const step = (b) => { const f = Math.min(1, (b - a) / 2600), e = f < .5 ? 2 * f * f : 1 - (2 - 2 * f) ** 2 / 2; slide(way.from + (way.top - way.from) * e); if (f < 1) rolls = requestAnimationFrame(step); }; rolls = requestAnimationFrame(step);
  }

  /* ---------- the words ---------- */
  function paint() {
    if (!spot) return; const t = now(), h = $('#live-h'), w = way, on = !!w && t >= w.from && t <= w.till; $('#ecl').hidden = !w; $('#live').classList.toggle('now', on); $('#live').classList.add('on');
    const n = w && part(w.covered), all = w && w.full && long(w.full[1] - w.full[0]);
    if (!w) { set(h, tr("You can't see this eclipse from here")); set($('#live-s'), tr('It passes over Europe, Africa and the west of Asia.')); }
    else if (on) { const c = sunAt(spot.lat, spot.lon, t).covered; set(h, c >= 1 ? tr('The whole Sun is covered') : tr('Right now {0}% of the Sun is covered', part(c))); set($('#live-s'), tr('Only look with eclipse glasses.')); if (!hand) slide(t); }
    else { const past = t > w.till; set(h, all ? (past ? tr('The whole Sun was covered, for {0}', all) : tr('The whole Sun will be covered, for {0}', all)) : n < 1 ? tr('The Moon only just touches the Sun') : past ? tr('{0}% of the Sun was covered', n) : tr('{0}% of the Sun will be covered', n)); set($('#live-s'), past ? date(w.top) : `${date(w.top)}, ${inTime(w.from - t)}`); }
    const b = $('#remind-b'); b.hidden = !w || t > w.from; if (w) b.onclick = () => { const pic = el('canvas'); pic.size = 104; pic.className = 'disc'; draw(pic, sunAt(spot.lat, spot.lon, w.top)); reminder.open({ t: w.from, till: w.till, a: tr('Solar eclipse'), b: `${h.textContent}. ${tr('Most of it is covered at {0}.', hm(w.top))} ${tr('Only look with eclipse glasses.')}` }, `${date(w.from)}, ${hm(w.from)}`, pic); };
  }
  function moved(s) {
    spot = s; way = course(s.lat, s.lon); hand = false; paint(); const near = BAND.map(([n, lat, lon, home]) => ({ n, home, km: km(s, lat, lon) })).filter((x) => !x.home || x.km < 500).sort((a, b) => a.km - b.km)[0]; set($('#band'), !way || way.full ? '' : tr('In {0}, {1} from you, the Sun disappears completely.', town(near.n), far(near.km)));
    if (!way) return cancelAnimationFrame(rolls); const w = way, cell = (id, t, x) => { set($(id).firstChild, hm(t)); set($(id).lastChild, x); }; cell('#c-from', w.from, w.rises ? tr('The Sun comes up') : tr('It begins')); cell('#c-till', w.till, w.sets ? tr('The Sun goes down') : tr('It ends'));
    if (w.full) { set($('#c-top').firstChild, `${hm(w.full[0])} – ${hm(w.full[1])}`); set($('#c-top').lastChild, tr('Completely covered')); } else cell('#c-top', w.top, tr('Most is covered')); if (!(now() >= w.from && now() <= w.till)) roll();
  }
  for (const [id, t] of [['#c-from', () => way.from], ['#c-top', () => way.top], ['#c-till', () => way.till]]) $(id).onclick = () => { hand = true; cancelAnimationFrame(rolls); slide(t()); };
  addEventListener('resize', () => { if (way) show(shown || way.top); }); place(moved); setInterval(paint, 1000);
})();
