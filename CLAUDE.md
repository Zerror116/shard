# Shard

Браузер на Electron для Windows, разработка на маке. Подробности — README.md.

## Команды
- Запуск на маке: `npm start`
- Сборка установщика: `npm run build:win`
- Проверка установщика: `python3 -I scripts/check-installer.py dist/Shard-Setup-X.Y.Z.exe`
- Выпуск: `npm run release X.Y.Z "Что нового"` (сам проверяет установщик)

## Правила
- Исправления установщика и обновлений выпускать только после проверки с мака: check-installer.py, вычитать шаблоны NSIS в node_modules/app-builder-lib/templates/nsis — потому что Windows под рукой нет и каждая непроверенная догадка превращается в новую ошибку у пользователя на ПК.
- У тихого установщика (Shard-Update) и файла удаления один значок (build/icon.ico), иначе файл удаления при сборке на маке получается битым. У Shard-Setup.exe свой значок build/setup/setup.ico — у него нет файла удаления.
- В NSIS функции Windows со строками вызывать с «W» на конце (shell32::ShellExecuteExW), потому что shell32 отдаёт ShellExecuteEx без буквы как ANSI-версию и путь «E:\…» превращается в «E».
