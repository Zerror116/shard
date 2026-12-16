# Shard

Браузер, который собирается из модулей-«осколков». На движке Chromium (Electron).

## Запуск на маке (для разработки)

```bash
npm install
npm start
```

## Модули

Меню ⋮ → «Модули» (или Ctrl+Shift+M). Модуль — это:
- **скрипт страницы** — запускается сам на сайтах из списка «Где работает» (`*://*.youtube.com/*`, `*` — везде);
- **кнопка на панели** + **скрипт кнопки** — запускается на текущей странице по нажатию.

Хранятся в папке данных браузера: `%APPDATA%\Shard\modules` на Windows, `~/Library/Application Support/Shard/modules` на маке.
Каждый модуль — папка с `module.json`, `page.js`, `button.js`.

## Установщик для Windows

Скачать последнюю версию: https://github.com/Zerror116/shard/releases/latest/download/Shard-Setup.exe

Собрать на маке:
```bash
npm run build:win
```
Получается два файла в `dist/`:
- `Shard-Setup.exe` — установщик для людей: тёмное окно в стиле Shard с кнопкой «Установить» (`build/setup/setup.nsi`, макет — `build/setup/mockup.html`);
- `Shard-Update-<версия>.exe` — тихий установщик electron-builder: его запускает Shard-Setup.exe, и его же скачивают обновления.

Значок и картинки рисует `node scripts/make-art.js`.

## Выпуск обновления

Одна команда на маке:
```bash
npm run release 0.3.5 "Что нового"
```
Она поднимет версию, соберёт установщик, **проверит его целостность**, отправит код и выложит релиз на GitHub.
Номер версии должен быть больше последнего выпущенного, иначе скрипт остановится.

Установленный Shard при запуске видит новую версию, скачивает её в фоне и показывает на панели кнопку «Перезапустить и обновить».
После нажатия Shard закрывается, тихо ставит обновление и открывается сам. Если кнопку не нажать, обновится при закрытии.

Для проверки установщика нужен 7-Zip: `brew install sevenzip`.

## Важно про значок

У установщика и файла удаления должен быть **один и тот же значок** (`build/icon.ico`).
При сборке на маке electron-builder собирает файл удаления упрощённо и не подменяет значок,
поэтому при разных значках файл удаления получается битым («Installer integrity check has failed»).
`scripts/check-installer.py` ловит это перед выпуском.

## Если на Windows что-то сломалось

Команды для PowerShell на ПК:
- что установлено и что пишут журналы (ничего не меняет):
  ```
  irm https://raw.githubusercontent.com/Zerror116/shard/main/scripts/diagnose-windows.ps1 | iex
  ```
- полностью удалить сломанный Shard (модули сохраняются):
  ```
  irm https://raw.githubusercontent.com/Zerror116/shard/main/scripts/cleanup-windows.ps1 | iex
  ```

Журналы на ПК: `%APPDATA%\Shard\logs\installer.log` (установщик) и `updater.log` (обновления).
