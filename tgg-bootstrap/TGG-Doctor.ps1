<#
TGG MVP Doctor 2027 - read-only environment and integration check.
Windows PowerShell 5.1 compatible. ASCII only. Writes nothing.
Exit 0 when required tools exist, 2 otherwise.
#>
[CmdletBinding()]
param(
  [string]$RepoRoot = '',
  [string]$UnrealProject = 'C:\Users\mjaco\TGG-WORLD-MASTER-2027',
  [string]$RecoveryRoot = 'D:\TGG\RecoveryEngine',
  [switch]$Json
)

$ErrorActionPreference = 'Stop'
if (-not $RepoRoot) { $RepoRoot = Split-Path -Parent $PSScriptRoot }

function Test-TcpPort {
  param([int]$Port, [int]$TimeoutMs = 700)
  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $iar = $client.BeginConnect('127.0.0.1', $Port, $null, $null)
    if ($iar.AsyncWaitHandle.WaitOne($TimeoutMs, $false)) { $client.EndConnect($iar); return $true }
    return $false
  } catch { return $false } finally { $client.Close() }
}

function Get-ToolPath {
  param([string]$Name)
  $c = Get-Command $Name -ErrorAction SilentlyContinue
  if ($null -eq $c) { return $null }
  return $c.Source
}

$rows = New-Object System.Collections.ArrayList
function Add-Row { param([string]$Id, [bool]$Required, [bool]$Ok, [string]$Detail)
  [void]$rows.Add([pscustomobject]@{ id = $Id; required = $Required; ok = $Ok; detail = $Detail })
}

$node = Get-ToolPath 'node'
$npm = Get-ToolPath 'npm'
$git = Get-ToolPath 'git'
$gh = Get-ToolPath 'gh'
$tailscale = Get-ToolPath 'tailscale'
$ollamaCli = Get-ToolPath 'ollama'
Add-Row 'tools.node' $true ([bool]$node) $(if ($node) { $node } else { 'missing' })
Add-Row 'tools.git' $true ([bool]$git) $(if ($git) { $git } else { 'missing' })
Add-Row 'tools.npm' $false ([bool]$npm) $(if ($npm) { $npm } else { 'missing' })
Add-Row 'tools.gh' $false ([bool]$gh) $(if ($gh) { 'present (read only use)' } else { 'missing' })
Add-Row 'tools.tailscale' $false ([bool]$tailscale) $(if ($tailscale) { $tailscale } else { 'missing' })
Add-Row 'tools.ollama-cli' $false ([bool]$ollamaCli) $(if ($ollamaCli) { $ollamaCli } else { 'missing, local API is used instead' })
Add-Row 'powershell.version' $true $true ($PSVersionTable.PSVersion.ToString())

Add-Row 'path.repo' $true (Test-Path (Join-Path $RepoRoot 'tgg-auto\manifest.json')) $RepoRoot
Add-Row 'path.unreal-project' $false (Test-Path $UnrealProject) $UnrealProject
$db = Join-Path $RecoveryRoot 'tgg-recovery.db'
Add-Row 'path.recovery-db' $false (Test-Path $db) $db
Add-Row 'path.recovery-heartbeat' $false (Test-Path (Join-Path $RecoveryRoot 'heartbeat.json')) (Join-Path $RecoveryRoot 'heartbeat.json')

$engine = @()
if ($env:ProgramFiles -and (Test-Path (Join-Path $env:ProgramFiles 'Epic Games'))) {
  $engine = @(Get-ChildItem -Path (Join-Path $env:ProgramFiles 'Epic Games') -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -like 'UE_*' } | ForEach-Object { $_.Name + ' ' + $_.FullName })
}
Add-Row 'unreal.engine' $false ($engine.Count -gt 0) $(if ($engine.Count -gt 0) { $engine -join '; ' } else { 'not found' })

$portMap = @(
  @{ id = 'port.connect'; port = 10050 },
  @{ id = 'port.higgsfield'; port = 10040 },
  @{ id = 'port.mission-control'; port = 10080 },
  @{ id = 'port.ollama'; port = 11434 }
)
$portState = @{}
foreach ($p in $portMap) {
  $up = Test-TcpPort -Port $p.port
  $portState[$p.port] = $up
  Add-Row $p.id $false $up ('127.0.0.1:' + $p.port + ' ' + $(if ($up) { 'listening' } else { 'not listening' }))
}

$models = @()
if ($portState[11434]) {
  try {
    $r = Invoke-RestMethod -Uri 'http://127.0.0.1:11434/api/tags' -TimeoutSec 3 -UseBasicParsing
    if ($r -and $r.models) { $models = @($r.models | ForEach-Object { [string]$_.name }) }
  } catch { }
}
$hasModel = ($models -contains 'tgg-studio-coder:latest')
Add-Row 'ollama.model' $false $hasModel $(if ($hasModel) { 'tgg-studio-coder:latest present' } elseif ($models.Count -gt 0) { 'models: ' + ($models -join ', ') } else { 'not verified' })

$tsOk = $false
if ($tailscale) {
  try { $null = & $tailscale status 2>$null; $tsOk = ($LASTEXITCODE -eq 0) } catch { $tsOk = $false }
}
Add-Row 'tailscale.status' $false $tsOk $(if ($tsOk) { 'private tailnet reachable' } else { 'not verified' })

$failedRequired = @($rows | Where-Object { $_.required -and -not $_.ok })
$ok = ($failedRequired.Count -eq 0)
$result = [ordered]@{
  schema = 'tgg.mvp.doctor.v1'
  version = '2027.1.0'
  ok = $ok
  repoRoot = $RepoRoot
  checks = @($rows)
}

if ($Json) {
  $result | ConvertTo-Json -Depth 6
} else {
  Write-Host 'TGG MVP Doctor 2027'
  foreach ($r in $rows) {
    $tag = 'ok  '
    if (-not $r.ok) { $tag = if ($r.required) { 'FAIL' } else { 'miss' } }
    Write-Host ('  [' + $tag + '] ' + $r.id + ' - ' + $r.detail)
  }
  Write-Host ''
  Write-Host ('result: ' + $(if ($ok) { 'OK' } else { 'FAILED' }))
}

if ($ok) { exit 0 } else { exit 2 }
