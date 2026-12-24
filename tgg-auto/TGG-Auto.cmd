@echo off
rem TGG Auto Suite 2027 - PowerShell dashboard launcher.
rem No global install, no admin rights, no execution policy change.
rem If your PowerShell policy blocks local scripts, ask your administrator
rem or unblock the file; this launcher never overrides the policy.
powershell.exe -NoProfile -File "%~dp0TGG-Auto.ps1" %*
