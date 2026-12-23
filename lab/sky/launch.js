// What the card says about one rocket: late or not and why, the live video, what is on board, what this rocket is made for.
import { nf, hm } from './words.js';
import { rocketStory } from './about.js';
import { tr, lang, locale } from './tongue.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const dayOf = (t) => new Date(t).toLocaleDateString(locale, { day: 'numeric', month: 'long' });
// How long: in days, one day, hours, one hour, one minute or minutes.
const long = (s, [days, day, hours, hour, one, minutes]) => { const d = Math.round(s / 86400), h = Math.round(s / 3600), m = Math.round(s / 60); return s >= 1.5 * 86400 ? days(d) : s >= 20 * 3600 ? day : m >= 100 ? hours(h) : m >= 50 ? hour : m === 1 ? one : minutes(m); };
const ago = (s) => long(s, [(n) => tr('{0} days ago', n), tr('a day ago'), (n) => tr('{0} hours ago', n), tr('an hour ago'), tr('1 minute ago'), (n) => tr('{0} minutes ago', n)]);
const late = (s) => long(s, [(n) => tr('Delayed by {0} days', n), tr('Delayed by a day'), (n) => tr('Delayed by {0} hours', n), tr('Delayed by an hour'), tr('Delayed by 1 minute'), (n) => tr('Delayed by {0} minutes', n)]);
const times = (n) => (n === 0 ? tr('never') : n === 1 ? tr('once') : tr('{0} times', n));
// The reasons and what is on board come from Launch Library, in English only
const theirs = (x) => (lang === 'en' ? x : tr('In English: {0}', x));
export const isTimed = (l) => /^(SEC|MIN)$/.test(l.exact);
export const isOver = (l) => /Success|Deployed|Fail/i.test(l.state);
// It has lifted off. The source leaves this standing for hours, until somebody writes down how the flight ended. So "it is flying" only counts in the first hour.
export const isOff = (l) => /Flight/i.test(l.state || '') && !isOver(l);
export const isFlying = (l, now) => isOff(l) && now - l.t < 36e5;
export const isHeld = (l) => /Hold/i.test(l.state || '') && !isOver(l); // then nothing counts down

// Where the launch stands. head: what counts, in yellow. say: the rest of the story. short: for the list.
export function status(l, now) {
  const past = now - l.t, st = l.state || '';
  if (/Partial/i.test(st)) return { head: tr('It flew, but not everything worked.'), say: l.fail ? theirs(l.fail) : '', short: tr('Only partly worked') };
  if (/Success|Deployed/i.test(st)) return { head: '', say: tr('It flew, and all went well.'), short: tr('Went well') };
  if (/Fail/i.test(st)) return { head: tr('The flight failed.'), say: l.fail ? theirs(l.fail) : '', short: tr('Failed') };
  if (isFlying(l, now)) return { head: tr('It is flying right now.'), say: '', short: tr('Flying right now') };
  if (isOff(l)) return { head: '', say: tr('It lifted off {0}. How the flight ended has not been published yet.', ago(past / 1000)), short: tr('No result yet') };
  if (isHeld(l)) return { head: tr('The countdown is stopped.'), say: l.stop ? tr('The reason: {0}.', l.stop) : tr("We don't know the reason yet."), short: tr('Countdown stopped') };
  if (isTimed(l) && past > 60000) return { head: '', say: tr('It should have lifted off {0}. Nobody has confirmed yet that it did.', ago(past / 1000)), short: past > 6e5 ? tr('Not confirmed yet') : '' };
  if (l.late) return { head: late(l.late) + '.', say: `${l.sharp && l.late < 72000 ? tr('It was first planned for {0}.', hm(l.first)) : tr('It was first planned for {0}.', dayOf(l.t - l.late * 1000))} ${!l.why ? tr("We don't know the reason.") : l.part ? tr('The last reason given: {0}.', l.why) : tr('The reason: {0}.', l.why)}`, short: late(l.late) };
  return { head: '', say: isTimed(l) ? tr('On time so far.') : /^(DAY|HR)$/.test(l.exact) ? tr('No delay is known. The exact time is not fixed yet.') : tr('The day is not fixed yet.'), short: '' };
}

const site = (u) => { const h = new URL(u).hostname.replace(/^www\./, ''); return /(^|\.)(x|twitter)\.com$/.test(h) ? 'X' : /youtu/.test(h) ? 'YouTube' : h; };
// The player comes from YouTube and is only loaded by a tap. Before that YouTube learns nothing about the visitor.
function screen(v, name) {
  const box = el('div', 'screen'), b = el('button', 'main', tr('Play the video here')); b.type = 'button'; box.append(b, el('p', 'dim', tr('It comes from YouTube and only loads when you tap.')));
  b.onclick = () => {
    const f = document.createElement('iframe'); f.title = tr('Video of the launch: {0}', name); f.allow = 'autoplay; encrypted-media; picture-in-picture'; f.referrerPolicy = 'strict-origin-when-cross-origin'; f.allowFullscreen = true;
    f.src = `https://www.youtube-nocookie.com/embed/${v.yt}?autoplay=1&playsinline=1&rel=0`; box.classList.add('on'); box.replaceChildren(f); f.focus({ preventScroll: true });
  };
  return box;
}
const p = (text, cls) => (text ? el('p', cls || '', text) : null);
const part = (title, ...inside) => { const s = el('section'); s.append(el('h2', '', title), ...inside.filter(Boolean)); return s; };
const tons = (kg) => (kg >= 1000 ? tr('{0} {0?tonne|tonnes}', kg < 1e4 ? Math.round(kg / 100) / 10 : Math.round(kg / 1000)) : `${nf(kg)} kg`);

// Which videos count, and what is said about them. A video that was made for an earlier date shows nothing now.
function films(l, now) {
  const over = isOver(l) || (isOff(l) && !isFlying(l, now)) || now - l.t > 3 * 36e5, all = l.vid || [], vid = all.filter((v) => !v.at || l.t - v.at < 12 * 36e5), own = vid.find((v) => v.own), show = vid.find((v) => v.own && v.yt) || vid.find((v) => v.yt), at = (show && show.at) || (own && own.at) || 0, say = [];
  if (!vid.length) return { over, vid, say: over || !/^(SEC|MIN|HR|DAY)$/.test(l.exact) ? '' : all.length ? tr('The video was announced for the earlier date. There is none for the new date yet.') : tr('No live video has been announced yet.') };
  if (!over && at > now) say.push(dayOf(at) === dayOf(now) ? tr('The video starts at {0}.', hm(at)) : tr('The video starts on {0} at {1}.', dayOf(at), hm(at))); else if (!over && show && show.live) say.push(tr('It is on air now.'));
  if (show && !show.own) { if (own) say.push(tr("{0} shows it only on {1}, which can't play here.", /^X$/i.test(own.who) ? l.by : own.who, site(own.u))); say.push(show.who ? tr('The video here is passed on by the channel {0}.', show.who) : tr('The video here is passed on by another channel.')); } else if (!show && own) say.push(tr("It can't play inside this page."));
  return { over, vid, own, show, say: say.join(' ') };
}
export function onAir(l, now) { if (!l) return false; const f = films(l, now), at = f.show ? f.show.at || l.t : Infinity; return !f.over && at < now + 5 * 60000; } // then the video comes first on the card
function watch(l, now) {
  const f = films(l, now); if (!f.say && !f.vid.length) return null; const s = part(f.over ? tr('Watch it again') : tr('Watch it live')); if (f.show) s.append(screen(f.show, l.n.split(' | ')[0])); s.append(el('p', 'say', f.say));
  if (f.vid.length) { const links = el('p', 'links'); for (const v of f.vid) if (v === f.own || v === f.show) { const n = site(v.u), who = v.who && v.who !== n ? v.who : v.own ? l.by : '', a = el('a', 'text', tr('Open on {0}', who ? `${n} (${who})` : n)); a.href = v.u; a.target = '_blank'; a.rel = 'noopener noreferrer'; links.append(a); } s.append(links); }
  return s;
}
function load(l, cargo) {
  const n = /^Starlink/i.test(cargo) && /batch of (\d+) satellites/i.exec(l.what || '');
  return part(tr('What it carries'), p(n ? tr('{0} new internet satellites for Starlink. In the first days after the launch they fly close behind each other, and in the dark one can see them pass as a line of lights.', +n[1]) : l.what ? theirs(l.what) : cargo || tr('Nobody has said yet what is on board.')));
}
function rocket(l, name) {
  const k = l.rk || {}, c = l.core, dl = el('dl', 'facts'), fact = (a, b) => { if (!b) return; const d = el('div'); d.append(el('dt', '', a), el('dd', '', b)); dl.append(d); }, ship = c && /^(Of Course|Just Read|A Shortfall|Jacklyn)/i.test(c.at || ''), done = isOver(l);
  fact(tr('Height'), k.tall && nf(Math.round(k.tall)) + ' m'); fact(tr('Can carry'), k.kg && tons(k.kg)); fact(tr('Flown so far'), k.done && times(k.done)); fact(tr('Went well'), k.done && (k.good === k.done ? tr('every time') : times(k.good || 0)));
  const again = !c ? '' : c.flight === 1 ? tr('Its first stage is new.') : done ? tr('Its first stage had flown {0} before.', times(c.flight - 1)) : tr('Its first stage has flown {0} before.', times(c.flight - 1)),
    land = !c || !c.land ? '' : done ? (c.ok === true ? (ship ? tr('It landed on the ship "{0}" afterwards.', c.at) : tr('It landed safely afterwards.')) : c.ok === false ? tr('Its landing afterwards did not work.') : '') : ship ? tr('Afterwards it is meant to land on the ship "{0}" and to be used once more.', c.at) : tr('Afterwards it is meant to land again and to be used once more.');
  const s = part(tr('The rocket: {0}', name), p(rocketStory(name) || rocketStory(l.rocket || '')), p([again, land].filter(Boolean).join(' ')), dl.children.length ? dl : null); return s.children.length > 1 ? s : null;
}

// Builds everything below the facts, again only when something changed. A running video stays where it is, otherwise it would start from the beginning.
export function paint(box, l, now, cargo, name) {
  const id = l.uid || l.n, key = JSON.stringify([id, l.t, l.state, l.vid, l.what, l.core, (l.vid || []).map((v) => v.at > now), films(l, now).over]); if (box.key === key) return;
  const on = box.is === id && box.querySelector('.screen.on'), rest = [load(l, cargo), rocket(l, name)].filter(Boolean); box.key = key; box.is = id;
  if (on) { const w = on.parentNode; w.querySelector('.say').textContent = films(l, now).say; while (w.nextSibling) w.nextSibling.remove(); box.append(...rest); } else box.replaceChildren(...[watch(l, now), ...rest].filter(Boolean));
}
export function clear(box) { if (box.key) { box.key = box.is = ''; box.replaceChildren(); } } // this also ends a video
