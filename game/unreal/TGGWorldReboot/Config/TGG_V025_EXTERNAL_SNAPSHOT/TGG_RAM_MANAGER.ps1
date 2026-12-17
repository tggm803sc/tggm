param(
  [int]$IntervalSeconds = 15,
  [switch]$Once
)
$ErrorActionPreference = 'SilentlyContinue'
$root = 'C:\Users\mjaco\.tgg_master_final'
$reports = Join-Path $root 'reports'
$stateFile = Join-Path $reports 'TGG_RAM_STATE.json'
$historyFile = Join-Path $reports 'TGG_RAM_HISTORY.jsonl'
$pidFile = Join-Path $reports 'TGG_RAM_MANAGER.pid'
New-Item -ItemType Directory -Force -Path $reports | Out-Null

function Get-TggRamState {
  $os = Get-CimInstance Win32_OperatingSystem
  $totalGb = [math]::Round($os.TotalVisibleMemorySize / 1MB, 2)
  $freeGb = [math]::Round($os.FreePhysicalMemory / 1MB, 2)
  $usedGb = [math]::Round($totalGb - $freeGb, 2)
  $usedPct = if($totalGb -gt 0){ [math]::Round(($usedGb / $totalGb) * 100, 1) } else { 0 }

  $pf = @(Get-CimInstance Win32_PageFileUsage)
  $pageAllocatedMb = ($pf | Measure-Object AllocatedBaseSize -Sum).Sum
  $pageUsedMb = ($pf | Measure-Object CurrentUsage -Sum).Sum
  $pagePeakMb = ($pf | Measure-Object PeakUsage -Sum).Sum
  if($null -eq $pageAllocatedMb){ $pageAllocatedMb = 0 }
  if($null -eq $pageUsedMb){ $pageUsedMb = 0 }
  if($null -eq $pagePeakMb){ $pagePeakMb = 0 }
  $pageAllocatedGb = [math]::Round($pageAllocatedMb / 1024, 2)
  $pageUsedGb = [math]::Round($pageUsedMb / 1024, 2)
  $pagePeakGb = [math]::Round($pagePeakMb / 1024, 2)
  $backingGb = [math]::Round($totalGb + $pageAllocatedGb, 2)

  if($freeGb -ge 6){ $mode='GREEN'; $policy='ALLOW'; $parallel=3; $note='Normal capacity. Heavy TGG jobs may run within scheduler limits.' }
  elseif($freeGb -ge 4){ $mode='WATCH'; $policy='LIMITED'; $parallel=2; $note='Moderate pressure. Limit parallel heavy jobs.' }
  elseif($freeGb -ge 2){ $mode='PROTECT'; $policy='HOLD'; $parallel=1; $note='Low free RAM. Hold new heavy jobs and preserve active sessions.' }
  else { $mode='CRITICAL'; $policy='HOLD'; $parallel=0; $note='Critical memory pressure. Start no new heavy jobs; keep verified services alive.' }

  $top = @(Get-Process | Sort-Object WorkingSet64 -Descending | Select-Object -First 12 ProcessName,Id,@{N='memory_mb';E={[math]::Round($_.WorkingSet64/1MB,1)}})
  $tgg = @(Get-Process | Where-Object { $_.ProcessName -match 'python|node|ffmpeg|Comfy|ollama' } | Sort-Object WorkingSet64 -Descending | Select-Object -First 12 ProcessName,Id,@{N='memory_mb';E={[math]::Round($_.WorkingSet64/1MB,1)}})

  [ordered]@{
    service = 'TGG RAM'
    active = $true
    mode = $mode
    heavy_job_policy = $policy
    recommended_parallel_heavy_jobs = $parallel
    physical_total_gb = $totalGb
    physical_used_gb = $usedGb
    physical_free_gb = $freeGb
    physical_used_percent = $usedPct
    pagefile_allocated_gb = $pageAllocatedGb
    pagefile_used_gb = $pageUsedGb
    pagefile_peak_gb = $pagePeakGb
    total_memory_backing_gb = $backingGb
    automatic_process_kills = 0
    protection = 'NONDESTRUCTIVE'
    note = $note
    top_memory_processes = $top
    tgg_memory_processes = $tgg
    updated = (Get-Date).ToString('o')
  }
}

function Write-TggRamState {
  $s = Get-TggRamState
  $tmp = "$stateFile.tmp"
  $json = $s | ConvertTo-Json -Depth 6
  $json | Set-Content $tmp -Encoding UTF8
  Move-Item -Force $tmp $stateFile
  $historyRow = $s | Select-Object updated,mode,heavy_job_policy,physical_free_gb,physical_used_percent,pagefile_used_gb,recommended_parallel_heavy_jobs
  $historyJson = $historyRow | ConvertTo-Json -Compress
  Add-Content -Path $historyFile -Value $historyJson -Encoding UTF8
  $s
}

Set-Content -Path $pidFile -Value $PID -Encoding ASCII
try {
  do {
    $state = Write-TggRamState
    if($Once){ break }
    Start-Sleep -Seconds ([math]::Max(5,$IntervalSeconds))
  } while($true)
}
finally {
  if(-not $Once){ Remove-Item $pidFile -Force -ErrorAction SilentlyContinue }
}
