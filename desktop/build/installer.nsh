; Прозорецът на инсталатора: един екран с картина, папка, отметка за икона и един бутон; после напредък и „Играй“.
; Размерите са в пиксели при 96 dpi. Картините се рисуват от tools/installer-art.cjs.
!define Z_BG 0A0808
!define Z_INK F6E8C8
!define Z_DIM B9A788
!ifndef BUILD_UNINSTALLER
  !include nsDialogs.nsh
  !include FileFunc.nsh
  !include WinMessages.nsh
  !define MUI_CUSTOMFUNCTION_GUIINIT zGuiInit
  Var zFont
  Var zFontSmall
  Var zPath
  Var zSpace
  Var zIcon
  Var zNoIcon
  Var zBmpInstall
  Var zBmpPlay
  Var zBmpChange
!endif

!macro zPlace ID X Y W H
  GetDlgItem $0 $HWNDPARENT ${ID}
  System::Call 'user32::SetWindowPos(p r0, p 0, i ${X}, i ${Y}, i ${W}, i ${H}, i 0x14)'
!macroend
!macro zHide ID
  GetDlgItem $0 $HWNDPARENT ${ID}
  ShowWindow $0 ${SW_HIDE}
!macroend
; Без темата на Windows, за да важат нашите цветове.
!macro zPlain HWND FG BG
  System::Call 'uxtheme::SetWindowTheme(p ${HWND}, w " ", w " ")'
  SetCtlColors ${HWND} ${FG} ${BG}
!macroend
!macro zBig TEXT BMP
  GetDlgItem $0 $HWNDPARENT 1
  SendMessage $0 ${WM_SETTEXT} 0 "STR:${TEXT}"
  SendMessage $0 ${BM_SETIMAGE} 0 ${BMP}
  ShowWindow $0 ${SW_SHOW}
  EnableWindow $0 1
  SendMessage $HWNDPARENT ${WM_NEXTDLGCTL} $0 1
!macroend

!macro customHeader
  !ifndef BUILD_UNINSTALLER
    AutoCloseWindow true
    !insertmacro GetParent
    !insertmacro GetFileName
    !insertmacro GetRoot
    !insertmacro DriveSpace

    Function zGuiInit
      InitPluginsDir
      File "/oname=$PLUGINSDIR\banner.bmp" "${BUILD_RESOURCES_DIR}\banner.bmp"
      File "/oname=$PLUGINSDIR\b-install.bmp" "${BUILD_RESOURCES_DIR}\b-install.bmp"
      File "/oname=$PLUGINSDIR\b-change.bmp" "${BUILD_RESOURCES_DIR}\b-change.bmp"
      File "/oname=$PLUGINSDIR\b-play.bmp" "${BUILD_RESOURCES_DIR}\b-play.bmp"
      CreateFont $zFont "Segoe UI" 10 400
      CreateFont $zFontSmall "Segoe UI" 9 400
      System::Call 'user32::LoadImageW(p 0, w "$PLUGINSDIR\banner.bmp", i 0, i 0, i 0, i 0x10) p .r1'
      System::Call 'user32::LoadImageW(p 0, w "$PLUGINSDIR\b-install.bmp", i 0, i 0, i 0, i 0x10) p .r2'
      System::Call 'user32::LoadImageW(p 0, w "$PLUGINSDIR\b-play.bmp", i 0, i 0, i 0, i 0x10) p .r3'
      System::Call 'user32::LoadImageW(p 0, w "$PLUGINSDIR\b-change.bmp", i 0, i 0, i 0, i 0x10) p .r4'
      StrCpy $zBmpChange $4
      System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 20, *i 1, i 4)' ; тъмна горна лента, където Windows я има
      StrCpy $zBmpInstall $2
      StrCpy $zBmpPlay $3
      ; прозорец с вътрешност 560 × 400, в средата на екрана
      System::Call '*(i 0, i 0, i 560, i 400) p .r4'
      System::Call 'user32::GetWindowLongW(p $HWNDPARENT, i -16) i .r5'
      System::Call 'user32::AdjustWindowRect(p r4, i r5, i 0)'
      System::Call '*$4(i .r6, i .r7, i .r8, i .r9)'
      System::Free $4
      IntOp $8 $8 - $6
      IntOp $9 $9 - $7
      System::Call 'user32::GetSystemMetrics(i 0) i .r6'
      System::Call 'user32::GetSystemMetrics(i 1) i .r7'
      IntOp $6 $6 - $8
      IntOp $6 $6 / 2
      IntOp $7 $7 - $9
      IntOp $7 $7 / 2
      System::Call 'user32::SetWindowPos(p $HWNDPARENT, p 0, i r6, i r7, i r8, i r9, i 0x4)'
      SetCtlColors $HWNDPARENT ${Z_INK} ${Z_BG}
      !insertmacro zHide 2
      !insertmacro zHide 3
      !insertmacro zHide 1028
      !insertmacro zHide 1256
      !insertmacro zHide 1034
      !insertmacro zHide 1035
      !insertmacro zHide 1036
      !insertmacro zHide 1037
      !insertmacro zHide 1038
      !insertmacro zHide 1039
      !insertmacro zHide 1045
      !insertmacro zHide 1046
      !insertmacro zPlace 1018 0 190 560 136
      !insertmacro zPlace 1 150 328 260 52
      GetDlgItem $0 $HWNDPARENT 1
      System::Call 'uxtheme::SetWindowTheme(p r0, w " ", w " ")'
      System::Call 'user32::GetWindowLongW(p r0, i -16) i .r5'
      IntOp $5 $5 | 0x8080 ; BS_BITMAP | BS_FLAT; надписът остава за екранните четци
      System::Call 'user32::SetWindowLongW(p r0, i -16, i r5)'
      System::Call 'user32::CreateWindowExW(i 0, w "STATIC", w "", i 0x5000000E, i 0, i 0, i 560, i 190, p $HWNDPARENT, p 0, p 0, p 0) p .r0'
      SendMessage $0 0x172 0 $1
    FunctionEnd

    ; Играта винаги е в своя подпапка: премахването трие цялата папка, а в „D:\“ има и чужди неща.
    Function zOwnFolder
      ${If} $INSTDIR == $perUserInstallationFolder
      ${AndIf} $INSTDIR != ""
        Return
      ${EndIf}
      StrCpy $0 $INSTDIR 1 -1
      ${If} $0 == "\"
        StrCpy $INSTDIR $INSTDIR -1
      ${EndIf}
      ${GetFileName} "$INSTDIR" $0
      ${If} $0 != "${APP_FILENAME}"
        StrCpy $INSTDIR "$INSTDIR\${APP_FILENAME}"
      ${EndIf}
    FunctionEnd
    Function zShowSpace
      IntOp $1 ${ESTIMATED_SIZE} / 1024
      StrCpy $0 $INSTDIR 3
      ${DriveSpace} "$0" "/D=F /S=M" $2
      StrCpy $3 $0 2
      SendMessage $zSpace ${WM_SETTEXT} 0 "STR:Нужни: $1 MB. Свободни на $3 $2 MB. Не иска администраторски права."
    FunctionEnd

    Function zPage
      ${If} ${isUpdated}
        Abort
      ${EndIf}
      nsDialogs::Create 1018
      Pop $0
      SetCtlColors $0 ${Z_INK} ${Z_BG}
      nsDialogs::CreateControl STATIC ${DEFAULT_STYLES} 0 40 4 480 20 "Къде да се инсталира играта?"
      Pop $0
      SetCtlColors $0 ${Z_INK} ${Z_BG}
      SendMessage $0 ${WM_SETFONT} $zFont 1
      nsDialogs::CreateControl EDIT ${DEFAULT_STYLES}|${WS_TABSTOP}|${ES_AUTOHSCROLL}|0x00800000 0 40 28 366 26 "$INSTDIR"
      Pop $zPath
      SetCtlColors $zPath ${Z_INK} 1B1412
      SendMessage $zPath ${WM_SETFONT} $zFont 1
      nsDialogs::CreateControl BUTTON ${DEFAULT_STYLES}|${WS_TABSTOP}|0x8080 0 414 27 106 28 "Промени…"
      Pop $0
      System::Call 'uxtheme::SetWindowTheme(p r0, w " ", w " ")'
      SendMessage $0 ${BM_SETIMAGE} 0 $zBmpChange
      ${NSD_OnClick} $0 zBrowse
      nsDialogs::CreateControl STATIC ${DEFAULT_STYLES} 0 40 60 480 18 ""
      Pop $zSpace
      SetCtlColors $zSpace ${Z_DIM} ${Z_BG}
      SendMessage $zSpace ${WM_SETFONT} $zFontSmall 1
      Call zShowSpace
      nsDialogs::CreateControl BUTTON ${DEFAULT_STYLES}|${WS_TABSTOP}|${BS_AUTOCHECKBOX} 0 40 88 480 24 "Икона на работния плот"
      Pop $zIcon
      !insertmacro zPlain $zIcon ${Z_INK} ${Z_BG}
      SendMessage $zIcon ${WM_SETFONT} $zFont 1
      ${If} $zNoIcon != "1"
        ${NSD_Check} $zIcon
      ${EndIf}
      !insertmacro zBig "Инсталирай" $zBmpInstall
      !insertmacro zHide 2
      !insertmacro zHide 3
      nsDialogs::Show
    FunctionEnd
    Function zBrowse
      Pop $0
      ${GetParent} "$INSTDIR" $1
      nsDialogs::SelectFolderDialog "Избери диск или папка. Играта ще си направи собствена подпапка." "$1"
      Pop $0
      ${If} $0 != error
        StrCpy $INSTDIR $0
        Call zOwnFolder
        ${NSD_SetText} $zPath $INSTDIR
        Call zShowSpace
      ${EndIf}
    FunctionEnd
    Function zPageLeave
      ${NSD_GetText} $zPath $4
      StrCpy $0 $4 2 1
      ${If} $0 != ":\"
        MessageBox MB_OK|MB_ICONEXCLAMATION "Напиши цял път, например D:\Игри, или натисни „Промени…“."
        Abort
      ${EndIf}
      StrCpy $INSTDIR $4
      Call zOwnFolder
      ${NSD_SetText} $zPath $INSTDIR
      Call zShowSpace
      ${If} $2 < $1
        MessageBox MB_OK|MB_ICONEXCLAMATION "На този диск няма достатъчно място: нужни са $1 MB, а свободни са $2 MB."
        Abort
      ${EndIf}
      ClearErrors
      CreateDirectory "$INSTDIR"
      GetTempFileName $0 "$INSTDIR"
      ${If} ${Errors}
        MessageBox MB_OK|MB_ICONEXCLAMATION "Windows не дава да се пише в тази папка. Избери друга, например в „Документи“ или на друг диск."
        Abort
      ${EndIf}
      Delete $0
      ${NSD_GetState} $zIcon $0
      StrCpy $zNoIcon ""
      ${If} $0 != ${BST_CHECKED}
        StrCpy $zNoIcon "1"
      ${EndIf}
    FunctionEnd

    Function zProgress
      !insertmacro zHide 1
      !insertmacro zHide 2
      !insertmacro zHide 3
      FindWindow $1 "#32770" "" $HWNDPARENT
      SetCtlColors $1 ${Z_INK} ${Z_BG}
      GetDlgItem $0 $1 1016
      ShowWindow $0 ${SW_HIDE}
      GetDlgItem $0 $1 1027
      ShowWindow $0 ${SW_HIDE}
      GetDlgItem $0 $1 1006
      SetCtlColors $0 ${Z_INK} ${Z_BG}
      SendMessage $0 ${WM_SETFONT} $zFont 1
      SendMessage $0 ${WM_SETTEXT} 0 "STR:Инсталирам играта. Обикновено отнема минута-две."
      System::Call 'user32::SetWindowPos(p r0, p 0, i 40, i 22, i 480, i 22, i 0x14)'
      GetDlgItem $0 $1 1004
      System::Call 'uxtheme::SetWindowTheme(p r0, w " ", w " ")'
      System::Call 'user32::SetWindowPos(p r0, p 0, i 40, i 54, i 480, i 18, i 0x14)'
      SendMessage $0 0x409 0 0xB4D938 ; цвят на лентата (BGR)
      SendMessage $0 0x2001 0 0x12141B
    FunctionEnd

    Function StartApp
      ${If} ${isUpdated}
        StrCpy $1 "--updated"
      ${Else}
        StrCpy $1 ""
      ${EndIf}
      ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"
    FunctionEnd
    Function zDone
      ${If} ${isUpdated} ; обновяването от лаунчера: играта се пуска сама
        Call StartApp
        Quit
      ${EndIf}
      nsDialogs::Create 1018
      Pop $0
      SetCtlColors $0 ${Z_INK} ${Z_BG}
      GetDlgItem $0 $HWNDPARENT 2 ; готово е: и X затваря
      EnableWindow $0 1
      System::Call 'user32::GetSystemMenu(p $HWNDPARENT, i 0) p .r0'
      System::Call 'user32::EnableMenuItem(p r0, i 0xF060, i 0)'
      nsDialogs::CreateControl STATIC ${DEFAULT_STYLES}|${SS_CENTER} 0 40 28 480 24 "Готово. Змейовете те чакат."
      Pop $0
      SetCtlColors $0 ${Z_INK} ${Z_BG}
      SendMessage $0 ${WM_SETFONT} $zFont 1
      nsDialogs::CreateControl STATIC ${DEFAULT_STYLES}|${SS_CENTER} 0 40 58 480 40 "Играта се обновява сама. Папката се сменя после от началния екран."
      Pop $0
      SetCtlColors $0 ${Z_DIM} ${Z_BG}
      SendMessage $0 ${WM_SETFONT} $zFontSmall 1
      !insertmacro zBig "Играй" $zBmpPlay
      !insertmacro zHide 2
      !insertmacro zHide 3
      nsDialogs::Show
    FunctionEnd
  !endif
!macroend

; Чете се преди старата версия да изчисти след себе си.
!macro customInit
  ReadRegStr $zNoIcon HKCU "${INSTALL_REGISTRY_KEY}" NoDesktopIcon
!macroend

; Само за този потребител: без въпрос и без администраторски права.
!macro customInstallMode
  StrCpy $isForceCurrentInstall "1"
!macroend
!macro customPageAfterChangeDir
  Page custom zPage zPageLeave
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW zProgress
!macroend
!macro customFinishPage
  Page custom zDone StartApp
!macroend

; Ако някой е щракнал прекия път, докато играта се обновява, Windows предлага да го изтрие. Липсва ли след инсталацията, правим го наново.
; Който е махнал отметката, остава без икона и след обновяване.
!macro customInstall
  DeleteRegValue HKCU "${INSTALL_REGISTRY_KEY}" NoDesktopIcon
  ${if} $zNoIcon == "1"
    WriteRegStr HKCU "${INSTALL_REGISTRY_KEY}" NoDesktopIcon "1"
    ${ifNot} ${isUpdated}
      WinShell::UninstShortcut "$newDesktopLink"
      Delete "$newDesktopLink"
    ${endIf}
  ${elseIfNot} ${FileExists} "$newDesktopLink"
    CreateShortCut "$newDesktopLink" "$appExe" "" "$appExe" 0 "" "" "${APP_DESCRIPTION}"
    ClearErrors
    WinShell::SetLnkAUMI "$newDesktopLink" "${APP_ID}"
  ${endIf}
!macroend

; При истинско премахване изтеглените версии на играта си отиват; записите остават.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    RMDir /r "$APPDATA\Zemia681\igra"
    RMDir /r "$INSTDIR-igra" ; изтеглените версии, когато играта е на друг диск (place.js)
  ${endIf}
!macroend
