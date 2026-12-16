#!/usr/bin/env python3
"""Проверяет целостность установщика Shard и файла удаления внутри него.

Windows при запуске NSIS-файла сверяет контрольную сумму (CRC32 данных с 512-го байта
до конца блока NSIS). Если она не сходится — «Installer integrity check has failed».
Сборка на маке может выдать битый файл удаления (если у установщика и удаления разные значки),
поэтому перед выпуском проверяем оба файла.

Использование: python3 scripts/check-installer.py dist/Shard-Update-X.Y.Z.exe
               python3 scripts/check-installer.py --plain dist/Shard-Setup.exe   (только CRC, без файла удаления)
Нужен 7-Zip: brew install sevenzip (команда 7zz).
"""
import os
import struct
import subprocess
import sys
import tempfile
import zlib

SIGNATURE = b"\xef\xbe\xad\xdeNullsoftInst"


def nsis_crc_ok(path):
    data = open(path, "rb").read()
    pos = data.find(SIGNATURE)
    if pos < 4:
        return False, "не найден блок NSIS"
    header = pos - 4
    total = struct.unpack("<I", data[header + 24:header + 28])[0]
    end = header + total
    stored = struct.unpack("<I", data[end - 4:end])[0]
    actual = zlib.crc32(data[512:end - 4]) & 0xFFFFFFFF
    return stored == actual, f"CRC {actual:08x}, ожидалось {stored:08x}"


def main():
    plain = "--plain" in sys.argv
    installer = [a for a in sys.argv[1:] if a != "--plain"][0]
    ok, info = nsis_crc_ok(installer)
    print(("OK    " if ok else "БИТЫЙ ") + os.path.basename(installer) + "  " + info)
    all_ok = ok
    if plain:
        return 0 if all_ok else 1

    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(["7zz", "x", "-y", "-o" + tmp, installer, "$R0/*"], check=True, stdout=subprocess.DEVNULL)
        uninstaller = os.path.join(tmp, "$R0", "Uninstall Shard.exe")
        if not os.path.exists(uninstaller):
            print("БИТЫЙ файл удаления не найден внутри установщика")
            return 1
        ok, info = nsis_crc_ok(uninstaller)
        print(("OK    " if ok else "БИТЫЙ ") + "Uninstall Shard.exe  " + info)
        all_ok = all_ok and ok

    return 0 if all_ok else 1


if __name__ == "__main__":
    sys.exit(main())
