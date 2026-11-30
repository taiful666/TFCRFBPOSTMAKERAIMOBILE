'use strict';
const { contextBridge, ipcRenderer } = require('electron');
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
