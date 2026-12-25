// Само за началния екран; игралният прозорец няма достъп до нищо от това.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('app681', {
  info: () => ipcRenderer.invoke('info'),
  solo: () => ipcRenderer.invoke('solo'),
  host: (port) => ipcRenderer.invoke('host', port),
  stopHost: () => ipcRenderer.invoke('stopHost'),
  enterHosted: () => ipcRenderer.invoke('enterHosted'),
  paste: () => ipcRenderer.invoke('paste'),
  join: (address) => ipcRenderer.invoke('join', address),
  copy: (text) => ipcRenderer.invoke('copy', text),
  openSaves: () => ipcRenderer.invoke('openSaves'),
  retryLink: () => ipcRenderer.invoke('retryLink'),
  update: () => ipcRenderer.invoke('update'),
  onUpdate: (fn) => ipcRenderer.on('update', (_e, s) => fn(s)),
  onLink: (fn) => ipcRenderer.on('link', (_e, s) => fn(s)),
  onServerDied: (fn) => ipcRenderer.on('serverDied', (_e, msg) => fn(msg)),
});
