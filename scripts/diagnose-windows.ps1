# Диагностика Shard на Windows: что установлено, что запущено, что писали журналы.
# Ничего не меняет, только показывает.
# Запуск в PowerShell:  irm https://raw.githubusercontent.com/Zerror116/shard/main/scripts/diagnose-windows.ps1 | iex

$guid = 'cef3a29b-954a-5d3c-80cc-88a680e76ceb'
Write-Host '=== Установки Shard ===' -ForegroundColor Cyan
foreach ($r in @('HKCU:\Software', 'HKLM:\Software', 'HKLM:\Software\WOW6432Node')) {
  Get-ChildItem "$r\Microsoft\Windows\CurrentVersion\Uninstall" -ErrorAction SilentlyContinue |
    ForEach-Object { Get-ItemProperty $_.PSPath -ErrorAction SilentlyContinue } |
    Where-Object { $_.PSChildName -eq $guid -or $_.DisplayName -like 'Shard*' } |
    ForEach-Object { Write-Host "$r : $($_.DisplayName) | версия $($_.DisplayVersion) | $($_.InstallLocation)" }
}

Write-Host '=== Запущенные процессы Shard ===' -ForegroundColor Cyan
$procs = Get-Process -Name 'Shard' -ErrorAction SilentlyContinue
if ($procs) { $procs | ForEach-Object { Write-Host "PID $($_.Id)  $($_.Path)" } } else { Write-Host 'нет' }

foreach ($log in @('installer.log', 'updater.log')) {
  Write-Host "=== $log (последние строки) ===" -ForegroundColor Cyan
  $p = "$env:APPDATA\Shard\logs\$log"
  if (Test-Path $p) { Get-Content $p -Tail 25 } else { Write-Host 'журнала нет' }
}
