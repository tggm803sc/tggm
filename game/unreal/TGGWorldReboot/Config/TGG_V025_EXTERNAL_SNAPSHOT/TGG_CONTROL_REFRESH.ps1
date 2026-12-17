$ErrorActionPreference='SilentlyContinue'
$root='C:\Users\mjaco\.tgg_master_final';$reports=Join-Path $root 'reports'
$scripts=@('TGG_SMART_SCHEDULER.ps1','TGG_JOB_CONTROL_PLANE.ps1','TGG_RESOURCE_SAFETY.ps1','TGG_ORCHESTRATION_PLANE.ps1','TGG_PROJECT_MATRIX.ps1','TGG_UNFINISHED_WORK_SCAN.ps1')
$results=@()
foreach($name in $scripts){$p=Join-Path (Join-Path $root 'ai_runtime') $name;$ok=$false;$err=$null;if(Test-Path $p){try{& $p | Out-Null;$ok=$true}catch{$err=$_.Exception.Message}}else{$err='missing'};$results += [ordered]@{script=$name;ok=$ok;error=$err}}
$ram=$null;try{$ram=Get-Content (Join-Path $reports 'TGG_RAM_STATE.json') -Raw|ConvertFrom-Json}catch{}
$unfinished=$null;try{$unfinished=Get-Content (Join-Path $reports 'TGG_UNFINISHED_WORK_SCAN.json') -Raw|ConvertFrom-Json}catch{}
$out=[ordered]@{status='TGG CONTROL REFRESH';ok=(@($results|Where-Object{-not $_.ok}).Count-eq0);tgg_ram_mode=if($ram){$ram.mode}else{'UNKNOWN'};heavy_job_policy=if($ram){$ram.heavy_job_policy}else{'UNKNOWN'};unfinished_count=if($unfinished){$unfinished.unfinished_count}else{$null};results=$results;updated=(Get-Date).ToString('o')}
$out|ConvertTo-Json -Depth 7|Set-Content (Join-Path $reports 'TGG_CONTROL_REFRESH.json') -Encoding UTF8
$out|ConvertTo-Json -Depth 7
