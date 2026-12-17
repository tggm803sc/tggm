@echo off
cd /d "%~dp0"
where py >nul 2>nul && (py -3 start-breakfast-proof.py & goto done)
where python >nul 2>nul && (python start-breakfast-proof.py & goto done)
echo Python 3 is needed. No software was installed.
:done
pause
