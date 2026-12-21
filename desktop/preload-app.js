// The bridge from the Paul2 page to Paul2 for Windows (Thaleon anywhere on the PC). Only paul2.org gets it (main.js checks the sender too).
const { contextBridge, ipcRenderer } = require('electron');
const ok = location.origin === 'https://paul2.org' || (process.env.P2_URL && location.href.startsWith(process.env.P2_URL));
const EVENTS = ['hotkey', 'ctx', 'typed', 'typing', 'cancel', 'offer', 'hey', 'cfg', 'go', 'pcstep', 'morning'];
if (ok) contextBridge.exposeInMainWorld('p2desk', {
  version: '1.2.0',
  on: (ch, fn) => { if (EVENTS.includes(ch) && typeof fn === 'function') ipcRenderer.on('p2:' + ch, (e, d) => fn(d)); },
  bar: s => ipcRenderer.send('bar', s),
  card: c => ipcRenderer.send('barcard', c),
  lv: v => ipcRenderer.send('lv', v),
  state: s => ipcRenderer.send('state', s),
  showApp: h => ipcRenderer.send('showApp', typeof h === 'string' ? h : location.hash),
  context: () => ipcRenderer.invoke('context'),
  type: text => ipcRenderer.invoke('type', String(text)),
  open: url => ipcRenderer.invoke('open', String(url)),
  app: name => ipcRenderer.invoke('app', String(name)),
  media: (k, n) => ipcRenderer.invoke('media', { k, n }),
  volume: (act, v) => ipcRenderer.invoke('volume', { act, v }),
  yt: (op, a) => ipcRenderer.invoke('yt', String(op), a),
  win: o => ipcRenderer.invoke('win', o),
  game: name => ipcRenderer.invoke('game', String(name)),
  wa: o => ipcRenderer.invoke('wa', o),
  wiki: url => ipcRenderer.invoke('wiki', String(url)),
  away: o => ipcRenderer.invoke('away', o),
  term: op => ipcRenderer.invoke('term', String(op)),
  screen: o => ipcRenderer.invoke('screen', o),
  local: o => ipcRenderer.invoke('local', o),
  get: () => ipcRenderer.invoke('get'),
  set: o => ipcRenderer.invoke('set', o)
});
