# Полное удаление сломанной установки Shard на Windows (если обычное удаление не работает).
# Модули и настройки (%APPDATA%\Shard) НЕ трогает.
# Запуск в PowerShell:  irm https://raw.githubusercontent.com/Zerror116/shard/main/scripts/cleanup-windows.ps1 | iex

$guid = 'cef3a29b-954a-5d3c-80cc-88a680e76ceb'   # ID установки Shard (com.zerror116.shard)
$installKey = "HKCU:\Software\$guid"
$uninstallKey = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\$guid"

Write-Host 'Закрываю Shard...'
Get-Process -Name 'Shard' -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Seconds 1

# Папки, где может стоять Shard: стандартная и та, что записана в реестре
$dirs = @("$env:LOCALAPPDATA\Programs\shard")
$saved = (Get-ItemProperty $installKey -ErrorAction SilentlyContinue).InstallLocation
if ($saved) { $dirs += $saved }

foreach ($d in ($dirs | Select-Object -Unique)) {
  # Удаляем только папку, которая называется Shard, чтобы случайно не снести что-то чужое
  if ((Test-Path $d) -and ((Split-Path $d -Leaf) -ieq 'shard')) {
    Write-Host "Удаляю $d"
    Remove-Item $d -Recurse -Force -ErrorAction SilentlyContinue
  }
}

Write-Host 'Убираю записи из «Установленных приложений»...'
Remove-Item $uninstallKey -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item $installKey -Recurse -Force -ErrorAction SilentlyContinue
Get-ChildItem 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall' -ErrorAction SilentlyContinue |
  Where-Object { (Get-ItemProperty $_.PSPath -ErrorAction SilentlyContinue).DisplayName -like 'Shard*' } |
  Remove-Item -Recurse -Force -ErrorAction SilentlyContinue

Write-Host 'Убираю ярлыки и скачанные обновления...'
Remove-Item "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Shard.lnk" -Force -ErrorAction SilentlyContinue
Remove-Item "$([Environment]::GetFolderPath('Desktop'))\Shard.lnk" -Force -ErrorAction SilentlyContinue
Remove-Item "$env:LOCALAPPDATA\shard-updater" -Recurse -Force -ErrorAction SilentlyContinue

$left = $dirs | Where-Object { (Test-Path $_) -and ((Split-Path $_ -Leaf) -ieq 'shard') }
if ($left) {
  Write-Host "Не удалось удалить: $left. Перезагрузи ПК и запусти команду ещё раз." -ForegroundColor Yellow
} else {
  Write-Host 'Готово: Shard удалён. Модули сохранены.' -ForegroundColor Green
}
