// Light or dark, before anything is drawn. Without a choice it follows the device.
(() => {
  const el = document.documentElement, dark = matchMedia('(prefers-color-scheme: dark)'), bars = { light: '#ffffff', dark: '#0b0c0e' };
  const kept = () => { try { const v = JSON.parse(localStorage.getItem('sky-theme')); return v === 'light' || v === 'dark' ? v : 'auto'; } catch { return 'auto'; } };
  const use = () => {
    const c = kept(), t = c === 'auto' ? (dark.matches ? 'dark' : 'light') : c, m = document.querySelector('meta[name=theme-color]'), was = el.dataset.theme;
    el.dataset.theme = t; if (m) m.content = bars[t]; if (was !== t) dispatchEvent(new CustomEvent('theme', { detail: t }));
  };
  window.theme = { get choice() { return kept(); }, get now() { return el.dataset.theme; }, set(v) { try { if (v === 'auto') localStorage.removeItem('sky-theme'); else localStorage.setItem('sky-theme', JSON.stringify(v)); } catch { /* private window */ } use(); } };
  use(); dark.addEventListener('change', use);
})();
