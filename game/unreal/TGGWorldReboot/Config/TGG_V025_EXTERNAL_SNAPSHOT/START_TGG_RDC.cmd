@echo off
set SCRIPT_DIR=%~dp0
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%SCRIPT_DIR%TGG_RDC_Preflight.ps1"
if errorlevel 1 (
  echo.
  echo TGG RDC preflight failed.
  pause
  exit /b 1
)

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%SCRIPT_DIR%TGG_RDC_Start.ps1"
pause
