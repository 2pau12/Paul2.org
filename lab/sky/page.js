// The text pages: the logo, and the button that clears this device.
import { logo, NAME } from './brand.js';
const home = document.querySelector('header a'), mark = logo();
home.setAttribute('aria-label', `${NAME}: ${home.textContent}`); home.replaceChildren(mark.el); if (!document.querySelector('#do')) document.title = `${document.querySelector('h1').textContent} · ${NAME}`;
addEventListener('pointermove', (e) => { for (let i = 0; i < 3; i++) mark.look(e.clientX, e.clientY); });
const b = document.querySelector('#forget');
if (b) b.onclick = () => { try { for (const k of Object.keys(localStorage)) if (k.startsWith('sky-')) localStorage.removeItem(k); b.textContent = b.dataset.done; } catch { b.textContent = b.dataset.none; } b.disabled = true; };
// The same page in another language: that is the language of the map from now on, too
for (const a of document.querySelectorAll('#tongues a')) a.addEventListener('click', () => { try { localStorage.setItem('sky-lang', JSON.stringify(a.lang)); } catch { /* private window */ } });
