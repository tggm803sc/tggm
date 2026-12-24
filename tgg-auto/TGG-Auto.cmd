@echo off
rem TGG Auto Suite 2027 - PowerShell dashboard launcher.
rem No global install, no admin rights, no execution policy change.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0TGG-Auto.ps1" %*
