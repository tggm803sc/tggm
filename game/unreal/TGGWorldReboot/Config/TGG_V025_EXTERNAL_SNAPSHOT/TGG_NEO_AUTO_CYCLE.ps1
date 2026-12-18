$ErrorActionPreference='SilentlyContinue'
$root=Join-Path $env:USERPROFILE '.tgg_master_final'
$reports=Join-Path $root 'reports'
New-Item -ItemType Directory -Force -Path $reports|Out-Null
$pidPath=Join-Path $reports 'TGG_NEO_AUTO_CYCLE.pid'
$statePath=Join-Path $reports 'TGG_NEO_AUTO_CYCLE_STATE.json'
$mutex=New-Object System.Threading.Mutex($false,'Local\TGG_NEO_AUTO_CYCLE_V1')
if(-not $mutex.WaitOne(0)){exit 0}
$PID|Set-Content -LiteralPath $pidPath -Encoding ASCII
try{
  while($true){
    $ok=$false;$detail=''
    try{
      $body=@{action='auto_next'}|ConvertTo-Json -Compress
      $r=Invoke-RestMethod -Uri 'http://127.0.0.1:8766/api/action' -Method Post -ContentType 'application/json' -Body $body -TimeoutSec 45
      $ok=[bool]$r.ok;$detail=($r|ConvertTo-Json -Depth 8 -Compress)
    }catch{$detail=$_.Exception.Message}
    [ordered]@{active=$true;healthy=$ok;last_run=(Get-Date).ToString('o');summary='TGG-only AUTO NEXT loop';detail=$detail}|ConvertTo-Json -Depth 8|Set-Content -LiteralPath $statePath -Encoding UTF8
    Start-Sleep -Seconds 60
  }
}finally{
  Remove-Item $pidPath -Force -ErrorAction SilentlyContinue
  try{$mutex.ReleaseMutex()}catch{}
  $mutex.Dispose()
}
