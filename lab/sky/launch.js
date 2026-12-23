// What the card says about one rocket: late or not and why, the live video, what is on board, what this rocket is made for.
import { nf, hm } from './words.js';
import { rocketStory } from './about.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const dayOf = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
const long = (s) => { const d = Math.round(s / 86400), h = Math.round(s / 3600), m = Math.round(s / 60); return s >= 1.5 * 86400 ? `${d} days` : s >= 20 * 3600 ? 'a day' : m >= 100 ? `${h} hours` : m >= 50 ? 'an hour' : m === 1 ? '1 minute' : `${m} minutes`; };
const times = (n) => (n === 0 ? 'never' : n === 1 ? 'once' : `${nf(n)} times`);
export const isTimed = (l) => /^(SEC|MIN)$/.test(l.exact);
export const isOver = (l) => /Success|Deployed|Fail/i.test(l.state);
// It has lifted off. The source leaves this standing for hours, until somebody writes down how the flight ended. So "it is flying" only counts in the first hour.
export const isOff = (l) => /Flight/i.test(l.state || '') && !isOver(l);
export const isFlying = (l, now) => isOff(l) && now - l.t < 36e5;
export const isHeld = (l) => /Hold/i.test(l.state || '') && !isOver(l); // then nothing counts down

// Where the launch stands. head: what counts, in yellow. say: the rest of the story. short: for the list.
export function status(l, now) {
  const past = now - l.t, st = l.state || '';
  if (/Partial/i.test(st)) return { head: 'It flew, but not everything worked.', say: l.fail || '', short: 'Only partly worked' };
  if (/Success|Deployed/i.test(st)) return { head: '', say: 'It flew, and all went well.', short: 'Went well' };
  if (/Fail/i.test(st)) return { head: 'The flight failed.', say: l.fail || '', short: 'Failed' };
  if (isFlying(l, now)) return { head: 'It is flying right now.', say: '', short: 'Flying right now' };
  if (isOff(l)) return { head: '', say: `It lifted off ${long(past / 1000)} ago. How the flight ended has not been published yet.`, short: 'No result yet' };
  if (isHeld(l)) return { head: 'The countdown is stopped.', say: l.hold || 'No reason has been published yet.', short: 'Countdown stopped' };
  if (isTimed(l) && past > 60000) return { head: '', say: `It should have lifted off ${long(past / 1000)} ago. Nobody has confirmed yet that it did.`, short: past > 6e5 ? 'Not confirmed yet' : '' };
  if (l.late) return { head: `Delayed by ${long(l.late)}.`, say: `It was first planned for ${l.sharp && l.late < 72000 ? hm(l.first) : dayOf(l.t - l.late * 1000)}. ${l.why ? `The reason: ${l.why}.` : 'No reason has been published.'}`, short: `Delayed by ${long(l.late)}` };
  return { head: '', say: isTimed(l) ? 'On time so far.' : /^(DAY|HR)$/.test(l.exact) ? 'No delay is known. The exact time is not fixed yet.' : 'The day is not fixed yet.', short: '' };
}

const site = (u) => { const h = new URL(u).hostname.replace(/^www\./, ''); return /(^|\.)(x|twitter)\.com$/.test(h) ? 'X' : /youtu/.test(h) ? 'YouTube' : h; };
// The player comes from YouTube and is only loaded by a tap. Before that YouTube learns nothing about the visitor.
function screen(v, name) {
  const box = el('div', 'screen'), b = el('button', 'main', 'Play the video here'); b.type = 'button'; box.append(b, el('p', 'dim', 'It comes from YouTube and only loads when you tap.'));
  b.onclick = () => {
    const f = document.createElement('iframe'); f.title = `Video of the launch: ${name}`; f.allow = 'autoplay; encrypted-media; picture-in-picture'; f.referrerPolicy = 'strict-origin-when-cross-origin'; f.allowFullscreen = true;
    f.src = `https://www.youtube-nocookie.com/embed/${v.yt}?autoplay=1&playsinline=1&rel=0`; box.classList.add('on'); box.replaceChildren(f); f.focus({ preventScroll: true });
  };
  return box;
}
const p = (text, cls) => (text ? el('p', cls || '', text) : null);
const part = (title, ...inside) => { const s = el('section'); s.append(el('h2', '', title), ...inside.filter(Boolean)); return s; };
const tons = (kg) => (kg >= 1000 ? `${nf(kg / 1000, kg < 1e4 ? 1 : 0)} tonnes` : `${nf(kg)} kg`);

// Which videos count, and what is said about them. A video that was made for an earlier date shows nothing now.
function films(l, now) {
  const over = isOver(l) || (isOff(l) && !isFlying(l, now)) || now - l.t > 3 * 36e5, all = l.vid || [], vid = all.filter((v) => !v.at || l.t - v.at < 12 * 36e5), own = vid.find((v) => v.own), show = vid.find((v) => v.own && v.yt) || vid.find((v) => v.yt), at = (show && show.at) || (own && own.at) || 0, say = [];
  if (!vid.length) return { over, vid, say: over || !/^(SEC|MIN|HR|DAY)$/.test(l.exact) ? '' : all.length ? 'The video was announced for the earlier date. There is none for the new date yet.' : 'No live video has been announced yet.' };
  if (!over && at > now) say.push(`The video starts ${dayOf(at) === dayOf(now) ? '' : `on ${dayOf(at)} `}at ${hm(at)}.`); else if (!over && show && show.live) say.push('It is on air now.');
  if (show && !show.own) say.push(`${own ? `${/^X$/i.test(own.who) ? l.by : own.who} shows it only on ${site(own.u)}, which can't play here. ` : ''}The video here is passed on by ${show.who ? `the channel ${show.who}` : 'another channel'}.`); else if (!show && own) say.push("It can't play inside this page.");
  return { over, vid, own, show, say: say.join(' ') };
}
export function onAir(l, now) { if (!l) return false; const f = films(l, now), at = f.show ? f.show.at || l.t : Infinity; return !f.over && at < now + 5 * 60000; } // then the video comes first on the card
function watch(l, now) {
  const f = films(l, now); if (!f.say && !f.vid.length) return null; const s = part(f.over ? 'Watch it again' : 'Watch it live'); if (f.show) s.append(screen(f.show, l.n.split(' | ')[0])); s.append(el('p', 'say', f.say));
  if (f.vid.length) { const links = el('p', 'links'); for (const v of f.vid) if (v === f.own || v === f.show) { const n = site(v.u), who = v.who && v.who !== n ? v.who : v.own ? l.by : '', a = el('a', 'text', `Open on ${n}${who ? ` (${who})` : ''}`); a.href = v.u; a.target = '_blank'; a.rel = 'noopener noreferrer'; links.append(a); } s.append(links); }
  return s;
}
function load(l, cargo) {
  const n = /^Starlink/i.test(cargo) && /batch of (\d+) satellites/i.exec(l.what || '');
  return part('What it carries', p(n ? `${n[1]} new internet satellites for Starlink. In the first days after the launch they fly close behind each other, and in the dark one can see them pass as a line of lights.` : l.what || cargo || 'Nobody has said yet what is on board.'));
}
function rocket(l, name) {
  const k = l.rk || {}, c = l.core, dl = el('dl', 'facts'), fact = (a, b) => { if (!b) return; const d = el('div'); d.append(el('dt', '', a), el('dd', '', b)); dl.append(d); }, ship = c && /^(Of Course|Just Read|A Shortfall|Jacklyn)/i.test(c.at || ''), done = isOver(l);
  fact('Height', k.tall && nf(Math.round(k.tall)) + ' m'); fact('Can carry', k.kg && tons(k.kg)); fact('Flown so far', k.done && times(k.done)); fact('Went well', k.done && (k.good === k.done ? 'every time' : times(k.good || 0)));
  const again = !c ? '' : c.flight === 1 ? 'Its first stage is new.' : `Its first stage ${done ? 'had' : 'has'} flown ${times(c.flight - 1)} before.`, land = !c || !c.land ? '' : done ? (c.ok === true ? ` It landed ${ship ? `on the ship "${c.at}"` : 'safely'} afterwards.` : c.ok === false ? ' Its landing afterwards did not work.' : '') : ` Afterwards it is meant to land ${ship ? `on the ship "${c.at}"` : 'again'} and to be used once more.`;
  const s = part(`The rocket: ${name}`, p(rocketStory(name) || rocketStory(l.rocket || '')), p(again + land), dl.children.length ? dl : null); return s.children.length > 1 ? s : null;
}

// Builds everything below the facts, again only when something changed. A running video stays where it is, otherwise it would start from the beginning.
export function paint(box, l, now, cargo, name) {
  const id = l.uid || l.n, key = JSON.stringify([id, l.t, l.state, l.vid, l.what, l.core, (l.vid || []).map((v) => v.at > now), films(l, now).over]); if (box.key === key) return;
  const on = box.is === id && box.querySelector('.screen.on'), rest = [load(l, cargo), rocket(l, name)].filter(Boolean); box.key = key; box.is = id;
  if (on) { const w = on.parentNode; w.querySelector('.say').textContent = films(l, now).say; while (w.nextSibling) w.nextSibling.remove(); box.append(...rest); } else box.replaceChildren(...[watch(l, now), ...rest].filter(Boolean));
}
export function clear(box) { if (box.key) { box.key = box.is = ''; box.replaceChildren(); } } // this also ends a video
