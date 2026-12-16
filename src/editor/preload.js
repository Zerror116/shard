const { contextBridge, ipcRenderer } = require('electron');

// Цвет акцента из настроек: сразу при загрузке и при каждой смене
const applyAccent = (s) => s && document.documentElement.style.setProperty('--accent', s.accent);
const initialSettings = ipcRenderer.sendSync('settings:get-sync');
window.addEventListener('DOMContentLoaded', () => applyAccent(initialSettings));
ipcRenderer.on('settings:changed', (_e, s) => applyAccent(s));

contextBridge.exposeInMainWorld('shardModules', {
  list: () => ipcRenderer.invoke('modules:list'),
  save: (mod) => ipcRenderer.invoke('modules:save', mod),
  remove: (id) => ipcRenderer.invoke('modules:delete', id),
  openFolder: () => ipcRenderer.send('modules:open-folder'),
  reloadTab: () => ipcRenderer.send('modules:reload-tab'),
});
