const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('bar', {
  on: (ch, fn) => { if (['state', 'lv', 'show', 'hide', 'card'].includes(ch)) ipcRenderer.on(ch, (e, d) => fn(d)); },
  typed: t => ipcRenderer.send('bar:typed', String(t)),
  typing: () => ipcRenderer.send('bar:typing'),
  cancel: () => ipcRenderer.send('bar:cancel'),
  offer: () => ipcRenderer.send('bar:offer'),
  size: h => ipcRenderer.send('bar:size', h),
  hidden: () => ipcRenderer.send('bar:hidden')
});
