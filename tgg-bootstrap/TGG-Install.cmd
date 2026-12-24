@echo off
rem TGG MVP Bootstrap 2027 launcher. Default mode is Plan (read only).
rem Usage: TGG-Install.cmd [Plan^|Install^|Verify^|Repair^|Rollback] [more args]
setlocal
set "MODE=%~1"
if "%MODE%"=="" set "MODE=Plan"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Bootstrap-TggMvp.ps1" -Mode %MODE% %2 %3 %4 %5 %6 %7 %8 %9
exit /b %ERRORLEVEL%
