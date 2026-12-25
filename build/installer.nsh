; electron-builder 의 기본 설치 스크립트에 덧붙이는 부분

; 첫 화면에 환영 쪽을 보여 준다
!macro customWelcomePage
  !insertmacro MUI_PAGE_WELCOME
!macroend

!macro customInstall
  ; 자동 업데이트를 쓰지 않으므로, 업데이트용으로 남는 설치 파일 사본(약 150MB)을 지운다
  SetShellVarContext current
  Delete "$LOCALAPPDATA\${APP_INSTALLER_STORE_FILE}"
  RMDir "$LOCALAPPDATA\${APP_PACKAGE_NAME}-updater"
  ${if} $installMode == "all"
    SetShellVarContext all
  ${endif}
  ; 경로에 빈칸이 있어도 안전하게 열리도록 따옴표로 감싼다
  WriteRegStr SHELL_CONTEXT "Software\Classes\GGF.Project\shell\open" "" "GGF 스튜디오로 열기"
  WriteRegStr SHELL_CONTEXT "Software\Classes\GGF.Project\shell\open\command" "" '"$appExe" "%1"'
!macroend
