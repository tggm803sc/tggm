$ErrorActionPreference='SilentlyContinue'
$proj='C:\Users\mjaco\.tgg_master_final\projects\THE_POOL_ALL_NEW_REBOOT'
$py='C:\Users\mjaco\AppData\Local\Programs\Python\Python312\python.exe'
$runner=Join-Path $proj 'TGG_POOL_REBOOT_AUTO_RUNNER.py'
$watch=Join-Path $proj 'TGG_POOL_REBOOT_LIVE_WATCH.py'
$state=Join-Path $proj 'TGG_POOL_ALL_NEW_STATE.json'
$log=Join-Path $proj 'receipts\SUPERVISOR.log'
$created=$false;$m=[Threading.Mutex]::new($true,'Global\TGG_POOL_REBOOT_SUPERVISOR',[ref]$created);if(-not$created){exit}
function AliveLike($needle){@(Get-CimInstance Win32_Process|Where-Object{$_.Name -eq 'python.exe' -and $_.CommandLine -like "*$needle*"}).Count -gt 0}
while($true){
  $comfy=$false;try{$null=Invoke-RestMethod 'http://127.0.0.1:8188/system_stats' -TimeoutSec 2;$comfy=$true}catch{}
  if(-not(AliveLike 'TGG_POOL_REBOOT_LIVE_WATCH.py')){Start-Process -WindowStyle Hidden -FilePath $py -ArgumentList @($watch)|Out-Null;Add-Content $log "$(Get-Date -Format o) live_watcher_restarted"}
  $complete=$false;try{$j=Get-Content $state -Raw|ConvertFrom-Json;$complete=([string]$j.status -eq 'TGG_COMPLETE_100')}catch{}
  if($comfy -and -not$complete -and -not(AliveLike 'TGG_POOL_REBOOT_AUTO_RUNNER.py')){Remove-Item (Join-Path $proj 'receipts\AUTO_RUNNER.lock') -Force -ErrorAction SilentlyContinue;Start-Process -WindowStyle Hidden -FilePath $py -ArgumentList @($runner)|Out-Null;Add-Content $log "$(Get-Date -Format o) auto_runner_restarted"}
  Start-Sleep 15
}
