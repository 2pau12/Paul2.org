/* Paul2 for Windows, with Thaleon anywhere on the PC (Paul2, Dec 21: "a Jarvis for PC and laptop", "built into the
   Paul2 app on PC and laptop", "one can turn it on in settings").
   - Runs Paul2 (https://paul2.org) in its own window that hides to the tray, so Thaleon is there even when it's "closed".
   - Settings > Thaleon > "Thaleon anywhere on this PC" (off until switched on): a shortcut (Alt+Space by default; the
     Copilot key too) or "Hey Thaleon" drops a bar down from the top of the screen, over whatever you're doing.
     Talk, or type in it.
   - The thinking happens in the Paul2 page (messenger-src/src/desk.js); this file does what a web page can't:
     the shortcut, the bar, typing into another app's box, media keys, opening apps, Spotify's search. */
const { app, BrowserWindow, globalShortcut, Tray, Menu, ipcMain, screen, shell, session, clipboard, nativeImage, desktopCapturer, nativeTheme } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const win = require('./win');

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
let cfg = { bar: false, key: 'Alt+Space', copilot: true, startup: true, localAI: true };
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
function showApp() { if (!appWin) return; if (appWin.isMinimized()) appWin.restore(); appWin.show(); appWin.focus(); }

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
  tray.setToolTip(cfg.bar ? 'Paul2 · Thaleon: ' + label : 'Paul2');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open Paul2', click: showApp },
    ...(cfg.bar ? [{ label: 'Ask Thaleon    ' + label, click: hotkey }] : []),
    { label: 'Thaleon settings', click: () => { showApp(); toApp('go', '#/settings/thaleon'); } },
    { type: 'separator' },
    { label: 'Quit Paul2', click: () => { quitting = true; app.quit(); } }
  ]));
}
// what Settings > Thaleon shows and changes
async function cfgOut() {
  const tags = await local('/api/tags', null, 400);
  return { bar: !!cfg.bar, key: cfg.key, copilot: !!cfg.copilot, startup: !!cfg.startup, localAI: !!cfg.localAI, keyOk, keys: KEYS, ollama: !!(tags && (tags.models || []).length) };
}
ipcMain.handle('get', async e => fromApp(e) ? cfgOut() : null);
ipcMain.handle('set', async (e, o) => {
  if (!fromApp(e) || !o || typeof o !== 'object') return null;
  for (const k of ['bar', 'copilot', 'startup', 'localAI']) if (typeof o[k] === 'boolean') cfg[k] = o[k];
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
ipcMain.on('showApp', e => { if (fromApp(e)) showApp(); });
ipcMain.on('state', (e, s) => { if (!fromApp(e) || !s) return; state = { hey: !!s.hey, user: !!s.user }; if (tray) menu(); });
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
  await shell.openExternal(url); return true;
});
const APPS = ['notepad', 'calc', 'explorer', 'mspaint', 'winword', 'excel', 'powerpnt', 'taskmgr', 'snippingtool', 'ms-settings:'];
ipcMain.handle('app', async (e, name) => {
  if (!fromApp(e) || !APPS.includes(name)) return false;
  if (name.endsWith(':')) { await shell.openExternal(name); return true; }
  require('child_process').spawn('cmd.exe', ['/d', '/c', 'start', '""', name], { windowsHide: true, detached: true, stdio: 'ignore' }).unref();
  return true;
});
ipcMain.handle('media', async (e, o) => fromApp(e) && o ? win.key(String(o.k), +o.n || 1) : false);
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

// ---------- what the bar says ----------
ipcMain.on('bar:typed', (e, text) => { if (fromBar(e) && typeof text === 'string' && text.trim()) { typingNow = false; toApp('typed', text.slice(0, 2000)); } });
ipcMain.on('bar:typing', e => { if (fromBar(e)) { typingNow = true; toApp('typing'); } });
ipcMain.on('bar:cancel', e => { if (fromBar(e)) cancel(); });
ipcMain.on('bar:offer', e => { if (fromBar(e)) { toApp('offer'); hideBar(); } });
ipcMain.on('bar:size', (e, h) => { if (fromBar(e) && barShown) { const b = bar.getBounds(); bar.setBounds({ x: b.x, y: b.y, width: BAR_W, height: Math.max(60, Math.min(600, Math.round(+h) || 260)) }); } });
ipcMain.on('bar:hidden', e => { if (fromBar(e)) { bar.hide(); barShown = false; barMode = null; typingNow = false; } });

// ---------- start ----------
app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  win.start();
  const hidden = process.argv.includes('--hidden');
  makeApp(!hidden);
  makeBar();
  tray = new Tray(trayIcon());
  tray.on('click', showApp);
  nativeTheme.on('updated', () => tray && tray.setImage(trayIcon()));
  registerKeys();
  startup();
  fixShortcut();
  if (process.env.P2_SELFTEST) require(process.env.P2_SELFTEST)({ app, cfg, hotkey, registerKeys, cfgOut, toApp, get appWin() { return appWin; }, get bar() { return bar; } });   // checks on Linux, see README
});
app.on('second-instance', showApp);
app.on('window-all-closed', e => { /* stays in the tray */ });
app.on('before-quit', () => { quitting = true; });
app.on('will-quit', () => { globalShortcut.unregisterAll(); win.stop(); });
