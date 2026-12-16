# Полное удаление сломанной установки Shard на Windows (если обычное удаление не работает).
# Модули и настройки (%APPDATA%\Shard) НЕ трогает.
# Запуск в PowerShell:  irm https://raw.githubusercontent.com/Zerror116/shard/main/scripts/cleanup-windows.ps1 | iex

$guid = 'cef3a29b-954a-5d3c-80cc-88a680e76ceb'   # ID установки Shard (com.zerror116.shard)
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)

Write-Host 'Закрываю Shard...'
Get-Process -Name 'Shard' -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Seconds 1

# Где Shard записан в реестре: «только для меня» (HKCU) и «для всех» (HKLM)
$roots = @('HKCU:\Software', 'HKLM:\Software', 'HKLM:\Software\WOW6432Node')
$entries = @()
foreach ($r in $roots) {
  $entries += Get-ChildItem "$r\Microsoft\Windows\CurrentVersion\Uninstall" -ErrorAction SilentlyContinue |
    Where-Object { $_.PSChildName -eq $guid -or (Get-ItemProperty $_.PSPath -ErrorAction SilentlyContinue).DisplayName -like 'Shard*' }
}

$dirs = @("$env:LOCALAPPDATA\Programs\shard", "$env:ProgramFiles\Shard")
foreach ($r in $roots) {
  $loc = (Get-ItemProperty "$r\$guid" -ErrorAction SilentlyContinue).InstallLocation
  if ($loc) { $dirs += $loc }
}

$needAdmin = $false
foreach ($d in ($dirs | Select-Object -Unique)) {
  # Удаляем только папку, которая называется Shard, чтобы случайно не снести что-то чужое
  if ((Test-Path $d) -and ((Split-Path $d -Leaf) -ieq 'shard')) {
    if ($d -like "$env:ProgramFiles*" -and -not $isAdmin) { $needAdmin = $true; continue }
    Write-Host "Удаляю $d"
    Remove-Item $d -Recurse -Force -ErrorAction SilentlyContinue
  }
}

Write-Host 'Убираю записи из «Установленных приложений»...'
foreach ($e in $entries) {
  if ($e.PSPath -like '*HKEY_LOCAL_MACHINE*' -and -not $isAdmin) { $needAdmin = $true; continue }
  Remove-Item $e.PSPath -Recurse -Force -ErrorAction SilentlyContinue
}
foreach ($r in $roots) {
  if ($r -like 'HKLM*' -and -not $isAdmin) { if (Test-Path "$r\$guid") { $needAdmin = $true }; continue }
  Remove-Item "$r\$guid" -Recurse -Force -ErrorAction SilentlyContinue
}

Write-Host 'Убираю ярлыки и скачанные обновления...'
Remove-Item "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Shard.lnk" -Force -ErrorAction SilentlyContinue
Remove-Item "$([Environment]::GetFolderPath('Desktop'))\Shard.lnk" -Force -ErrorAction SilentlyContinue
Remove-Item "$env:LOCALAPPDATA\shard-updater" -Recurse -Force -ErrorAction SilentlyContinue

$left = $dirs | Select-Object -Unique | Where-Object { (Test-Path $_) -and ((Split-Path $_ -Leaf) -ieq 'shard') }
if ($needAdmin) {
  Write-Host 'Найдена установка «для всех пользователей». Открой PowerShell от имени администратора и запусти команду ещё раз.' -ForegroundColor Yellow
} elseif ($left) {
  Write-Host "Не удалось удалить: $left. Перезагрузи ПК и запусти команду ещё раз." -ForegroundColor Yellow
} else {
  Write-Host 'Готово: Shard удалён. Модули сохранены.' -ForegroundColor Green
}
