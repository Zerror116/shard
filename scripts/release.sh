#!/bin/bash
# Выпуск новой версии Shard с мака: собирает установщики, проверяет их и выкладывает на GitHub.
#   Shard-Setup.exe          — красивый установщик для первой установки (ссылка всегда на последнюю версию)
#   Shard-Update-X.Y.Z.exe   — тихий установщик, его скачивают обновления (указан в latest.yml)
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

# Красивый установщик для первой установки
bash scripts/build-setup.sh "$VERSION"

# Не выкладываем битые установщики
python3 -I scripts/check-installer.py "dist/Shard-Update-$VERSION.exe"
python3 -I scripts/check-installer.py --plain dist/Shard-Setup.exe

git add -A
git commit -m "Версия $VERSION"
git push
gh release create "v$VERSION" dist/Shard-Setup.exe "dist/Shard-Update-$VERSION.exe" "dist/Shard-Update-$VERSION.exe.blockmap" dist/latest.yml \
  --title "Shard $VERSION" --notes "$(printf '%s\n\n%s\n\n%s' \
    "**Скачать: [Shard-Setup.exe](https://github.com/Zerror116/shard/releases/latest/download/Shard-Setup.exe)** — установщик." \
    "Файл \`Shard-Update-…exe\` нужен для автообновления, запускать его вручную не нужно." \
    "$NOTES")"
echo "Готово: Shard $VERSION выложен. ПК обновится при следующем запуске браузера."
