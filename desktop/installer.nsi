; Paul2 for Windows installer. Built by build-win.sh (NSIS, no admin needed: installs for this Windows user only).
Unicode true
!define NAME "Paul2"
!ifndef VERSION
  !define VERSION "1.0.0"
!endif
!define UNKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Paul2"
Name "${NAME}"
OutFile "dist\Paul2-Setup.exe"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Programs\Paul2"
SetCompressor /SOLID lzma
ManifestDPIAware true
BrandingText "Paul2"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Paul2"
VIAddVersionKey "CompanyName" "Paul2"
VIAddVersionKey "LegalCopyright" "© 2026 Paul2"
VIAddVersionKey "FileDescription" "Paul2 for Windows installer"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"

!include "MUI2.nsh"
!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Paul2.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Open Paul2"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Section "Paul2"
  ; an older copy that is still running (in the tray) has to close first
  nsExec::Exec 'taskkill /IM Paul2.exe /F'
  Sleep 600
  SetOutPath "$INSTDIR"
  File /r "dist\win-unpacked\*.*"
  WriteUninstaller "$INSTDIR\Uninstall Paul2.exe"
  CreateShortCut "$SMPROGRAMS\Paul2.lnk" "$INSTDIR\Paul2.exe" "" "$INSTDIR\Paul2.exe" 0
  CreateShortCut "$DESKTOP\Paul2.lnk" "$INSTDIR\Paul2.exe" "" "$INSTDIR\Paul2.exe" 0
  WriteRegStr HKCU "${UNKEY}" "DisplayName" "Paul2"
  WriteRegStr HKCU "${UNKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNKEY}" "Publisher" "Paul2"
  WriteRegStr HKCU "${UNKEY}" "DisplayIcon" "$INSTDIR\Paul2.exe"
  WriteRegStr HKCU "${UNKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNKEY}" "UninstallString" '"$INSTDIR\Uninstall Paul2.exe"'
  WriteRegStr HKCU "${UNKEY}" "URLInfoAbout" "https://paul2.org"
  WriteRegDWORD HKCU "${UNKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNKEY}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  nsExec::Exec 'taskkill /IM Paul2.exe /F'
  Sleep 600
  Delete "$SMPROGRAMS\Paul2.lnk"
  Delete "$DESKTOP\Paul2.lnk"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "org.paul2.app"
  DeleteRegKey HKCU "${UNKEY}"
  RMDir /r "$INSTDIR"
SectionEnd
