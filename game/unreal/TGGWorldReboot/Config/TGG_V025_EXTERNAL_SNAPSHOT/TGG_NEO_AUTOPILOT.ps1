$ErrorActionPreference='SilentlyContinue'
$root='C:\Users\mjaco\.tgg_master_final'
$state=Join-Path $root 'reports\TGG_NEO_AUTOPILOT_STATE.json'
$pidFile=Join-Path $root 'reports\TGG_NEO_AUTOPILOT.pid'
$starter=Join-Path $root 'ai_runtime\START_TGG_AI_STACK.cmd'
$ramPs=Join-Path $root 'ai_runtime\TGG_RAM_MANAGER.ps1'
$ramPid=Join-Path $root 'reports\TGG_RAM_MANAGER.pid'
Set-Content $pidFile $PID -Encoding ASCII
$lastRepair=[datetime]::MinValue
function Probe($u){try{(Invoke-WebRequest $u -UseBasicParsing -TimeoutSec 2).StatusCode -eq 200}catch{$false}}
function EnsureRam {
  $running=$false
  if(Test-Path $ramPid){
    try{$rp=[int](Get-Content $ramPid -Raw);$running=[bool](Get-Process -Id $rp -ErrorAction SilentlyContinue)}catch{$running=$false}
  }
  if(-not $running -and (Test-Path $ramPs)){
    Start-Process 'powershell.exe' -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-File',$ramPs) -WindowStyle Hidden
    Start-Sleep -Milliseconds 350
    if(Test-Path $ramPid){try{$rp=[int](Get-Content $ramPid -Raw);$running=[bool](Get-Process -Id $rp -ErrorAction SilentlyContinue)}catch{$running=$false}}
  }
  return $running
}
try{
while($true){
  $ramHealthy=EnsureRam
  $svc=[ordered]@{master=Probe 'http://127.0.0.1:8765';workstation=Probe 'http://127.0.0.1:8766';comfy=Probe 'http://127.0.0.1:8188/system_stats';creator=Probe 'http://127.0.0.1:8899';viewer=Probe 'http://127.0.0.1:8790';betalab=Probe 'http://127.0.0.1:8791/health';neo=Probe 'http://127.0.0.1:11435/health';tgg_ram=$ramHealthy}
  $healthy=($svc.Values | Where-Object {$_ -eq $false}).Count -eq 0
  $repair='NONE'
  if(-not $healthy -and (New-TimeSpan -Start $lastRepair -End (Get-Date)).TotalSeconds -ge 60){if(Test-Path $starter){Start-Process 'cmd.exe' -ArgumentList '/c',('"'+$starter+'"') -WindowStyle Hidden;$repair='START_TGG_AI_STACK';$lastRepair=Get-Date}}
  [ordered]@{mode='NEO_AUTOPILOT';active=$true;pid=$PID;healthy=$healthy;services=$svc;last_repair=$repair;updated=(Get-Date).ToString('o')}|ConvertTo-Json -Depth 5|Set-Content $state -Encoding UTF8
  Start-Sleep 15
}
} finally {Remove-Item $pidFile -Force -ErrorAction SilentlyContinue}
