<#
TGG MVP Start 2027 - start TGG Mission Control on loopback 127.0.0.1:10080.
Windows PowerShell 5.1. ASCII only. No admin rights. Starts nothing if the
port is already in use. Optional -WithWorker starts the tgg-auto worker loop.
Only processes started here are recorded in the installer pid folder.
#>
[CmdletBinding()]
param(
  [string]$RepoRoot = '',
  [string]$InstallRoot = '',
  [switch]$WithWorker,
  [switch]$Json
)

$ErrorActionPreference = 'Stop'
if (-not $RepoRoot) { $RepoRoot = Split-Path -Parent $PSScriptRoot }
if (-not $InstallRoot) {
  if ($env:LOCALAPPDATA) { $InstallRoot = Join-Path $env:LOCALAPPDATA 'TGG\MVP-2027' }
  else { $InstallRoot = Join-Path $env:USERPROFILE 'TGG-MVP-2027' }
}

function Test-TcpPort {
  param([int]$Port, [int]$TimeoutMs = 700)
  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $iar = $client.BeginConnect('127.0.0.1', $Port, $null, $null)
    if ($iar.AsyncWaitHandle.WaitOne($TimeoutMs, $false)) { $client.EndConnect($iar); return $true }
    return $false
  } catch { return $false } finally { $client.Close() }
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
  schema = 'tgg.mvp.start.v1'
  ok = $false
  port = 10080
  alreadyRunning = $false
  actions = @()
  pids = @{}
}

$actions = New-Object System.Collections.ArrayList
$suiteDir = Join-Path $InstallRoot 'freebuff-suite'
if (-not (Test-Path (Join-Path $suiteDir 'tgg-auto\server.mjs'))) { $suiteDir = $RepoRoot }
$server = Join-Path $suiteDir 'tgg-auto\server.mjs'
$worker = Join-Path $suiteDir 'tgg-auto\worker.mjs'
$node = (Get-Command node -ErrorAction SilentlyContinue)

try {
  if (-not $node) { throw 'node is missing' }
  if (-not (Test-Path $server)) { throw ('mission control server not found: ' + $server) }

  if (Test-TcpPort -Port 10080) {
    $result.alreadyRunning = $true
    $result.ok = $true
    [void]$actions.Add('port 10080 is already listening: left untouched')
  } else {
    $pidsDir = Join-Path $InstallRoot 'pids'
    $logsDir = Join-Path $InstallRoot 'logs'
    New-Item -ItemType Directory -Path $pidsDir -Force | Out-Null
    New-Item -ItemType Directory -Path $logsDir -Force | Out-Null
    $outLog = Join-Path $logsDir 'mission-control.out.log'
    $errLog = Join-Path $logsDir 'mission-control.err.log'
    $proc = Start-Process -FilePath $node.Source -ArgumentList @($server) -WorkingDirectory $suiteDir -WindowStyle Hidden -RedirectStandardOutput $outLog -RedirectStandardError $errLog -PassThru
    $up = $false
    for ($i = 0; $i -lt 20; $i++) {
      Start-Sleep -Milliseconds 500
      if (Test-TcpPort -Port 10080) { $up = $true; break }
      if ($proc.HasExited) { break }
    }
    if (-not $up) {
      if (-not $proc.HasExited) { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue }
      throw 'mission control did not start listening on 10080 (see logs)'
    }
    Set-Content -Path (Join-Path $pidsDir 'mission-control.pid') -Value ([string]$proc.Id) -Encoding ASCII
    $result.pids['mission-control'] = $proc.Id
    [void]$actions.Add('started mission control pid ' + $proc.Id)
    $result.ok = $true
  }

  if ($WithWorker -and $result.ok) {
    $workerPidFile = Join-Path $InstallRoot 'pids\worker.pid'
    $running = $false
    if (Test-Path $workerPidFile) {
      $old = [int](Get-Content -Raw -Path $workerPidFile)
      $cmd = Get-ProcessCommandLine -ProcessId $old
      if ($cmd -match 'tgg-auto' -and $cmd -match 'worker\.mjs') { $running = $true; $result.pids['worker'] = $old }
    }
    if ($running) {
      [void]$actions.Add('worker already running from pid file')
    } elseif (-not (Test-Path $worker)) {
      [void]$actions.Add('worker script not found: skipped')
    } else {
      $wOut = Join-Path $InstallRoot 'logs\worker.out.log'
      $wErr = Join-Path $InstallRoot 'logs\worker.err.log'
      $wp = Start-Process -FilePath $node.Source -ArgumentList @($worker) -WorkingDirectory $suiteDir -WindowStyle Hidden -RedirectStandardOutput $wOut -RedirectStandardError $wErr -PassThru
      Set-Content -Path $workerPidFile -Value ([string]$wp.Id) -Encoding ASCII
      $result.pids['worker'] = $wp.Id
      [void]$actions.Add('started tgg-auto worker pid ' + $wp.Id)
    }
  }
}
catch {
  [void]$actions.Add('error: ' + $_.Exception.Message)
  $result.ok = $false
}
$result.actions = @($actions)

if ($Json) { $result | ConvertTo-Json -Depth 6 }
else {
  Write-Host ('TGG MVP Start - ' + $(if ($result.ok) { 'OK' } else { 'FAILED' }))
  foreach ($a in $result.actions) { Write-Host ('  - ' + $a) }
}
if ($result.ok) { exit 0 } else { exit 2 }
