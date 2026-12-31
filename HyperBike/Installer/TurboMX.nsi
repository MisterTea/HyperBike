!include MUI2.nsh

!addplugindir ".\nsisunz\Release"
!addplugindir ".\nsisfirewall\bin"

OutFile "TurboMX_Install.exe"
Name "TurboMX Installer"
Caption "TurboMX Installer"
ShowInstDetails show

; The default installation directory
InstallDir $PROGRAMFILES\TurboMX

; Registry key to check for directory (so if you install again, it will 
; overwrite the old one automatically)
InstallDirRegKey HKLM "Software\TurboMX" "Install_Dir"

; Request application privileges for Windows Vista
RequestExecutionLevel admin

;Page directory
  !insertmacro MUI_PAGE_DIRECTORY
;Page instfiles
  !insertmacro MUI_PAGE_INSTFILES

;UninstPage uninstConfirm
  !insertmacro MUI_UNPAGE_CONFIRM
;UninstPage instfiles
  !insertmacro MUI_UNPAGE_INSTFILES

; The stuff to install
Section "TurboMX"

  SectionIn RO
  
  ; Set output path to the installation directory.
  SetOutPath $INSTDIR\..
  
  ; Put file there
  File /r "TurboMX"
  
  ; Add TurboMX to the authorized list
  nsisFirewall::AddAuthorizedApplication "$INSTDIR\TurboMX.exe" "TurboMX"
  Pop $0
  IntCmp $0 0 +3
    MessageBox MB_OK "A problem happened while adding program to Firewall exception list. You may have to manually add TurboMX to your Windows firewall exceptions (result=$0)"
    Return
  ;Exec "rundll32.exe shell32.dll,Control_RunDLL firewall.cpl"
  ;MessageBox MB_OK "Program added to Firewall exception list.$\r$\n(close the control panel before clicking OK)"

  ; Write the installation path into the registry
  WriteRegStr HKLM SOFTWARE\NSIS_Example2 "Install_Dir" "$INSTDIR"
  
  ; Write the uninstall keys for Windows
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\TurboMX" "DisplayName" "TurboMX"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\TurboMX" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegDWORD HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\TurboMX" "NoModify" 1
  WriteRegDWORD HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\TurboMX" "NoRepair" 1
  WriteUninstaller "uninstall.exe"
  
SectionEnd

; Optional section (can be disabled by the user)
Section "Start Menu Shortcuts"

  CreateDirectory "$SMPROGRAMS\TurboMX"
  CreateShortCut "$SMPROGRAMS\TurboMX\Uninstall.lnk" "$INSTDIR\uninstall.exe" "" "$INSTDIR\uninstall.exe" 0
  CreateShortCut "$SMPROGRAMS\TurboMX\TurboMX.lnk" "$INSTDIR\TurboMX.exe" "" "$INSTDIR\TurboMX.exe" 0
  
SectionEnd

;--------------------------------

; Uninstaller

Section "Uninstall"
  
  ; Remove registry keys
  DeleteRegKey HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\TurboMX"
  DeleteRegKey HKLM SOFTWARE\TurboMX

  ; Remove files and uninstaller
  Delete $INSTDIR\TurboMX.nsi
  Delete $INSTDIR\uninstall.exe

  ; Remove shortcuts, if any
  Delete "$SMPROGRAMS\TurboMX\*.*"

  ; Remove directories used
  RMDir "$SMPROGRAMS\TurboMX"
  RMDir /r "$INSTDIR"

SectionEnd


