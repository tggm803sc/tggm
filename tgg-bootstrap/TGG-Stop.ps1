<#
TGG MVP Stop 2027 - stop only the tgg-auto processes that TGG-Start recorded.
Windows PowerShell 5.1. ASCII only. Never stops Windows services, the Recovery
Engine guardian or worker, or any process that is not tgg-auto server/worker.
#>
[CmdletBinding()]
param(
  [string]$InstallRoot = '',
  [switch]$Json
)

$ErrorActionPreference = 'Stop'
if (-not $InstallRoot) {
  if ($env:LOCALAPPDATA) { $InstallRoot = Join-Path $env:LOCALAPPDATA 'TGG\MVP-2027' }
  else { $InstallRoot = Join-Path $env:USERPROFILE 'TGG-MVP-2027' }
}

function Get-ProcessCommandLine {
  param([int]$ProcessId)
  try {
    $p = Get-CimInstance Win32_Process -Filter ('ProcessId=' + $ProcessId) -ErrorAction Stop
    if ($p) { return [string]$p.CommandLine }
  } catch { }
  return ''
}

$result = [ordered]@{
  schema = 'tgg.mvp.stop.v1'
  ok = $true
  stopped = @()
  skipped = @()
}
$stopped = New-Object System.Collections.ArrayList
$skipped = New-Object System.Collections.ArrayList

$pidsDir = Join-Path $InstallRoot 'pids'
foreach ($name in @('worker', 'mission-control')) {
  $pidFile = Join-Path $pidsDir ($name + '.pid')
  if (-not (Test-Path $pidFile)) { [void]$skipped.Add($name + ': no pid file'); continue }
  $raw = (Get-Content -Raw -Path $pidFile).Trim()
  $procId = 0
  if (-not [int]::TryParse($raw, [ref]$procId)) { [void]$skipped.Add($name + ': invalid pid file'); continue }
  $cmd = Get-ProcessCommandLine -ProcessId $procId
  if (-not $cmd) {
    [void]$skipped.Add($name + ': pid ' + $procId + ' not running')
    Remove-Item -Path $pidFile -Force -ErrorAction SilentlyContinue
    continue
  }
  if (-not ($cmd -match 'tgg-auto' -and $cmd -match '(server|worker)\.mjs')) {
    [void]$skipped.Add($name + ': pid ' + $procId + ' is not a tgg-auto process, left running')
    continue
  }
  Stop-Process -Id $procId -Force
  [void]$stopped.Add($name + ' pid ' + $procId)
  Remove-Item -Path $pidFile -Force -ErrorAction SilentlyContinue
}

$result.stopped = @($stopped)
$result.skipped = @($skipped)

if ($Json) { $result | ConvertTo-Json -Depth 5 }
else {
  Write-Host 'TGG MVP Stop'
  foreach ($s in $result.stopped) { Write-Host ('  stopped: ' + $s) }
  foreach ($s in $result.skipped) { Write-Host ('  skipped: ' + $s) }
}
exit 0
