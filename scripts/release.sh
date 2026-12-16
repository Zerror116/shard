#!/bin/bash
# Выпуск новой версии Shard с мака: собирает установщик и выкладывает его на GitHub.
# Использование: npm run release 0.3.0 "Что нового"
set -e
cd "$(dirname "$0")/.."
VERSION="$1"
NOTES="${2:-Обновление Shard $1}"
if [ -z "$VERSION" ]; then echo "Укажи версию: npm run release 0.3.0 \"Что нового\""; exit 1; fi

npm version "$VERSION" --no-git-tag-version --allow-same-version
rm -rf dist
npx electron-builder --win --x64
git add -A
git commit -m "Версия $VERSION"
git push
gh release create "v$VERSION" "dist/Shard-Setup-$VERSION.exe" "dist/Shard-Setup-$VERSION.exe.blockmap" dist/latest.yml \
  --title "Shard $VERSION" --notes "$NOTES"
echo "Готово: Shard $VERSION выложен. ПК обновится при следующем запуске браузера."
