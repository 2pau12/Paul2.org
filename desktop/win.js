// Talks to helper.ps1 (one PowerShell started once, so each request takes milliseconds, not seconds).
const { spawn } = require('child_process');
const path = require('path');

const VK = { playpause: 0xB3, next: 0xB0, prev: 0xB1, stop: 0xB2, volup: 0xAF, voldown: 0xAE, mute: 0xAD };

class Win {
  constructor() { this.n = 0; this.wait = new Map(); this.buf = ''; this.ok = process.platform === 'win32'; }
  start() {
    if (!this.ok || this.ps) return;
    // inside the installed app the script is unpacked next to app.asar (PowerShell can't read inside the archive)
    const file = path.join(__dirname, 'helper.ps1').replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep);
    this.ps = spawn('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file], { windowsHide: true });
    this.ps.stdout.setEncoding('utf8');
    this.ps.stdout.on('data', d => {
      this.buf += d;
      let i;
      while ((i = this.buf.indexOf('\n')) >= 0) {
        const line = this.buf.slice(0, i).trim(); this.buf = this.buf.slice(i + 1);
        if (!line) continue;
        let j; try { j = JSON.parse(line); } catch (e) { continue; }
        if (j.ready) { this.ready = true; continue; }
        const w = this.wait.get(j.id); if (w) { this.wait.delete(j.id); w(j); }
      }
    });
    this.ps.on('exit', () => { this.ps = null; this.ready = false; for (const w of this.wait.values()) w(null); this.wait.clear();
      if (!this.quitting) setTimeout(() => this.start(), 2000); });
  }
  send(op, extra, ms) {
    if (!this.ps) { this.start(); return Promise.resolve(null); }
    const id = ++this.n;
    return new Promise(res => {
      const t = setTimeout(() => { this.wait.delete(id); res(null); }, ms || 1500);
      this.wait.set(id, j => { clearTimeout(t); res(j); });
      // only ASCII goes down the pipe (é, ș, emoji as \u escapes), whatever code page PowerShell reads with
      try { this.ps.stdin.write(JSON.stringify(Object.assign({ id, op }, extra || {})).replace(/[\u007f-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')) + '\n'); } catch (e) { clearTimeout(t); this.wait.delete(id); res(null); }
    });
  }
  // the window in front and the box with the cursor: {hwnd,title,proc,editable(true|false|null),password,field}
  async context() { const j = await this.send('ctx', null, 1200); return j && j.hwnd !== undefined ? j : { hwnd: 0, title: '', proc: '', editable: null, password: false, field: '' }; }
  async paste(hwnd) { const j = await this.send('paste', { hwnd }, 2500); return j && j.r || 'fail'; }
  async focus(hwnd) { const j = await this.send('focus', { hwnd }, 1500); return !!(j && j.ok); }
  // a window: 'left', 'right', 'tl' … 'br', 'smaller', 'bigger', 'center', 'max', 'min', 'restore', 'close', 'front'
  async win(hwnd, act) { const j = await this.send('win', { hwnd, act }, 2500); return j && j.r || 'fail'; }
  // the windows that are open: [{hwnd,title,proc,min}]
  async list() { const j = await this.send('list', null, 2000); return j && Array.isArray(j.list) ? j.list : []; }
  async combo(vks) { if (!vks || !vks.length) return false; const j = await this.send('combo', { vks }, 2000); return !!(j && j.ok); }
  async typeText(text) { const j = await this.send('type', { text: String(text || '') }, 15000); return !!(j && j.ok); }
  // the master volume: {vol:0-100,mute}; vol -1 when the sound card didn't answer
  async volume(act, v) { const j = await this.send('vol', { act, v: Math.round(+v || 0) }, 2000); return j && typeof j.vol === 'number' ? j : { vol: -1 }; }
  async key(name, n) { if (!VK[name]) return false; await this.send('key', { vk: VK[name], n: n || 1 }); return true; }
  stop() { this.quitting = true; try { this.ps && this.ps.kill(); } catch (e) {} }
}
module.exports = new Win();
