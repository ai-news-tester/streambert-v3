; Streambert NSIS customisations
; Kill any running instance before the (silent) old-version uninstall runs,
; so locked files never leave a stale entry in "Apps & Features".

!macro customInit
  nsExec::Exec 'taskkill /IM "Streambert.exe" /F'
  Sleep 500
!macroend

!macro customUnInit
  nsExec::Exec 'taskkill /IM "Streambert.exe" /F'
  Sleep 500
!macroend
