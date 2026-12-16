; Дополнения к установщику Shard (electron-builder вставляет эти макросы в свой шаблон NSIS).
;
; Закрытие запущенного Shard НЕ переопределяем: стандартная проверка electron-builder
; сама ждёт, пока процессы из папки установки завершатся, и при необходимости их закрывает.

; Журнал установщика: %APPDATA%\Shard\logs\installer.log — чтобы понять, что пошло не так.
; Сообщения в журнале на английском: так их кодировка не зависит от языка Windows.
!macro shardLog TEXT
  Push $0
  CreateDirectory "$APPDATA\Shard\logs"
  FileOpen $0 "$APPDATA\Shard\logs\installer.log" a
  FileSeek $0 0 END
  FileWrite $0 "[${VERSION}] ${TEXT}$\r$\n"
  FileClose $0
  Pop $0
!macroend

!macro customInit
  !insertmacro shardLog "installer start: $CMDLINE"
!macroend

; Если старую версию не удалось удалить (файл занят антивирусом и т.п.),
; не прерываем обновление с ошибкой «Не удалось удалить старые файлы»,
; а ставим новую версию поверх: все файлы всё равно перезаписываются.
!macro shardUninstallCheck
  ${if} $R0 != 0
    !insertmacro shardLog "old version uninstall failed (code $R0), installing over it"
  ${else}
    !insertmacro shardLog "old version removed (or none installed)"
  ${endif}
  ClearErrors
!macroend

!macro customUnInstallCheck
  !insertmacro shardUninstallCheck
!macroend

!macro customUnInstallCheckCurrentUser
  !insertmacro shardUninstallCheck
!macroend

!macro customInstall
  !insertmacro shardLog "files installed to $INSTDIR"
!macroend
