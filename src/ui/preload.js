const { contextBridge, ipcRenderer } = require('electron');

// Цвет акцента из настроек: сразу при загрузке и при каждой смене
const applyAccent = (s) => s && document.documentElement.style.setProperty('--accent', s.accent);
const initialSettings = ipcRenderer.sendSync('settings:get-sync');
window.addEventListener('DOMContentLoaded', () => applyAccent(initialSettings));
ipcRenderer.on('settings:changed', (_e, s) => applyAccent(s));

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
  installUpdate: () => ipcRenderer.send('update:install'),
  onUpdateStatus: (cb) => ipcRenderer.on('update:status', (_e, status) => cb(status)),
  onFocusAddress: (cb) => ipcRenderer.on('ui:focus-address', () => cb()),
});
