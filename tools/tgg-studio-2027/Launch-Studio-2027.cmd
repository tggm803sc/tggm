@echo off
powershell.exe -NoLogo -NoProfile -File "%~dp0launch_studio_2027.ps1"
if errorlevel 1 pause
