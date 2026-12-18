'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('loto', {
  getState: () => ipcRenderer.invoke('state:get'),
  onState: (cb) => ipcRenderer.on('state:update', (_e, s) => cb(s)),
  getExpressions: () => ipcRenderer.invoke('expressions:get'),
  openExpressions: () => ipcRenderer.invoke('expressions:open'),
  listScreens: () => ipcRenderer.invoke('screens:list'),
  openDisplay: (id) => ipcRenderer.invoke('display:open', id),
  closeDisplay: () => ipcRenderer.invoke('display:close'),
  isDisplayOpen: () => ipcRenderer.invoke('display:isOpen'),
  addDraw: (n, opts) => ipcRenderer.invoke('draw:add', n, opts),
  undo: () => ipcRenderer.invoke('draw:undo'),
  reset: () => ipcRenderer.invoke('game:reset'),
  setSettings: (patch) => ipcRenderer.invoke('settings:set', patch),
  pickLogo: () => ipcRenderer.invoke('logo:pick'),
  clearLogo: () => ipcRenderer.invoke('logo:clear'),
});
