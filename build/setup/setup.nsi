; Установщик Shard: тёмное окно в стиле браузера.
;
; Внутри лежит обычный установщик electron-builder (он же скачивается при обновлениях).
; Это окно запускает его тихо, показывает прогресс и открывает Shard.
; Макет — mockup.html рядом.
;
; Сборка (делает scripts/release.sh):
;   makensis -DVERSION=0.3.6 -DINNER=/путь/Shard-Update-0.3.6.exe -DOUTFILE=/путь/Shard-Setup.exe setup.nsi

Unicode true
ManifestDPIAware true
RequestExecutionLevel user
SetCompress off ; внутренний установщик уже сжат, повторное сжатие только замедлит
XPStyle on

!include LogicLib.nsh
!include nsDialogs.nsh
!include WinMessages.nsh
!include FileFunc.nsh

!define APP_GUID "cef3a29b-954a-5d3c-80cc-88a680e76ceb" ; ID установки Shard (com.zerror116.shard)
!define WIN_W 520 ; размер окна в пикселях при масштабе 100%
!define WIN_H 400

Name "Shard"
Caption "Установка Shard"
OutFile "${OUTFILE}"
Icon "setup.ico" ; свой значок установщика (у приложения — build/icon.ico)
BrandingText " "
ShowInstDetails nevershow

LoadLanguageFile "${NSISDIR}/Contrib/Language files/Russian.nlf"
VIProductVersion "${VERSION}.0"
VIAddVersionKey /LANG=${LANG_RUSSIAN} "ProductName" "Shard"
VIAddVersionKey /LANG=${LANG_RUSSIAN} "FileDescription" "Установка Shard"
VIAddVersionKey /LANG=${LANG_RUSSIAN} "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=${LANG_RUSSIAN} "ProductVersion" "${VERSION}"
VIAddVersionKey /LANG=${LANG_RUSSIAN} "LegalCopyright" "Zerror116"

Var Scale     ; масштаб экрана в процентах (100, 125, 150…)
Var CW        ; ширина и высота содержимого окна в пикселях
Var CH
Var Dialog
Var LogoImg
Var Btn
Var Fill      ; полоска прогресса: заполненная часть
Var Rest      ; и незаполненная
Var Status    ; строка состояния
Var TrackX
Var TrackY
Var TrackW
Var TrackH
Var Progress  ; 0…1000
Var State     ; idle / running / done
Var Proc      ; процесс внутреннего установщика
Var DoneTicks
Var ShardExe
Var InstPath  ; куда ставить Shard
Var PathLabel
Var FolderLink
Var FontTitle
Var FontSub
Var FontBtn
Var FontStatus
Var FontSmall
Var FontLink

; OUT = BASE * Scale / 100
!macro Scaled OUT BASE
  IntOp ${OUT} ${BASE} * $Scale
  IntOp ${OUT} ${OUT} / 100
!macroend

; Подпись по центру окна
!macro CenteredLabel OUT Y H TEXT FONT COLOR
  ${NSD_CreateLabel} 0 ${Y} $CW ${H} "${TEXT}"
  Pop ${OUT}
  ${NSD_AddStyle} ${OUT} ${SS_CENTER}
  SendMessage ${OUT} ${WM_SETFONT} ${FONT} 1
  SetCtlColors ${OUT} "${COLOR}" "1e1f24"
!macroend

Page custom PageCreate PageLeave

; NSIS требует хотя бы один раздел; вся работа идёт на странице, поэтому он пустой
!pragma warning disable 8000
Section
SectionEnd

Function .onInit
  InitPluginsDir
  StrCpy $State "idle"
  ; масштаб экрана (DPI / 96)
  System::Call 'user32::GetDC(p 0) p .r0'
  System::Call 'gdi32::GetDeviceCaps(p r0, i 88) i .r1'
  System::Call 'user32::ReleaseDC(p 0, p r0)'
  IntOp $Scale $1 * 100
  IntOp $Scale $Scale / 96
  ${If} $Scale < 100
    StrCpy $Scale 100
  ${EndIf}
  ; папка: там, где Shard уже стоит, иначе обычное место программ пользователя
  ReadRegStr $InstPath HKCU "Software\${APP_GUID}" "InstallLocation"
  ${If} $InstPath == ""
    StrCpy $InstPath "$LOCALAPPDATA\Programs\Shard"
  ${EndIf}
FunctionEnd

Function .onGUIInit
  ; размер окна: содержимое WIN_W x WIN_H плюс рамка и заголовок
  !insertmacro Scaled $0 ${WIN_W}
  !insertmacro Scaled $1 ${WIN_H}
  System::Call '*(i 0, i 0, i r0, i r1) p .r2'
  System::Call 'user32::GetWindowLong(p $HWNDPARENT, i -16) i .r3'
  System::Call 'user32::GetWindowLong(p $HWNDPARENT, i -20) i .r4'
  System::Call 'user32::AdjustWindowRectEx(p r2, i r3, i 0, i r4)'
  System::Call '*$2(i .r5, i .r6, i .r7, i .r8)'
  System::Free $2
  IntOp $7 $7 - $5
  IntOp $8 $8 - $6
  ; по центру экрана
  System::Call 'user32::GetSystemMetrics(i 0) i .r5'
  System::Call 'user32::GetSystemMetrics(i 1) i .r6'
  IntOp $5 $5 - $7
  IntOp $5 $5 / 2
  IntOp $6 $6 - $8
  IntOp $6 $6 / 2
  System::Call 'user32::SetWindowPos(p $HWNDPARENT, p 0, i r5, i r6, i r7, i r8, i 0x14)'

  ; тёмный заголовок окна (Windows 10 2004+ и 11), на Windows 11 — цвет как у окна
  System::Call '*(i 1) p .r9'
  System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 20, p r9, i 4)'
  System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 19, p r9, i 4)'
  System::Call '*$9(i 0x00241F1E)'
  System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 35, p r9, i 4)'
  System::Call '*$9(i 0x00EEE8E8)'
  System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 36, p r9, i 4)'
  System::Call '*$9(i 0x003E3635)'
  System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 34, p r9, i 4)'
  System::Free $9
FunctionEnd

; Не закрывать окно, пока идёт установка
Function .onUserAbort
  ${If} $State == "running"
    Abort
  ${EndIf}
FunctionEnd

Function PageCreate
  ; прячем стандартные кнопки и подписи NSIS: страница занимает всё окно
  StrCpy $0 0
  ${Do}
    FindWindow $0 "" "" $HWNDPARENT $0
    ${If} $0 = 0
      ${Break}
    ${EndIf}
    System::Call 'user32::GetDlgCtrlID(p r0) i .r1'
    ${If} $1 <> 1018
      ShowWindow $0 ${SW_HIDE}
    ${EndIf}
  ${Loop}
  GetDlgItem $0 $HWNDPARENT 1 ; «Далее» — выключаем, чтобы Enter не закрыл установщик
  EnableWindow $0 0

  System::Call '*(i, i, i, i) p .r2'
  System::Call 'user32::GetClientRect(p $HWNDPARENT, p r2)'
  System::Call '*$2(i, i, i .r3, i .r4)'
  System::Free $2
  StrCpy $CW $3
  StrCpy $CH $4
  GetDlgItem $0 $HWNDPARENT 1018
  System::Call 'user32::SetWindowPos(p r0, p 0, i 0, i 0, i r3, i r4, i 0x14)'

  nsDialogs::Create 1018
  Pop $Dialog
  ${If} $Dialog == error
    Abort
  ${EndIf}
  SetCtlColors $Dialog "e8e8ee" "1e1f24"

  CreateFont $FontTitle "Segoe UI" 22 700
  CreateFont $FontSub "Segoe UI" 11 400
  CreateFont $FontBtn "Segoe UI" 11 600
  CreateFont $FontStatus "Segoe UI" 10 400
  CreateFont $FontSmall "Segoe UI" 8 400
  CreateFont $FontLink "Segoe UI" 9 400 /UNDERLINE

  ; логотип: картинка под ближайший масштаб экрана
  SetOutPath $PLUGINSDIR
  File "logo-100.bmp"
  File "logo-125.bmp"
  File "logo-150.bmp"
  File "logo-175.bmp"
  File "logo-200.bmp"
  ${If} $Scale >= 188
    StrCpy $0 200
  ${ElseIf} $Scale >= 163
    StrCpy $0 175
  ${ElseIf} $Scale >= 138
    StrCpy $0 150
  ${ElseIf} $Scale >= 113
    StrCpy $0 125
  ${Else}
    StrCpy $0 100
  ${EndIf}
  IntOp $1 96 * $0 ; размер картинки = 96 * масштаб
  IntOp $1 $1 / 100
  IntOp $2 $CW - $1
  IntOp $2 $2 / 2
  !insertmacro Scaled $3 34
  ${NSD_CreateBitmap} $2 $3 $1 $1 ""
  Pop $4
  ${NSD_SetImage} $4 "$PLUGINSDIR\logo-$0.bmp" $LogoImg

  !insertmacro Scaled $3 138
  !insertmacro Scaled $4 44
  !insertmacro CenteredLabel $0 $3 $4 "Shard" $FontTitle "e8e8ee"
  !insertmacro Scaled $3 184
  !insertmacro Scaled $4 24
  !insertmacro CenteredLabel $0 $3 $4 "Браузер, который ты собираешь сам" $FontSub "9a9aa6"

  ; кнопка «Установить»: фиолетовая плашка со скруглёнными углами
  !insertmacro Scaled $1 220
  !insertmacro Scaled $2 46
  IntOp $3 $CW - $1
  IntOp $3 $3 / 2
  !insertmacro Scaled $4 244
  ${NSD_CreateLabel} $3 $4 $1 $2 "Установить"
  Pop $Btn
  ${NSD_AddStyle} $Btn ${SS_CENTER} ; флаги по одному: макрос не понимает «|»
  ${NSD_AddStyle} $Btn ${SS_CENTERIMAGE}
  SendMessage $Btn ${WM_SETFONT} $FontBtn 1
  SetCtlColors $Btn "ffffff" "7c5cff"
  IntOp $1 $1 + 1
  IntOp $2 $2 + 1
  !insertmacro Scaled $5 20
  System::Call 'gdi32::CreateRoundRectRgn(i 0, i 0, i r1, i r2, i r5, i r5) p .r6'
  System::Call 'user32::SetWindowRgn(p $Btn, p r6, i 1)'
  ${NSD_OnClick} $Btn OnInstall

  ; полоска прогресса (пока скрыта)
  !insertmacro Scaled $TrackW 340
  !insertmacro Scaled $TrackH 6
  !insertmacro Scaled $TrackY 264
  IntOp $TrackX $CW - $TrackW
  IntOp $TrackX $TrackX / 2
  ${NSD_CreateLabel} $TrackX $TrackY 1 $TrackH ""
  Pop $Fill
  SetCtlColors $Fill "7c5cff" "7c5cff"
  ShowWindow $Fill ${SW_HIDE}
  ${NSD_CreateLabel} $TrackX $TrackY $TrackW $TrackH ""
  Pop $Rest
  SetCtlColors $Rest "2a2b32" "2a2b32"
  ShowWindow $Rest ${SW_HIDE}

  ; строка состояния (во время установки и при ошибке) и на её месте — путь к папке
  !insertmacro Scaled $3 304
  !insertmacro Scaled $4 22
  !insertmacro CenteredLabel $Status $3 $4 "" $FontStatus "9a9aa6"
  ShowWindow $Status ${SW_HIDE}
  !insertmacro Scaled $1 40
  IntOp $2 $CW - $1
  IntOp $2 $2 - $1
  ${NSD_CreateLabel} $1 $3 $2 $4 ""
  Pop $PathLabel
  ${NSD_AddStyle} $PathLabel ${SS_CENTER}
  ${NSD_AddStyle} $PathLabel ${SS_PATHELLIPSIS} ; длинный путь сокращается многоточием в середине
  SendMessage $PathLabel ${WM_SETFONT} $FontStatus 1
  SetCtlColors $PathLabel "9a9aa6" "1e1f24"
  Call UpdatePath

  ; ссылка «Изменить папку»
  !insertmacro Scaled $1 160
  IntOp $2 $CW - $1
  IntOp $2 $2 / 2
  !insertmacro Scaled $3 328
  !insertmacro Scaled $4 20
  ${NSD_CreateLabel} $2 $3 $1 $4 "Изменить папку"
  Pop $FolderLink
  ${NSD_AddStyle} $FolderLink ${SS_CENTER}
  SendMessage $FolderLink ${WM_SETFONT} $FontLink 1
  SetCtlColors $FolderLink "9d85ff" "1e1f24"
  ${NSD_OnClick} $FolderLink OnChangeFolder

  !insertmacro Scaled $3 16
  !insertmacro Scaled $4 18
  IntOp $3 $CH - $3
  IntOp $3 $3 - $4
  !insertmacro CenteredLabel $0 $3 $4 "Версия ${VERSION} · ставится только для тебя, без прав администратора" $FontSmall "5c5d68"

  nsDialogs::Show
  ${NSD_FreeImage} $LogoImg
FunctionEnd

; Кнопку «Далее» мы спрятали; на всякий случай со страницы никуда не уходим
Function PageLeave
  Abort
FunctionEnd

Function OnInstall
  Pop $0
  ${If} $State != "idle"
    Return
  ${EndIf}
  ; можно ли писать в выбранную папку (без прав администратора — не везде)
  ClearErrors
  CreateDirectory $InstPath
  FileOpen $0 "$InstPath\shard-write-test.tmp" w
  ${If} ${Errors}
    RMDir $InstPath ; только если пустая
    StrCpy $R9 "Нет доступа к этой папке — выбери другую."
    Call ShowError
    Return
  ${EndIf}
  FileClose $0
  Delete "$InstPath\shard-write-test.tmp"

  StrCpy $State "running"
  StrCpy $Progress 0
  ShowWindow $Btn ${SW_HIDE}
  ShowWindow $PathLabel ${SW_HIDE}
  ShowWindow $FolderLink ${SW_HIDE}
  SetCtlColors $Status "9a9aa6" "1e1f24"
  ${NSD_SetText} $Status "Подготовка…"
  ShowWindow $Status ${SW_SHOW}
  Call DrawProgress
  ShowWindow $Fill ${SW_SHOW}
  ShowWindow $Rest ${SW_SHOW}
  System::Call 'user32::UpdateWindow(p $Dialog)'

  ; достаём внутренний установщик и запускаем его тихо
  SetOutPath $PLUGINSDIR
  File "/oname=$PLUGINSDIR\shard-update.exe" "${INNER}"
  ; SHELLEXECUTEINFOW: SEE_MASK_NOCLOSEPROCESS (следить за процессом) | SEE_MASK_FLAG_NO_UI (ошибки покажем сами).
  ; /D= — папка установки, по правилам NSIS последним параметром и без кавычек.
  ; Функции со строками вызывать только с «W» на конце: shell32 отдаёт ShellExecuteEx без буквы
  ; как ANSI-версию, и она читает путь «E:\…» в юникоде как «E».
  System::Call '*(&l4, i 0x440, p $HWNDPARENT, w "open", w "$PLUGINSDIR\shard-update.exe", w "/S /D=$InstPath", p 0, i 0, p 0, p 0, p 0, p 0, i 0, p 0, p 0) p .r1'
  System::Call 'shell32::ShellExecuteExW(p r1) i .r2 ?e'
  Pop $3 ; код ошибки Windows
  ${If} $2 = 0
    System::Free $1
    StrCpy $R9 "Не удалось запустить установку (ошибка $3). Нажми «Повторить»."
    Call ShowFailed
    Return
  ${EndIf}
  System::Call '*$1(i, i, p, p, p, p, p, i, p, p, p, p, i, p, p .s)'
  Pop $Proc
  System::Free $1
  ${NSD_SetText} $Status "Устанавливаю…"
  ${NSD_CreateTimer} OnTick 40
FunctionEnd

Function OnTick
  ${If} $State == "running"
    System::Call 'kernel32::WaitForSingleObject(p $Proc, i 0) i .r0'
    ${If} $0 = 0
      ; установщик закончил
      System::Call 'kernel32::GetExitCodeProcess(p $Proc, *i .r1)'
      System::Call 'kernel32::CloseHandle(p $Proc)'
      StrCpy $ShardExe "$InstPath\Shard.exe"
      ${If} $1 = 0
      ${AndIf} ${FileExists} $ShardExe
        StrCpy $State "done"
        StrCpy $Progress 1000
        StrCpy $DoneTicks 0
        ${NSD_SetText} $Status "Готово — открываю Shard"
      ${Else}
        StrCpy $R9 "Не получилось установить (код $1). Нажми «Повторить»."
        Call ShowFailed
        Return
      ${EndIf}
    ${ElseIf} $0 <> 258 ; не WAIT_TIMEOUT — следить за процессом не получается
      StrCpy $R9 "Не удалось дождаться установки. Нажми «Повторить»."
      Call ShowFailed
      Return
    ${Else}
      ; честного процента тихий установщик не даёт — плавно ползём к 95%
      IntOp $0 950 - $Progress
      IntOp $0 $0 / 250
      ${If} $0 < 1
      ${AndIf} $Progress < 950
        StrCpy $0 1
      ${EndIf}
      IntOp $Progress $Progress + $0
    ${EndIf}
    Call DrawProgress
  ${ElseIf} $State == "done"
    IntOp $DoneTicks $DoneTicks + 1
    ${If} $DoneTicks = 15
      ${NSD_KillTimer} OnTick
      Exec '"$ShardExe"'
      SendMessage $HWNDPARENT ${WM_CLOSE} 0 0
    ${EndIf}
  ${EndIf}
FunctionEnd

; Перерисовать полоску по $Progress
Function DrawProgress
  IntOp $0 $TrackW * $Progress
  IntOp $0 $0 / 1000
  ${If} $0 < 1
    StrCpy $0 1
  ${EndIf}
  IntOp $1 $TrackW - $0
  IntOp $2 $TrackX + $0
  System::Call 'user32::SetWindowPos(p $Fill, p 0, i $TrackX, i $TrackY, i r0, i $TrackH, i 0x14)'
  System::Call 'user32::SetWindowPos(p $Rest, p 0, i r2, i $TrackY, i r1, i $TrackH, i 0x14)'
FunctionEnd

; Установка не удалась: текст в $R9, снова показываем кнопку
Function ShowFailed
  ${NSD_KillTimer} OnTick
  StrCpy $State "idle"
  ShowWindow $Fill ${SW_HIDE}
  ShowWindow $Rest ${SW_HIDE}
  ${NSD_SetText} $Btn "Повторить"
  ShowWindow $Btn ${SW_SHOW}
  Call ShowError
FunctionEnd

; Красный текст $R9 на месте пути к папке; папку можно сменить
Function ShowError
  ShowWindow $PathLabel ${SW_HIDE}
  SetCtlColors $Status "ff6b6b" "1e1f24"
  ${NSD_SetText} $Status $R9
  ShowWindow $Status ${SW_SHOW}
  ShowWindow $FolderLink ${SW_SHOW}
FunctionEnd

Function UpdatePath
  ${NSD_SetText} $PathLabel "Папка: $InstPath"
FunctionEnd

; «Изменить папку»: внутри выбранной папки ставим в подпапку Shard.
; Это важно: удаление Shard стирает свою папку целиком, и чужие файлы в ней пропали бы.
Function OnChangeFolder
  Pop $0
  ${If} $State != "idle"
    Return
  ${EndIf}
  nsDialogs::SelectFolderDialog "Куда установить Shard? Внутри появится папка Shard." "$InstPath"
  Pop $0
  ${If} $0 == "error"
  ${OrIf} $0 == ""
    Return
  ${EndIf}
  StrCpy $1 $0 1 -1 ; у корня диска путь кончается на «\» (E:\)
  ${If} $1 == "\"
    StrCpy $0 $0 -1
  ${EndIf}
  ${GetFileName} $0 $1
  ${If} $1 != "Shard" ; сравнение без учёта регистра
    StrCpy $0 "$0\Shard"
  ${EndIf}
  StrCpy $InstPath $0
  Call UpdatePath
  ShowWindow $Status ${SW_HIDE}
  ShowWindow $PathLabel ${SW_SHOW}
FunctionEnd
