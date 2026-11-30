'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');
const call = (ch, ...a) => ipcRenderer.invoke(ch, ...a);
contextBridge.exposeInMainWorld('hub', {
  state: () => call('hub:state'),
  live: (force) => call('hub:live', !!force),
  setSub: (s) => ipcRenderer.send('hub:sub', String(s)),
  paperGo: (u) => ipcRenderer.send('hub:paper-go', String(u)),
  paperCmd: (c) => ipcRenderer.send('hub:paper-cmd', String(c)),
  back: () => ipcRenderer.send('hub:back'),
  setAdblock: (on) => ipcRenderer.send('hub:adblock', !!on),
  setPick: (on) => ipcRenderer.send('hub:pick', !!on),
  add: (item) => call('hub:add', item),
  remove: (link) => call('hub:remove', String(link)),
  clear: () => call('hub:clear'),
  send: (kind, link) => call('hub:send', String(kind), link ? String(link) : ''),
  onState: (cb) => ipcRenderer.on('hub:state', (e, s) => cb(s)),
  onToast: (cb) => ipcRenderer.on('hub:toast', (e, t) => cb(t)),
  onRanked: (cb) => ipcRenderer.on('hub:ranked', () => cb())
});
// pictures / videos added to a picked news (shared by the home screen and the "খবর" tab)
contextBridge.exposeInMainWorld('tfBasket', {
  add: (link, list) => ipcRenderer.invoke('bm:add', String(link), Array.isArray(list) ? list : []),
  remove: (link, id) => ipcRenderer.invoke('bm:remove', String(link), String(id)),
  main: (link, id) => ipcRenderer.invoke('bm:main', String(link), String(id)),
  pathOf: (f) => { try { return webUtils.getPathForFile(f) || ''; } catch (e) { return ''; } }
});
