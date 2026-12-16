#!/bin/bash
# Собирает красивый установщик dist/Shard-Setup.exe вокруг dist/Shard-Update-<версия>.exe.
# Перед этим должен отработать electron-builder (он же скачивает компилятор NSIS).
# Использование: bash scripts/build-setup.sh 0.3.6
set -e
cd "$(dirname "$0")/.."
VERSION="$1"
INNER="$PWD/dist/Shard-Update-$VERSION.exe"
OUT="$PWD/dist/Shard-Setup.exe"
[ -f "$INNER" ] || { echo "Нет $INNER — сначала собери electron-builder"; exit 1; }

MAKENSIS=$(find ~/Library/Caches/electron-builder -name makensis -path "*/mac/*" -type f | head -1)
[ -n "$MAKENSIS" ] || { echo "Не найден makensis в кэше electron-builder"; exit 1; }
export NSISDIR="$(dirname "$(dirname "$MAKENSIS")")"

# -WX: любое предупреждение = ошибка. LC_ALL нужен makensis на маке для чтения UTF-8.
cd build/setup
LC_ALL=en_US.UTF-8 "$MAKENSIS" -V2 -WX "-DVERSION=$VERSION" "-DINNER=$INNER" "-DOUTFILE=$OUT" setup.nsi
echo "Собран $OUT"
