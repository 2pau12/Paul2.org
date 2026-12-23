// "Remind me": into which calendar? A file alone isn't enough: on a computer it only lands among the downloads, and nobody notices.
// An iPhone opens its calendar for the file, but only in Safari. In DuckDuckGo, Chrome, Firefox, the browsers inside other apps and pages on the Home Screen nothing happens, so they hand over to Safari (calendar.js).
// If that doesn't work either, the second button is the file as our server sends it: some of these browsers can open such a one.
import { tr, lang } from './tongue.js';
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const till = (e) => e.till || e.t + 6e5, short = (t) => new Date(t).toISOString().replace(/[-:]|\.\d+/g, ''), long = (t) => new Date(t).toISOString().replace(/\.\d+/, ''), home = location.origin + '/';
const link = (to, o) => to + '?' + Object.entries(o).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&'); // with %20 for a space: Outlook shows a plus as a plus

// e: { t: when, till, a: what, b: more about it }. Both pages open with everything filled in, so one only has to save it.
export const google = (e) => link('https://calendar.google.com/calendar/render', { action: 'TEMPLATE', text: e.a, dates: `${short(e.t)}/${short(till(e))}`, details: `${e.b}\n\n${home}` });
export const outlook = (e) => link('https://outlook.live.com/calendar/deeplink/compose', { path: '/calendar/action/compose', rru: 'addevent', subject: e.a, startdt: long(e.t), enddt: long(till(e)), body: `${e.b}\n\n${home}` });
const asked = (e) => ({ t: Math.round(e.t / 1000), e: Math.round(till(e) / 1000), a: e.a, b: e.b });
export const served = (e) => link('/now/remind.ics', asked(e)), small = (e) => link('/calendar.html', { ...asked(e), lang });
export function toSafari() {
  const u = navigator.userAgent; return !(/Version\/.+ Safari\//.test(u) && !/CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|OPX\/|DuckDuckGo|Ddg\/|GSA\/|YaBrowser/.test(u) && !navigator.brave && !navigator.standalone);
}
export function save(blob, name) { const a = el('a'), u = URL.createObjectURL(blob); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 30000); }
export function file(e) {
  const x = (s) => s.replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n');
  return new Blob([['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//over//EN', 'BEGIN:VEVENT', `UID:${short(e.t)}-${Math.random().toString(36).slice(2)}`, `DTSTAMP:${short(Date.now())}`, `DTSTART:${short(e.t)}`, `DTEND:${short(till(e))}`, `SUMMARY:${x(e.a)}`, `DESCRIPTION:${x(`${e.b}\n\n${home}`)}`, 'BEGIN:VALARM', 'TRIGGER:-PT10M', 'ACTION:DISPLAY', `DESCRIPTION:${x(e.a)}`, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')], { type: 'text/calendar' });
}

export function makeRemind() {
  let box = null; const mac = /Macintosh/.test(navigator.userAgent), ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (mac && navigator.maxTouchPoints > 1), close = () => box && box.close(); // an iPad says that it is a Mac
  // when: the time in words. pic: a picture of what comes
  function open(e, when, pic) {
    if (!box) { box = el('dialog'); box.id = 'remind'; box.addEventListener('click', (q) => { if (q.target === box) close(); }); document.body.append(box); }
    const x = el('button', 'text close', tr('Close')), h = el('h1', '', e.a), p = el('p', 'lead', tr('{0}. Which calendar do you use?', when)), ways = el('div', 'softs'); x.type = 'button'; x.onclick = close; h.id = 'remind-h'; h.tabIndex = -1; h.autofocus = true; p.setAttribute('role', 'status'); box.setAttribute('aria-labelledby', h.id);
    const then = (text, ...more) => { const b = el('button', 'main', tr('Done')); b.type = 'button'; b.onclick = close; p.textContent = text; ways.replaceChildren(...more, b); b.focus({ preventScroll: true }); }; // what is left to do
    const page = (name, to) => { const a = el('a', 'soft', name); a.href = to; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.onclick = () => setTimeout(() => then(tr('Now press Save in {0}. Everything is filled in, and it reminds you in time.', name)), 60); return a; };
    const over = ios && toSafari(), own = el(over ? 'a' : 'button', 'soft', ios || mac ? tr('Apple Calendar') : tr('Another calendar'));
    const again = (to, tab) => { const a = el('a', 'soft', tr('Open the Calendar app')); a.href = to; if (tab) a.target = '_blank'; then(tr('Your calendar asks if it should add it. If nothing opened, try it with this button:'), a); }; // a second way
    if (over) { own.href = `x-safari-${location.origin}${small(e)}`; own.onclick = () => setTimeout(() => again(served(e)), 600); }
    else { own.type = 'button'; own.onclick = () => { save(file(e), 'reminder.ics'); if (ios) again(small(e), true); else then(tr('Your calendar asks if it should add it. If nothing opened, open the file reminder.ics in your downloads.')); }; }
    const list = [page(tr('Google Calendar'), google(e)), page('Outlook', outlook(e))]; if (ios || mac) list.unshift(own); else list.push(own); ways.append(...list);
    const s = el('div', 'thing'); s.append(pic); box.replaceChildren(x, s, h, p, ways); if (!box.open) box.showModal(); box.scrollTop = 0; h.focus();
  }
  return { open, close, get isOpen() { return !!box && box.open; } };
}
