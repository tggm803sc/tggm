<#
TGG MVP Bootstrap 2027 - installer for the TGG MVP layers.
Windows PowerShell 5.1 compatible. ASCII only. No admin rights.
Default mode is Plan: it writes nothing, starts nothing and stops nothing.
The installer owns only its install root. It never writes the Recovery Engine
database, never stops or replaces Windows services and never requests elevation.
#>
[CmdletBinding()]
param(
  [ValidateSet('Plan', 'Install', 'Verify', 'Repair', 'Rollback')]
  [string]$Mode = 'Plan',
  [string]$RepoRoot = '',
  [string]$InstallRoot = '',
  [string]$UnrealProject = 'C:\Users\mjaco\TGG-WORLD-MASTER-2027',
  [string]$RecoveryRoot = 'D:\TGG\RecoveryEngine',
  [switch]$NoWorktree,
  [switch]$Json
)

$ErrorActionPreference = 'Stop'
if (-not $RepoRoot) { $RepoRoot = Split-Path -Parent $PSScriptRoot }
if (-not $InstallRoot) {
  if ($env:LOCALAPPDATA) { $InstallRoot = Join-Path $env:LOCALAPPDATA 'TGG\MVP-2027' }
  else { $InstallRoot = Join-Path $env:USERPROFILE 'TGG-MVP-2027' }
}
$InstallRoot = [System.IO.Path]::GetFullPath($InstallRoot)

$Version = '2027.1.0'
$ManifestName = 'install-manifest.json'
$SourceManifest = Join-Path $PSScriptRoot 'Bootstrap-TggMvp.manifest.json'
$InstallerFiles = @(
  'Bootstrap-TggMvp.ps1',
  'TGG-Install.cmd',
  'TGG-Doctor.ps1',
  'TGG-Start.ps1',
  'TGG-Stop.ps1',
  'TGG-Rollback.ps1',
  'Bootstrap-TggMvp.Tests.ps1',
  'Bootstrap-TggMvp.manifest.json'
)
$Ports = @(
  @{ id = 'ports.connect';        port = 10050; label = 'TGG CONNECT' },
  @{ id = 'ports.higgsfield';     port = 10040; label = 'TGG Higgsfield' },
  @{ id = 'ports.mission-control'; port = 10080; label = 'Mission Control' },
  @{ id = 'ports.ollama';         port = 11434; label = 'Ollama' }
)
$Layers = @(
  @{ id = 1; name = 'FreeBuff suite in isolated worktree';                         checks = @('tgg-auto.manifest', 'tools.node', 'tools.git') },
  @{ id = 2; name = 'TGG Auto PowerShell application';                             checks = @('tgg-auto.ps1', 'tgg-auto.cmd') },
  @{ id = 3; name = 'Persistent scheduling, crash recovery, SQLite evidence';      checks = @('tgg-auto.manifest', 'recovery.db', 'recovery.heartbeat') },
  @{ id = 4; name = 'Local AI agent and failover';                                 checks = @('ports.ollama', 'ollama.model') },
  @{ id = 5; name = 'Unreal automation without competing builds';                  checks = @('unreal.project', 'unreal.engine') },
  @{ id = 6; name = 'Authenticated private mobile controls';                       checks = @('net.tailscale', 'mobile.loopback') },
  @{ id = 7; name = 'TGG Higgsfield local capabilities';                           checks = @('ports.higgsfield') },
  @{ id = 8; name = 'Installation, recovery, security and integration verification'; checks = @('installer.files') }
)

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

function Invoke-Native {
  param([string]$Exe, [string[]]$Arguments)
  $old = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    $lines = @(& $Exe @Arguments 2>&1 | ForEach-Object { $_.ToString() })
    $code = $LASTEXITCODE
  } finally { $ErrorActionPreference = $old }
  return @{ code = $code; out = $lines }
}

function Get-OllamaModels {
  try {
    $r = Invoke-RestMethod -Uri 'http://127.0.0.1:11434/api/tags' -TimeoutSec 3 -UseBasicParsing
    if ($r -and $r.models) { return @($r.models | ForEach-Object { [string]$_.name }) }
  } catch { }
  return @()
}

function Get-EnvironmentChecks {
  $items = New-Object System.Collections.ArrayList
  $node = Get-ToolPath 'node'
  $git = Get-ToolPath 'git'
  $tailscale = Get-ToolPath 'tailscale'
  [void]$items.Add([pscustomobject]@{ id = 'tools.node'; required = $true; ok = [bool]$node; detail = $(if ($node) { $node } else { 'missing' }) })
  [void]$items.Add([pscustomobject]@{ id = 'tools.git'; required = $true; ok = [bool]$git; detail = $(if ($git) { $git } else { 'missing' }) })
  [void]$items.Add([pscustomobject]@{ id = 'tools.powershell'; required = $false; ok = $true; detail = $PSVersionTable.PSVersion.ToString() })
  $autoManifest = Join-Path $RepoRoot 'tgg-auto\manifest.json'
  [void]$items.Add([pscustomobject]@{ id = 'tgg-auto.manifest'; required = $true; ok = (Test-Path $autoManifest); detail = $autoManifest })
  [void]$items.Add([pscustomobject]@{ id = 'tgg-auto.ps1'; required = $false; ok = (Test-Path (Join-Path $RepoRoot 'tgg-auto\TGG-Auto.ps1')); detail = (Join-Path $RepoRoot 'tgg-auto\TGG-Auto.ps1') })
  [void]$items.Add([pscustomobject]@{ id = 'tgg-auto.cmd'; required = $false; ok = (Test-Path (Join-Path $RepoRoot 'tgg-auto\TGG-Auto.cmd')); detail = (Join-Path $RepoRoot 'tgg-auto\TGG-Auto.cmd') })
  $db = Join-Path $RecoveryRoot 'tgg-recovery.db'
  [void]$items.Add([pscustomobject]@{ id = 'recovery.db'; required = $false; ok = (Test-Path $db); detail = $db })
  $hb = Join-Path $RecoveryRoot 'heartbeat.json'
  [void]$items.Add([pscustomobject]@{ id = 'recovery.heartbeat'; required = $false; ok = (Test-Path $hb); detail = $hb })
  [void]$items.Add([pscustomobject]@{ id = 'unreal.project'; required = $false; ok = (Test-Path $UnrealProject); detail = $UnrealProject })
  $engine = @()
  $pf = $env:ProgramFiles
  if ($pf -and (Test-Path (Join-Path $pf 'Epic Games'))) {
    $engine = @(Get-ChildItem -Path (Join-Path $pf 'Epic Games') -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -like 'UE_*' } | ForEach-Object { $_.FullName })
  }
  [void]$items.Add([pscustomobject]@{ id = 'unreal.engine'; required = $false; ok = ($engine.Count -gt 0); detail = $(if ($engine.Count -gt 0) { ($engine -join '; ') } else { 'not found' }) })
  foreach ($p in $Ports) {
    $up = Test-TcpPort -Port $p.port
    [void]$items.Add([pscustomobject]@{ id = $p.id; required = $false; ok = $up; detail = ($p.label + ' 127.0.0.1:' + $p.port + ' ' + $(if ($up) { 'listening' } else { 'not listening' })) })
  }
  $models = @()
  if (Test-TcpPort -Port 11434) { $models = Get-OllamaModels }
  $hasModel = ($models -contains 'tgg-studio-coder:latest')
  [void]$items.Add([pscustomobject]@{ id = 'ollama.model'; required = $false; ok = $hasModel; detail = $(if ($hasModel) { 'tgg-studio-coder:latest present' } elseif ($models.Count -gt 0) { 'models: ' + ($models -join ', ') } else { 'not verified' }) })
  $tsOk = $false
  if ($tailscale) {
    try { $null = & $tailscale status 2>$null; $tsOk = ($LASTEXITCODE -eq 0) } catch { $tsOk = $false }
  }
  [void]$items.Add([pscustomobject]@{ id = 'net.tailscale'; required = $false; ok = $tsOk; detail = $(if ($tsOk) { 'private tailnet reachable' } else { 'not verified' }) })
  $serverFile = Join-Path $RepoRoot 'tgg-auto\server.mjs'
  $terminalFile = Join-Path $RepoRoot 'tgg-auto\terminal.mjs'
  $mobileOk = ((Test-Path $serverFile) -and (Test-Path $terminalFile))
  [void]$items.Add([pscustomobject]@{ id = 'mobile.loopback'; required = $false; ok = $mobileOk; detail = 'loopback 127.0.0.1:10080 with token-gated terminal' })
  $missing = @($InstallerFiles | Where-Object { -not (Test-Path (Join-Path $PSScriptRoot $_)) })
  [void]$items.Add([pscustomobject]@{ id = 'installer.files'; required = $true; ok = ($missing.Count -eq 0); detail = $(if ($missing.Count -eq 0) { 'all installer files present' } else { 'missing: ' + ($missing -join ', ') }) })
  return $items
}

function Get-LayerReport {
  param($Checks)
  $map = @{}
  foreach ($c in $Checks) { $map[$c.id] = $c.ok }
  $out = New-Object System.Collections.ArrayList
  foreach ($l in $Layers) {
    $okCount = 0
    $missing = @()
    foreach ($cid in $l.checks) {
      if ($map.ContainsKey($cid) -and $map[$cid]) { $okCount++ } else { $missing += $cid }
    }
    $state = 'partial'
    if ($okCount -eq $l.checks.Count) { $state = 'ready' }
    if ($okCount -eq 0) { $state = 'missing' }
    [void]$out.Add([pscustomobject]@{ id = $l.id; name = $l.name; state = $state; missing = $missing })
  }
  return $out
}

function Get-FileHashMap {
  param([string]$BaseDir, [string[]]$Names)
  $list = @()
  foreach ($n in $Names) {
    $p = Join-Path $BaseDir $n
    if (Test-Path $p) {
      $h = (Get-FileHash -Algorithm SHA256 -Path $p).Hash.ToLower()
      $list += [pscustomobject]@{ name = $n; sha256 = $h; bytes = (Get-Item $p).Length }
    } else {
      $list += [pscustomobject]@{ name = $n; sha256 = $null; bytes = 0 }
    }
  }
  return $list
}

function Write-Receipt {
  param([string]$Dir, [string]$ModeName, $Payload)
  if (-not (Test-Path $Dir)) { return $null }
  $stamp = (Get-Date).ToUniversalTime().ToString('yyyyMMdd-HHmmss')
  $path = Join-Path $Dir ($stamp + '-' + $ModeName.ToLower() + '.json')
  $json = $Payload | ConvertTo-Json -Depth 8
  Set-Content -Path $path -Value $json -Encoding ASCII
  return $path
}

function Get-PlanText {
  return @(
    'Detect paths, tools, ports and versions without changing anything.',
    ('Install creates only ' + $InstallRoot + ' with a manifest, evidence and pid folders.'),
    'Install adds a detached isolated git worktree of this suite unless -NoWorktree is set.',
    'No Windows service is stopped or replaced. No Recovery Engine database write. No elevation.',
    'Verify compares installer-owned file hashes and reports environment state.',
    'Repair restores missing installer-owned folders and the owned worktree.',
    'Rollback removes only installer-owned paths and reports the backup path.'
  )
}

function Write-OutputReport {
  param($Result)
  if ($Json) { $Result | ConvertTo-Json -Depth 8; return }
  Write-Host ('TGG MVP Bootstrap 2027 - mode ' + $Result.mode)
  Write-Host ('install root : ' + $Result.installRoot)
  Write-Host ('result       : ' + $(if ($Result.ok) { 'OK' } else { 'FAILED' }))
  Write-Host ''
  Write-Host 'Checks:'
  foreach ($c in $Result.checks) {
    $tag = 'ok  '
    if (-not $c.ok) { $tag = if ($c.required) { 'FAIL' } else { 'miss' } }
    Write-Host ('  [' + $tag + '] ' + $c.id + ' - ' + $c.detail)
  }
  Write-Host ''
  Write-Host 'Layers:'
  foreach ($l in $Result.layers) { Write-Host ('  ' + $l.id + '. ' + $l.name + ' : ' + $l.state) }
  if ($Result.actions -and $Result.actions.Count -gt 0) {
    Write-Host ''
    Write-Host 'Actions:'
    foreach ($a in $Result.actions) { Write-Host ('  - ' + $a) }
  }
  if ($Result.plan -and $Result.plan.Count -gt 0) {
    Write-Host ''
    Write-Host 'Plan:'
    foreach ($p in $Result.plan) { Write-Host ('  - ' + $p) }
  }
  if ($Result.receipt) { Write-Host ''; Write-Host ('receipt: ' + $Result.receipt) }
}

$actions = New-Object System.Collections.ArrayList
$result = [ordered]@{
  schema = 'tgg.mvp.bootstrap.result.v1'
  version = $Version
  mode = $Mode
  ok = $false
  changed = $false
  installRoot = $InstallRoot
  repoRoot = $RepoRoot
  actions = @()
  plan = @()
  checks = @()
  layers = @()
  receipt = $null
  backupPath = $null
}
$exitCode = 0

try {
  $checks = @(Get-EnvironmentChecks)
  $result.checks = $checks
  $requiredFailed = @($checks | Where-Object { $_.required -and -not $_.ok })

  if ($Mode -eq 'Plan') {
    $result.plan = @(Get-PlanText)
    $result.ok = ($requiredFailed.Count -eq 0)
    if (-not $result.ok) { $exitCode = 2 }
  }
  elseif ($Mode -eq 'Install') {
    $existingManifest = Join-Path $InstallRoot $ManifestName
    if (Test-Path $existingManifest) {
      [void]$actions.Add('already installed: run Verify or Repair instead')
      $result.ok = $false
      $exitCode = 2
    } elseif (Test-Path $InstallRoot) {
      [void]$actions.Add('refusing to overwrite existing directory without manifest: ' + $InstallRoot)
      $result.ok = $false
      $exitCode = 2
    } elseif ($requiredFailed.Count -gt 0) {
      [void]$actions.Add('missing required tools: ' + (($requiredFailed | ForEach-Object { $_.id }) -join ', '))
      $result.ok = $false
      $exitCode = 2
    } else {
      $script:installRootCreated = $true
      New-Item -ItemType Directory -Path $InstallRoot -Force | Out-Null
      New-Item -ItemType Directory -Path (Join-Path $InstallRoot 'evidence') -Force | Out-Null
      New-Item -ItemType Directory -Path (Join-Path $InstallRoot 'pids') -Force | Out-Null
      New-Item -ItemType Directory -Path (Join-Path $InstallRoot 'logs') -Force | Out-Null
      [void]$actions.Add('created install root ' + $InstallRoot)

      $commitR = Invoke-Native -Exe 'git' -Arguments @('-C', $RepoRoot, 'rev-parse', 'HEAD')
      $commit = ''
      if ($commitR.code -eq 0 -and $commitR.out.Count -gt 0) { $commit = ([string]$commitR.out[0]).Trim() } else { $commit = 'unknown' }
      $branchR = Invoke-Native -Exe 'git' -Arguments @('-C', $RepoRoot, 'rev-parse', '--abbrev-ref', 'HEAD')
      $branch = ''
      if ($branchR.code -eq 0 -and $branchR.out.Count -gt 0) { $branch = ([string]$branchR.out[0]).Trim() } else { $branch = 'unknown' }

      $wtEnabled = (-not $NoWorktree)
      $wtPath = Join-Path $InstallRoot 'freebuff-suite'
      if ($wtEnabled) {
        $wtR = Invoke-Native -Exe 'git' -Arguments @('-C', $RepoRoot, 'worktree', 'add', '--detach', $wtPath, 'HEAD')
        if ($wtR.code -ne 0) { throw ('git worktree add failed: ' + ($wtR.out -join ' ')) }
        [void]$actions.Add('created isolated worktree at ' + $wtPath + ' (commit ' + $commit + ')')
      } else {
        [void]$actions.Add('worktree creation skipped (-NoWorktree)')
      }

      $source = Get-Content -Raw -Path $SourceManifest | ConvertFrom-Json
      $manifest = [ordered]@{
        schema = 'tgg.mvp.install-manifest.v1'
        name = 'TGG MVP Bootstrap 2027'
        version = $Version
        installedAt = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
        installRoot = $InstallRoot
        repoRoot = $RepoRoot
        repoCommit = $commit
        repoBranch = $branch
        worktree = [ordered]@{ enabled = $wtEnabled; path = $wtPath; commit = $commit }
        ownedPaths = @($InstallRoot)
        files = @(Get-FileHashMap -BaseDir $PSScriptRoot -Names $InstallerFiles)
        layers = $source.layers
        capabilities = $source.capabilities
        boundaries = $source.boundaries
      }
      $manifest | ConvertTo-Json -Depth 8 | Set-Content -Path $existingManifest -Encoding ASCII
      [void]$actions.Add('wrote ' + $existingManifest)
      $result.manifestPath = $existingManifest
      $result.ok = $true
      $result.changed = $true
    }
  }
  elseif ($Mode -eq 'Verify' -or $Mode -eq 'Repair') {
    $manifestPath = Join-Path $InstallRoot $ManifestName
    if (-not (Test-Path $manifestPath)) {
      [void]$actions.Add('not installed: no manifest at ' + $manifestPath)
      $result.ok = $false
      $exitCode = 2
    } else {
      $manifest = Get-Content -Raw -Path $manifestPath | ConvertFrom-Json
      $mismatch = @()
      $missingRepo = @()
      foreach ($f in $manifest.files) {
        $p = Join-Path $PSScriptRoot $f.name
        if (-not (Test-Path $p)) { $missingRepo += $f.name; continue }
        $h = (Get-FileHash -Algorithm SHA256 -Path $p).Hash.ToLower()
        if ($f.sha256 -and $h -ne $f.sha256) { $mismatch += $f.name }
      }
      if ($Mode -eq 'Verify') {
        if ($missingRepo.Count -gt 0) { [void]$actions.Add('missing installer files: ' + ($missingRepo -join ', ')) }
        if ($mismatch.Count -gt 0) { [void]$actions.Add('changed since install: ' + ($mismatch -join ', ')) }
        $wtOk = $true
        if ($manifest.worktree.enabled) {
          $wtOk = Test-Path (Join-Path $manifest.worktree.path 'tgg-auto\manifest.json')
          if (-not $wtOk) { [void]$actions.Add('owned worktree missing: ' + $manifest.worktree.path) }
        }
        $result.ok = (($missingRepo.Count -eq 0) -and ($mismatch.Count -eq 0) -and $wtOk -and ($requiredFailed.Count -eq 0))
        if (-not $result.ok) { $exitCode = 3 }
      } else {
        $repaired = @()
        if ($missingRepo.Count -gt 0) {
          [void]$actions.Add('cannot repair missing installer files: ' + ($missingRepo -join ', '))
          $result.ok = $false
          $exitCode = 3
        } else {
          foreach ($sub in @('evidence', 'pids', 'logs')) {
            $d = Join-Path $InstallRoot $sub
            if (-not (Test-Path $d)) { New-Item -ItemType Directory -Path $d -Force | Out-Null; $repaired += $sub }
          }
          if ($manifest.worktree.enabled -and -not (Test-Path (Join-Path $manifest.worktree.path 'tgg-auto\manifest.json'))) {
            $wtR = Invoke-Native -Exe 'git' -Arguments @('-C', $RepoRoot, 'worktree', 'add', '--detach', $manifest.worktree.path, $manifest.worktree.commit)
            if ($wtR.code -ne 0) { [void]$actions.Add('worktree repair failed: ' + ($wtR.out -join ' ')); $result.ok = $false; $exitCode = 3 }
            else { $repaired += 'worktree' }
          }
          if ($mismatch.Count -gt 0) { [void]$actions.Add('files changed since install (kept, hashes refreshed on next Install): ' + ($mismatch -join ', ')) }
          foreach ($r in $repaired) { [void]$actions.Add('repaired ' + $r) }
          if ($exitCode -eq 0) { $result.ok = $true; $result.changed = ($repaired.Count -gt 0) }
        }
      }
    }
  }
  elseif ($Mode -eq 'Rollback') {
    $manifestPath = Join-Path $InstallRoot $ManifestName
    if (-not (Test-Path $manifestPath)) {
      [void]$actions.Add('nothing to roll back: no install manifest at ' + $manifestPath)
      $result.ok = $true
    } else {
      $manifest = Get-Content -Raw -Path $manifestPath | ConvertFrom-Json
      $wtPath = [System.IO.Path]::GetFullPath($manifest.worktree.path)
      $rootFull = [System.IO.Path]::GetFullPath($InstallRoot)
      if (-not $wtPath.StartsWith($rootFull, [System.StringComparison]::OrdinalIgnoreCase)) {
        throw ('refusing rollback: worktree path is outside the install root: ' + $wtPath)
      }
      if ($manifest.worktree.enabled -and (Test-Path $wtPath)) {
        $rmR = Invoke-Native -Exe 'git' -Arguments @('-C', $RepoRoot, 'worktree', 'remove', '--force', $wtPath)
        if ($rmR.code -ne 0) { throw ('git worktree remove failed: ' + ($rmR.out -join ' ')) }
        [void]$actions.Add('removed owned worktree ' + $wtPath)
      }
      $stamp = (Get-Date).ToUniversalTime().ToString('yyyyMMdd-HHmmss')
      $backup = $InstallRoot + '.rollback-' + $stamp
      Move-Item -Path $InstallRoot -Destination $backup
      $result.backupPath = $backup
      [void]$actions.Add('moved installer-owned root to ' + $backup)
      [void]$actions.Add('Recovery Engine database and Windows services were not touched')
      $result.ok = $true
      $result.changed = $true
    }
  }
}
catch {
  [void]$actions.Add('error: ' + $_.Exception.Message)
  $result.ok = $false
  $exitCode = 1
  if ($Mode -eq 'Install' -and $script:installRootCreated -and -not (Test-Path (Join-Path $InstallRoot $ManifestName))) {
    $null = Invoke-Native -Exe 'git' -Arguments @('-C', $RepoRoot, 'worktree', 'prune')
    if (Test-Path $InstallRoot) { Remove-Item -Path $InstallRoot -Recurse -Force -ErrorAction SilentlyContinue }
    [void]$actions.Add('cleaned up incomplete install root')
  }
}

$result.actions = @($actions)
$result.layers = @(Get-LayerReport -Checks $result.checks)

if ($Mode -ne 'Plan' -and (Test-Path (Join-Path $InstallRoot 'evidence'))) {
  $payload = [ordered]@{
    schema = 'tgg.mvp.receipt.v1'
    kind = 'bootstrap'
    mode = $Mode
    ok = $result.ok
    changed = $result.changed
    at = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
    installRoot = $InstallRoot
    repoCommit = $result.repoCommit
    actions = $result.actions
    checks = $result.checks
    layers = $result.layers
    backupPath = $result.backupPath
    scriptSha256 = (Get-FileHash -Algorithm SHA256 -Path $PSCommandPath).Hash.ToLower()
  }
  $receipt = Write-Receipt -Dir (Join-Path $InstallRoot 'evidence') -ModeName $Mode -Payload $payload
  if ($receipt) { $result.receipt = $receipt }
}

Write-OutputReport -Result $result
exit $exitCode
