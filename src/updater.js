// Автообновление: берёт новые версии из GitHub Releases (Zerror116/shard).
// Проверяет при запуске, скачивает в фоне и показывает кнопку «Перезапустить и обновить».
// Если кнопку не нажать — обновление поставится при закрытии браузера.
// Работает только в установленной версии (не при `npm start`).
const fs = require('fs');
const path = require('path');
const { app, dialog, BrowserWindow } = require('electron');
const { autoUpdater } = require('electron-updater');

// Журнал обновлений: %APPDATA%\Shard\logs\updater.log (рядом с installer.log от установщика)
function fileLogger() {
  const file = path.join(app.getPath('logs'), 'updater.log');
  const write = (level) => (...args) => {
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      if (fs.existsSync(file) && fs.statSync(file).size > 1024 * 1024) fs.rmSync(file); // не даём расти бесконечно
      fs.appendFileSync(file, `${new Date().toISOString()} [${app.getVersion()}] ${level} ${args.map(String).join(' ')}\n`);
    } catch { /* журнал не должен ломать браузер */ }
  };
  return { info: write('INFO'), warn: write('WARN'), error: write('ERROR'), debug: () => {} };
}

let getWin = () => null;
let report = () => {};
let manual = false;
let ready = false;

function init(windowGetter, statusReporter) {
  getWin = windowGetter;
  report = statusReporter; // report({ text, ready })
  if (!app.isPackaged) return;

  autoUpdater.logger = fileLogger();
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('update-not-available', () => {
    report({ text: '' });
    if (manual) dialog.showMessageBox(getWin(), { message: `У тебя последняя версия (${app.getVersion()}).` });
    manual = false;
  });
  // Тексты на панели короткие, подробности — во всплывающей подсказке
  let version = '';
  autoUpdater.on('update-available', (info) => {
    version = info.version;
    report({ text: 'Обновление…', title: `Доступен Shard ${version} — скачиваю в фоне` });
  });
  autoUpdater.on('download-progress', (p) => report({ text: `Обновление ${Math.round(p.percent)}%`, title: `Скачиваю Shard ${version}` }));
  autoUpdater.on('error', (err) => {
    report({ text: '' });
    if (manual) dialog.showMessageBox(getWin(), { type: 'error', message: 'Не удалось проверить обновления', detail: String(err?.message || err) });
    manual = false;
  });
  autoUpdater.on('update-downloaded', (info) => {
    ready = true;
    manual = false;
    report({ text: 'Перезапустить', title: `Shard ${info.version} скачан. Нажми — Shard закроется, обновится и откроется сам`, ready: true });
  });

  check(false);
}

function check(isManual) {
  if (!app.isPackaged) {
    if (isManual) dialog.showMessageBox(getWin(), { message: 'Обновления работают только в установленной версии Shard.' });
    return;
  }
  if (ready) return install();
  manual = isManual;
  autoUpdater.checkForUpdates().catch(() => {});
}

// Тихая установка и запуск новой версии.
// Показываем, что идёт обновление, потом закрываем все окна и выходим:
// установщик дождётся завершения процессов Shard, поставит новую версию и запустит её.
let installing = false;
function install() {
  if (!ready || installing) return;
  installing = true;
  report({ text: 'Обновляю…', title: 'Shard закроется, обновится и откроется сам' });
  setTimeout(() => {
    app.removeAllListeners('window-all-closed');
    for (const w of BrowserWindow.getAllWindows()) w.destroy();
    autoUpdater.quitAndInstall(true, true);
  }, 800);
}

module.exports = { init, check, install };
