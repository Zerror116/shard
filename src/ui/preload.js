const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('shard', {
  newTab: () => ipcRenderer.send('tab:new'),
  closeTab: (id) => ipcRenderer.send('tab:close', id),
  activateTab: (id) => ipcRenderer.send('tab:activate', id),
  go: (input) => ipcRenderer.send('nav:go', input),
  back: () => ipcRenderer.send('nav:back'),
  forward: () => ipcRenderer.send('nav:forward'),
  reload: () => ipcRenderer.send('nav:reload'),
  openMenu: () => ipcRenderer.send('ui:menu'),
  runButton: (id) => ipcRenderer.send('modules:run-button', id),
  onTabs: (cb) => ipcRenderer.on('tabs:update', (_e, data) => cb(data)),
  onButtons: (cb) => ipcRenderer.on('modules:buttons', (_e, data) => cb(data)),
  onUpdateStatus: (cb) => ipcRenderer.on('update:status', (_e, text) => cb(text)),
  onFocusAddress: (cb) => ipcRenderer.on('ui:focus-address', () => cb()),
});
