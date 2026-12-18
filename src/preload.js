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
  sttStart: () => ipcRenderer.invoke('stt:start'),
  sttStop: () => ipcRenderer.invoke('stt:stop'),
  sendAudio: (arrayBuffer) => ipcRenderer.send('stt:audio', arrayBuffer),
  onSttPartial: (cb) => ipcRenderer.on('stt:partial', (_e, t) => cb(t)),
  onSttFinal: (cb) => ipcRenderer.on('stt:final', (_e, t) => cb(t)),
  onSttStatus: (cb) => ipcRenderer.on('stt:status', (_e, s) => cb(s)),
});
