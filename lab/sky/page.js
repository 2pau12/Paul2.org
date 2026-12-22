// The text pages: the logo, and the button that clears this device.
import { logo, NAME } from './brand.js';
const home = document.querySelector('header a'), mark = logo();
home.replaceChildren(mark.el); home.setAttribute('aria-label', `${NAME}, back to the map`); if (!document.querySelector('#do')) document.title = `${document.querySelector('h1').textContent} · ${NAME}`;
addEventListener('pointermove', (e) => { for (let i = 0; i < 3; i++) mark.look(e.clientX, e.clientY); });
const b = document.querySelector('#forget');
if (b) b.onclick = () => { try { for (const k of Object.keys(localStorage)) if (k.startsWith('sky-')) localStorage.removeItem(k); b.textContent = 'Done, everything is gone'; } catch { b.textContent = 'Your browser keeps nothing for this page'; } b.disabled = true; };
