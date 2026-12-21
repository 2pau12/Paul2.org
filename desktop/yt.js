/* Thaleon's YouTube window (Paul2, Dec 21: "open YouTube and show me a video of your choice", "a random video on my
   For You", "then show me something different", "search for … and then show me the 2nd video").
   Thaleon can only see and pick videos in a window it owns, so YouTube opens in its own Paul2 window, with its own
   sign-in that stays between starts. Signed in, the start page is your For You. Thaleon numbers the videos it sees
   (blue badges), so "the 2nd one" means what you see. One action for each thing you ask: no ad blocking, no
   downloads, nothing done on your account (likes, subscriptions, comments). */
const { BrowserWindow, session, screen, shell } = require('electron');
const path = require('path');

const YT = process.env.P2_YT ? new URL(process.env.P2_YT).origin : 'https://www.youtube.com';
const MAX = 24;   // videos numbered on a page
let w = null;
let src = null;   // the list the numbers belong to: { kind: 'home'|'search'|'page', q, items: [{ id, title }] }
let at = -1;      // which of them is playing
const seen = new Set();

const ytHost = h => /(^|\.)youtube\.com$/.test(h) || (process.env.P2_YT && h === new URL(process.env.P2_YT).hostname);
const okHost = h => ytHost(h) || /(^|\.)google\.[a-z.]+$|(^|\.)gstatic\.com$|(^|\.)googleusercontent\.com$|(^|\.)ggpht\.com$|(^|\.)ytimg\.com$/.test(h);
const host = u => { try { return new URL(u).hostname; } catch (e) { return ''; } };

function make() {
  if (w && !w.isDestroyed()) return w;
  const ses = session.fromPartition('persist:youtube');
  ses.setPermissionRequestHandler((wc, perm, cb) => cb(['fullscreen', 'clipboard-sanitized-write'].includes(perm)));
  const d = screen.getPrimaryDisplay().workArea;
  w = new BrowserWindow({
    width: Math.min(1280, d.width - 60), height: Math.min(820, d.height - 40), show: false, title: 'YouTube · Paul2', autoHideMenuBar: true,
    icon: path.join(__dirname, 'icon.png'), backgroundColor: '#0f0f0f',
    webPreferences: { partition: 'persist:youtube', contextIsolation: true, sandbox: true, backgroundThrottling: false }
  });
  const wc = w.webContents;
  // YouTube and Google's sign-in stay here; any other link opens in your browser
  wc.setWindowOpenHandler(({ url }) => {
    if (ytHost(host(url))) { wc.loadURL(url); return { action: 'deny' }; }
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  wc.on('will-navigate', (e, url) => { if (!okHost(host(url))) { e.preventDefault(); if (/^https?:/i.test(url)) shell.openExternal(url); } });
  w.on('closed', () => { w = null; src = null; at = -1; });
  return w;
}
function front() { if (!w) return; if (w.isMinimized()) w.restore(); w.show(); w.focus(); }
async function load(url) {
  make(); front();
  try { await w.loadURL(url); } catch (e) { /* a redirect or a cancelled load: look at where it ended up */ }
  return where();
}
function where() {
  const u = w ? w.webContents.getURL() : '';
  if (/^consent\./.test(host(u))) return 'consent';   // "Before you continue to YouTube": that choice is yours
  return 'ok';
}

// Runs in the YouTube page: the videos you can see, in the order you see them (left to right, top to bottom).
// Works from the links (/watch?v=…), so it keeps working when YouTube changes its layout. Ads, Shorts and the
// player itself are left out.
const COLLECT = (max, badge, wait) => `(async () => {
  const AD = 'ytd-ad-slot-renderer,ytd-in-feed-ad-layout-renderer,ytd-promoted-video-renderer,ytd-display-ad-renderer,ytd-promoted-sparkles-web-renderer,ytd-companion-slot-renderer,ytd-player,#player,#movie_player,ytd-miniplayer,[is-ad],.p2-ad';
  const dur = /^\\s*(?:\\d{1,2}:)?\\d{1,2}:\\d{2}\\b|^\\s*(?:now playing|live|shorts)\\b/i;
  const get = () => {
    const out = [], by = new Map();
    for (const a of document.querySelectorAll('a[href*="/watch?v="]')) {
      if (a.closest(AD)) continue;
      const r = a.getBoundingClientRect();
      if (r.width < 30 || r.height < 12) continue;   // hidden (an earlier page YouTube keeps around) or tiny
      let id = null; try { id = new URL(a.href, location.href).searchParams.get('v'); } catch (e) {}
      if (!id || !/^[\\w-]{11}$/.test(id)) continue;
      let it = by.get(id);
      if (!it) { it = { id, title: '', el: a, strong: false }; by.set(id, it); out.push(it); }
      const ta = (a.getAttribute('title') || '').trim(), tx = (a.textContent || '').replace(/\\s+/g, ' ').trim();
      if (ta && !it.strong) { it.title = ta; it.strong = true; }
      else if (!it.strong && tx && !dur.test(tx) && tx.length > it.title.length) it.title = tx;
    }
    return out;
  };
  let list = [], same = 0, last = -1;
  const t0 = Date.now();
  while (Date.now() - t0 < ${wait}) {
    list = get();
    if (list.length && list.length === last) { if (++same >= 3) break; } else same = 0;
    last = list.length;
    await new Promise(f => setTimeout(f, 250));
  }
  list = list.slice(0, ${max});
  document.querySelectorAll('.p2n').forEach(x => x.remove());
  if (${badge} && list.length) {
    if (!document.getElementById('p2n-css')) {
      const s = document.createElement('style'); s.id = 'p2n-css';
      s.textContent = '.p2n{position:absolute;top:8px;left:8px;z-index:50;min-width:32px;height:32px;padding:0 9px;box-sizing:border-box;border-radius:16px;background:#2b5cff;color:#fff;font:700 17px/32px Roboto,Arial,sans-serif;text-align:center;box-shadow:0 2px 10px rgba(0,0,0,.45);pointer-events:none}';
      document.head.appendChild(s);
    }
    list.forEach((it, i) => {
      const el = it.el;
      if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
      const b = document.createElement('div'); b.className = 'p2n'; b.textContent = String(i + 1); el.appendChild(b);
    });
  }
  const signedIn = !!document.querySelector('#avatar-btn, ytd-topbar-menu-button-renderer #avatar-btn, button[aria-label*="Account" i] img');
  return { items: list.map(x => ({ id: x.id, title: x.title.slice(0, 160) })), signedIn, url: location.href };
})()`;

async function collect(kind, q, badge = true) {
  if (!w) return { items: [] };
  let r = { items: [] };
  try { r = await w.webContents.executeJavaScript(COLLECT(MAX, badge, kind === 'home' ? 9000 : 7000)); } catch (e) {}
  src = { kind, q: q || '', items: r.items || [] };
  at = -1;
  return { count: src.items.length, signedIn: !!r.signedIn, kind };
}

async function home() {
  if ((await load(YT + '/')) === 'consent') return { consent: true };
  return collect('home');
}
async function search(q) {
  q = String(q || '').trim().slice(0, 200);
  if (!q) return home();
  if ((await load(YT + '/results?search_query=' + encodeURIComponent(q))) === 'consent') return { consent: true };
  return collect('search', q);
}
async function play(i) {
  const it = src && src.items[i];
  if (!it) return { count: src ? src.items.length : 0, none: true };
  at = i; seen.add(it.id);
  if ((await load(YT + '/watch?v=' + it.id)) === 'consent') return { consent: true };
  return { n: i + 1, title: it.title, kind: src.kind, q: src.q };
}
// "the 2nd one" (n = 2); "the last one" (n = -1)
async function pick(n) {
  if (!src || !src.items.length) {
    if (w && /\/results|\/$|\/feed\//.test(w.webContents.getURL())) await collect(/\/results/.test(w.webContents.getURL()) ? 'search' : 'home');
    if (!src || !src.items.length) return { nolist: true };
  }
  const i = n < 0 ? src.items.length + n : n - 1;
  return play(i);
}
// "a random video on my For You", "a video of your choice"
async function random(opts) {
  opts = opts || {};
  if (!src || src.kind !== 'home' || !src.items.length) { const r = await home(); if (r.consent) return r; if (!r.count) return { empty: true, signedIn: r.signedIn }; }
  let pool = src.items.map((x, i) => i).filter(i => !seen.has(src.items[i].id));
  if (!pool.length) {   // seen them all: YouTube gives new ones on a fresh start page
    const r = await home(); if (r.consent) return r;
    pool = src.items.map((x, i) => i).filter(i => !seen.has(src.items[i].id));
    if (!pool.length) pool = src.items.map((x, i) => i);
  }
  if (!pool.length) return { empty: true };
  const top = pool.slice(0, opts.top || 16);
  return play(top[Math.floor(Math.random() * top.length)]);
}
// "show me something different": another one from the same list (For You: a random one; a search: the next one)
async function other() {
  if (!src || !src.items.length) return random();
  if (src.kind === 'home') return random();
  for (let i = at + 1; i < src.items.length; i++) if (!seen.has(src.items[i].id)) return play(i);
  for (let i = 0; i < src.items.length; i++) if (!seen.has(src.items[i].id)) return play(i);
  return play((at + 1) % src.items.length);
}
async function next() { if (!src || !src.items.length) return random(); return play(Math.min(src.items.length - 1, at + 1)); }

// the video that's playing: pause, play, full screen, skip, YouTube's own next video
const CTL = {
  pause: 'v && (v.pause(), "paused")',
  play: 'v && (v.play(), "playing")',
  toggle: 'v && (v.paused ? (v.play(), "playing") : (v.pause(), "paused"))',
  seek: 'v && (v.currentTime = Math.max(0, Math.min((v.duration || 1e9) - 1, v.currentTime + N)), "ok")',
  full: '(document.fullscreenElement ? "already" : ((document.querySelector(".ytp-fullscreen-button") || {}).click ? (document.querySelector(".ytp-fullscreen-button").click(), "ok") : (v && v.requestFullscreen ? (v.requestFullscreen(), "ok") : null)))',
  exitfull: '(document.fullscreenElement ? (document.exitFullscreen(), "ok") : "already")',
  ytnext: '((document.querySelector(".ytp-next-button") || {}).click ? (document.querySelector(".ytp-next-button").click(), "ok") : null)',
  restart: 'v && (v.currentTime = 0, v.play(), "ok")',
  captions: '((document.querySelector(".ytp-subtitles-button") || {}).click ? (document.querySelector(".ytp-subtitles-button").click(), "ok") : null)'
};
async function ctl(k, n) {
  if (!w || !CTL[k]) return { nowindow: !w };
  const code = '(() => { const v = document.querySelector("#movie_player video, video"); const N = ' + (Number.isFinite(+n) ? +n : 0) + '; return ' + CTL[k] + '; })()';
  let r = null;
  try { r = await w.webContents.executeJavaScript(code, true); } catch (e) {}   // true: counts as your click (full screen needs one)
  if (k === 'full' && r) front();
  return { ok: r != null, r };
}
async function state() {
  if (!w) return { open: false };
  let v = null;
  try { v = await w.webContents.executeJavaScript('(() => { const v = document.querySelector("#movie_player video, video"); return v ? { playing: !v.paused && !v.ended, t: v.currentTime } : null; })()'); } catch (e) {}
  return { open: true, visible: w.isVisible() && !w.isMinimized(), video: !!v, playing: !!(v && v.playing), list: src ? src.items.length : 0, kind: src ? src.kind : null };
}

async function run(op, a) {
  switch (op) {
    case 'home': return home();
    case 'search': return search(a);
    case 'pick': return pick(Math.round(+a) || 1);
    case 'random': return random();
    case 'other': return other();
    case 'next': return next();
    case 'ctl': return ctl(String(a && a.k || a), a && a.n);
    case 'show': if (!w) return home(); front(); return { ok: true };
    case 'close': if (w) w.close(); return { ok: true };
    case 'state': return state();
  }
  return null;
}
module.exports = { run, get win() { return w; } };
