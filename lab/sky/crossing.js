// "When does the space station cross the Moon near me?" (moon.html): the next time, from where one sees it, and how that looks.
// The device works it out by itself (moon.js, in sats-worker.js). Up to three days ahead the place is right to about a kilometre. After that the station may have fired its engines, so later ones are only named roughly.
import { $, el, set, load, place, satellites, clockOff, together } from './near.js';
(async () => {
  const [{ hm, hms, far, cap, day, strip, TWELVE }, { cloudAt, cloudWords }, { tr, town, lang }, { makeRemind }, Moon] = await load('words', 'truth', 'tongue', 'remind', 'moonpic');
  const DAY = 864e5, SURE = 3 * DAY, IDS = [25544, 48274], SLOW = 8, still = matchMedia('(prefers-reduced-motion: reduce)').matches, reminder = makeRemind(), lands = (() => { try { return new Intl.DisplayNames([lang], { type: 'region' }); } catch { return null; } })();
  const EXAMPLE = { id: 25544, t: 0, secs: .54, sat: 410, shine: false, moon: { alt: 50, az: 180, lit: 1, tilt: 90, north: 0, r: .272 }, path: [1.2, 1.4, -1.2, -1.4] }; // when there is none anywhere, because the Moon is too thin
  let spot = null, only = '', land = 0, clouds = null, list = null, big = null, rank = null, high = null, main = null, chosen = '', ready = false, broken = false, asked = 0, skew = 0, film = null, filmed = '', real = false;
  const now = () => Date.now() + skew, key = () => `${spot.lat} ${spot.lon} ${land} ${asked}`, idOf = (c) => `${c.id} ${Math.round(c.t / 12e5)} ${c.town || ''}`, sure = (c) => c.t - now() < SURE, ahead = (c) => c.t > now() - 3000;

  /* ---------- the questions ---------- */
  const send = satellites((m) => {
    if (m.is === 'loaded') { ready = true; broken = false; big = null; ask(); }
    else if (m.is === 'moon' && m.key === 'big') { big = m.list; draw(); } else if (m.is === 'moon' && spot && m.key === key()) { list = m.list; draw(); if (!big) towns(); }
    else if (m.is === 'error') { broken = true; paint(); }
  }, () => { broken = true; paint(); });
  function ask() { if (!ready || !spot) return; asked = now(); send({ do: 'moon', key: key(), ids: IDS, lat: spot.lat, lon: spot.lon, h: land, from: now() - 2e4, hours: 240, far: 100 }); }
  async function towns() { // over which large towns does it happen in the next three days?
    big = []; try { const l = (await (await fetch('data/large.txt')).text()).trim().split('\n').map((x) => x.split('|')); rank = new Map(l.map((x, i) => [`${x[0]}|${x[1]}`, i])); high = new Map(l.map((x) => [`${x[0]}|${x[1]}`, +x[4]])); send({ do: 'moon', key: 'big', ids: [25544], lat: 0, lon: 0, h: 0, from: now() - 2e4, hours: 72, close: 5, towns: l.map(([n, c, a, b, h]) => [`${n}|${c}`, +a, +b, +h]) }); } catch { /* then without them */ }
  }
  async function weather() { // hour by hour for the rough area, as on the map. With it comes how high the land is there: in the mountains the strip lies somewhere else
    const here = spot; try { const j = await (await fetch(`now/clouds?lat=${Math.round(here.lat * 10) / 10}&lon=${Math.round(here.lon * 10) / 10}`)).json(); if (spot !== here) return; clouds = j.t || null; if (j.h > 0 && Math.abs(j.h - land) > 20) { land = j.h; ask(); } draw(); } catch { /* then without the clouds */ }
  }

  /* ---------- the words ---------- */
  const name = (c) => (c.id === 25544 ? tr('Space station') : tr('Chinese space station')), onDay = (c) => cap(day(c.t, now(), true)), when = (c) => together(`${onDay(c)}, ${sure(c) ? hms(c.t) : `${tr('about')} ${hm(c.t)}`}`), sky = (c) => (c.town ? '' : cloudWords(cloudAt(clouds, c.t)));
  const over = (c) => { const [n, l] = c.town.split('|'); return [town(n, l), lands ? lands.of(l) : l]; }, about = (c) => far(Math.max(10, Math.round(c.km / 10) * 10));
  const where = (c) => (c.town ? tr('Over {0}, {1}', ...over(c)) : c.inside && !only ? tr("You're inside the strip, so you can stay where you are.") : `${strip(c, only)}.${c.inside ? ' ' + tr('Only your exact spot says whether you are inside the strip.') : ''}`);
  // The one on top: the nearest, but nobody waits a day for a few kilometres less. Whoever taps another one sees that
  const mine = () => (list || []).filter(ahead), pick = () => [...mine(), ...others()].find((c) => idOf(c) === chosen) || mine().filter(sure).sort((a, b) => a.km - b.km + (a.t - b.t) / DAY * 5)[0] || null;
  function others() { // the largest towns, and of several close together only one
    const out = []; for (const c of [...(big || [])].filter(ahead).sort((a, b) => rank.get(a.town) - rank.get(b.town))) if (out.length < 5 && !out.some((q) => Math.abs(q.t - c.t) < 3e5 && Math.hypot(q.lat - c.lat, q.lon - c.lon) < 1.5) && !mine().some((q) => Math.abs(q.t - c.t) < 6e4)) out.push(c); return out.sort((a, b) => a.t - b.t);
  }
  function row(c) {
    const s = sure(c), t = el('time', '', s ? hms(c.t) : hm(c.t)), w = c.town && over(c), cloud = s && sky(c); if (!s) t.prepend(el('small', '', tr('about'))); t.append(el('small', '', onDay(c)));
    const li = el('li', '', t, el('div', 'txt', el('b', '', w ? w[0] : s ? strip(c, only) : tr('Roughly {0} from here', about(c))), w ? el('span', '', w[1]) : c.id === 25544 ? '' : el('span', '', name(c)), s ? '' : el('span', '', tr('Look again shortly before.')), el('p', '', el('span', '', tr('The Moon stands {0}° high', Math.round(c.moon.alt))), cloud ? el('span', '', cloud) : '')));
    if (s) { li.tabIndex = 0; li.setAttribute('role', 'button'); li.onclick = () => { chosen = idOf(c); draw(); $('#live-h').scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' }); }; li.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); li.click(); } }; } return li;
  }
  const picture = (c) => { const p = el('canvas', 'disc'); p.size = 104; Moon.show(p, c, { still: true, lens: false }).catch(() => {}); return p; };
  const remind = (c) => (sure(c) ? Moon.reminder(c) : { t: new Date(c.t - 2 * DAY).setHours(18, 0, 0, 0), a: tr('Look again: does the space station cross the Moon near you?'), b: '' });

  $('#live').classList.toggle('noon', TWELVE);
  let jump = location.hash === '#film'; if (jump) { setTimeout(() => { jump = false; }, 8000); for (const e of ['wheel', 'touchstart', 'keydown']) addEventListener(e, () => { jump = false; }, { once: true, passive: true }); } // "How to film it" on the map leads there: it stays in view while the list above it fills
  function draw() {
    if (!list) return paint(); main = pick(); const soon = mine().find((c) => !sure(c)), c = main || others()[0] || EXAMPLE, rest = mine().filter((q) => q !== main && (main || q !== soon)).slice(0, 5), more = others().filter((q) => q !== main), b = $('#remind-b'), r = main || soon;
    $('#lift-f').hidden = !main; $('#lift-f').replaceChildren(...(main ? [...Moon.facts(c, sky(c)), [tr('What you see'), Moon.sight(c)]] : []).map((f) => el('div', '', el('dt', '', f[0]), el('dd', '', f[1])))); $('#strip').hidden = $('#exact').hidden = !main; if (main) $('#strip').href = `./?moon=${c.id}_${Math.round(c.t / 1000)}${c.town ? `_${c.lat.toFixed(2)}_${c.lon.toFixed(2)}_${high.get(c.town)}` : ''}`;
    b.hidden = !r; if (r) b.onclick = () => reminder.open(remind(r), sure(r) ? when(r) : cap(day(r.t - 2 * DAY, now())), picture(r)); $('#then').hidden = !rest.length; $('#live-l').replaceChildren(...rest.map(row)); $('#flown').hidden = !more.length; $('#flown-l').replaceChildren(...more.map(row));
    $('#moon').hidden = false; const say = $('#run-w'); if (filmed !== idOf(c)) { filmed = idOf(c); say.style.minHeight = ''; if (film) film.stop(); film = null; const f = filmed; Moon.show($('#disc'), c, { slow: real ? 1 : SLOW, still }).then((x) => { if (filmed !== f) x.stop(); else film = x; }, () => { $('#moon').hidden = true; filmed = ''; }); }
    set(say, [!main && c.town ? tr('Next over a large town: {0}. This is how it looks there.', over(c)[0]) : '', Moon.takes(c), still ? '' : real ? tr("Don't blink.") : tr('Here it flies {0} times slower.', SLOW)].filter(Boolean).join(' ')); $('#speed').hidden = still; set($('#speed'), real ? tr('Slower') : tr('At its real speed')); keep(say, 'minHeight', say.offsetHeight); keep($('#speed'), 'minWidth', $('#speed').offsetWidth); paint(); if (jump) $('#film').scrollIntoView();
  }
  function keep(x, side, n) { x.style[side] = Math.max(parseFloat(x.style[side]) || 0, n) + 'px'; } // the words change with a tap on the button, everything else stays where it is
  $('#speed').onclick = () => { real = !real; if (film) film.slow(real ? 1 : SLOW); draw(); };
  function paint() {
    const h = $('#live-h'), s = $('#live-s'), c = main; $('#live').classList.toggle('on', !!list); if (c && !ahead(c)) { chosen = ''; main = null; return draw(); }
    if (!list) { set(h, broken ? tr("The satellites didn't load") : tr('Working it out.')); return set(s, ''); }
    const left = c ? c.t - now() : 9e9, m = Math.floor(left / 6e4); $('#live').classList.toggle('now', left < 3000);
    if (c) { set(h, left < 3000 ? tr('Look now') : left < 36e5 ? tr('In {0} min', `${m}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}`) : when(c)); return set(s, (left < 36e5 ? hms(c.t) + '. ' : '') + where(c) + (c.id === 25544 ? '' : ` ${name(c)}.`)); }
    const n = mine()[0]; set(h, n ? tr('Not near you in the next three days') : tr('Not near you in the next ten days')); set(s, n ? tr('Maybe {0}, about {1}, roughly {2} from here. That is still far ahead, so look again shortly before.', day(n.t, now()), hm(n.t), about(n)) : tr('Near every town it happens a few times a year. Look again soon.'));
  }

  place((s, town) => { spot = s; only = town; list = clouds = main = null; land = 0; chosen = ''; ask(); paint(); weather(); }); clockOff().then((ms) => { skew = ms; });
  addEventListener('resize', () => { $('#run-w').style.minHeight = $('#speed').style.minWidth = ''; }); setInterval(paint, 250); setInterval(() => { if (!document.hidden) ask(); }, 20 * 6e4); setInterval(() => { if (!document.hidden && spot) weather(); }, 60 * 6e4); document.addEventListener('visibilitychange', () => { if (!document.hidden && now() - asked > 3e5) ask(); });
})();
