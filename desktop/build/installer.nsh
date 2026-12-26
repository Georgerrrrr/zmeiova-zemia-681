; Ако някой е щракнал прекия път, докато играта се обновява, Windows предлага да го изтрие. Липсва ли след инсталацията, правим го наново.
!macro customInstall
  ${ifNot} ${FileExists} "$newDesktopLink"
    CreateShortCut "$newDesktopLink" "$appExe" "" "$appExe" 0 "" "" "${APP_DESCRIPTION}"
    ClearErrors
    WinShell::SetLnkAUMI "$newDesktopLink" "${APP_ID}"
  ${endIf}
!macroend

; При истинско премахване изтеглените версии на играта си отиват; записите остават.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    RMDir /r "$APPDATA\Zemia681\igra"
  ${endIf}
!macroend
