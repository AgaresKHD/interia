const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('interia', {
  call: (ch, ...a) => ipcRenderer.invoke('ui:' + ch, ...a),
  on: (ch, f) => { ipcRenderer.on(ch, (_e, ...a) => f(...a)); },
});
