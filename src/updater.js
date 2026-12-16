// Автообновление: берёт новые версии из GitHub Releases (Zerror116/shard).
// Работает только в установленной версии (не при `npm start`).
const { app, dialog } = require('electron');
const { autoUpdater } = require('electron-updater');

let getWin = () => null;
let report = () => {};
let manual = false;

function init(windowGetter, statusReporter) {
  getWin = windowGetter;
  report = statusReporter;
  if (!app.isPackaged) return;

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('checking-for-update', () => report('Проверяю обновления…'));
  autoUpdater.on('update-not-available', () => {
    report('');
    if (manual) dialog.showMessageBox(getWin(), { message: `У тебя последняя версия (${app.getVersion()}).` });
    manual = false;
  });
  autoUpdater.on('update-available', (info) => report(`Скачиваю версию ${info.version}…`));
  autoUpdater.on('download-progress', (p) => report(`Обновление: ${Math.round(p.percent)}%`));
  autoUpdater.on('error', (err) => {
    report('');
    if (manual) dialog.showMessageBox(getWin(), { type: 'error', message: 'Не удалось проверить обновления', detail: String(err?.message || err) });
    manual = false;
  });
  autoUpdater.on('update-downloaded', async (info) => {
    report(`Версия ${info.version} готова`);
    manual = false;
    const { response } = await dialog.showMessageBox(getWin(), {
      type: 'info',
      buttons: ['Перезапустить сейчас', 'Позже'],
      defaultId: 0,
      message: `Скачана новая версия Shard ${info.version}`,
      detail: 'Перезапустить браузер и установить её? Если выбрать «Позже», обновление поставится при следующем закрытии.',
    });
    if (response === 0) autoUpdater.quitAndInstall();
  });

  check(false);
  setInterval(() => check(false), 4 * 60 * 60 * 1000); // каждые 4 часа
}

function check(isManual) {
  if (!app.isPackaged) {
    if (isManual) dialog.showMessageBox(getWin(), { message: 'Обновления работают только в установленной версии Shard.' });
    return;
  }
  manual = isManual;
  autoUpdater.checkForUpdates().catch(() => {});
}

module.exports = { init, check };
