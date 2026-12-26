// Accounts, kept on our own server. Nobody needs one to look around. Markers, following a flight, and opening more than a few planes and satellites do (may() in app.js).
import { tr, mixed, page, lang } from './tongue.js';

const USERS = '/api/collections/users/';
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };

export async function call(path, { method, body, token } = {}) {
  try {
    const r = await fetch(path, { method: method || (body ? 'POST' : 'GET'), headers: { ...(body && { 'Content-Type': 'application/json' }), ...(token && { Authorization: token }) }, body: body && JSON.stringify(body) });
    return { ok: r.ok, status: r.status, data: await r.json().catch(() => ({})) };
  } catch { return { ok: false, status: 0, data: {} }; }
}
// What went wrong, in words. other: when it was the person's own input.
export const trouble = (r, other) => (r.status === 0 ? tr("The server can't be reached. Check your connection and try again.") : r.status === 429 ? tr('That was too many tries. Wait a minute, then try again.') : r.status >= 500 ? tr('Our server has a problem right now. Try again in a few minutes.') : other);
export const tooLong = (p) => new TextEncoder().encode(p).length > 72; // the server can't take more
const isMail = (s) => /^\S+@\S+\.\S+$/.test(s);

// keep: storage on this device. changed(): somebody logged in or out. more(): what else belongs into a download.
export function makeAccount({ keep, changed, save, more, stops }) {
  let me = keep.get('login', null), box = null, typed = '', asked = null; // asked: why somebody sees this window. { name } of a marker, or { pic, text, then }: what they wanted to open, which happens as soon as they are in
  const store = (a) => { me = a ? { token: a.token, id: a.record.id, email: a.record.email, name: a.record.username, verified: !!a.record.verified, at: Date.now() } : null; keep.set('login', me); };
  const welcome = (a) => { const then = asked && asked.then; store(a); box.close(); changed(true); if (then) then(); };
  const out = () => { store(null); changed(false); };

  /* ----- the window ----- */
  function show({ title, pic, text, list = [], warn, fields = [], tick, go, run, links = [], soft = [] }) {
    if (!box) { box = el('dialog'); box.id = 'account'; box.addEventListener('click', (e) => { if (e.target === box) box.close(); }); box.addEventListener('close', () => { if (!box.open) asked = null; }); document.body.append(box); }
    const f = el('form'), x = el('button', 'text close', tr('Close')), bad = el('p', 'warn'), b = el('button', 'main', go), inputs = {}; let check = null;
    f.noValidate = true; x.type = 'button'; x.onclick = () => box.close(); bad.setAttribute('role', 'alert'); bad.hidden = true; const h = el('h1', '', title); h.id = 'account-h'; h.tabIndex = -1; h.autofocus = true; box.setAttribute('aria-labelledby', h.id); f.append(x); if (pic) { const s = el('div', 'thing'); s.append(pic()); f.append(s); } f.append(h);
    for (const t of [].concat(text || [])) f.append(el('p', 'lead', t)); if (list.length) { const l = el('ul', 'perks'); for (const t of list) l.append(el('li', '', t)); f.append(l); } if (warn) f.append(el('p', 'warn', warn));
    for (const q of fields) {
      const l = el('label', 'field'), i = el('input'); Object.assign(i, { name: q.name, type: q.type || 'text', autocomplete: q.auto || 'off', value: q.name === 'email' || q.name === 'who' ? typed : '' }); i.setAttribute('autocapitalize', 'off'); i.setAttribute('spellcheck', 'false'); if (q.mode) i.inputMode = q.mode; if (q.max) i.maxLength = q.max;
      l.append(el('span', '', q.label), i); if (q.hint) l.append(el('small', '', q.hint)); f.append(l); inputs[q.name] = i;
    }
    if (tick) { const l = el('label', 'tick'), s = el('span'); check = el('input'); check.type = 'checkbox'; s.append(...tick); l.append(check, s); f.append(l); }
    const say = (t) => { bad.textContent = t; bad.hidden = !t; if (t) bad.scrollIntoView({ block: 'nearest' }); };
    f.append(bad); if (go) f.append(b); f.oninput = () => { if (!bad.hidden) say(''); };
    f.onsubmit = async (e) => {
      e.preventDefault(); if (b.disabled) return; const v = {}; for (const k in inputs) v[k] = k === 'pass' ? inputs[k].value : inputs[k].value.trim(); if (v.email || v.who) typed = v.email || v.who; if (check) v.ok = check.checked;
      say(''); b.disabled = true; b.textContent = tr('One moment'); try { const t = await run(v); if (t) say(t); } finally { b.disabled = false; b.textContent = go; }
    };
    for (const [list, cls] of [[soft, 'soft'], [links, 'text']]) { if (!list.length) continue; const d = el('div', cls + 's'); for (const [t, fn] of list) { const n = el('button', cls, t); n.type = 'button'; n.onclick = () => fn(n, say); d.append(n); } f.append(d); }
    box.replaceChildren(f); if (!box.open) box.showModal(); box.scrollTop = 0;
    const first = fields.find((q) => !inputs[q.name].value); if (first && matchMedia('(hover: hover)').matches) inputs[first.name].focus(); else h.focus();
  }
  const link = (href, t) => { const a = el('a', '', t); a.href = href; a.target = '_blank'; a.rel = 'noopener'; return a; };
  const MAIL = { name: 'email', label: tr('Email'), type: 'email', auto: 'email', mode: 'email' }, PASS = { name: 'pass', label: tr('Password'), type: 'password', auto: 'current-password' };

  /* ----- a new account ----- */
  function join(why) {
    if (why) asked = why; const { name, pic, text } = asked || {};
    show({
      title: name ? tr('Keep {0}', name) : tr('Create a free account'), pic, text: name ? tr('Your marker is ready. With a free account it stays, and from now on we write down what flies over it.') : text, list: name ? [] : [...(stops ? [tr('Open every plane, satellite and rocket')] : []), tr('Follow flights until they land'), tr('Mark places and see what flew over them')],
      fields: [MAIL, { ...PASS, auto: 'new-password', hint: tr('At least 8 characters.') }], tick: mixed("I'm 13 or older, I accept the {0} and have read what happens with {1}.", link(page('rules'), tr('rules')), link(page('privacy'), tr('my data'))), go: tr('Create my account'),
      links: [[tr('I already have an account'), () => login()]],
      async run({ email, pass, ok }) {
        if (!isMail(email)) return tr("That email doesn't look right."); if (pass.length < 8) return tr('Your password needs at least 8 characters.'); if (tooLong(pass)) return tr('That password is too long. Use at most 72 characters.'); if (!ok) return tr('Please tick the box first.');
        for (let i = 0; i < 6; i++) { // the server wants a username, this page never shows it
          const r = await call(USERS + 'records', { body: { email, password: pass, passwordConfirm: pass, username: 'user' + String(crypto.getRandomValues(new Uint32Array(1))[0] % 900000 + 100000), age_ok: true, emailVisibility: false, lang } }), d = r.data.data || {};
          if (r.ok) { dispatchEvent(new Event('joined')); await call(USERS + 'request-verification', { body: { email, lang } }); return (await enter(email, pass)) && void show({ title: tr('Your account is ready'), text: tr("Logging in didn't work right away. Try it once more."), go: tr('Log in'), run: () => { login(); } }); }
          if (/username/i.test(r.data.message || '') || d.username) continue;
          return trouble(r, d.email ? (d.email.code === 'validation_not_unique' ? tr('There is already an account with this email. Log in with it.') : tr("That email doesn't work. Try another one.")) : d.password ? tr('Try another password: {0}', d.password.message) : (lang === 'en' && r.data.message) || tr("That didn't work. Try again."));
        }
        return tr("That didn't work. Try again.");
      },
    });
  }

  /* ----- logging in ----- */
  async function enter(identity, password, mfaId) {
    const r = await call(USERS + 'auth-with-password', { body: { identity, password, lang, ...(mfaId && { mfaId }) } });
    if (r.ok) return welcome(r.data);
    if (r.status === 401 && r.data.mfaId) return isMail(identity) ? sendCode(identity, r.data.mfaId) : mail(r.data.mfaId); // two steps: the code comes second
    return trouble(r, tr("This email or username and this password don't belong together."));
  }
  function login() {
    show({
      title: tr('Log in'), fields: [{ name: 'who', label: tr('Email or username'), auto: 'username', mode: 'email' }, PASS], go: tr('Log in'),
      links: [[tr('Email me a code instead'), () => mail()], [tr('Forgot your password?'), forgot], [tr('New here? Create a free account'), () => join()]],
      run: ({ who, pass }) => (who && pass ? enter(isMail(who) ? who : who.replace(/^@/, '').toLowerCase(), pass) : tr('Fill in both fields.')),
    });
  }
  async function sendCode(email, mfaId) {
    const r = await call(USERS + 'request-otp', { body: { email, lang } }); if (!r.ok) return trouble(r, tr("That email doesn't look right."));
    typed = email; code(email, r.data.otpId, mfaId);
  }
  function mail(mfaId) {
    if (!isMail(typed)) typed = '';
    show({ title: mfaId ? tr('Two-step login') : tr('Log in with a code'), text: mfaId ? tr('Your password is right. Type the email of your account, and we send you a code.') : tr('We email you a code. You need no password for that.'), fields: [MAIL], go: tr('Send the code'), links: [[tr('Back'), login]], run: ({ email }) => (isMail(email) ? sendCode(email, mfaId) : tr("That email doesn't look right.")) });
  }
  function code(email, otpId, mfaId) {
    show({
      title: tr('Check your email'), text: tr('If {0} has an account, a code is on its way there. It works for 5 minutes.', email), fields: [{ name: 'code', label: tr('Code'), auto: 'one-time-code', mode: 'numeric', max: 10 }], go: tr('Log in'), links: [[tr('Send a new code'), async (b, say) => { b.disabled = true; const t = await sendCode(email, mfaId); if (t) { say(t); b.disabled = false; } }], [tr('Back'), login]],
      async run({ code: c }) {
        if (!c) return tr('Type the code from the email.'); const r = await call(USERS + 'auth-with-otp', { body: { otpId, password: c.replace(/\s/g, ''), lang, ...(mfaId && { mfaId }) } }); if (r.ok) return welcome(r.data);
        if (r.status === 401 && r.data.mfaId) return void show({ title: tr('Two-step login'), text: tr('The code is right. Now your password.'), fields: [PASS], go: tr('Log in'), links: [[tr('Forgot your password?'), forgot]], run: ({ pass }) => (pass ? enter(email, pass, r.data.mfaId) : tr('Type your password.')) });
        return trouble(r, tr("That code isn't right, or it is too old."));
      },
    });
  }
  function forgot() {
    if (!isMail(typed)) typed = '';
    show({ title: tr('Choose a new password'), text: tr('We email you a link for it.'), fields: [MAIL], go: tr('Send the link'), links: [[tr('Back'), login]], async run({ email }) { if (!isMail(email)) return tr("That email doesn't look right."); const r = await call(USERS + 'request-password-reset', { body: { email, lang } }); if (!r.ok) return trouble(r, tr("That didn't work. Try again.")); note(tr('Check your email'), tr('If {0} has an account, the link is on its way there. It works for 30 minutes.', email)); } });
  }
  const note = (title, text) => show({ title, text, go: tr('OK'), run: () => { box.close(); } });

  /* ----- your account ----- */
  function mine() {
    show({
      title: tr('Your account'), text: me.email, warn: me.verified ? '' : tr('Please confirm this email with the link we sent there. Without that the account is deleted after 7 days.'),
      soft: [...(me.verified ? [] : [[tr('Send the link again'), async (b, say) => { b.disabled = true; const r = await call(USERS + 'request-verification', { body: { email: me.email, lang } }); if (r.ok) b.textContent = tr('Sent'); else { say(trouble(r, tr("That didn't work. Try again."))); b.disabled = false; } }]]),
        [tr('Download my data'), download], [tr('Change my password'), async (b, say) => { b.disabled = true; const r = await call(USERS + 'request-password-reset', { body: { email: me.email, lang } }); if (r.ok) b.textContent = tr('The link is in your email'); else { say(trouble(r, tr("That didn't work. Try again."))); b.disabled = false; } }],
        [tr('Log out'), () => { box.close(); out(); }], [tr('Delete my account'), goodbye]],
    });
  }
  async function download(b, say) {
    b.disabled = true; const r = await call('/api/p2/export', { token: me.token }), m = r.ok && await more(me.token); b.disabled = false;
    if (!m) return say(trouble(r, r.status === 401 ? tr('Log in again first.') : tr("That didn't work. Try again."))); save(new Blob([JSON.stringify({ ...Object.fromEntries(Object.entries(r.data).filter(([, v]) => !Array.isArray(v) || v.length)), markers: m }, null, 1)], { type: 'application/json' }), 'my-data.json');
  }
  function goodbye() {
    show({
      title: tr('Delete your account?'), text: tr("Your markers and everything that flew over them are deleted too. This can't be undone."), go: tr('Delete everything'), links: [[tr('Keep my account'), mine]],
      async run() {
        const a = await call('/now/marks', { method: 'DELETE', token: me.token }); if (!a.ok) return trouble(a, tr('Log in again first.'));
        const r = await call(USERS + 'records/' + me.id, { method: 'DELETE', token: me.token }); if (!r.ok) return trouble(r, tr("That didn't work. Try again.")); out(); note(tr('Your account is deleted'), tr('You can still use the map without one.'));
      },
    });
  }

  return {
    get me() { return me; }, get open() { return !!box && box.open; }, close() { if (box) box.close(); }, join, login, mine, out,
    async fresh() { // once a day, and until the email is confirmed
      if (!me || (me.verified && Date.now() - me.at < 864e5) || Date.now() - me.at < 20000) return; const was = me.token, r = await call(USERS + 'auth-refresh', { method: 'POST', token: was });
      if (!me || me.token !== was) return; if (r.ok) store(r.data); else if ([401, 403, 404].includes(r.status)) out();
    },
  };
}
