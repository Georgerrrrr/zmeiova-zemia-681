// Скритият прозорец на пряката връзка (direct.js): само тази тръба, нищо друго.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('pipe', { send: (cmd, o) => ipcRenderer.send('direct', cmd, o), on: (fn) => ipcRenderer.on('direct', (_e, cmd, o) => fn(cmd, o)) });
