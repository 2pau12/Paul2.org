// The page behind the links in our emails: confirm.html#verify=... and confirm.html#reset=...
import { call, tooLong, trouble } from './account.js';
import { tr } from './tongue.js';
import './page.js';

const box = document.querySelector('#do'), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const [, what, token] = location.hash.match(/^#(verify|reset)=([\w.-]+)$/) || [], USERS = '/api/collections/users/';
history.replaceState(null, '', location.pathname); // the link must not stay in the address bar
function show(title, text, go = tr('To the map'), href = './') { const a = el('a', 'go', go); a.href = href; box.replaceChildren(el('h1', '', title), el('p', 'lead', text), a); document.title = title; }
const OLD = [tr('This link is too old'), tr('Or it was used before. Open your account on the map and ask for a new one.')];
if (what === 'verify') {
  const r = await call(USERS + 'confirm-verification', { body: { token } });
  if (r.ok) show(tr('Your email is confirmed'), tr('Your markers stay, and you can log in on every device.')); else if (r.status === 400) show(...OLD); else show(tr("That didn't work"), trouble(r, tr('Open the link again in a few minutes.')));
} else if (what === 'reset') {
  const f = el('form'), l = el('label', 'field'), i = el('input'), bad = el('p', 'warn'), b = el('button', '', tr('Save it')); Object.assign(i, { type: 'password', autocomplete: 'new-password', name: 'pass' }); f.noValidate = true; bad.setAttribute('role', 'alert');
  l.append(el('span', '', tr('New password, at least 8 characters')), i); f.append(l, bad, b); box.replaceChildren(el('h1', '', tr('Choose a new password')), f); i.focus();
  f.onsubmit = async (e) => {
    e.preventDefault(); const p = i.value; if (p.length < 8 || tooLong(p)) { bad.textContent = p.length < 8 ? tr('It needs at least 8 characters.') : tr('That password is too long. Use at most 72 characters.'); return; } b.disabled = true; bad.textContent = '';
    const r = await call(USERS + 'confirm-password-reset', { body: { token, password: p, passwordConfirm: p } }), d = r.data.data || {}; b.disabled = false;
    if (r.ok) show(tr('Your new password works'), tr('Every device has to log in again with it.'), tr('Log in'), './#login'); else if (r.status === 400 && d.password) bad.textContent = tr('Try another password: {0}', d.password.message); else if (r.status === 400) show(...OLD); else bad.textContent = trouble(r, tr("That didn't work. Try again."));
  };
} else show(tr('Nothing to do here'), tr('This page only works with a link from one of our emails.'));
