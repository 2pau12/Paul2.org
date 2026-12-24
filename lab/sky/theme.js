// Light or dark, and the language, before anything is drawn. Without a choice both follow the device. The board (data-only) is always dark.
if (typeof globalThis === 'undefined') window.globalThis = window; // TVs from 2020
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
  const p = document.createElement('link'); p.rel = 'modulepreload'; p.href = new URL(`tongues/${l}.js`, document.currentScript.src).href; document.head.append(p);
})();
