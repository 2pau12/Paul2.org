// Every page loads this first, before anything is drawn: what to do when something goes wrong, light or dark, and the language.
if (typeof globalThis === 'undefined') window.globalThis = window; // TVs from 2020

// A link that somebody shared (/now/iss) brings this page from our helper, with words and a picture for the messenger in its first lines. From here on it is the map, with that open. ?ref= says which of our posts the link stood in.
{ const to = document.documentElement.getAttribute('data-to'), ad = /[?&]((ref|utm_\w+)=[^&#]*)/.exec(location.search), at = '/' + to + (ad ? '&' + ad[1] : ''); if (to) try { history.replaceState(null, '', at); } catch (e) { location.replace(at); } }

// The programs of the map page (data-early) are asked for all together, before anything needs them. But Apple's engine then takes them from the page that was open in this
// tab before, without asking our server for newer ones: on an iPhone somebody could load the page again as often as they liked and kept the old programs (seen with
// WebKit 26, December 2026; tools/stale.swift plays it). So there only somebody who was never here gets them this way.
const early = (() => {
  const me = document.currentScript, own = me.src; let first = true;
  if (/^Apple/.test(navigator.vendor)) try { first = !sessionStorage.getItem('sky-in') && !Object.keys(localStorage).some((k) => /^sky-/.test(k)); sessionStorage.setItem('sky-in', 1); } catch (e) { first = false; }
  const ask = (file) => { if (!first) return; const l = document.createElement('link'); l.rel = 'modulepreload'; l.href = new URL(file, own).href; document.head.append(l); };
  for (const file of (me.dataset.early || '').split(' ')) if (file) ask(file); return ask;
})();

// A fault that nobody tells us about is never repaired. So the page tells our own server (/now/oops): the words of the browser, in which of our
// programs and lines, on which page, and how long the start page took to open. Nothing about the visitor and no place. Every fault once, five at most.
(() => {
  const el = document.documentElement, root = document.currentScript.src.replace(/[^/]*$/, ''), told = [], test = navigator.webdriver && /oradaro/.test(location.hostname);
  const tell = (o) => { try { if (!test) navigator.sendBeacon('/now/oops', JSON.stringify(o)); } catch { /* then not */ } };
  const ours = (s) => String(s || '').split(root).slice(1).map((x) => { const m = /^([\w./-]+\.m?js)[^:\s)]*((?::\d+)*)/.exec(x); return m ? m[1] + m[2] : ''; }).filter(Boolean).slice(0, 5).join(' < ');
  const oops = window.oops = (what, where) => {
    const at = ours(where); what = String(what).split(root).join('').replace(/\S+@\S+/g, '(email)').replace(/-?\d+\.\d+|\d{5,}/g, '#').slice(0, 160);
    if (told.length < 5 && !told.includes(what + at)) { told.push(what + at); tell({ what, at, page: location.pathname + (el.dataset.page ? ' ' + el.dataset.page : '') }); }
  };
  // A program of the page or its style sheet didn't come (a tunnel, a lift): without it everything stands still.
  // As soon as our server can be reached again the page is loaded once more, three times at most.
  let tries = 0; const again = () => {
    let n = 3; try { n = +sessionStorage.getItem('sky-again') || 0; sessionStorage.setItem('sky-again', n + 1); } catch { /* private window */ } if (n > 2 || tries) return;
    const look = () => setTimeout(() => fetch(location.pathname, { cache: 'no-store' }).then((r) => (r.ok ? location.reload() : look()), look), Math.min(15000, 1000 * Math.pow(2, tries++))); look();
  };
  // A picture that didn't come is asked for again: after 2, 4, 8 seconds and so on, and at once when the internet is back. So is the style sheet of a page
  // that may not ask our server for anything (privacy and the like): such a page can't find out whether loading it again would help.
  const may = /connect-src/.test((document.querySelector('meta[http-equiv]') || {}).content), late = [];
  const later = (e) => {
    e.tries = (e.tries || 0) + 1; if (e.src) { const s = e.style; s.visibility = e.tries > 9 ? '' : 'hidden'; e.onload = () => { s.visibility = ''; }; } // no broken sign meanwhile
    if (e.tries > 9) return; late.push(go); setTimeout(go, 1000 * Math.pow(2, e.tries)); if (e.tries === 5 && navigator.onLine) oops('did not load, five times: ' + (e.src || e.href));
    function go() { const i = late.indexOf(go); if (i < 0) return; late.splice(i, 1); if (e.src) e.src = e.src; else { const n = e.cloneNode(); n.tries = e.tries; e.replaceWith(n); } }
  };
  addEventListener('online', () => { for (const go of late.slice()) go(); });
  addEventListener('load', () => setTimeout(() => { try { if (!tries) sessionStorage.removeItem('sky-again'); } catch { /* private window */ } }, 20000));
  window.stuck = (e) => { oops('did not start: ' + (e && e.message || e), e && e.stack); if (/import|load|fetch/i.test(e && e.message)) again(); }; // for start.js
  addEventListener('error', (e) => {
    const t = e.target, name = t && t.nodeName, src = t && (t.src || t.href);
    if (name === 'IMG') later(t);
    else if (name === 'SCRIPT' && !/count\.js/.test(src) || name === 'LINK' && t.rel === 'stylesheet') { oops('did not load: ' + src); if (may) again(); else if (name === 'LINK') later(t); } // many block what counts visits
    else if (t === window && e.message) { const at = (e.error && e.error.stack) || `${e.filename}:${e.lineno}:${e.colno}`; if (ours(at)) oops(e.message, at); } // apps put their own programs into a page: their faults aren't ours
  }, true);
  addEventListener('unhandledrejection', (e) => { const r = e.reason; if (r && r.name !== 'AbortError' && (!r.stack || ours(r.stack))) oops(r.message || r, r.stack); });
  // How long it took until the map page was of use, or that somebody left before. A page that was opened behind another one has to wait, so that says nothing.
  let done = el.dataset.page !== 'sats' || document.hidden; const once = (is) => { if (!done) { done = true; tell({ is, s: Math.round(performance.now() / 100) / 10 }); } };
  window.opened = () => once('opened'); addEventListener('pagehide', () => once('left')); document.addEventListener('visibilitychange', () => { if (document.hidden) once('left'); });
})();

// Light or dark. Without a choice both follow the device. The board (data-only) is always dark.
(() => {
  const el = document.documentElement, only = el.dataset.only, dark = matchMedia('(prefers-color-scheme: dark)'), bars = { light: '#ffffff', dark: '#0b0c0e' };
  const kept = () => { if (only) return only; try { const v = JSON.parse(localStorage.getItem('sky-theme')); return v === 'light' || v === 'dark' ? v : 'auto'; } catch { return 'auto'; } };
  // An iPhone colours the strip behind its clock like the top of the page, but it only looks again when something new is there. So for a moment there is.
  // It has the new colour at once: the page itself is still on its way from the old one to the new one.
  const strip = () => { const d = document.createElement('div'), css = getComputedStyle(el); d.style.cssText = `position:fixed;z-index:99;top:0;left:0;right:0;height:14px;pointer-events:none;background:${css.getPropertyValue('--space') || css.getPropertyValue('--back')}`; document.body.append(d); setTimeout(() => d.remove(), 400); };
  const use = () => {
    const c = kept(), t = c === 'auto' ? (dark.matches ? 'dark' : 'light') : c, m = document.querySelector('meta[name=theme-color]'), was = el.dataset.theme;
    if (was && was !== t) { el.classList.add('fade'); setTimeout(() => el.classList.remove('fade'), 420); } // the colours change softly
    el.dataset.theme = t; if (m) m.content = bars[t]; if (was === t) return;
    dispatchEvent(new CustomEvent('theme', { detail: t })); if (was && matchMedia('(hover: none)').matches) strip();
  };
  window.theme = { get choice() { return kept(); }, get now() { return el.dataset.theme; }, set(v) { try { if (v === 'auto') localStorage.removeItem('sky-theme'); else localStorage.setItem('sky-theme', JSON.stringify(v)); } catch { /* private window */ } use(); } };
  use(); if (dark.addEventListener) dark.addEventListener('change', use); // old iPads can't
  // The language: only on pages whose texts are translated here, see start.js. The rules and so on have their own page for each language.
  if (!el.hasAttribute('data-tongues')) return; const SPEAKS = ['en', 'de', 'nl', 'fr', 'ro']; let l = new URLSearchParams(location.search).get('lang');
  try { if (SPEAKS.includes(l)) localStorage.setItem('sky-lang', JSON.stringify(l)); else l = JSON.parse(localStorage.getItem('sky-lang')); } catch { /* private window */ }
  if (!SPEAKS.includes(l)) l = (navigator.languages || []).map((x) => x.slice(0, 2).toLowerCase()).find((x) => SPEAKS.includes(x)) || 'en';
  el.lang = l; if (l === 'en') return; el.classList.add('wait'); setTimeout(() => el.classList.remove('wait'), 5000); // nothing is shown in English first, but nobody waits for ever either
  early(`tongues/${l}.js`);
})();
