#!/bin/bash
# Выпуск новой версии Shard с мака: собирает установщик, проверяет его и выкладывает на GitHub.
# Использование: npm run release 0.3.5 "Что нового"
set -e
cd "$(dirname "$0")/.."
VERSION="$1"
NOTES="${2:-Обновление Shard $1}"
if [ -z "$VERSION" ]; then echo "Укажи версию: npm run release 0.3.5 \"Что нового\""; exit 1; fi

# Защита: такой релиз уже есть
if gh release view "v$VERSION" >/dev/null 2>&1; then
  echo "Версия $VERSION уже выпущена. Возьми номер больше."; exit 1
fi
# Защита: номер должен быть больше последнего выпущенного, иначе ПК его не увидит
LATEST=$(gh release view --json tagName -q .tagName 2>/dev/null | sed 's/^v//')
if [ -n "$LATEST" ] && [ "$(printf '%s\n%s\n' "$LATEST" "$VERSION" | sort -V | tail -1)" != "$VERSION" ]; then
  echo "Версия $VERSION меньше последней выпущенной ($LATEST). Возьми номер больше."; exit 1
fi

npm version "$VERSION" --no-git-tag-version --allow-same-version
rm -rf dist
npx electron-builder --win --x64

# Не выкладываем битый установщик
python3 -I scripts/check-installer.py "dist/Shard-Setup-$VERSION.exe"

git add -A
git commit -m "Версия $VERSION"
git push
gh release create "v$VERSION" "dist/Shard-Setup-$VERSION.exe" "dist/Shard-Setup-$VERSION.exe.blockmap" dist/latest.yml \
  --title "Shard $VERSION" --notes "$NOTES"
echo "Готово: Shard $VERSION выложен. ПК обновится при следующем запуске браузера."
