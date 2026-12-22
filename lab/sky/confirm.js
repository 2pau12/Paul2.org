// The page behind the links in our emails: confirm.html#verify=... and confirm.html#reset=...
import { call, trouble } from './account.js';
const box = document.querySelector('#do'), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const [, what, token] = location.hash.match(/^#(verify|reset)=([\w.-]+)$/) || [], USERS = '/api/collections/users/';
history.replaceState(null, '', location.pathname); // the link must not stay in the address bar
function show(title, text, go = 'To the map', href = './') { const a = el('a', 'go', go); a.href = href; box.replaceChildren(el('h1', '', title), el('p', 'lead', text), a); document.title = title; }
const OLD = ['This link is too old', 'Or it was used before. Open your account on the map and ask for a new one.'];
if (what === 'verify') {
  const r = await call(USERS + 'confirm-verification', { body: { token } });
  if (r.ok) show('Your email is confirmed', 'Your markers stay, and you can log in on every device.'); else if (r.status === 400) show(...OLD); else show("That didn't work", trouble(r, 'Open the link again in a few minutes.'));
} else if (what === 'reset') {
  const f = el('form'), l = el('label', 'field'), i = el('input'), bad = el('p', 'warn'), b = el('button', '', 'Save it'); Object.assign(i, { type: 'password', autocomplete: 'new-password', name: 'pass' }); f.noValidate = true; bad.setAttribute('role', 'alert');
  l.append(el('span', '', 'New password, at least 8 characters'), i); f.append(l, bad, b); box.replaceChildren(el('h1', '', 'Choose a new password'), f); i.focus();
  f.onsubmit = async (e) => {
    e.preventDefault(); const p = i.value; if (p.length < 8) { bad.textContent = 'It needs at least 8 characters.'; return; } b.disabled = true; bad.textContent = '';
    const r = await call(USERS + 'confirm-password-reset', { body: { token, password: p, passwordConfirm: p } }), d = r.data.data || {}; b.disabled = false;
    if (r.ok) show('Your new password works', 'Every device has to log in again with it.', 'Log in', './#login'); else if (r.status === 400 && d.password) bad.textContent = 'Try another one: ' + d.password.message; else if (r.status === 400) show(...OLD); else bad.textContent = trouble(r, "That didn't work. Try again.");
  };
} else show('Nothing to do here', 'This page only works with a link from one of our emails.');
