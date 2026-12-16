const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('shardModules', {
  list: () => ipcRenderer.invoke('modules:list'),
  save: (mod) => ipcRenderer.invoke('modules:save', mod),
  remove: (id) => ipcRenderer.invoke('modules:delete', id),
  openFolder: () => ipcRenderer.send('modules:open-folder'),
  reloadTab: () => ipcRenderer.send('modules:reload-tab'),
});
