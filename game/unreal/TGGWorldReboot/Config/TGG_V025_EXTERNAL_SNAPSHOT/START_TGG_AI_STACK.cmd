@echo off
setlocal
set ROOT=C:\Users\mjaco\.tgg_master_final
set HUB=%ROOT%\workstation
set AI=%ROOT%\ai_runtime
set PY=C:\Users\mjaco\AppData\Local\Programs\Python\Python312\python.exe
set LLAMA=C:\Users\mjaco\AppData\Local\Microsoft\WinGet\Packages\ggml.llamacpp_Microsoft.Winget.Source_8wekyb3d8bbwe\llama-server.exe
set MODEL=%AI%\models\qwen2.5-0.5b-instruct-q4_0.gguf
call "%AI%\START_TGG_CONTINUITY.cmd"
powershell -NoProfile -Command "if(-not(Get-NetTCPConnection -State Listen -LocalPort 11435 -ErrorAction SilentlyContinue)){Start-Process -WindowStyle Hidden -FilePath '%LLAMA%' -ArgumentList @('-m','%MODEL%','--host','127.0.0.1','--port','11435','-ngl','99','-c','4096')}"
powershell -NoProfile -Command "if(-not(Get-NetTCPConnection -State Listen -LocalPort 8766 -ErrorAction SilentlyContinue)){Start-Process -WindowStyle Hidden -FilePath '%PY%' -ArgumentList @('%HUB%\tgg_workstation.py')}"
for /l %%i in (1,1,30) do (
  powershell -NoProfile -Command "try{if((Invoke-RestMethod 'http://127.0.0.1:8766/api/status' -TimeoutSec 2).local_llm.online){exit 0}}catch{};exit 1"
  if not errorlevel 1 goto READY
  timeout /t 1 /nobreak >nul
)
exit /b 1
:READY
exit /b 0
