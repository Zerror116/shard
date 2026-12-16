// Предзагрузка для всех вкладок. Обычным сайтам она ничего не даёт;
// внутренним страницам Shard (shard://newtab, shard://settings) — доступ к настройкам.
// Главный процесс дополнительно проверяет, что запрос пришёл со страницы shard://.
const { contextBridge, ipcRenderer } = require('electron');

if (location.protocol === 'shard:') {
  const applyAccent = (s) => s && document.documentElement.style.setProperty('--accent', s.accent);
  const initial = ipcRenderer.sendSync('settings:get-sync');
  window.addEventListener('DOMContentLoaded', () => applyAccent(initial));
  ipcRenderer.on('settings:changed', (_e, s) => applyAccent(s));

  contextBridge.exposeInMainWorld('shardPage', {
    info: () => ipcRenderer.invoke('page:info'),
    setSettings: (patch) => ipcRenderer.invoke('page:settings:set', patch),
    onSettings: (cb) => ipcRenderer.on('settings:changed', (_e, s) => cb(s)),
    go: (text) => ipcRenderer.send('page:go', text),
    modules: () => ipcRenderer.invoke('page:modules'),
    toggleModule: (id, enabled) => ipcRenderer.invoke('page:modules:toggle', id, enabled),
    openEditor: () => ipcRenderer.send('page:modules:editor'),
    openModulesFolder: () => ipcRenderer.send('page:modules:folder'),
    clearData: (what) => ipcRenderer.invoke('page:data:clear', what),
    memory: () => ipcRenderer.invoke('page:memory'),
  });
}
