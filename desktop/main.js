/* Paul2 for Windows, with Thaleon anywhere on the PC (Paul2, Dec 21: "a Jarvis for PC and laptop", "built into the
   Paul2 app on PC and laptop", "one can turn it on in settings").
   - A helper in the hidden icons (Paul2, Dec 21: "one of the background apps… so one doesn't have to juggle two apps").
     It keeps paul2.org open in a hidden window (that's where Thaleon listens and thinks); "Open Paul2" goes to
     paul2.org in your browser, and the settings live there too (Settings > Thaleon), kept in your account.
     The window only shows to sign in, and for calls.
   - Settings > Thaleon > "Thaleon anywhere on this PC" (off until switched on): a shortcut (Alt+Space by default; the
     Copilot key too) or "Hey Thaleon" drops a bar down from the top of the screen, over whatever you're doing.
     Talk, or type in it.
   - The thinking happens in the Paul2 page (messenger-src/src/desk.js); this file does what a web page can't:
     the shortcut, the bar, typing into another app's box, media keys, opening apps, Spotify's search. */
const { app, BrowserWindow, globalShortcut, Tray, Menu, ipcMain, screen, shell, session, clipboard, nativeImage, desktopCapturer, nativeTheme, powerMonitor, net } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const http = require('http');
const win = require('./win');
const yt = require('./yt');
const pc = require('./pc');

const ORIGIN = process.env.P2_URL ? new URL(process.env.P2_URL).origin : 'https://paul2.org';
const START = process.env.P2_URL || ORIGIN + '/';
const OK_HOSTS = ['paul2.org', 'www.paul2.org', 'api.paul2.org', 'accounts.google.com', 'login.microsoftonline.com', 'login.live.com'];

app.setAppUserModelId('org.paul2.app');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');   // Thaleon's voice plays without a click first
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
// Google's sign-in refuses apps that call themselves Electron: present as the Chrome it is
app.userAgentFallback = app.userAgentFallback.replace(/\s(?:Electron|thaleon-desktop|Thaleon)\/\S+/g, '');

if (process.env.P2_SELFTEST) { app.commandLine.appendSwitch('use-fake-device-for-media-stream'); app.commandLine.appendSwitch('use-fake-ui-for-media-stream'); }
if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

// ---------- settings ----------
const CFG = () => path.join(app.getPath('userData'), 'thaleon.json');
let cfg = { bar: false, key: 'Alt+Space', copilot: true, startup: true, localAI: true, browser: 'default', engine: 'google', morning: true, sshHost: '', awayUntil: 0, awayWas: null };
try { cfg = Object.assign(cfg, JSON.parse(fs.readFileSync(CFG(), 'utf8'))); } catch (e) {}
const save = () => { try { fs.writeFileSync(CFG(), JSON.stringify(cfg, null, 1)); } catch (e) {} };
const KEYS = [['Alt+Space', 'Alt + Space'], ['Control+Alt+Space', 'Ctrl + Alt + Space'], ['Control+Shift+Space', 'Ctrl + Shift + Space'], ['Alt+T', 'Alt + T'], ['Control+Alt+T', 'Ctrl + Alt + T']];
const COPILOT = 'Super+Shift+F23';   // what the Copilot key on newer laptops sends

let appWin = null, bar = null, tray = null, quitting = false, keyOk = true;
let state = { hey: false, user: false }, barMode = null, barShown = false, barFocus = false, lastCtx = null;

const trusted = u => { try { const x = new URL(u); return x.origin === ORIGIN || (x.protocol === 'https:' && x.hostname === 'paul2.org'); } catch (e) { return false; } };
const fromApp = e => appWin && e.sender === appWin.webContents && trusted(e.senderFrame ? e.senderFrame.url : e.sender.getURL());
const fromBar = e => bar && e.sender === bar.webContents;
const toApp = (ch, d) => { if (appWin && !appWin.isDestroyed()) appWin.webContents.send('p2:' + ch, d); };
const toBar = (ch, d) => { if (bar && !bar.isDestroyed()) bar.webContents.send(ch, d); };

// ---------- the Paul2 window ----------
function makeApp(show) {
  const ses = session.fromPartition('persist:paul2');
  const allow = ['media', 'notifications', 'clipboard-read', 'clipboard-sanitized-write', 'fullscreen', 'display-capture', 'speaker-selection'];
  ses.setPermissionRequestHandler((wc, perm, cb, d) => cb(trusted(d.requestingUrl || wc.getURL()) && allow.includes(perm)));
  ses.setPermissionCheckHandler((wc, perm, origin) => trusted(origin) && allow.includes(perm));
  // screen sharing in calls: the whole main screen
  ses.setDisplayMediaRequestHandler((req, cb) => {
    desktopCapturer.getSources({ types: ['screen'] }).then(s => cb(s[0] ? { video: s[0] } : {})).catch(() => cb({}));
  });
  appWin = new BrowserWindow({
    width: 1200, height: 820, minWidth: 380, minHeight: 520, show: false, title: 'Paul2', autoHideMenuBar: true,
    icon: path.join(__dirname, 'icon.png'), backgroundColor: nativeTheme.shouldUseDarkColors ? '#14171c' : '#ffffff',
    webPreferences: { preload: path.join(__dirname, 'preload-app.js'), partition: 'persist:paul2', contextIsolation: true, sandbox: true, backgroundThrottling: false, spellcheck: true }
  });
  appWin.loadURL(START);
  appWin.once('ready-to-show', () => { if (show) appWin.show(); });
  appWin.on('close', e => { if (!quitting) { e.preventDefault(); appWin.hide(); } });   // closing = to the tray; Quit is in the tray menu
  const wc = appWin.webContents;
  wc.setWindowOpenHandler(({ url }) => {
    let host = ''; try { host = new URL(url).hostname; } catch (e) {}
    if (OK_HOSTS.includes(host) && !trusted(url)) return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, width: 520, height: 680 } };   // Google / Microsoft sign-in
    if (/^(https?|mailto|spotify):/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  wc.on('will-navigate', (e, url) => { if (!trusted(url)) { e.preventDefault(); if (/^https?:/i.test(url)) shell.openExternal(url); } });
  wc.on('render-process-gone', () => setTimeout(() => { if (!quitting && appWin) appWin.reload(); }, 1500));
}
function showWin() { if (!appWin) return; if (appWin.isMinimized()) appWin.restore(); appWin.show(); appWin.focus(); }
// "Open Paul2": paul2.org in your browser, once you're signed in here (a call, or signing in, needs the window itself)
function showApp(hash) {
  if (hash === 'call' || !state.user) return showWin();
  pc.openUrl(ORIGIN + '/' + (typeof hash === 'string' && /^#\/[\w\/-]*$/.test(hash) ? hash : ''), cfg);
}

// ---------- the bar at the top ----------
const BAR_W = 720;
function makeBar() {
  bar = new BrowserWindow({
    width: BAR_W, height: 260, x: 0, y: 0, show: false, frame: false, transparent: true, resizable: false, movable: false, minimizable: false, maximizable: false,
    fullscreenable: false, skipTaskbar: true, alwaysOnTop: true, hasShadow: false, backgroundColor: '#00000000', title: 'Thaleon',
    webPreferences: { preload: path.join(__dirname, 'preload-bar.js'), contextIsolation: true, sandbox: true, backgroundThrottling: false }
  });
  bar.setAlwaysOnTop(true, 'screen-saver');
  bar.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  bar.loadFile(path.join(__dirname, 'bar.html'));
  bar.on('blur', () => { barFocus = false; if (barShown && barMode === 'listen' && !typingNow) cancel(); });
  bar.on('focus', () => { barFocus = true; });
}
let typingNow = false;
function placeBar(h) {
  const d = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  bar.setBounds({ x: Math.round(d.x + (d.width - BAR_W) / 2), y: d.y, width: BAR_W, height: Math.max(60, Math.min(600, h || 260)) });
}
function showBar(focus) {
  if (!bar) return;
  if (!barShown) { placeBar(); bar.showInactive(); barShown = true; typingNow = false; toBar('show', { focus: !!focus }); }
  else if (focus) toBar('show', { focus: true });
  if (focus) { bar.focus(); }
}
function hideBar() { if (barShown) toBar('hide'); }
function cancel() { toApp('cancel'); hideBar(); }

// ---------- the shortcut ----------
async function hotkey() {
  if (barShown && ['listen', 'think', 'speak'].includes(barMode)) { cancel(); return; }   // pressed again: stop
  // What's in front, and which box has the cursor, read before the bar can take the focus.
  const ctxP = win.context();
  showBar(false);
  toApp('hotkey');
  lastCtx = await ctxP;
  toApp('ctx', lastCtx);
  if (barShown) { bar.focus(); toBar('show', { focus: true }); }   // now the bar can take the keyboard, for typing
}
function registerKeys() {
  globalShortcut.unregisterAll();
  keyOk = true;
  if (!cfg.bar) { if (tray) menu(); return; }
  keyOk = globalShortcut.register(cfg.key, hotkey);
  if (cfg.copilot) try { globalShortcut.register(COPILOT, hotkey); } catch (e) {}
  if (tray) menu();
}

// ---------- the tray ----------
function menu() {
  const label = (KEYS.find(k => k[0] === cfg.key) || [0, cfg.key])[1];
  const away = cfg.awayUntil > Date.now() ? ' · away mode until ' + new Date(cfg.awayUntil).toLocaleDateString() : '';
  tray.setToolTip((cfg.bar ? 'Paul2 · Thaleon: ' + label : 'Paul2') + away);
  tray.setContextMenu(Menu.buildFromTemplate([
    ...(state.user ? [{ label: 'Open Paul2', click: () => showApp('') }] : [{ label: 'Sign in to Paul2', click: showWin }]),
    ...(cfg.bar ? [{ label: 'Ask Thaleon    ' + label, click: hotkey }] : []),
    ...(state.user ? [{ label: 'Listen for “' + (state.word || 'BingBing') + '”', type: 'checkbox', checked: !!state.hey, click: () => toApp('hey', !state.hey) }] : []),
    { label: 'YouTube', click: () => ytOpen() },
    { label: 'Thaleon settings', click: () => { if (state.user) showApp('#/settings/thaleon'); else showWin(); } },
    { type: 'separator' },
    { label: 'Quit Paul2', click: () => { quitting = true; app.quit(); } }
  ]));
}
// what Settings > Thaleon shows and changes
async function cfgOut() {
  const tags = await local('/api/tags', null, 400);
  const models = (tags && tags.models || []).map(m => m.name);
  return { pcName: os.hostname(), bar: !!cfg.bar, key: cfg.key, copilot: !!cfg.copilot, startup: !!cfg.startup, localAI: !!cfg.localAI, keyOk, keys: KEYS, ollama: !!models.length,
    see: pc.SEE.find(n => models.includes(n)) || models.find(n => /qwen.*vl|llava|gemma3|minicpm-v|llama3\.2-vision/i.test(n)) || null,
    browser: cfg.browser, browsers: pc.browsers(), engine: cfg.engine, engines: Object.entries(pc.ENGINES).map(([k, v]) => [k, v[0], v[1]]),
    morning: !!cfg.morning, sshHost: cfg.sshHost || '', awayUntil: cfg.awayUntil > Date.now() ? cfg.awayUntil : 0 };
}
ipcMain.handle('get', async e => fromApp(e) ? cfgOut() : null);
ipcMain.handle('set', async (e, o) => {
  if (!fromApp(e) || !o || typeof o !== 'object') return null;
  for (const k of ['bar', 'copilot', 'startup', 'localAI', 'morning']) if (typeof o[k] === 'boolean') cfg[k] = o[k];
  if (typeof o.browser === 'string' && pc.browsers().some(b => b[0] === o.browser)) cfg.browser = o.browser;
  if (typeof o.engine === 'string' && pc.ENGINES[o.engine]) cfg.engine = o.engine;
  if (typeof o.sshHost === 'string' && (o.sshHost === '' || /^[a-z0-9._-]+(@[a-z0-9._-]+)?(:\d{1,5})?$/i.test(o.sshHost.trim()))) cfg.sshHost = o.sshHost.trim();
  if (typeof o.key === 'string' && KEYS.some(x => x[0] === o.key)) cfg.key = o.key;
  save(); registerKeys(); startup();
  if (!cfg.bar) { toApp('cancel'); hideBar(); }
  return cfgOut();
});
function trayIcon() { return nativeImage.createFromPath(path.join(__dirname, nativeTheme.shouldUseDarkColors ? 'tray-dark.png' : 'tray.png')); }
// the Start menu shortcut carries the app's id, so Windows shows Paul2's notifications under Paul2
function fixShortcut() {
  if (process.platform !== 'win32' || !app.isPackaged) return;
  const lnk = path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Paul2.lnk');
  try { shell.writeShortcutLink(lnk, fs.existsSync(lnk) ? 'update' : 'create', { target: process.execPath, appUserModelId: 'org.paul2.app', icon: process.execPath, iconIndex: 0 }); } catch (e) {}
}
function startup() { if (process.platform === 'win32' && app.isPackaged) app.setLoginItemSettings({ openAtLogin: !!cfg.startup, args: ['--hidden'] }); }

// ---------- what the Paul2 page asks for ----------
ipcMain.on('bar', (e, s) => {
  if (!fromApp(e) || !s || typeof s !== 'object' || !cfg.bar) return;
  barMode = s.mode || null;
  if (s.mode) showBar(false);
  toBar('state', { mode: s.mode || null, text: typeof s.text === 'string' ? s.text.slice(0, 3000) : undefined, keep: +s.keep || 0, offer: typeof s.offer === 'string' ? s.offer.slice(0, 80) : null, ask: !!s.ask });
});
ipcMain.on('lv', (e, v) => { if (fromApp(e) && barShown) toBar('lv', +v || 0); });
// the morning briefing as a card in the drop-down (text only; images only from https)
ipcMain.on('barcard', (e, c) => {
  if (!fromApp(e) || !cfg.bar) return;
  const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
  const card = c && typeof c === 'object' && Array.isArray(c.sections) ? { title: str(c.title, 80), sections: c.sections.slice(0, 8).map(s => ({ h: str(s && s.h, 40), i: str(s && s.i, 12),
    rows: (s && Array.isArray(s.rows) ? s.rows : []).slice(0, 14).map(r => ({ t: str(r && r.t, 8), x: str(r && r.x, 200), s: str(r && r.s, 60), late: !!(r && r.late), img: /^https:\/\//.test(str(r && r.img, 600)) ? str(r.img, 600) : '' })) })) } : null;
  if (card) showBar(false);
  toBar('card', card);
});
ipcMain.on('showApp', (e, h) => { if (fromApp(e)) showApp(typeof h === 'string' ? h : ''); });
ipcMain.on('state', (e, s) => {
  if (!fromApp(e) || !s) return;
  state = { hey: !!s.hey, user: !!s.user, word: typeof s.word === 'string' ? s.word.slice(0, 20) : 'BingBing', on: !!s.on };
  if (tray) menu();
  // signed in: the window isn't needed any more. Said once, so people know where Paul2 went.
  if (state.user && appWin && appWin.isVisible() && !cfg.told) { cfg.told = true; save(); appWin.hide();
    try { tray.displayBalloon({ title: 'Paul2 runs here now', content: 'Say “' + state.word + '” or press ' + (KEYS.find(k => k[0] === cfg.key) || [0, cfg.key])[1] + ' anywhere. Settings: paul2.org, Settings, Thaleon.', iconType: 'info' }); } catch (err) {} }
});
ipcMain.handle('context', async e => { if (!fromApp(e)) return {}; lastCtx = await win.context(); return lastCtx; });
// write into the box that had the cursor: through the clipboard and Ctrl+V (the text stays on the clipboard too)
ipcMain.handle('type', async (e, text) => {
  if (!fromApp(e) || typeof text !== 'string' || !text) return 'fail';
  clipboard.writeText(text.slice(0, 20000));
  const c = lastCtx;
  if (!c || !c.hwnd) return 'copied';
  if (c.password) return 'password';
  if (c.editable === false) return 'copied';
  return (await win.paste(c.hwnd)) === 'typed' ? 'typed' : 'copied';
});
ipcMain.handle('open', async (e, url) => {
  if (!fromApp(e) || typeof url !== 'string') return false;
  if (/^spotify:/i.test(url) && !app.getApplicationNameForProtocol('spotify://')) {   // no Spotify app: its website
    const q = url.replace(/^spotify:search:/i, ''); url = 'https://open.spotify.com/' + (q && q !== url ? 'search/' + q : '');
  }
  if (!/^(https:|spotify:|ms-settings:|mailto:)/i.test(url)) return false;
  return pc.openUrl(url, cfg);   // websites in the browser you chose in Settings
});
const APPS = ['notepad', 'calc', 'explorer', 'mspaint', 'winword', 'excel', 'powerpnt', 'taskmgr', 'snippingtool', 'ms-settings:'];
ipcMain.handle('app', async (e, name) => {
  if (!fromApp(e)) return false;
  if (name === 'claude') {   // the Claude app if it's installed, otherwise claude.ai in your browser
    const exe = path.join(process.env.LOCALAPPDATA || '', 'AnthropicClaude', 'claude.exe');
    if (process.platform === 'win32' && fs.existsSync(exe)) { require('child_process').spawn(exe, [], { detached: true, stdio: 'ignore' }).unref(); return 'app'; }
    await pc.openUrl('https://claude.ai/', cfg); return 'web';
  }
  if (name === 'powershell') return pc.terminal('shell') === 'ok';
  if (!APPS.includes(name)) return false;
  if (name.endsWith(':')) { await shell.openExternal(name); return true; }
  require('child_process').spawn('cmd.exe', ['/d', '/c', 'start', '""', name], { windowsHide: true, detached: true, stdio: 'ignore' }).unref();
  return true;
});
ipcMain.handle('media', async (e, o) => fromApp(e) && o ? win.key(String(o.k), +o.n || 1) : false);
// "10% louder", "volume to 40": exact, through the sound card; the media keys stay the fallback
ipcMain.handle('volume', async (e, o) => fromApp(e) && o ? win.volume(String(o.act || 'get'), +o.v || 0) : { vol: -1 });
// ---------- YouTube, windows and tabs, games (Paul2, Dec 21: "open YouTube in my browser, not in the app", "make it full
// screen, close it, move it to the left, make it smaller, bottom left… so one can lie in bed and control everything with
// Thaleon", "open Fortnite… close Fortnite closes it, exit Fortnite just switches away") ----------
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BROWSER_PROC = /^(opera|chrome|msedge|firefox|brave|vivaldi)$/i;
const isYT = c => !!(c && c.hwnd && /YouTube/i.test(c.title || '') && BROWSER_PROC.test(c.proc || ''));
const hwndOf = w => { try { const b = w.getNativeWindowHandle(); return String(b.length >= 8 ? b.readBigUInt64LE(0) : b.readUInt32LE(0)); } catch (e) { return ''; } };
const isBar = c => !!(c && bar && !bar.isDestroyed() && String(c.hwnd) === hwndOf(bar));
// the window you mean by "it": the one in front (not Thaleon's own bar)
async function target() { const c = await win.context(); if (c && c.hwnd && !isBar(c)) { lastCtx = c; return c; } return lastCtx && lastCtx.hwnd ? lastCtx : null; }
async function wins() { return (await win.list()).filter(w => !isBar(w)); }
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const ALIAS = { browser: 'opera|chrome|msedge|firefox|brave|vivaldi', 'opera gx': 'opera', operagx: 'opera', opera: 'opera', chrome: 'chrome', 'google chrome': 'chrome',
  edge: 'msedge', 'microsoft edge': 'msedge', firefox: 'firefox', brave: 'brave', vivaldi: 'vivaldi', 'file explorer': 'explorer', explorer: 'explorer', files: 'explorer',
  word: 'winword', excel: 'excel', powerpoint: 'powerpnt', terminal: 'windowsterminal|powershell|cmd', powershell: 'powershell|windowsterminal', notepad: 'notepad',
  'task manager': 'taskmgr', settings: 'systemsettings', 'windows settings': 'systemsettings', 'epic games': 'epicgameslauncher', epic: 'epicgameslauncher',
  'epic games launcher': 'epicgameslauncher', steam: 'steamwebhelper|steam', spotify: 'spotify', discord: 'discord', claude: 'claude', calculator: 'calculatorapp|calc' };
// "it", "YouTube", "Opera", "Spotify", "Fortnite" -> that window ({hwnd,title,proc}) or null
async function findWin(name) {
  name = String(name || '').trim().toLowerCase();
  if (!name || /^(it|this|that|this window|that window|the window|this one)$/.test(name)) return target();
  if (/^(paul ?2|thaleon)$/.test(name)) return appWin ? { hwnd: hwndOf(appWin), title: 'Paul2', proc: 'Paul2', own: true } : null;
  const list = await wins();
  if (/^(youtube|you tube)$/.test(name)) { const c = await win.context(); return isYT(c) ? c : list.find(isYT) || null; }
  const a = ALIAS[name] || (name === 'the browser' || name === 'my browser' ? ALIAS.browser : null);
  if (a) { const re = new RegExp('^(' + a + ')$', 'i'); return list.find(w => re.test(w.proc)) || null; }
  const n = norm(name); if (n.length < 2) return null;
  return list.find(w => norm(w.proc) === n) || list.find(w => n.length >= 3 && norm(w.title).includes(n)) || list.find(w => n.length >= 4 && norm(w.proc).includes(n)) || null;
}
const front = async t => t.own ? (showApp(), true) : (await win.win(t.hwnd, 'front')) === 'ok';
const K = { ctrl: 0x11, shift: 0x10, alt: 0x12, win: 0x5B, esc: 0x1B, enter: 0x0D, del: 0x2E, tab: 0x09, left: 0x25, right: 0x27, up: 0x26, down: 0x28,
  pgdn: 0x22, pgup: 0x21, home: 0x24, end: 0x23, f5: 0x74, f11: 0x7A, plus: 0xBB, minus: 0xBD, slash: 0xBF };
const key = c => /^[a-z0-9]$/.test(c) ? c.toUpperCase().charCodeAt(0) : K[c];
const press = (...keys) => win.combo(keys.map(key));
const TABKEYS = { newtab: ['ctrl', 't'], closetab: ['ctrl', 'w'], reopen: ['ctrl', 'shift', 't'], nexttab: ['ctrl', 'tab'], prevtab: ['ctrl', 'shift', 'tab'],
  back: ['alt', 'left'], forward: ['alt', 'right'], reload: ['f5'], zoomin: ['ctrl', 'plus'], zoomout: ['ctrl', 'minus'], zoomreset: ['ctrl', '0'],
  scrolldown: ['pgdn'], scrollup: ['pgup'], top: ['home'], bottom: ['end'] };
const fullBy = new Map();   // how a window was made full screen, so "exit full screen" undoes the same thing
async function fullScreen(t, off) {
  if (!(await front(t))) return false;
  if (off) {
    const how = fullBy.get(String(t.hwnd)); fullBy.delete(String(t.hwnd));
    if (how === 'f11') await press('f11'); else if (how === 'max') await win.win(t.hwnd, 'restore'); else await press('esc');
    return true;
  }
  const st = await yt.run('state');
  const results = st.q && (t.title || '').toLowerCase().startsWith(st.q.toLowerCase() + ' - youtube');
  if (isYT(t) && !/^\s*YouTube\s*$/.test(t.title) && !results) { await press('f'); fullBy.set(String(t.hwnd), 'yt'); }   // the video itself
  else if (BROWSER_PROC.test(t.proc || '')) { await press('f11'); fullBy.set(String(t.hwnd), 'f11'); }
  else { await win.win(t.hwnd, 'max'); fullBy.set(String(t.hwnd), 'max'); }
  return true;
}
ipcMain.handle('win', async (e, o) => {
  if (!fromApp(e) || !o || typeof o.act !== 'string') return null;
  const act = o.act;
  if (act === 'desktop') { await press('win', 'd'); return { ok: true }; }
  if (act === 'list') return { list: (await wins()).map(w => ({ title: w.title, proc: w.proc })) };
  const t = await findWin(o.name);
  if (!t) return { none: true };
  const info = { title: t.title, proc: t.proc };
  let ok = true;
  if (act === 'switch') ok = await front(t);
  else if (act === 'exit') { if (t.own) appWin.minimize(); else ok = (await win.win(t.hwnd, 'min')) === 'ok'; }   // "exit Fortnite": out of the way, still running
  else if (act === 'full' || act === 'unfull') ok = await fullScreen(t, act === 'unfull');
  else if (act === 'nextscreen') { ok = await front(t); if (ok) await press('win', 'shift', 'right'); }   // Windows' own "move to the next screen"
  else if (TABKEYS[act]) { ok = await front(t); if (ok) await press(...TABKEYS[act]); }
  else if (act === 'close' && isYT(t) && (!o.name || /you ?tube/i.test(o.name) || /^(it|this|that)/i.test(o.name))) { ok = await front(t); if (ok) await press('ctrl', 'w'); info.tab = true; }   // YouTube is a tab: close the tab
  else if (t.own) { if (act === 'close' || act === 'min') appWin.hide(); else if (act === 'max') appWin.maximize(); else ok = (await win.win(t.hwnd, act)) === 'ok'; }
  else ok = (await win.win(t.hwnd, act)) === 'ok';
  return Object.assign({ ok }, info);
});
let gamesAt = 0, gamesList = null;   // what's installed, read again after a minute
function findGame(n) { if (!gamesList || Date.now() - gamesAt > 60000) { gamesList = pc.games(); gamesAt = Date.now(); } return pc.findGame(n, gamesList); }
// "open Fortnite": through its launcher (Epic Games, Steam); "open Epic Games" / "open Steam": the launcher
ipcMain.handle('game', async (e, name) => {
  if (!fromApp(e) || typeof name !== 'string') return null;
  const n = name.trim().toLowerCase();
  const launcher = /^(epic|epic games|epic games launcher|the epic games launcher)$/.test(n) ? 'com.epicgames.launcher://store' : /^(steam|the steam app)$/.test(n) ? 'steam://open/main' : null;
  const g = launcher ? { name, url: launcher } : findGame(n);
  if (!g) return { none: true };
  if (process.env.P2_SELFTEST) { pc.lastOpen = g.url; return { ok: true, name: g.name }; }
  try { await shell.openExternal(g.url); } catch (err) { return { fail: true, name: g.name }; }
  return { ok: true, name: g.name };
});

// WhatsApp (Paul2, Dec 21: "call people on WhatsApp, send messages there, open a certain chat"): the WhatsApp app
// if it's installed (started through its whatsapp:// link), otherwise WhatsApp Web in the browser. A chat is found
// with WhatsApp's own search (Ctrl+F in the app, Ctrl+Alt+/ on the web), the name, Enter. Sending = the text + Enter,
// only after Thaleon asked (desk-win.js).
async function waWin() { const list = await wins(); return list.find(w => /^whatsapp$/i.test(w.proc)) || list.find(w => /whatsapp/i.test(w.title) && BROWSER_PROC.test(w.proc)) || null; }
async function waOpen(name) {
  let t = await waWin();
  if (!t) { try { await shell.openExternal('whatsapp://'); } catch (e) {} for (let i = 0; i < 24 && !t; i++) { await sleep(500); t = await waWin(); } }
  if (!t) return { nowa: true };
  if (!(await front(t))) return { nofocus: true };
  await sleep(400);
  const web = BROWSER_PROC.test(t.proc || '');
  if (name) {
    if (web) await press('ctrl', 'alt', 'slash'); else await press('ctrl', 'f');
    await sleep(350); await press('ctrl', 'a'); await win.typeText(name); await sleep(1300); await press('enter'); await sleep(800);
  }
  return { ok: true, web };
}
ipcMain.handle('wa', async (e, o) => {
  if (!fromApp(e) || !o || typeof o.op !== 'string') return null;
  const name = typeof o.name === 'string' ? o.name.slice(0, 80) : '', text = typeof o.text === 'string' ? o.text.slice(0, 2000) : '';
  if (process.env.P2_SELFTEST) { pc.lastWa = { op: o.op, name, text }; return { ok: true, web: false }; }
  const r = await waOpen(name);
  if (!r.ok) return r;
  if (o.op === 'send' && text) { await win.typeText(text.replace(/\r?\n/g, ' ') + '\n'); r.sent = true; }
  return r;
});

// YouTube plays in your browser. "Open YouTube": the YouTube window if there is one, otherwise a new tab.
// A video Thaleon picks opens in the YouTube tab that's in front (its address bar), so videos don't pile up in tabs.
const YT = yt.YT;
async function ytOpen() {
  const c = await win.context(); if (isYT(c)) return 'already';
  const t = (await wins()).find(isYT);
  if (t && (await win.win(t.hwnd, 'front')) === 'ok') return 'tab';
  await pc.openUrl(YT + '/', cfg); return 'new';
}
async function ytGo(url) {
  const c = await win.context();
  const t = isYT(c) ? c : (await wins()).find(isYT);
  if (t && (await win.win(t.hwnd, 'front')) === 'ok') {
    await press('ctrl', 'l'); await sleep(180);
    await win.typeText(url); await sleep(80);
    await press('del'); await press('enter');   // Delete: drop what the address bar guessed after it
    return 'tab';
  }
  await pc.openUrl(url, cfg); return 'new';
}
// YouTube's own keys in the YouTube tab: k pause/play, l/j 10 s, arrows 5 s, f full screen, c subtitles, 0 start, Shift+N next
async function ytKeys(a) {
  a = a || {};
  const t = await findWin('youtube');
  if (!t) return { nowindow: true };
  if (!(await front(t))) return { nofocus: true };
  const k = String(a.k || '');
  if (k === 'pause' || k === 'play' || k === 'toggle') await press('k');
  else if (k === 'seek') {
    let n = Math.round(+a.n || 0); const fw = n >= 0; n = Math.abs(n);
    for (let i = 0; i < Math.min(60, Math.floor(n / 10)); i++) { await press(fw ? 'l' : 'j'); await sleep(30); }
    if (n % 10 >= 5) await press(fw ? 'right' : 'left');
  }
  else if (k === 'full') { await press('f'); fullBy.set(String(t.hwnd), 'yt'); }
  else if (k === 'exitfull') await press('esc');
  else if (k === 'ytnext') await press('shift', 'n');
  else if (k === 'restart') await press('0');
  else if (k === 'captions') await press('c');
  else return { ok: false };
  return { ok: true, title: t.title };
}
ipcMain.handle('yt', async (e, op, a) => {
  if (!fromApp(e) || typeof op !== 'string') return null;
  try {
    if (op === 'open') return { how: await ytOpen() };
    if (op === 'keys') return await ytKeys(a);
    if (op === 'front') { const c = await win.context(); return { front: isYT(c), title: c.title || '' }; }
    if (op === 'search' && a && typeof a === 'object') {   // {q, show}: show the results in the browser too
      const q = String(a.q || '').trim().slice(0, 200);
      if (a.show === false) return await yt.run('search', q);
      const how = await ytGo(YT + '/results?search_query=' + encodeURIComponent(q));
      const p = yt.run('search', q);
      if (a.wait) return Object.assign(await p, { how });
      p.catch(() => {});
      return { how, q };
    }
    const r = await yt.run(op, a);
    if (r && r.url) r.how = await ytGo(r.url);
    return r;
  } catch (err) { return { error: String(err && err.message || err) }; }
});
// Ollama on this computer (Paul2's PC has it for Thaleon's bigger models): asked directly it's faster than going
// through the server. Only localhost; nothing leaves the PC.
function local(pathname, body, ms) {
  return new Promise(res => {
    const data = body ? JSON.stringify(body) : null;
    const r = http.request({ host: '127.0.0.1', port: 11434, path: pathname, method: data ? 'POST' : 'GET', headers: data ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : {}, timeout: ms },
      resp => { let b = ''; resp.setEncoding('utf8'); resp.on('data', d => b += d); resp.on('end', () => { try { res(resp.statusCode === 200 ? JSON.parse(b) : null); } catch (e) { res(null); } }); });
    r.on('timeout', () => { r.destroy(); res(null); }); r.on('error', () => res(null));
    if (data) r.write(data); r.end();
  });
}
ipcMain.handle('local', async (e, o) => {
  if (!fromApp(e) || !cfg.localAI || !o || typeof o.prompt !== 'string') return null;
  const tags = await local('/api/tags', null, 600);
  const names = (tags && tags.models || []).map(m => m.name);
  const model = ['qwen3:8b', 'qwen3.5:9b', 'qwen3:14b'].find(n => names.includes(n)) || names.find(n => /qwen|llama|gemma|mistral/i.test(n));
  if (!model) return null;
  const r = await local('/api/chat', { model, stream: false, think: false, options: { temperature: 0.4, num_predict: 900 },
    messages: [{ role: 'system', content: String(o.system || '').slice(0, 4000) }, { role: 'user', content: o.prompt.slice(0, 6000) }] }, 60000);
  const text = r && r.message && r.message.content;
  return text ? { text: String(text).replace(/<think>[\s\S]*?<\/think>/g, '').trim(), model } : null;
});

// Wikipedia for "look it up on Wikipedia" and research (from here, so the page needs no extra permissions)
ipcMain.handle('wiki', async (e, url) => {
  if (!fromApp(e) || typeof url !== 'string' || !/^https:\/\/[a-z-]{2,12}\.wikipedia\.org\/(?:w\/api\.php|api\/rest_v1\/)/.test(url)) return null;
  try { const r = await net.fetch(url, { headers: { 'Api-User-Agent': 'Paul2-Thaleon/1.0 (https://paul2.org)' } }); return r.ok ? await r.json() : null; } catch (err) { return null; }
});
// away mode, PowerShell and the server (the page only offers these to @paul2 and asks first)
const ollamaUp = async () => !!(await local('/api/tags', null, 3000));
ipcMain.handle('away', async (e, o) => { if (!fromApp(e) || !o) return null; const r = await pc.away(o, cfg, save, ollamaUp); if (tray) menu(); return r; });
ipcMain.handle('term', async (e, op) => fromApp(e) && ['shell', 'ssh', 'update'].includes(op) ? pc.terminal(op, cfg.sshHost) : null);
// screen control
ipcMain.handle('screen', async (e, o) => {
  if (!fromApp(e) || !o || typeof o !== 'object') return null;
  if (o.stop) { pc.stopControl(); return { ok: true }; }
  if (o.pull) return { ok: await pc.pullModel({ ollama: local }) };
  return pc.control(o, { ollama: local, chat: (body, ms) => local('/api/chat', body, ms), cfg, hideBar: () => { hideBar(); }, step: d => toApp('pcstep', d),
    openApp: name => { const n = String(name).toLowerCase().replace(/\.exe$/, ''); if (APPS.includes(n)) require('child_process').spawn('cmd.exe', ['/d', '/c', 'start', '""', n], { windowsHide: true, detached: true, stdio: 'ignore' }).unref(); } });
});

// ---------- what the bar says ----------
ipcMain.on('bar:typed', (e, text) => { if (fromBar(e) && typeof text === 'string' && text.trim()) { typingNow = false; toApp('typed', text.slice(0, 2000)); } });
ipcMain.on('bar:typing', e => { if (fromBar(e)) { typingNow = true; toApp('typing'); } });
ipcMain.on('bar:cancel', e => { if (fromBar(e)) cancel(); });
ipcMain.on('bar:offer', e => { if (fromBar(e)) { toApp('offer'); hideBar(); } });
ipcMain.on('bar:size', (e, h) => { if (fromBar(e) && barShown) { const b = bar.getBounds(); bar.setBounds({ x: b.x, y: b.y, width: BAR_W, height: Math.max(60, Math.min(840, Math.round(+h) || 260)) }); } });
ipcMain.on('bar:hidden', e => { if (fromBar(e)) { bar.hide(); barShown = false; barMode = null; typingNow = false; } });

// ---------- start ----------
app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  win.start();
  const hidden = process.argv.includes('--hidden');
  makeApp(!hidden);
  makeBar();
  tray = new Tray(trayIcon());
  tray.on('click', () => showApp(''));
  nativeTheme.on('updated', () => tray && tray.setImage(trayIcon()));
  registerKeys();
  startup();
  fixShortcut();
  pc.awayResume(cfg, save, ollamaUp);
  // the morning briefing: the first time the PC is used in the morning (the page decides if it's the day's first)
  const morning = () => { if (cfg.bar && cfg.morning) toApp('morning'); };
  powerMonitor.on('unlock-screen', morning); powerMonitor.on('resume', () => setTimeout(morning, 4000));
  setTimeout(morning, 25000);
  if (process.env.P2_SELFTEST) require(process.env.P2_SELFTEST)({ app, cfg, hotkey, registerKeys, cfgOut, toApp, get appWin() { return appWin; }, get bar() { return bar; } });   // checks on Linux, see README
});
app.on('second-instance', () => showApp(''));
app.on('window-all-closed', e => { /* stays in the tray */ });
app.on('before-quit', () => { quitting = true; });
app.on('will-quit', () => { globalShortcut.unregisterAll(); win.stop(); });
