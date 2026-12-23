// Light or dark, before anything is drawn. Without a choice it follows the device.
(() => {
  const el = document.documentElement, dark = matchMedia('(prefers-color-scheme: dark)'), bars = { light: '#ffffff', dark: '#0b0c0e' };
  const kept = () => { try { const v = JSON.parse(localStorage.getItem('sky-theme')); return v === 'light' || v === 'dark' ? v : 'auto'; } catch { return 'auto'; } };
  // An iPhone colours the strip behind its clock like the top of the page, but it only looks again when something new is there. So for a moment there is.
  const strip = () => { const d = document.createElement('div'); d.style.cssText = `position:fixed;z-index:99;top:0;left:0;right:0;height:14px;pointer-events:none;background:${getComputedStyle(document.querySelector('#map') || document.body).backgroundColor}`; document.body.append(d); setTimeout(() => d.remove(), 400); };
  const use = () => {
    const c = kept(), t = c === 'auto' ? (dark.matches ? 'dark' : 'light') : c, m = document.querySelector('meta[name=theme-color]'), was = el.dataset.theme;
    if (was && was !== t) { el.classList.add('fade'); setTimeout(() => el.classList.remove('fade'), 420); } // the colours change softly
    el.dataset.theme = t; if (m) m.content = bars[t]; if (was === t) return;
    dispatchEvent(new CustomEvent('theme', { detail: t })); if (was && matchMedia('(hover: none)').matches) strip();
  };
  window.theme = { get choice() { return kept(); }, get now() { return el.dataset.theme; }, set(v) { try { if (v === 'auto') localStorage.removeItem('sky-theme'); else localStorage.setItem('sky-theme', JSON.stringify(v)); } catch { /* private window */ } use(); } };
  use(); dark.addEventListener('change', use);
})();
