// Главный процесс Shard: окно, вкладки, внутренние страницы, модули, обновления.
const { app, BrowserWindow, WebContentsView, ipcMain, Menu, shell, protocol, session } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const modules = require('./modules');
const settings = require('./settings');
const updater = require('./updater');

const TOOLBAR_HEIGHT = 84; // высота панели вкладок + адресной строки (см. ui/ui.css)
const NEWTAB_URL = 'shard://newtab/';
const SETTINGS_URL = 'shard://settings/';
const PAGES_DIR = path.join(__dirname, 'pages');
const PAGES = ['newtab', 'settings']; // внутренние страницы: shard://<имя>/ -> src/pages/<имя>/
const MEMORY_CHECK_MS = 10000;

let win = null;
let editorWin = null;
// id -> { view, lastActive, sleep }. Пока вкладка спит, view = null, а в sleep — адрес и история
const tabs = new Map();
let activeId = null;
let nextId = 1;
let lastUpdateStatus = { text: '' }; // чтобы панель показала статус, даже если загрузилась позже

// shard:// ведёт себя как обычный https-сайт (до запуска приложения)
protocol.registerSchemesAsPrivileged([{ scheme: 'shard', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

// ---------- Внутренние страницы shard:// ----------

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml' };

function registerPages() {
  protocol.handle('shard', async (req) => {
    const notFound = () => new Response(
      '<!DOCTYPE html><meta charset="utf-8"><title>Нет такой страницы</title>' +
      '<body style="margin:0;height:100vh;display:grid;place-items:center;background:#16171b;color:#9a9aa6;font:16px Segoe UI,system-ui,sans-serif">Нет такой страницы',
      { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
    );
    const { host, pathname } = new URL(req.url);
    if (!PAGES.includes(host)) return notFound();
    let rel = decodeURIComponent(pathname).replace(/^\/+/, '') || 'index.html';
    let base = path.join(PAGES_DIR, host);
    if (rel.startsWith('common/')) { // общие файлы доступны со всех страниц
      base = path.join(PAGES_DIR, 'common');
      rel = rel.slice('common/'.length);
    }
    const file = path.join(base, rel);
    if (!file.startsWith(base + path.sep)) return notFound();
    try {
      const data = await fs.promises.readFile(file);
      return new Response(data, {
        headers: {
          'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream',
          // чужой сайт не может встроить настройки к себе и подсунуть клик
          'X-Frame-Options': 'DENY',
          'Content-Security-Policy': "frame-ancestors 'none'",
        },
      });
    } catch {
      return notFound();
    }
  });
}

const isShardUrl = (url) => url.startsWith('shard:');

// Запрос пришёл с внутренней страницы (а не с сайта и не из рамки внутри неё)
function fromShardPage(e) {
  const frame = e.senderFrame;
  return !!frame && !frame.parent && isShardUrl(frame.url);
}

// ---------- Вкладки ----------

function startUrl() {
  const s = settings.get();
  return s.startPage === 'custom' && s.customUrl ? toUrl(s.customUrl) : NEWTAB_URL;
}

// Фон вкладки, пока страница не нарисовалась: у страниц Shard тёмный (без белой вспышки),
// у сайтов белый — сайты без своего фона рассчитаны на белый.
const PAGE_BG = '#16171b';
const setViewBackground = (view, url) => view.setBackgroundColor(isShardUrl(url) ? PAGE_BG : '#ffffff');

function makeView(url) {
  const view = new WebContentsView({
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, preload: path.join(PAGES_DIR, 'preload.js') },
  });
  const wc = view.webContents;
  setViewBackground(view, url);
  wc.on('did-start-navigation', (e) => {
    if (e.isMainFrame && !e.isSameDocument) setViewBackground(view, e.url);
  });

  // Ссылки «в новом окне» открываем новой вкладкой. Сайтам внутренние страницы не открываем.
  wc.setWindowOpenHandler(({ url }) => {
    if (!isShardUrl(url) || isShardUrl(wc.getURL())) createTab(url);
    return { action: 'deny' };
  });
  wc.on('will-navigate', (e, url) => {
    if (isShardUrl(url) && !isShardUrl(wc.getURL())) e.preventDefault();
  });

  // Модули со скриптами для страниц
  wc.on('dom-ready', () => modules.injectPageScripts(wc));

  for (const ev of ['page-title-updated', 'did-navigate', 'did-navigate-in-page', 'did-start-loading', 'did-stop-loading', 'page-favicon-updated']) {
    wc.on(ev, () => sendTabs());
  }
  return view;
}

function createTab(url = startUrl()) {
  const id = nextId++;
  const view = makeView(url);
  tabs.set(id, { view, lastActive: Date.now(), sleep: null });
  view.webContents.loadURL(url);
  activateTab(id);
  return id;
}

function activateTab(id) {
  const tab = tabs.get(id);
  if (!tab) return;
  const prev = tabs.get(activeId);
  if (prev?.view) {
    win.contentView.removeChildView(prev.view);
    prev.lastActive = Date.now();
  }
  if (tab.sleep) wakeTab(tab);
  activeId = id;
  tab.lastActive = Date.now();
  win.contentView.addChildView(tab.view);
  layout();
  tab.view.webContents.focus();
  sendTabs();
}

function closeTab(id) {
  const tab = tabs.get(id);
  if (!tab) return;
  const ids = [...tabs.keys()];
  const idx = ids.indexOf(id);
  if (id === activeId && tab.view) win.contentView.removeChildView(tab.view);
  tabs.delete(id);
  tab.view?.webContents.close();
  if (tabs.size === 0) return createTab();
  if (id === activeId) {
    activeId = null;
    activateTab(ids[idx + 1] ?? ids[idx - 1]);
  } else sendTabs();
}

// Усыпить фоновую вкладку: закрываем страницу (освобождаем память), запоминаем адрес и историю
function sleepTab(id) {
  const tab = tabs.get(id);
  if (!tab?.view || id === activeId) return;
  const wc = tab.view.webContents;
  const nh = wc.navigationHistory;
  tab.sleep = { url: wc.getURL(), title: wc.getTitle(), entries: nh.getAllEntries(), index: nh.getActiveIndex() };
  tab.view = null;
  wc.close();
  sendTabs();
}

// Разбудить: новая страница с той же историей (Назад/Вперёд и прокрутка сохраняются, где сайт позволяет)
function wakeTab(tab) {
  const { url, entries, index } = tab.sleep;
  tab.sleep = null;
  tab.view = makeView(url);
  const wc = tab.view.webContents;
  const load = () => wc.loadURL(url || startUrl());
  if (entries.length) wc.navigationHistory.restore({ entries, index }).catch(load);
  else load();
}

function activeWc() {
  return tabs.get(activeId)?.view?.webContents;
}

function layout() {
  const view = tabs.get(activeId)?.view;
  if (!win || !view) return;
  const [w, h] = win.getContentSize();
  view.setBounds({ x: 0, y: TOOLBAR_HEIGHT, width: w, height: Math.max(0, h - TOOLBAR_HEIGHT) });
}

// В адресной строке новая вкладка выглядит пустой
const shownUrl = (url) => (url.startsWith(NEWTAB_URL) ? '' : url);

function sendTabs() {
  if (!win || win.isDestroyed()) return;
  const list = [...tabs.entries()].map(([id, tab]) => {
    if (tab.sleep) {
      const { title, url } = tab.sleep;
      return { id, title: title || url || 'Новая вкладка', url: shownUrl(url), sleeping: true, loading: false, canBack: false, canForward: false };
    }
    const wc = tab.view.webContents;
    const url = wc.getURL();
    return {
      id,
      title: wc.getTitle() || url || 'Новая вкладка',
      url: shownUrl(url),
      loading: wc.isLoading(),
      canBack: wc.navigationHistory.canGoBack(),
      canForward: wc.navigationHistory.canGoForward(),
    };
  });
  win.webContents.send('tabs:update', { tabs: list, activeId });
}

// Адресная строка: URL или поиск выбранным поисковиком
function toUrl(input) {
  const s = input.trim();
  if (/^[a-z]+:\/\//i.test(s) || s.startsWith('about:')) return s;
  if (!/\s/.test(s) && /^[^\s]+\.[^\s]{2,}/.test(s)) return 'https://' + s;
  if (/^localhost(:\d+)?/.test(s)) return 'http://' + s;
  return settings.ENGINES[settings.get().searchEngine].search + encodeURIComponent(s);
}

function openSettings() {
  for (const [id, tab] of tabs) {
    const url = tab.view ? tab.view.webContents.getURL() : tab.sleep.url;
    if (url.startsWith(SETTINGS_URL)) return activateTab(id);
  }
  createTab(SETTINGS_URL);
}

// ---------- Ограничитель памяти ----------

// Память всех процессов Shard, байты. На Windows — личная память процесса (как в диспетчере задач).
function memoryUsage() {
  const byPid = new Map();
  let total = 0;
  for (const m of app.getAppMetrics()) {
    const bytes = (m.memory.privateBytes ?? m.memory.workingSetSize) * 1024;
    byPid.set(m.pid, bytes);
    total += bytes;
  }
  return { total, byPid };
}

// Больше лимита — усыпляем фоновые вкладки, начиная с давно не открытых. Вкладки со звуком не трогаем.
function enforceMemoryLimit() {
  const { enabled, limitGb } = settings.get().memory;
  if (!enabled || !win) return;
  const limit = limitGb * 1024 ** 3;
  const { total, byPid } = memoryUsage();
  if (total <= limit) return;
  let excess = total - limit * 0.9; // с запасом, чтобы не усыплять по одной вкладке каждые 10 секунд
  const candidates = [...tabs.entries()]
    .filter(([id, t]) => id !== activeId && t.view && !t.view.webContents.isCurrentlyAudible())
    .sort((a, b) => a[1].lastActive - b[1].lastActive);
  for (const [id, t] of candidates) {
    if (excess <= 0) break;
    excess -= byPid.get(t.view.webContents.getOSProcessId()) || 0;
    sleepTab(id);
  }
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
        { label: 'Настройки', accelerator: 'CmdOrCtrl+,', click: openSettings },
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

// ---------- IPC: панель и редактор ----------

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
    { label: '⚙ Настройки', accelerator: 'CmdOrCtrl+,', click: openSettings },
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

// Цвет акцента и прочее для панели, редактора и внутренних страниц — при их загрузке
const isWindow = (w, e) => !!w && !w.isDestroyed() && w.webContents.id === e.sender.id;
ipcMain.on('settings:get-sync', (e) => {
  e.returnValue = isWindow(win, e) || isWindow(editorWin, e) || fromShardPage(e) ? settings.get() : null;
});

// ---------- IPC: внутренние страницы shard:// ----------

function pageHandle(channel, fn) {
  ipcMain.handle(channel, (e, ...args) => {
    if (!fromShardPage(e)) throw new Error('Доступно только страницам Shard');
    return fn(e, ...args);
  });
}
function pageOn(channel, fn) {
  ipcMain.on(channel, (e, ...args) => {
    if (fromShardPage(e)) fn(e, ...args);
  });
}

pageHandle('page:info', () => ({
  settings: settings.get(),
  engines: Object.fromEntries(Object.entries(settings.ENGINES).map(([id, en]) => [id, { name: en.name, where: en.where }])),
  version: app.getVersion(),
  totalRamGb: os.totalmem() / 1024 ** 3,
}));
pageHandle('page:settings:set', (_e, patch) => settings.set(patch && typeof patch === 'object' ? patch : {}));
pageOn('page:go', (e, text) => {
  if (typeof text === 'string' && text.trim()) e.sender.loadURL(toUrl(text));
});
pageHandle('page:modules', () => modules.list().map(({ id, name, enabled, matches, buttonLabel }) => ({ id, name, enabled, matches, buttonLabel })));
pageHandle('page:modules:toggle', (_e, id, enabled) => {
  const mod = modules.list().find((m) => m.id === id);
  if (!mod) return;
  modules.save({ ...mod, enabled: enabled === true });
  sendButtons();
});
pageOn('page:modules:editor', () => openEditor());
pageOn('page:modules:folder', () => shell.openPath(modules.dir()));
pageHandle('page:data:clear', async (_e, what) => {
  const ses = session.defaultSession;
  if (what?.cookies) {
    await ses.clearStorageData(); // куки, localStorage, базы сайтов, service worker'ы
    await ses.clearAuthCache();
  }
  if (what?.cache) await ses.clearCache();
});
pageHandle('page:memory', () => ({
  usedGb: memoryUsage().total / 1024 ** 3,
  sleeping: [...tabs.values()].filter((t) => t.sleep).length,
}));

// Настройки поменялись — сообщаем всем, кто показывает цвет или поисковик
settings.onChange((s) => {
  const targets = [win, editorWin].filter((w) => w && !w.isDestroyed()).map((w) => w.webContents);
  for (const tab of tabs.values()) {
    if (tab.view && isShardUrl(tab.view.webContents.getURL())) targets.push(tab.view.webContents);
  }
  for (const wc of targets) wc.send('settings:changed', s);
  enforceMemoryLimit();
});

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
    settings.init(app.getPath('userData'));
    registerPages();
    setupMenu();
    createWindow();
    setInterval(enforceMemoryLimit, MEMORY_CHECK_MS);
    updater.init(() => win, (status) => {
      lastUpdateStatus = status;
      win?.webContents.send('update:status', status);
    });
  });

  app.on('window-all-closed', () => app.quit());
}
