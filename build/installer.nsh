; 뚝딱 설치 프로그램에 덧붙이는 부분: 한국어 안내, 설치 옵션, 지울 때 정리할 것

!define TT_MENU_FILE "Software\Classes\*\shell\Ttukttak"
!define TT_MENU_DIR "Software\Classes\Directory\shell\Ttukttak"
!define TT_RUN "Software\Microsoft\Windows\CurrentVersion\Run"
!define TT_RUN_OK "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run"
!define TT_RUN_NAME "뚝딱"

!macro customHeader
  SetFont /LANG=1042 "맑은 고딕" 9
  BrandingText "뚝딱 ${VERSION}"
!macroend

; 이 PC의 지금 사용자에게만 설치한다. 관리자 권한을 묻지 않는다.
!macro customInstallMode
  StrCpy $isForceCurrentInstall "1"
!macroend

!ifndef BUILD_UNINSTALLER
  Var ttDesktop
  Var ttMenu
  Var ttDesktopBox
  Var ttMenuBox

  !macro customWelcomePage
    !define MUI_WELCOMEPAGE_TITLE "뚝딱을 설치할게요"
    !define MUI_WELCOMEPAGE_TEXT "캡처, 파일 정리, PDF, 동영상, 계산, 메모까지 도구 49개를 프로그램 하나에 담았어요.$\r$\n$\r$\n관리자 권한 없이 이 계정에만 설치하고, 언제든 윈도우 설정의 앱 목록에서 지울 수 있어요.$\r$\n$\r$\n계속하려면 [다음]을 누르세요."
    !insertmacro MUI_PAGE_WELCOME
    ; 기본 문구는 '뚝딱(을)를'처럼 나와서 바꿔 쓴다
    !define MUI_PAGE_HEADER_TEXT "설치할 곳"
    !define MUI_PAGE_HEADER_SUBTEXT "뚝딱을 어디에 둘지 골라 주세요."
    !define MUI_DIRECTORYPAGE_TEXT_TOP "아래 폴더에 설치해요. 다른 곳에 두려면 [찾아보기]를 누르세요."
    !define MUI_DIRECTORYPAGE_TEXT_DESTINATION "설치할 폴더"
    !define MUI_FINISHPAGE_TITLE "다 됐어요"
    !define MUI_FINISHPAGE_TEXT "뚝딱을 설치했어요. 언제든 시작 메뉴에서 '뚝딱'을 찾아 열 수 있어요."
    !define MUI_FINISHPAGE_RUN_TEXT "뚝딱 열기"
  !macroend

  !macro customInit
    StrCpy $ttDesktop "1"
    StrCpy $ttMenu "1"
    ; 다시 설치할 때는 전에 고른 대로 둔다
    ${if} $perUserInstallationFolder != ""
      ${ifNot} ${FileExists} "$DESKTOP\${SHORTCUT_NAME}.lnk"
        StrCpy $ttDesktop "0"
      ${endIf}
      ClearErrors
      ReadRegStr $0 HKCU "${TT_MENU_FILE}\command" ""
      ${if} $0 == ""
        StrCpy $ttMenu "0"
      ${endIf}
      ClearErrors
    ${endIf}
  !macroend

  !macro customPageAfterChangeDir
    Page custom ttOptions ttOptionsLeave
    Function ttOptions
      ${if} ${isUpdated}
        Abort
      ${endIf}
      !insertmacro MUI_HEADER_TEXT "설치 옵션" "나중에 바꿀 수 있어요."
      nsDialogs::Create 1018
      Pop $0
      ${NSD_CreateCheckbox} 0 6u 100% 12u "바탕화면에 바로가기 만들기"
      Pop $ttDesktopBox
      ${NSD_SetState} $ttDesktopBox $ttDesktop
      ${NSD_CreateCheckbox} 0 28u 100% 12u "파일과 폴더의 오른쪽 클릭 메뉴에 '뚝딱으로 열기' 넣기"
      Pop $ttMenuBox
      ${NSD_SetState} $ttMenuBox $ttMenu
      ${NSD_CreateLabel} 12u 42u 94% 20u "윈도우 11에서는 '추가 옵션 표시'를 눌러야 보여요."
      Pop $0
      nsDialogs::Show
    FunctionEnd
    Function ttOptionsLeave
      ${NSD_GetState} $ttDesktopBox $ttDesktop
      ${NSD_GetState} $ttMenuBox $ttMenu
    FunctionEnd
    !define MUI_PAGE_HEADER_TEXT "설치하는 중"
    !define MUI_PAGE_HEADER_SUBTEXT "파일을 옮기고 있어요. 잠시만 기다려 주세요."
    !define MUI_INSTFILESPAGE_FINISHHEADER_TEXT "다 됐어요"
    !define MUI_INSTFILESPAGE_FINISHHEADER_SUBTEXT "뚝딱을 설치했어요."
  !macroend

  !macro customInstall
    ${if} $ttDesktop != "1"
      WinShell::UninstShortcut "$newDesktopLink"
      Delete "$newDesktopLink"
    ${endIf}
    ${if} $ttMenu == "1"
      WriteRegStr HKCU "${TT_MENU_FILE}" "" "뚝딱으로 열기"
      WriteRegStr HKCU "${TT_MENU_FILE}" "Icon" "$appExe"
      WriteRegStr HKCU "${TT_MENU_FILE}\command" "" '"$appExe" "%1"'
      WriteRegStr HKCU "${TT_MENU_DIR}" "" "뚝딱으로 열기"
      WriteRegStr HKCU "${TT_MENU_DIR}" "Icon" "$appExe"
      WriteRegStr HKCU "${TT_MENU_DIR}\command" "" '"$appExe" "%1"'
    ${else}
      DeleteRegKey HKCU "${TT_MENU_FILE}"
      DeleteRegKey HKCU "${TT_MENU_DIR}"
    ${endIf}
  !macroend
!endif

!macro customUnWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "뚝딱을 지울게요"
  !define MUI_WELCOMEPAGE_TEXT "이 컴퓨터에서 뚝딱을 지워요. 켜져 있으면 먼저 꺼요.$\r$\n$\r$\n메모와 설정을 남길지는 지우는 동안 물어볼게요. 뚝딱으로 만든 파일은 그대로 남아요."
  !insertmacro MUI_UNPAGE_WELCOME
  !define MUI_PAGE_HEADER_TEXT "지우는 중"
  !define MUI_PAGE_HEADER_SUBTEXT "뚝딱을 지우고 있어요. 잠시만 기다려 주세요."
  !define MUI_INSTFILESPAGE_FINISHHEADER_TEXT "다 지웠어요"
  !define MUI_INSTFILESPAGE_FINISHHEADER_SUBTEXT "뚝딱을 지웠어요."
  !define MUI_FINISHPAGE_TITLE "다 지웠어요"
  !define MUI_FINISHPAGE_TEXT "뚝딱을 지웠어요. 그동안 써 주셔서 고마워요."
!macroend

!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegKey HKCU "${TT_MENU_FILE}"
    DeleteRegKey HKCU "${TT_MENU_DIR}"
    DeleteRegValue HKCU "${TT_RUN}" "${TT_RUN_NAME}"
    DeleteRegValue HKCU "${TT_RUN_OK}" "${TT_RUN_NAME}"
    ${ifNot} ${Silent}
      MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "메모, 상용구, 알림, 클립보드 기록과 설정도 함께 지울까요?$\r$\n$\r$\n[아니요]를 누르면 다시 설치했을 때 그대로 이어서 쓸 수 있어요." IDNO ttKeep
        RMDir /r "$APPDATA\Ttukttak"
      ttKeep:
    ${endIf}
  ${endIf}
!macroend
