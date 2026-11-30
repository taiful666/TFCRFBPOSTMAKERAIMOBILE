'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');
contextBridge.exposeInMainWorld('home', {
  state: () => ipcRenderer.invoke('home:state'),
  create: (kind) => ipcRenderer.invoke('home:new', String(kind)),
  open: (id) => ipcRenderer.invoke('home:open', String(id)),
  remove: (id) => ipcRenderer.invoke('home:remove', String(id)),
  rename: (id, name) => ipcRenderer.invoke('home:rename', String(id), String(name)),
  importFile: () => ipcRenderer.invoke('home:import'),
  onState: (cb) => ipcRenderer.on('home:state', (e, s) => cb(s)),
  basket: () => ipcRenderer.invoke('home:basket'),
  onBasket: (cb) => ipcRenderer.on('home:basket', (e, b) => cb(b)),
  removeItem: (link) => ipcRenderer.invoke('home:basket-remove', String(link)),
  clearBasket: () => ipcRenderer.invoke('home:basket-clear'),
  addLink: (url) => ipcRenderer.invoke('home:add-link', String(url)),
  addOwn: (o) => ipcRenderer.invoke('home:add-own', { title: String(o.title || ''), text: String(o.text || ''), img: String(o.img || '') }),
  keys: () => ipcRenderer.invoke('home:keys'),
  setKey: (n, v) => ipcRenderer.invoke('home:key-set', String(n), String(v)),
  exp: (o) => ipcRenderer.invoke('home:exp', o || null),
  pickDir: () => ipcRenderer.invoke('home:pick-dir'),
  brand: (o) => ipcRenderer.invoke('home:brand', o || null)
});
// pictures / videos added to a picked news (shared by the home screen and the "খবর" tab)
contextBridge.exposeInMainWorld('tfBasket', {
  add: (link, list) => ipcRenderer.invoke('bm:add', String(link), Array.isArray(list) ? list : []),
  remove: (link, id) => ipcRenderer.invoke('bm:remove', String(link), String(id)),
  main: (link, id) => ipcRenderer.invoke('bm:main', String(link), String(id)),
  pathOf: (f) => { try { return webUtils.getPathForFile(f) || ''; } catch (e) { return ''; } }
});
