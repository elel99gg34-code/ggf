; 귀선 설치 프로그램. build.mjs 가 부른다
Unicode true
!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "x64.nsh"
!include "WinVer.nsh"
!include "${LIST}"

!define EXE "Gwiseon.exe"
!define UNKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Gwiseon"
!define INK "1C1512"
!define HANJI "F4E7C3"

Name "귀선"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\Gwiseon"
InstallDirRegKey HKCU "Software\Gwiseon" "InstallDir"
RequestExecutionLevel user
ManifestDPIAware true
ManifestSupportedOS all
SetCompressor /SOLID /FINAL lzma
SetCompressorDictSize 64
SetDateSave off
BrandingText "귀선 ${VERSION}"
ShowInstDetails nevershow
ShowUninstDetails nevershow
AutoCloseWindow true

VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "귀선"
VIAddVersionKey "FileDescription" "귀선 설치"
VIAddVersionKey "CompanyName" "귀선"
VIAddVersionKey "LegalCopyright" "귀선"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"

!define MUI_ICON "art\icon.ico"
!define MUI_UNICON "art\icon.ico"
!define MUI_BGCOLOR "${HANJI}"
!define MUI_TEXTCOLOR "${INK}"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_RIGHT
!define MUI_HEADERIMAGE_BITMAP "art\band.bmp"
!define MUI_HEADERIMAGE_UNBITMAP "art\band.bmp"
!define MUI_WELCOMEFINISHPAGE_BITMAP "art\side.bmp"
!define MUI_ABORTWARNING
!define MUI_ABORTWARNING_TEXT "설치를 그만둘까?"
!define MUI_CUSTOMFUNCTION_GUIINIT onLook
!define MUI_CUSTOMFUNCTION_UNGUIINIT un.onLook

!define MUI_WELCOMEPAGE_TITLE "귀선을 설치한다"
!define MUI_WELCOMEPAGE_TEXT "해를 삼킨 바다, 마지막 거북선.$\r$\n$\r$\n이 컴퓨터의 내 계정에만 깔리고, 관리자 권한은 묻지 않는다. 다 깔면 인터넷 없이도 돌아간다.$\r$\n$\r$\n계속하려면 [다음]을 누른다."
!define MUI_PAGE_CUSTOMFUNCTION_SHOW onWelcome
!insertmacro MUI_PAGE_WELCOME

!define MUI_PAGE_HEADER_TEXT "어디에 설치할까"
!define MUI_PAGE_HEADER_SUBTEXT "그대로 두어도 된다."
!define MUI_DIRECTORYPAGE_TEXT_TOP "아래 폴더에 귀선을 설치한다. 다른 곳에 두려면 [찾아보기]를 누른다."
!define MUI_DIRECTORYPAGE_TEXT_DESTINATION "설치할 폴더"
!define MUI_PAGE_CUSTOMFUNCTION_SHOW onDirectory
!insertmacro MUI_PAGE_DIRECTORY

!define MUI_PAGE_HEADER_TEXT "배를 띄우는 중"
!define MUI_PAGE_HEADER_SUBTEXT "잠깐이면 끝난다."
!define MUI_PAGE_CUSTOMFUNCTION_SHOW onFiles
!insertmacro MUI_PAGE_INSTFILES

!define MUI_FINISHPAGE_TITLE "닻을 올릴 준비가 됐다"
!define MUI_FINISHPAGE_TEXT "설치가 끝났다. 시작 메뉴에서도 '귀선'을 찾을 수 있다.$\r$\n$\r$\n게임 안에서 F11을 누르면 전체 화면과 창을 오간다."
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "지금 출항한다"
!define MUI_FINISHPAGE_SHOWREADME ""
!define MUI_FINISHPAGE_SHOWREADME_TEXT "바탕 화면에 바로가기를 둔다"
!define MUI_FINISHPAGE_SHOWREADME_FUNCTION DesktopLink
!define MUI_PAGE_CUSTOMFUNCTION_SHOW onFinish
!insertmacro MUI_PAGE_FINISH

!define MUI_PAGE_HEADER_TEXT "귀선을 지운다"
!define MUI_PAGE_HEADER_SUBTEXT "이 컴퓨터에서 귀선을 지운다."
!define MUI_UNCONFIRMPAGE_TEXT_TOP "아래 폴더에 깔린 귀선을 지운다. 계속하려면 [제거]를 누른다."
!define MUI_UNCONFIRMPAGE_TEXT_LOCATION "깔린 폴더"
!define MUI_PAGE_CUSTOMFUNCTION_SHOW un.onConfirm
!insertmacro MUI_UNPAGE_CONFIRM
!define MUI_PAGE_HEADER_TEXT "배를 거두는 중"
!define MUI_PAGE_HEADER_SUBTEXT "잠깐이면 끝난다."
!define MUI_PAGE_CUSTOMFUNCTION_SHOW un.onFiles
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "Korean"
SetFont /LANG=${LANG_KOREAN} "Malgun Gothic" 9

; ---- 겉모양
; 그림을 칸 크기에 맞춰 부드럽게 줄인다. 화면 배율이 몇이든 계단이 지지 않는다
!macro Looks UN
Function ${UN}Smooth
  Exch $1
  Exch
  Exch $0
  Push $2
  Push $3
  Push $4
  Push $5
  Push $6
  Push $7
  Push $8
  Push $9
  Push $R0
  Push $R1
  Push $R2
  Push $R3
  Push $R4
  System::Call 'user32::GetClientRect(p r0, @ r2)'
  System::Call '*$2(i, i, i .r3, i .r4)'
  System::Call 'user32::LoadImage(p 0, t r1, i 0, i 0, i 0, i 0x2010) p .r5'
  ${If} $5 P<> 0
    System::Call 'gdi32::GetObject(p r5, i 32, @ r6)'
    System::Call '*$6(i, i .r7, i .r8)'
    System::Call 'user32::GetDC(p 0) p .r9'
    System::Call 'gdi32::CreateCompatibleDC(p r9) p .R0'
    System::Call 'gdi32::CreateCompatibleDC(p r9) p .R1'
    System::Call 'gdi32::CreateCompatibleBitmap(p r9, i r3, i r4) p .R2'
    System::Call 'gdi32::SelectObject(p R0, p r5) p .R3'
    System::Call 'gdi32::SelectObject(p R1, p R2) p .R4'
    System::Call 'gdi32::SetStretchBltMode(p R1, i 4)'
    System::Call 'gdi32::SetBrushOrgEx(p R1, i 0, i 0, p 0)'
    System::Call 'gdi32::StretchBlt(p R1, i 0, i 0, i r3, i r4, p R0, i 0, i 0, i r7, i r8, i 0xCC0020)'
    System::Call 'gdi32::SelectObject(p R0, p R3)'
    System::Call 'gdi32::SelectObject(p R1, p R4)'
    System::Call 'gdi32::DeleteDC(p R0)'
    System::Call 'gdi32::DeleteDC(p R1)'
    System::Call 'user32::ReleaseDC(p 0, p r9)'
    System::Call 'gdi32::DeleteObject(p r5)'
    SendMessage $0 0x0172 0 $R2 $5
    ${If} $5 P<> 0
      System::Call 'gdi32::DeleteObject(p r5)'
    ${EndIf}
  ${EndIf}
  Pop $R4
  Pop $R3
  Pop $R2
  Pop $R1
  Pop $R0
  Pop $9
  Pop $8
  Pop $7
  Pop $6
  Pop $5
  Pop $4
  Pop $3
  Pop $2
  Pop $0
  Pop $1
FunctionEnd

Function ${UN}onLook
  SetCtlColors $HWNDPARENT ${INK} ${HANJI}
  GetDlgItem $0 $HWNDPARENT 1028
  SetCtlColors $0 8A7A56 ${HANJI}
  GetDlgItem $0 $HWNDPARENT 1256
  SetCtlColors $0 8A7A56 ${HANJI}
  InitPluginsDir
  File "/oname=$PLUGINSDIR\band.bmp" "art\band.bmp"
  GetDlgItem $0 $HWNDPARENT 1046
  Push $0
  Push "$PLUGINSDIR\band.bmp"
  Call ${UN}Smooth
FunctionEnd

; 가운데 칸도 한지 빛으로
Function ${UN}onPaper
  FindWindow $0 "#32770" "" $HWNDPARENT
  SetCtlColors $0 ${INK} ${HANJI}
  StrCpy $1 0
  ${Do}
    FindWindow $1 "Static" "" $0 $1
    ${If} $1 P= 0
      ${Break}
    ${EndIf}
    SetCtlColors $1 ${INK} ${HANJI}
  ${Loop}
  StrCpy $1 0
  ${Do}
    FindWindow $1 "Button" "" $0 $1
    ${If} $1 P= 0
      ${Break}
    ${EndIf}
    SetCtlColors $1 ${INK} ${HANJI}
  ${Loop}
FunctionEnd

; 켜 둔 채로 덮어쓰거나 지우지 않는다. 돌아가는 실행 파일은 쓰기로 열리지 않는다
Function ${UN}WaitClosed
  again:
  IfFileExists "$INSTDIR\${EXE}" 0 done
  ClearErrors
  FileOpen $0 "$INSTDIR\${EXE}" a
  IfErrors 0 free
  MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "귀선이 켜져 있다.$\r$\n게임을 끄고 [다시 시도]를 누른다." /SD IDCANCEL IDRETRY again
  SetErrorLevel 3
  Quit
  free:
  FileClose $0
  done:
FunctionEnd
!macroend
!insertmacro Looks ""
!insertmacro Looks "un."

Function onWelcome
  Push $mui.WelcomePage.Image
  Push "$PLUGINSDIR\modern-wizard.bmp"
  Call Smooth
FunctionEnd
Function onFinish
  Push $mui.FinishPage.Image
  Push "$PLUGINSDIR\modern-wizard.bmp"
  Call Smooth
FunctionEnd
Function onDirectory
  Call onPaper
FunctionEnd
Function onFiles
  Call onPaper
FunctionEnd
Function un.onConfirm
  Call un.onPaper
FunctionEnd
Function un.onFiles
  Call un.onPaper
FunctionEnd

; ---- 설치
Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_OK|MB_ICONSTOP "귀선은 64비트 윈도우에서만 돌아간다." /SD IDOK
    SetErrorLevel 2
    Quit
  ${EndIf}
  ${IfNot} ${AtLeastWin10}
    MessageBox MB_OK|MB_ICONSTOP "귀선은 윈도우 10부터 돌아간다." /SD IDOK
    SetErrorLevel 2
    Quit
  ${EndIf}
  ; 예전에 깐 폴더를 불러오면 끝에 \ 가 붙는다
  StrLen $0 $INSTDIR
  StrCpy $1 $INSTDIR "" -1
  ${If} $0 > 3
  ${AndIf} $1 == "\"
    StrCpy $INSTDIR $INSTDIR -1
  ${EndIf}
FunctionEnd

Function DesktopLink
  SetOutPath "$INSTDIR"
  CreateShortcut "$DESKTOP\귀선.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\${EXE}" 0
FunctionEnd

Section "귀선"
  Call WaitClosed
  SetOutPath "$INSTDIR"
  SetOverwrite on
  File /r "${APP}/*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\귀선.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\${EXE}" 0
  WriteRegStr HKCU "Software\Gwiseon" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${UNKEY}" "DisplayName" "귀선"
  WriteRegStr HKCU "${UNKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNKEY}" "DisplayIcon" "$INSTDIR\${EXE},0"
  WriteRegStr HKCU "${UNKEY}" "Publisher" "귀선"
  WriteRegStr HKCU "${UNKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${UNKEY}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "${UNKEY}" "EstimatedSize" ${KB}
  WriteRegDWORD HKCU "${UNKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNKEY}" "NoRepair" 1
  ${If} ${Silent}
    Call DesktopLink
  ${EndIf}
SectionEnd

; ---- 지우기
Section "Uninstall"
  Call un.WaitClosed
  !insertmacro RemoveFiles
  Delete "$INSTDIR\Uninstall.exe"
  SetOutPath "$TEMP"
  RMDir "$INSTDIR"
  Delete "$DESKTOP\귀선.lnk"
  Delete "$SMPROGRAMS\귀선.lnk"
  DeleteRegKey HKCU "${UNKEY}"
  DeleteRegKey HKCU "Software\Gwiseon"
  MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "그동안의 기록(엽전, 조선소 강화, 도감)도 함께 지울까?$\r$\n남겨 두면 다시 깔았을 때 이어서 할 수 있다." /SD IDNO IDNO keep
  RMDir /r "$APPDATA\Gwiseon"
  keep:
SectionEnd
