; Shard: вместо стандартной проверки «закройте приложение».
; Ждём до 10 секунд, пока Shard закроется сам (после кнопки «Перезапустить и обновить»),
; если не закрылся — закрываем принудительно. Никаких окон пользователю.
!macro customCheckAppRunning
  StrCpy $R1 0
  shard_wait_loop:
    nsExec::Exec `"$SYSDIR\cmd.exe" /C "$SYSDIR\tasklist.exe" /FI "IMAGENAME eq ${APP_EXECUTABLE_FILENAME}" /NH | "$SYSDIR\find.exe" /I "${APP_EXECUTABLE_FILENAME}"`
    Pop $R0
    ${if} $R0 == 0
      ${if} $R1 < 20
        IntOp $R1 $R1 + 1
        Sleep 500
        Goto shard_wait_loop
      ${endif}
      nsExec::Exec `"$SYSDIR\taskkill.exe" /F /IM "${APP_EXECUTABLE_FILENAME}"`
      Pop $R0
      Sleep 1500
    ${endif}
!macroend
