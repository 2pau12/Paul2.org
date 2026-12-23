// Accounts, kept on our own server. Nobody needs one to look around. Markers, following a flight, and opening more than a few planes and satellites do (may() in app.js).
const USERS = '/api/collections/users/';
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };

export async function call(path, { method, body, token } = {}) {
  try {
    const r = await fetch(path, { method: method || (body ? 'POST' : 'GET'), headers: { ...(body && { 'Content-Type': 'application/json' }), ...(token && { Authorization: token }) }, body: body && JSON.stringify(body) });
    return { ok: r.ok, status: r.status, data: await r.json().catch(() => ({})) };
  } catch { return { ok: false, status: 0, data: {} }; }
}
// What went wrong, in words. other: when it was the person's own input.
export const trouble = (r, other) => (r.status === 0 ? "The server can't be reached. Check your connection and try again." : r.status === 429 ? 'That was too many tries. Wait a minute, then try again.' : r.status >= 500 ? 'Our server has a problem right now. Try again in a few minutes.' : other);
const isMail = (s) => /^\S+@\S+\.\S+$/.test(s);

// keep: storage on this device. changed(): somebody logged in or out. more(): what else belongs into a download.
export function makeAccount({ keep, changed, save, more, leaving }) { // leaving(token): the last chance to use this login
  let me = keep.get('login', null), box = null, typed = '', asked = null; // asked: why somebody sees this window. { name } of a marker, or { pic, text, then }: what they wanted to open, which happens as soon as they are in
  const store = (a) => { me = a ? { token: a.token, id: a.record.id, email: a.record.email, name: a.record.username, verified: !!a.record.verified, at: Date.now() } : null; keep.set('login', me); };
  const welcome = (a) => { const then = asked && asked.then; store(a); box.close(); changed(true); if (then) then(); };
  const out = () => { const t = me && me.token; store(null); if (t && leaving) leaving(t); changed(false); };

  /* ----- the window ----- */
  function show({ title, pic, text, list = [], warn, fields = [], tick, go, run, links = [], soft = [] }) {
    if (!box) { box = el('dialog'); box.id = 'account'; box.addEventListener('click', (e) => { if (e.target === box) box.close(); }); box.addEventListener('close', () => { if (!box.open) asked = null; }); document.body.append(box); }
    const f = el('form'), x = el('button', 'text close', 'Close'), bad = el('p', 'warn'), b = el('button', 'main', go), inputs = {}; let check = null;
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
      say(''); b.disabled = true; b.textContent = 'One moment'; try { const t = await run(v); if (t) say(t); } finally { b.disabled = false; b.textContent = go; }
    };
    for (const [list, cls] of [[soft, 'soft'], [links, 'text']]) { if (!list.length) continue; const d = el('div', cls + 's'); for (const [t, fn] of list) { const n = el('button', cls, t); n.type = 'button'; n.onclick = () => fn(n, say); d.append(n); } f.append(d); }
    box.replaceChildren(f); if (!box.open) box.showModal(); box.scrollTop = 0;
    const first = fields.find((q) => !inputs[q.name].value); if (first && matchMedia('(hover: hover)').matches) inputs[first.name].focus(); else h.focus();
  }
  const link = (href, t) => { const a = el('a', '', t); a.href = href; a.target = '_blank'; a.rel = 'noopener'; return a; };
  const MAIL = { name: 'email', label: 'Email', type: 'email', auto: 'email', mode: 'email' }, PASS = { name: 'pass', label: 'Password', type: 'password', auto: 'current-password' };

  /* ----- a new account ----- */
  function join(why) {
    if (why) asked = why; const { name, pic, text } = asked || {};
    show({
      title: name ? `Keep ${name}` : 'Create a free account', pic, text: name ? 'Your marker is ready. With a free account it stays, and from now on we write down what flies over it.' : text, list: name ? [] : ['Open every plane, satellite and rocket', 'Follow flights until they land', 'Mark places and see what flew over them'],
      fields: [MAIL, { ...PASS, auto: 'new-password', hint: 'At least 8 characters.' }], tick: ["I'm 13 or older, I accept the ", link('rules.html', 'rules'), ' and have read what happens with ', link('privacy.html', 'my data'), '.'], go: 'Create my account',
      links: [['I already have an account', () => login()]],
      async run({ email, pass, ok }) {
        if (!isMail(email)) return "That email doesn't look right."; if (pass.length < 8) return 'Your password needs at least 8 characters.'; if (!ok) return 'Please tick the box first.';
        for (let i = 0; i < 6; i++) { // the server wants a username, this page never shows it
          const r = await call(USERS + 'records', { body: { email, password: pass, passwordConfirm: pass, username: 'user' + String(crypto.getRandomValues(new Uint32Array(1))[0] % 900000 + 100000), age_ok: true, emailVisibility: false } }), d = r.data.data || {};
          if (r.ok) { await call(USERS + 'request-verification', { body: { email } }); return (await enter(email, pass)) && void show({ title: 'Your account is ready', text: "Only logging in didn't work right away. Try it once more.", go: 'Log in', run: () => { login(); } }); }
          if (/username/i.test(r.data.message || '') || d.username) continue;
          return trouble(r, d.email ? (d.email.code === 'validation_not_unique' ? 'There is already an account with this email. Log in with it.' : "That email doesn't work. Try another one.") : d.password ? 'Try another password: ' + d.password.message : r.data.message || "That didn't work. Try again.");
        }
        return "That didn't work. Try again.";
      },
    });
  }

  /* ----- logging in ----- */
  async function enter(identity, password, mfaId) {
    const r = await call(USERS + 'auth-with-password', { body: { identity, password, ...(mfaId && { mfaId }) } });
    if (r.ok) return welcome(r.data);
    if (r.status === 401 && r.data.mfaId) return isMail(identity) ? sendCode(identity, r.data.mfaId) : mail(r.data.mfaId); // two steps: the code comes second
    return trouble(r, "This email or username and this password don't belong together.");
  }
  function login() {
    show({
      title: 'Log in', fields: [{ name: 'who', label: 'Email or username', auto: 'username', mode: 'email' }, PASS], go: 'Log in',
      links: [['Email me a code instead', () => mail()], ['Forgot your password?', forgot], ['New here? Create a free account', () => join()]],
      run: ({ who, pass }) => (who && pass ? enter(isMail(who) ? who : who.replace(/^@/, '').toLowerCase(), pass) : 'Fill in both fields.'),
    });
  }
  async function sendCode(email, mfaId) {
    const r = await call(USERS + 'request-otp', { body: { email } }); if (!r.ok) return trouble(r, "That email doesn't look right.");
    typed = email; code(email, r.data.otpId, mfaId);
  }
  function mail(mfaId) {
    if (!isMail(typed)) typed = '';
    show({ title: mfaId ? 'Two-step login' : 'Log in with a code', text: mfaId ? 'Your password is right. Type the email of your account, and we send you a code.' : 'We email you a code. You need no password for that.', fields: [MAIL], go: 'Send the code', links: [['Back', login]], run: ({ email }) => (isMail(email) ? sendCode(email, mfaId) : "That email doesn't look right.") });
  }
  function code(email, otpId, mfaId) {
    show({
      title: 'Look into your email', text: `If ${email} has an account, a code is on its way there. It works for 5 minutes.`, fields: [{ name: 'code', label: 'Code', auto: 'one-time-code', mode: 'numeric', max: 10 }], go: 'Log in', links: [['Send a new code', async (b, say) => { b.disabled = true; const t = await sendCode(email, mfaId); if (t) { say(t); b.disabled = false; } }], ['Back', login]],
      async run({ code: c }) {
        if (!c) return 'Type the code from the email.'; const r = await call(USERS + 'auth-with-otp', { body: { otpId, password: c.replace(/\s/g, ''), ...(mfaId && { mfaId }) } }); if (r.ok) return welcome(r.data);
        if (r.status === 401 && r.data.mfaId) return void show({ title: 'Two-step login', text: 'The code is right. Now your password.', fields: [PASS], go: 'Log in', links: [['Forgot your password?', forgot]], run: ({ pass }) => (pass ? enter(email, pass, r.data.mfaId) : 'Type your password.') });
        return trouble(r, "That code isn't right, or it is too old.");
      },
    });
  }
  function forgot() {
    if (!isMail(typed)) typed = '';
    show({ title: 'Choose a new password', text: 'We email you a link for it.', fields: [MAIL], go: 'Send the link', links: [['Back', login]], async run({ email }) { if (!isMail(email)) return "That email doesn't look right."; const r = await call(USERS + 'request-password-reset', { body: { email } }); if (!r.ok) return trouble(r, "That didn't work. Try again."); note('Look into your email', `If ${email} has an account, the link is on its way there. It works for 30 minutes.`); } });
  }
  const note = (title, text) => show({ title, text, go: 'Good', run: () => { box.close(); } });

  /* ----- your account ----- */
  function mine() {
    show({
      title: 'Your account', text: me.email, warn: me.verified ? '' : 'Please confirm this email with the link we sent there. Without that the account is deleted after 7 days.',
      soft: [...(me.verified ? [] : [['Send the link again', async (b, say) => { b.disabled = true; const r = await call(USERS + 'request-verification', { body: { email: me.email } }); if (r.ok) b.textContent = 'Sent'; else { say(trouble(r, "That didn't work. Try again.")); b.disabled = false; } }]]),
        ['Download my data', download], ['Change my password', async (b, say) => { b.disabled = true; const r = await call(USERS + 'request-password-reset', { body: { email: me.email } }); if (r.ok) b.textContent = 'The link is in your email'; else { say(trouble(r, "That didn't work. Try again.")); b.disabled = false; } }],
        ['Log out', () => { box.close(); out(); }], ['Delete my account', goodbye]],
    });
  }
  async function download(b, say) {
    b.disabled = true; const r = await call('/api/p2/export', { token: me.token }), m = r.ok && await more(me.token); b.disabled = false;
    if (!m) return say(trouble(r, r.status === 401 ? 'Log in again first.' : "That didn't work. Try again.")); save(new Blob([JSON.stringify({ ...Object.fromEntries(Object.entries(r.data).filter(([, v]) => !Array.isArray(v) || v.length)), markers: m }, null, 1)], { type: 'application/json' }), 'my-data.json');
  }
  function goodbye() {
    show({
      title: 'Delete your account?', text: 'Your markers and everything that flew over them go too. Nobody can bring them back.', go: 'Delete everything', links: [['Keep my account', mine]],
      async run() {
        const a = await call('/now/marks', { method: 'DELETE', token: me.token }); if (!a.ok) return trouble(a, 'Log in again first.');
        const r = await call(USERS + 'records/' + me.id, { method: 'DELETE', token: me.token }); if (!r.ok) return trouble(r, "That didn't work. Try again."); out(); note('Your account is deleted', 'You can still use the map without one.');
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
