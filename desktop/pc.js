/* What Thaleon does on the PC itself, beyond the bar (Paul2, Dec 21):
   - websites open in the browser you chose (Opera GX, Chrome, Edge, Firefox, Brave…), searches use your search engine
   - away mode ("I'll be away for two weeks", only for the @paul2 account): the PC stays awake and keeps the AI models
     running, Windows updates wait, Ollama and Paul2 start with Windows, and a watchdog restarts Ollama if it stops
   - PowerShell, the server and p2update (only for @paul2; the page asks first)
   - screen control: Thaleon looks at the screen and clicks and types, one step at a time, until it's done or needs
     you. Esc, or moving the mouse yourself, stops it at once. */
const { app, BrowserWindow, screen, desktopCapturer, powerSaveBlocker, globalShortcut, shell } = require('electron');
const { spawn, execFile } = require('child_process');
const path = require('path');
const fs = require('fs');
const win = require('./win');

const env = k => process.env[k] || '';
const LAD = env('LOCALAPPDATA'), PF = env('ProgramFiles') || 'C:\\Program Files', PF86 = env('ProgramFiles(x86)') || 'C:\\Program Files (x86)', AD = env('APPDATA');

// ---------- browsers and search engines ----------
const BROWSERS = [
  ['operagx', 'Opera GX', [path.join(LAD, 'Programs', 'Opera GX', 'launcher.exe'), path.join(LAD, 'Programs', 'Opera GX', 'opera.exe')]],
  ['chrome', 'Google Chrome', [path.join(PF, 'Google', 'Chrome', 'Application', 'chrome.exe'), path.join(PF86, 'Google', 'Chrome', 'Application', 'chrome.exe'), path.join(LAD, 'Google', 'Chrome', 'Application', 'chrome.exe')]],
  ['edge', 'Microsoft Edge', [path.join(PF86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'), path.join(PF, 'Microsoft', 'Edge', 'Application', 'msedge.exe')]],
  ['firefox', 'Firefox', [path.join(PF, 'Mozilla Firefox', 'firefox.exe'), path.join(PF86, 'Mozilla Firefox', 'firefox.exe'), path.join(LAD, 'Mozilla Firefox', 'firefox.exe')]],
  ['brave', 'Brave', [path.join(PF, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'), path.join(LAD, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe')]],
  ['opera', 'Opera', [path.join(LAD, 'Programs', 'Opera', 'launcher.exe'), path.join(LAD, 'Programs', 'Opera', 'opera.exe')]],
  ['vivaldi', 'Vivaldi', [path.join(LAD, 'Vivaldi', 'Application', 'vivaldi.exe'), path.join(PF, 'Vivaldi', 'Application', 'vivaldi.exe')]]
];
const exists = p => { try { return !!p && fs.existsSync(p); } catch (e) { return false; } };
const browserExe = id => { const b = BROWSERS.find(x => x[0] === id); return b ? b[2].find(exists) || null : null; };
// [id, name] of the browsers on this PC (first: Windows' own choice)
function browsers() { return [['default', '']].concat(BROWSERS.filter(b => process.platform === 'win32' ? b[2].some(exists) : process.env.P2_SELFTEST).map(b => [b[0], b[1]])); }
const ENGINES = {
  google: ['Google', 'https://www.google.com/search?q='], bing: ['Bing', 'https://www.bing.com/search?q='],
  duckduckgo: ['DuckDuckGo', 'https://duckduckgo.com/?q='], ecosia: ['Ecosia', 'https://www.ecosia.org/search?q='],
  brave: ['Brave Search', 'https://search.brave.com/search?q='], startpage: ['Startpage', 'https://www.startpage.com/do/search?query=']
};
async function openUrl(url, cfg) {
  if (process.env.P2_SELFTEST) { module.exports.lastOpen = url; return true; }
  const exe = /^https?:/i.test(url) && cfg.browser && cfg.browser !== 'default' ? browserExe(cfg.browser) : null;
  if (exe) { spawn(exe, [url], { detached: true, stdio: 'ignore', windowsHide: false }).unref(); return true; }
  await shell.openExternal(url); return true;
}

// ---------- games: "open Fortnite" (Paul2, Dec 21: "it goes to the Epic Games launcher, finds Fortnite and clicks play") ----------
// The launchers say which games are installed: Epic in its manifests, Steam in its library folders. A game starts
// through its launcher's own link, the same one a desktop shortcut uses.
const PD = process.env.ProgramData || 'C:\\ProgramData';
const read = f => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { return ''; } };
const KNOWN = [['Fortnite', 'com.epicgames.launcher://apps/fn%3A4fe75bbc5a674f4f9b356b5c90567da5%3AFortnite?action=launch&silent=true']];
function games() {
  const out = [];
  if (process.env.P2_SELFTEST) return KNOWN.map(g => ({ name: g[0], url: g[1], from: 'epic' })).concat([{ name: 'Rocket League', url: 'com.epicgames.launcher://apps/x%3Ay%3ASugar?action=launch&silent=true', from: 'epic' }, { name: 'Counter-Strike 2', url: 'steam://rungameid/730', from: 'steam' }]);
  try {
    const dir = path.join(PD, 'Epic', 'EpicGamesLauncher', 'Data', 'Manifests');
    for (const f of fs.readdirSync(dir)) {
      if (!/\.item$/i.test(f)) continue;
      let j = null; try { j = JSON.parse(read(path.join(dir, f))); } catch (e) {}
      if (!j || !j.DisplayName || !j.AppName || j.bIsIncompleteInstall) continue;
      const id = [j.CatalogNamespace, j.CatalogItemId, j.AppName].filter(Boolean).map(encodeURIComponent).join('%3A');
      out.push({ name: j.DisplayName, url: 'com.epicgames.launcher://apps/' + id + '?action=launch&silent=true', from: 'epic' });
    }
  } catch (e) {}
  try {
    const roots = new Set([path.join(PF86, 'Steam'), path.join(PF, 'Steam')]);
    for (const r of [...roots]) {
      const v = read(path.join(r, 'steamapps', 'libraryfolders.vdf'));
      for (const m of v.matchAll(/"path"\s+"([^"]+)"/g)) roots.add(m[1].replace(/\\\\/g, '\\'));
    }
    for (const r of roots) {
      let files = []; try { files = fs.readdirSync(path.join(r, 'steamapps')); } catch (e) { continue; }
      for (const f of files) {
        if (!/^appmanifest_\d+\.acf$/.test(f)) continue;
        const t = read(path.join(r, 'steamapps', f)), id = (t.match(/"appid"\s+"(\d+)"/) || [])[1], name = (t.match(/"name"\s+"([^"]+)"/) || [])[1];
        if (id && name && !/^(Steamworks Common Redistributables|Steam Linux Runtime.*|Proton.*)$/.test(name)) out.push({ name, url: 'steam://rungameid/' + id, from: 'steam' });
      }
    }
  } catch (e) {}
  for (const k of KNOWN) if (!out.some(g => g.name.toLowerCase() === k[0].toLowerCase())) out.push({ name: k[0], url: k[1], from: 'epic', guess: true });
  return out;
}
const gnorm = s => String(s || '').toLowerCase().replace(/[®™:]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
// "fortnite", "rocket league", "cs2" -> the game, or null
function findGame(name, list) {
  const n = gnorm(name); if (n.length < 2) return null;
  const all = list || games(), alias = { cs2: 'counter strike 2', cs: 'counter strike 2', gta: 'grand theft auto v', 'gta 5': 'grand theft auto v', 'gta v': 'grand theft auto v', lol: 'league of legends', fn: 'fortnite' }[n] || n;
  return all.find(g => gnorm(g.name) === alias) || all.find(g => gnorm(g.name).startsWith(alias)) || all.find(g => alias.length >= 4 && gnorm(g.name).includes(alias)) || null;
}

// ---------- away mode ----------
const run = (cmd, args, ms) => new Promise(res => {
  if (process.platform !== 'win32') return res({ code: -1, out: '' });
  execFile(cmd, args, { windowsHide: true, timeout: ms || 15000 }, (err, out) => res({ code: err ? (err.code || 1) : 0, out: String(out || '') }));
});
async function powerValue(sub, setting) {
  const r = await run('powercfg', ['/q', 'SCHEME_CURRENT', sub, setting]);
  const m = r.out.match(/AC Power Setting Index:\s*0x([0-9a-f]+)/i);
  return m ? parseInt(m[1], 16) : null;
}
let blocker = null, dog = null;
const OLLAMA_APP = () => [path.join(LAD, 'Programs', 'Ollama', 'ollama app.exe'), path.join(LAD, 'Programs', 'Ollama', 'ollama.exe')].find(exists);
function keepAwake(on) {
  if (on && blocker == null) blocker = powerSaveBlocker.start('prevent-app-suspension');
  if (!on && blocker != null) { try { powerSaveBlocker.stop(blocker); } catch (e) {} blocker = null; }
}
// every 5 minutes while away: is Ollama still answering? If not, start it again.
function watchdog(on, ping) {
  clearInterval(dog); dog = null;
  if (!on) return;
  dog = setInterval(async () => {
    const ok = await ping();
    if (!ok) { const exe = OLLAMA_APP(); if (exe) spawn(exe, exe.endsWith('ollama.exe') ? ['serve'] : [], { detached: true, stdio: 'ignore', windowsHide: true }).unref(); }
  }, 5 * 60000);
}
// Windows asks once (the shield prompt): updates paused until you're back, and no hibernating.
function elevated(days) {
  const until = new Date(Date.now() + Math.min(35, Math.max(1, days)) * 86400000).toISOString().replace(/\.\d+Z$/, 'Z');
  const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  const k = 'HKLM:\\SOFTWARE\\Microsoft\\WindowsUpdate\\UX\\Settings';
  const ps = [
    `$k='${k}'`, `if(!(Test-Path $k)){New-Item -Path $k -Force | Out-Null}`,
    ...['PauseUpdatesStartTime', 'PauseFeatureUpdatesStartTime', 'PauseQualityUpdatesStartTime'].map(n => `Set-ItemProperty -Path $k -Name ${n} -Value '${now}'`),
    ...['PauseUpdatesExpiryTime', 'PauseFeatureUpdatesEndTime', 'PauseQualityUpdatesEndTime'].map(n => `Set-ItemProperty -Path $k -Name ${n} -Value '${until}'`),
    'powercfg /h off'
  ].join('; ');
  const enc = Buffer.from(ps, 'utf16le').toString('base64');
  return run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
    `try { $p = Start-Process powershell.exe -Verb RunAs -WindowStyle Hidden -Wait -PassThru -ArgumentList '-NoProfile','-EncodedCommand','${enc}'; exit $p.ExitCode } catch { exit 5 }`], 120000);
}
function ollamaAtStartup() {
  const lnk = path.join(AD, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup', 'Ollama.lnk'), exe = OLLAMA_APP();
  if (!exe) return 'none';
  if (exists(lnk)) return 'ok';
  try { shell.writeShortcutLink(lnk, 'create', { target: exe }); return 'added'; } catch (e) { return 'fail'; }
}
async function away(o, cfg, save, ping) {
  const done = [];
  if (o.on) {
    const days = Math.min(60, Math.max(1, Math.round(+o.days || 14)));
    // what to put back afterwards
    if (!cfg.awayWas) cfg.awayWas = { sleep: await powerValue('SUB_SLEEP', 'STANDBYIDLE'), hib: await powerValue('SUB_SLEEP', 'HIBERNATEIDLE'), startup: !!cfg.startup };
    cfg.awayUntil = Date.now() + days * 86400000;
    cfg.startup = true; save();
    if (process.platform === 'win32' && app.isPackaged) app.setLoginItemSettings({ openAtLogin: true, args: ['--hidden'] });
    keepAwake(true); done.push('awake');
    const a = await run('powercfg', ['/change', 'standby-timeout-ac', '0']), b = await run('powercfg', ['/change', 'hibernate-timeout-ac', '0']);
    if (!a.code && !b.code) done.push('sleep');
    const s = ollamaAtStartup(); if (s === 'ok' || s === 'added') done.push('ollama');
    watchdog(true, ping); done.push('watch');
    const e = await elevated(days);
    if (!e.code) done.push('updates'); else await shell.openExternal('ms-settings:windowsupdate');   // said no to Windows' question: the page to pause them by hand
    return { on: true, until: cfg.awayUntil, done, ollama: s };
  }
  const was = cfg.awayWas || {};
  if (was.sleep != null) await run('powercfg', ['/change', 'standby-timeout-ac', String(Math.round(was.sleep / 60))]);
  if (was.hib != null) await run('powercfg', ['/change', 'hibernate-timeout-ac', String(Math.round(was.hib / 60))]);
  if (was.startup === false) cfg.startup = false;
  cfg.awayUntil = 0; cfg.awayWas = null; save();
  keepAwake(false); watchdog(false);
  return { on: false };
}
function awayResume(cfg, save, ping) {   // after a restart while away
  if (cfg.awayUntil && cfg.awayUntil > Date.now()) { keepAwake(true); watchdog(true, ping); return true; }
  if (cfg.awayUntil) { away({ on: false }, cfg, save, ping); }
  return false;
}

// ---------- PowerShell, the server, p2update (only for @paul2; the page checks and asks first) ----------
const HOST_OK = h => /^[a-z0-9._-]+(@[a-z0-9._-]+)?(:\d{1,5})?$/i.test(h || '');
function terminal(op, host) {
  if (process.platform !== 'win32' && !process.env.P2_SELFTEST) return 'nowin';
  if (op !== 'shell' && !HOST_OK(host)) return 'nohost';
  let h = host || '', port = null;
  const m = h.match(/^(.*):(\d+)$/); if (m) { h = m[1]; port = m[2]; }
  const ssh = 'ssh ' + (port ? '-p ' + port + ' ' : '') + (op === 'update' ? '-t ' + h + ' "bash -ic p2update"' : h);
  const cmd = op === 'shell' ? [] : ['-NoExit', '-Command', ssh];
  if (process.env.P2_SELFTEST) { module.exports.lastTerminal = cmd; return 'ok'; }
  // Windows Terminal if it's there, else a PowerShell window
  const wt = path.join(LAD, 'Microsoft', 'WindowsApps', 'wt.exe');
  if (exists(wt)) spawn(wt, ['powershell.exe', ...cmd], { detached: true, stdio: 'ignore' }).unref();
  else spawn('cmd.exe', ['/d', '/c', 'start', '""', 'powershell.exe', ...cmd], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
  return 'ok';
}

// ---------- screen control ----------
const SEE = ['qwen3-vl:8b', 'qwen3-vl:4b', 'qwen2.5vl:7b', 'qwen3-vl:2b', 'qwen2.5vl:3b'];
let agent = null, overlay = null;
const KEY = { ctrl: 0x11, control: 0x11, shift: 0x10, alt: 0x12, win: 0x5B, windows: 0x5B, enter: 0x0D, return: 0x0D, tab: 0x09, esc: 0x1B, escape: 0x1B,
  backspace: 0x08, delete: 0x2E, del: 0x2E, up: 0x26, down: 0x28, left: 0x25, right: 0x27, home: 0x24, end: 0x23, pageup: 0x21, pagedown: 0x22, space: 0x20 };
function vks(keys) {
  const out = [];
  for (let k of String(keys || '').toLowerCase().split('+').map(s => s.trim()).filter(Boolean)) {
    if (KEY[k]) out.push(KEY[k]);
    else if (/^f([1-9]|1[0-2])$/.test(k)) out.push(0x6F + +k.slice(1));
    else if (/^[a-z0-9]$/.test(k)) out.push(k.toUpperCase().charCodeAt(0));
    else return null;
  }
  // Ctrl+Alt+Delete and friends: no
  if (out.includes(0x11) && out.includes(0x12) && out.includes(0x2E)) return null;
  return out.length ? out : null;
}
function showOverlay(on, text) {
  if (!on) { if (overlay && !overlay.isDestroyed()) overlay.close(); overlay = null; return; }
  const d = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  if (!overlay || overlay.isDestroyed()) {
    overlay = new BrowserWindow({ ...d.bounds, frame: false, transparent: true, focusable: false, skipTaskbar: true, alwaysOnTop: true, resizable: false, movable: false,
      hasShadow: false, backgroundColor: '#00000000', show: false, webPreferences: { contextIsolation: true, sandbox: true } });
    overlay.setAlwaysOnTop(true, 'screen-saver');
    overlay.setIgnoreMouseEvents(true);
    overlay.setContentProtection(true);   // not in Thaleon's own screenshots
    overlay.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(`<!doctype html><html><body style="margin:0;height:100vh;box-sizing:border-box;border:4px solid #2b5cff;border-radius:6px;box-shadow:inset 0 0 30px rgba(43,92,255,.45);font-family:Segoe UI,system-ui,sans-serif;overflow:hidden">
<div id="t" style="position:absolute;top:10px;left:50%;transform:translateX(-50%);background:#2b5cff;color:#fff;font-weight:600;font-size:14px;padding:8px 16px;border-radius:999px;box-shadow:0 4px 18px rgba(0,0,0,.3);white-space:nowrap;max-width:80vw;overflow:hidden;text-overflow:ellipsis"></div></body></html>`));
    overlay.once('ready-to-show', () => overlay && overlay.showInactive());
  }
  if (text != null) overlay.webContents.executeJavaScript('document.getElementById("t").textContent=' + JSON.stringify(String(text))).catch(() => {});
}
async function shot(d) {
  const W = 1280, H = Math.round(W * d.size.height / d.size.width);
  const src = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: W, height: H } });
  const s = src.find(x => String(x.display_id) === String(d.id)) || src[0];
  if (!s) return null;
  return { jpg: s.thumbnail.toJPEG(80).toString('base64'), w: W, h: H };
}
// a point on the screenshot (thousandths) -> a point on the screen for the helper (physical pixels on Windows)
function toScreen(d, x, y) {
  const p = { x: Math.round(d.bounds.x + Math.max(0, Math.min(1000, x)) / 1000 * d.bounds.width), y: Math.round(d.bounds.y + Math.max(0, Math.min(1000, y)) / 1000 * d.bounds.height) };
  const phys = process.platform === 'win32' ? screen.dipToScreenPoint(p) : p;
  return { dip: p, phys };
}
const SYSTEM = goal => `You are Thaleon and you control a Windows PC for the user by looking at screenshots of the whole screen.
The user's goal: ${goal}
Each turn you get the current screenshot and the steps done so far. Reply with ONE JSON object and nothing else:
{"thought":"what you see and why, short","action":"click|double_click|right_click|type|key|scroll|wait|open|done|ask","x":500,"y":500,"text":"","keys":"","direction":"down","say":""}
- x and y: where to click or scroll, in thousandths of the screenshot's width and height (0,0 is the top left, 1000,1000 the bottom right). Aim at the middle of the button, link or box.
- type: types "text" where the cursor is (click the box first). End the text with \\n to press Enter.
- key: "keys" is a key or shortcut, like enter, tab, esc, ctrl+l, ctrl+t, alt+tab, win.
- scroll: at x,y; "direction" up or down.
- open: opens "text", a website address (https://…) or an app name.
- wait: when the screen is still loading.
- done: the goal is reached (or can't be); "say" is one short sentence for the user.
- ask: you need the user: a choice, a sign-in, a password, or before you send, post, delete or buy anything; "say" is the question.
Rules: never type a password or card number. Never pay, buy or delete. Before sending a message, email or post, ask first unless the user already said exactly what to send and to whom. Don't help cheat: no moves in chess games against people (chess.com, lichess) and no quiz answers (Kahoot and the like); use done and say you won't. One action per reply.`;
async function think(model, goal, steps, img, chat) {
  const hist = steps.slice(-10).map((s, i) => `${i + 1}. ${s}`).join('\n') || '(none yet)';
  const r = await chat({ model, stream: false, think: false, format: 'json', options: { temperature: 0.1, num_predict: 300 },
    messages: [{ role: 'system', content: SYSTEM(goal) }, { role: 'user', content: `Steps so far:\n${hist}\nWhat's the next step?`, images: [img] }] }, 90000);
  const text = r && r.message && r.message.content || '';
  try { return JSON.parse(text.replace(/^[^{]*/, '').replace(/[^}]*$/, '')); } catch (e) { return null; }
}
const BAD = /chess\.com|lichess|chess24|chesskid|kahoot|quizizz|blooket|gimkit|wooclap|mentimeter|socrative/i;
async function control(o, deps) {
  if (agent && agent.busy) return { busy: true };
  const tags = await deps.ollama('/api/tags', null, 800);
  const names = (tags && tags.models || []).map(m => m.name);
  const model = SEE.find(n => names.includes(n)) || names.find(n => /qwen.*vl|llava|gemma3|minicpm-v|llama3\.2-vision/i.test(n));
  if (!model) return { nomodel: true, ollama: !!tags };
  // carry on after a question ("ask"), or start
  if (!(o.resume && agent && agent.goal)) agent = { goal: String(o.goal || '').slice(0, 600), steps: [] };
  if (o.resume) agent.steps.push('The user answered: ' + String(o.answer || '').slice(0, 300));
  agent.busy = true; agent.stop = null;
  const t0 = Date.now(), stopKey = 'Escape';
  try { globalShortcut.register(stopKey, () => { if (agent) agent.stop = 'esc'; }); } catch (e) {}
  deps.hideBar();
  showOverlay(true, 'Thaleon is using your screen · Esc to stop');
  let last = null, out = null;
  try {
    for (let n = 0; n < 25 && !out; n++) {
      if (agent.stop) { out = { stopped: agent.stop }; break; }
      if (Date.now() - t0 > 5 * 60000) { out = { stopped: 'time' }; break; }
      // you moved the mouse: you've taken over
      if (last) { const c = screen.getCursorScreenPoint(); if (Math.hypot(c.x - last.x, c.y - last.y) > 40) { out = { stopped: 'mouse' }; break; } }
      const ctx = await win.context();
      if (BAD.test(ctx.title || '')) { out = { refused: true, title: String(ctx.title || '').slice(0, 120) }; break; }
      const d = screen.getDisplayNearestPoint(last || screen.getCursorScreenPoint());
      const img = await shot(d);
      if (!img) { out = { error: 'shot' }; break; }
      const a = await think(model, agent.goal, agent.steps, img.jpg, deps.chat);
      if (agent.stop) { out = { stopped: agent.stop }; break; }
      if (!a || !a.action) { agent.steps.push('(the answer was not understood)'); if (n > 2 && !agent.steps.slice(-3).some(s => !/not understood/.test(s))) { out = { error: 'model' }; break; } continue; }
      const what = String(a.thought || '').slice(0, 120);
      deps.step({ n: n + 1, action: a.action, what });
      showOverlay(true, 'Thaleon: ' + (what || a.action) + ' · Esc to stop');
      const act = String(a.action).toLowerCase();
      if (act === 'done') { out = { done: true, say: String(a.say || '').slice(0, 300) }; break; }
      if (act === 'ask') { out = { ask: String(a.say || 'What should I do?').slice(0, 300) }; break; }
      if (act === 'wait') { agent.steps.push('waited'); await new Promise(r => setTimeout(r, 1500)); continue; }
      if (act === 'open') {
        const t = String(a.text || '').trim();
        if (/^https?:\/\//i.test(t)) await openUrl(t, deps.cfg); else if (t) await deps.openApp(t);
        agent.steps.push('opened ' + t); await new Promise(r => setTimeout(r, 2500)); continue;
      }
      if (['click', 'double_click', 'right_click', 'scroll'].includes(act)) {
        const p = toScreen(d, +a.x, +a.y);
        const done = act === 'scroll' ? await win.send('scroll', { x: p.phys.x, y: p.phys.y, n: a.direction === 'up' ? 5 : -5 }, 2000)
          : await win.send('click', { x: p.phys.x, y: p.phys.y, b: act === 'right_click' ? 'right' : 'left', n: act === 'double_click' ? 2 : 1 }, 2000);
        last = done && done.ok ? p.dip : null;   // where the mouse is now; if it moves from there, you took over
        agent.steps.push(`${act} at (${Math.round(+a.x)},${Math.round(+a.y)})${what ? ': ' + what : ''}`);
      } else if (act === 'type') {
        const c = await win.context();
        if (c.password) { out = { ask: 'That’s a password box. Type the password yourself, then tell me to carry on.' }; break; }
        const t = String(a.text || '').slice(0, 2000);
        await win.send('type', { text: t }, 15000);
        agent.steps.push('typed "' + t.slice(0, 80) + '"');
      } else if (act === 'key') {
        const v = vks(a.keys);
        if (!v) { agent.steps.push('(that key is not allowed: ' + a.keys + ')'); continue; }
        await win.send('combo', { vks: v }, 2000);
        agent.steps.push('pressed ' + a.keys);
      } else { agent.steps.push('(unknown action ' + act + ')'); continue; }
      await new Promise(r => setTimeout(r, 900));   // let the screen catch up
    }
    if (!out) out = { stopped: 'steps' };
  } finally {
    try { globalShortcut.unregister(stopKey); } catch (e) {}
    showOverlay(false);
    if (agent) agent.busy = false;
    if (out && !out.ask) agent = null;
  }
  return Object.assign({ model }, out);
}
function stopControl() { if (agent) agent.stop = 'you'; }
// download the screen model in Ollama (about 6 GB)
async function pullModel(deps) { const r = await deps.ollama('/api/pull', { model: SEE[0], stream: false }, 60 * 60000); return !!(r && r.status === 'success'); }

module.exports = { browsers, ENGINES, openUrl, games, findGame, away, awayResume, terminal, control, stopControl, pullModel, vks, SEE };
