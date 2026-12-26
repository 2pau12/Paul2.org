// How often each page is opened, for GoatCounter: one tiny picture per visit to a page. No script of theirs, no cookies,
// nothing about who you are or what is above you. Only on the real site, and not for test programs.
const HOME = 'https://oradaro.goatcounter.com/count', on = /^(www\.)?oradaro\.com$/.test(location.hostname) && !navigator.webdriver;
let last = '', first = true;

export function count(page, event) {
  if (!on || (!event && page === last)) return;
  const q = new URLSearchParams({ p: event ? page : '/' + page, t: page, s: [screen.width, screen.height, devicePixelRatio || 1], rnd: Math.random().toString(36).slice(2, 8) });
  if (event) q.set('e', '1'); else last = page;
  // where somebody came from, and ?ref= or ?utm_ from an advert: only with the first page. Nothing else of the address: a board's can say where it stands (?at=)
  if (first && !event) {
    first = false; let r = ''; try { r = new URL(document.referrer).host; } catch { /* opened directly */ } if (r && r !== location.host) q.set('r', document.referrer);
    const here = [...new URLSearchParams(location.search)], ad = new URLSearchParams(here.filter(([k]) => /^(ref|utm_\w+)$/.test(k))).toString() || (here.some(([k]) => /^(see|flight|launch)$/.test(k)) ? 'ref=friend' : ''); if (ad) q.set('q', '?' + ad); // the last three: a visitor shared it
  }
  new Image().src = `${HOME}?${q}`;
}

// The map has one name, /map, whichever of its parts comes first: that says how many different people open it in a day. The part that comes first isn't
// counted on top of it, the others are as soon as somebody goes to them. Every other page has the name it carries in its first line.
const html = document.documentElement, map = !!document.getElementById('tabs'), start = html.dataset.page; let opened = false;
const page = () => { const k = html.dataset.page; if (!map) return count(k); if (!opened) { opened = true; count('map'); } if (k !== start) count(k); };
setTimeout(() => { page(); new MutationObserver(page).observe(html, { attributes: true, attributeFilter: ['data-page'] }); }, 2500); // what one came for loads first
for (const id of ['look', 'look-1']) { const b = document.getElementById(id); if (b) b.addEventListener('click', () => count('look-up', true)); }
addEventListener('joined', () => count('new-account', true));
