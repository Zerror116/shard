// Главный процесс Shard: окно, вкладки, модули, обновления.
const { app, BrowserWindow, WebContentsView, ipcMain, Menu, shell } = require('electron');
const path = require('path');
const modules = require('./modules');
const updater = require('./updater');

const TOOLBAR_HEIGHT = 84; // высота панели вкладок + адресной строки (см. ui/ui.css)
const HOME_URL = 'https://www.google.com';

let win = null;
let editorWin = null;
const tabs = new Map(); // id -> WebContentsView
let activeId = null;
let nextId = 1;
let lastUpdateStatus = { text: '' }; // чтобы панель показала статус, даже если загрузилась позже

// ---------- Вкладки ----------

function createTab(url = HOME_URL) {
  const id = nextId++;
  const view = new WebContentsView({
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  tabs.set(id, view);
  const wc = view.webContents;

  // Ссылки «в новом окне» открываем новой вкладкой
  wc.setWindowOpenHandler(({ url }) => {
    createTab(url);
    return { action: 'deny' };
  });

  // Модули со скриптами для страниц
  wc.on('dom-ready', () => modules.injectPageScripts(wc));

  for (const ev of ['page-title-updated', 'did-navigate', 'did-navigate-in-page', 'did-start-loading', 'did-stop-loading', 'page-favicon-updated']) {
    wc.on(ev, () => sendTabs());
  }

  wc.loadURL(url);
  activateTab(id);
  return id;
}

function activateTab(id) {
  const view = tabs.get(id);
  if (!view) return;
  if (activeId && tabs.has(activeId)) win.contentView.removeChildView(tabs.get(activeId));
  activeId = id;
  win.contentView.addChildView(view);
  layout();
  view.webContents.focus();
  sendTabs();
}

function closeTab(id) {
  const view = tabs.get(id);
  if (!view) return;
  const ids = [...tabs.keys()];
  const idx = ids.indexOf(id);
  if (id === activeId) win.contentView.removeChildView(view);
  tabs.delete(id);
  view.webContents.close();
  if (tabs.size === 0) return createTab();
  if (id === activeId) {
    activeId = null;
    activateTab(ids[idx + 1] ?? ids[idx - 1]);
  } else sendTabs();
}

function activeWc() {
  return activeId && tabs.get(activeId)?.webContents;
}

function layout() {
  if (!win || !activeId) return;
  const [w, h] = win.getContentSize();
  tabs.get(activeId).setBounds({ x: 0, y: TOOLBAR_HEIGHT, width: w, height: Math.max(0, h - TOOLBAR_HEIGHT) });
}

function sendTabs() {
  if (!win || win.isDestroyed()) return;
  const list = [...tabs.entries()].map(([id, v]) => {
    const wc = v.webContents;
    return {
      id,
      title: wc.getTitle() || wc.getURL() || 'Новая вкладка',
      url: wc.getURL(),
      loading: wc.isLoading(),
      canBack: wc.navigationHistory.canGoBack(),
      canForward: wc.navigationHistory.canGoForward(),
    };
  });
  win.webContents.send('tabs:update', { tabs: list, activeId });
}

// Адресная строка: URL или поиск
function toUrl(input) {
  const s = input.trim();
  if (/^[a-z]+:\/\//i.test(s) || s.startsWith('about:')) return s;
  if (!/\s/.test(s) && /^[^\s]+\.[^\s]{2,}/.test(s)) return 'https://' + s;
  if (/^localhost(:\d+)?/.test(s)) return 'http://' + s;
  return 'https://www.google.com/search?q=' + encodeURIComponent(s);
}

// ---------- Окна ----------

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 820,
    title: 'Shard',
    backgroundColor: '#1e1f24',
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'ui', 'preload.js'), contextIsolation: true },
  });
  win.loadFile(path.join(__dirname, 'ui', 'index.html'));
  win.on('resize', layout);
  win.webContents.once('did-finish-load', () => {
    createTab();
    sendButtons();
    win.webContents.send('update:status', lastUpdateStatus);
  });
  win.on('closed', () => {
    win = null;
    if (editorWin && !editorWin.isDestroyed()) editorWin.close();
  });
}

function openEditor() {
  if (editorWin && !editorWin.isDestroyed()) return editorWin.focus();
  editorWin = new BrowserWindow({
    width: 1000,
    height: 720,
    title: 'Shard — Модули',
    backgroundColor: '#1e1f24',
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'editor', 'preload.js'), contextIsolation: true },
  });
  editorWin.loadFile(path.join(__dirname, 'editor', 'index.html'));
}

function sendButtons() {
  if (win && !win.isDestroyed()) win.webContents.send('modules:buttons', modules.buttons());
}

// Горячие клавиши (меню скрыто, но сочетания работают)
function setupMenu() {
  const template = [
    {
      label: 'Shard',
      submenu: [
        { label: 'Новая вкладка', accelerator: 'CmdOrCtrl+T', click: () => createTab() },
        { label: 'Закрыть вкладку', accelerator: 'CmdOrCtrl+W', click: () => activeId && closeTab(activeId) },
        { label: 'Адресная строка', accelerator: 'CmdOrCtrl+L', click: () => win?.webContents.send('ui:focus-address') },
        { label: 'Обновить', accelerator: 'F5', click: () => activeWc()?.reload() },
        { label: 'Назад', accelerator: 'Alt+Left', click: () => activeWc()?.navigationHistory.goBack() },
        { label: 'Вперёд', accelerator: 'Alt+Right', click: () => activeWc()?.navigationHistory.goForward() },
        { label: 'Инструменты разработчика', accelerator: 'F12', click: () => activeWc()?.toggleDevTools() },
        { label: 'Модули', accelerator: 'CmdOrCtrl+Shift+M', click: openEditor },
        { type: 'separator' },
        { role: 'quit', label: 'Выход' },
      ],
    },
    {
      label: 'Правка',
      submenu: [
        { role: 'undo', label: 'Отменить' }, { role: 'redo', label: 'Повторить' }, { type: 'separator' },
        { role: 'cut', label: 'Вырезать' }, { role: 'copy', label: 'Копировать' },
        { role: 'paste', label: 'Вставить' }, { role: 'selectAll', label: 'Выделить всё' },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// ---------- IPC ----------

ipcMain.on('tab:new', () => createTab());
ipcMain.on('tab:close', (_e, id) => closeTab(id));
ipcMain.on('tab:activate', (_e, id) => activateTab(id));
ipcMain.on('nav:go', (_e, input) => activeWc()?.loadURL(toUrl(input)));
ipcMain.on('nav:back', () => activeWc()?.navigationHistory.goBack());
ipcMain.on('nav:forward', () => activeWc()?.navigationHistory.goForward());
ipcMain.on('nav:reload', () => activeWc()?.reload());
ipcMain.on('update:install', () => updater.install());
ipcMain.on('ui:menu', () => {
  Menu.buildFromTemplate([
    { label: '🧩 Модули', accelerator: 'CmdOrCtrl+Shift+M', click: openEditor },
    { label: '⬇ Проверить обновления', click: () => updater.check(true) },
    { label: 'Папка модулей', click: () => shell.openPath(modules.dir()) },
    { type: 'separator' },
    { label: `Shard ${app.getVersion()}`, enabled: false },
  ]).popup({ window: win });
});

ipcMain.on('modules:run-button', (_e, id) => {
  const wc = activeWc();
  if (wc) modules.runButton(id, wc);
});

ipcMain.handle('modules:list', () => modules.list());
ipcMain.handle('modules:save', (_e, mod) => {
  const saved = modules.save(mod);
  sendButtons();
  return saved;
});
ipcMain.handle('modules:delete', (_e, id) => {
  modules.remove(id);
  sendButtons();
});
ipcMain.on('modules:open-folder', () => shell.openPath(modules.dir()));
ipcMain.on('modules:reload-tab', () => activeWc()?.reload());

// ---------- Запуск ----------

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });

  app.whenReady().then(() => {
    modules.init(app.getPath('userData'));
    setupMenu();
    createWindow();
    updater.init(() => win, (status) => {
      lastUpdateStatus = status;
      win?.webContents.send('update:status', status);
    });
  });

  app.on('window-all-closed', () => app.quit());
}
