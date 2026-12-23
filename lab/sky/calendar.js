// "Remind me" on an iPhone, the second half: calendar.html?t=...&e=...&a=...&b=... Only Safari hands a reminder on to the calendar, so the other browsers open this page there (remind.js).
// The texts come with the address. The server looks at them first (reminder() in server/p2sky.py), so that nobody can write what they like under our name.
import { save } from './remind.js';
import { tr } from './tongue.js';
import { cap, day, hm } from './words.js';
import './page.js';

const box = document.querySelector('#do'), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const show = (title, text, ...more) => { box.replaceChildren(el('h1', '', title), el('p', 'lead', text), ...more); document.title = title; };
const r = await fetch('/now/remind.ics' + location.search).catch(() => null), file = r && r.ok ? await r.text() : '', what = /^SUMMARY:(.+)$/m.exec(file.replace(/\r\n /g, '').replace(/\r/g, ''));
if (what) {
  const t = new URLSearchParams(location.search).get('t') * 1000, b = el('button', 'go', tr('Add to my calendar')), add = () => save(new Blob([file], { type: 'text/calendar' }), 'reminder.ics'); b.type = 'button'; b.onclick = add;
  show(what[1].replace(/\\([,;\\])/g, '$1'), tr('{0}. Your calendar reminds you 10 minutes before.', `${cap(day(t))}, ${hm(t)}`), b, el('p', 'small', tr('A window opens: add it there. After that you can close this page.')));
  if (location.hash !== '#opened') { history.replaceState(null, '', location.pathname + location.search + '#opened'); add(); } // by itself, but not again when Safari loads its old pages once more
} else show(tr("That didn't work"), tr('Go back to the map and press "Remind me" once more.'), Object.assign(el('a', 'go', tr('To the map')), { href: './' }));
