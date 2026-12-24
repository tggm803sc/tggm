<#
TGG MVP Bootstrap 2027 - installer tests.
Windows PowerShell 5.1. ASCII only. No Pester dependency. Uses temp folders only.
Run: powershell -NoProfile -ExecutionPolicy Bypass -File Bootstrap-TggMvp.Tests.ps1
#>
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$script:passed = 0
$script:failed = 0

function Check {
  param([string]$Name, [bool]$Ok, [string]$Detail = '')
  if ($Ok) { $script:passed++; Write-Host ('PASS: ' + $Name) }
  else { $script:failed++; Write-Host ('FAIL: ' + $Name + $(if ($Detail) { ' - ' + $Detail } else { '' })) }
}

function Invoke-TggScript {
  param([string]$File, [string[]]$Arguments = @())
  $raw = & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $File @Arguments 2>&1 | Out-String
  return @{ exit = $LASTEXITCODE; out = $raw }
}

function Convert-OutJson {
  param([string]$Text)
  try { return ($Text | ConvertFrom-Json) } catch { return $null }
}

$root = $PSScriptRoot
$bootstrap = Join-Path $root 'Bootstrap-TggMvp.ps1'
$doctor = Join-Path $root 'TGG-Doctor.ps1'
$installCmd = Join-Path $root 'TGG-Install.cmd'
$manifestFile = Join-Path $root 'Bootstrap-TggMvp.manifest.json'
$repoRoot = Split-Path -Parent $root
$recoveryDb = 'D:\TGG\RecoveryEngine\tgg-recovery.db'
$stamp = [guid]::NewGuid().ToString('N').Substring(0, 8)
$tmp = Join-Path $env:TEMP ('tgg-mvp-test-' + $stamp)
$tmpWt = Join-Path $env:TEMP ('tgg-mvp-test-wt-' + $stamp)

try {
  # 1. Default mode is Plan and writes nothing.
  $r = Invoke-TggScript -File $bootstrap -Arguments @('-Json', '-InstallRoot', $tmp)
  $j = Convert-OutJson $r.out
  Check 'default mode is Plan' ($r.exit -eq 0 -and $j -and $j.mode -eq 'Plan') ('exit=' + $r.exit)
  Check 'Plan creates nothing' (-not (Test-Path $tmp))
  Check 'Plan reports 8 layers' ($j -and @($j.layers).Count -eq 8)
  $planIds = @($j.checks | ForEach-Object { $_.id })
  Check 'Plan checks all four ports' ((@('ports.connect', 'ports.higgsfield', 'ports.mission-control', 'ports.ollama') | Where-Object { $planIds -notcontains $_ }).Count -eq 0)

  # 2. Doctor reports environment.
  $d = Invoke-TggScript -File $doctor -Arguments @('-Json')
  $dj = Convert-OutJson $d.out
  Check 'doctor exits 0 on required tools' ($d.exit -eq 0 -and $dj -and $dj.ok) ('exit=' + $d.exit)
  $docIds = @($dj.checks | ForEach-Object { $_.id })
  Check 'doctor checks ports and tailscale' (($docIds -contains 'port.ollama') -and ($docIds -contains 'tailscale.status') -and ($docIds -contains 'unreal.engine'))

  # 3. Verify before install is a clear refusal.
  $v0 = Invoke-TggScript -File $bootstrap -Arguments @('-Mode', 'Verify', '-InstallRoot', $tmp, '-Json')
  Check 'Verify without install exits 2' ($v0.exit -eq 2)

  # 4. Install (no worktree) into temp folder.
  $r = Invoke-TggScript -File $bootstrap -Arguments @('-Mode', 'Install', '-InstallRoot', $tmp, '-Json', '-NoWorktree')
  $j = Convert-OutJson $r.out
  Check 'Install exits 0' ($r.exit -eq 0 -and $j -and $j.ok) ('exit=' + $r.exit)
  $installedManifest = Join-Path $tmp 'install-manifest.json'
  Check 'Install writes install manifest' (Test-Path $installedManifest)
  Check 'Install writes an evidence receipt' ($j -and $j.receipt -and (Test-Path $j.receipt))
  Check 'Install leaves Recovery Engine database in place' (Test-Path $recoveryDb)
  $im = Get-Content -Raw -Path $installedManifest | ConvertFrom-Json
  Check 'manifest records 8 installer files with hashes' (@($im.files | Where-Object { $_.sha256 }).Count -eq 8)
  Check 'manifest records boundaries (no service or DB writes)' ($im.boundaries.windowsServicesTouched -eq $false -and $im.boundaries.recoveryDatabaseWrite -eq $false -and $im.boundaries.elevationRequested -eq $false)

  # 5. Capability registry is honest.
  $autoManifest = Get-Content -Raw -Path (Join-Path $repoRoot 'tgg-auto\manifest.json') | ConvertFrom-Json
  $cap = $im.capabilities
  $unknown = @($cap.measured | Where-Object { $autoManifest.capabilities -notcontains $_ })
  Check 'measured capabilities all exist in tgg-auto manifest' ($unknown.Count -eq 0) ($unknown -join ', ')
  Check '128 target is not claimed complete' ($cap.targetClaimedComplete -eq $false -and $cap.completedCount -le @($cap.measured).Count)
  $local = Get-Content -Raw -Path $manifestFile | ConvertFrom-Json
  Check 'static manifest matches 8 layers and 5 modes' (@($local.layers).Count -eq 8 -and @($local.modes).Count -eq 5)

  # 6. Verify after install.
  $v1 = Invoke-TggScript -File $bootstrap -Arguments @('-Mode', 'Verify', '-InstallRoot', $tmp, '-Json')
  Check 'Verify after install exits 0' ($v1.exit -eq 0) ('exit=' + $v1.exit)
  $v1j = Convert-OutJson $v1.out
  Check 'Verify writes a receipt' ($v1j -and $v1j.receipt -and (Test-Path $v1j.receipt))

  # 7. Repair recreates missing installer-owned folder.
  Remove-Item -Path (Join-Path $tmp 'pids') -Recurse -Force
  $rp = Invoke-TggScript -File $bootstrap -Arguments @('-Mode', 'Repair', '-InstallRoot', $tmp, '-Json')
  Check 'Repair recreates pids folder and exits 0' ($rp.exit -eq 0 -and (Test-Path (Join-Path $tmp 'pids'))) ('exit=' + $rp.exit)

  # 8. Verify detects a changed file hash.
  $im.files[0].sha256 = ('0' * 64)
  $im | ConvertTo-Json -Depth 8 | Set-Content -Path $installedManifest -Encoding ASCII
  $v2 = Invoke-TggScript -File $bootstrap -Arguments @('-Mode', 'Verify', '-InstallRoot', $tmp, '-Json')
  Check 'Verify exits 3 when a recorded hash changes' ($v2.exit -eq 3) ('exit=' + $v2.exit)

  # 9. Rollback removes only the install root and keeps a backup.
  $rb = Invoke-TggScript -File $bootstrap -Arguments @('-Mode', 'Rollback', '-InstallRoot', $tmp, '-Json')
  $rbj = Convert-OutJson $rb.out
  Check 'Rollback exits 0' ($rb.exit -eq 0 -and $rbj -and $rbj.ok) ('exit=' + $rb.exit)
  Check 'Rollback removes install root' (-not (Test-Path $tmp))
  Check 'Rollback keeps a named backup' ($rbj -and $rbj.backupPath -and (Test-Path $rbj.backupPath))
  Check 'Rollback leaves Recovery Engine database in place' (Test-Path $recoveryDb)
  if ($rbj -and $rbj.backupPath -and (Test-Path $rbj.backupPath)) { Remove-Item -Path $rbj.backupPath -Recurse -Force }

  # 10. Install with isolated worktree, verify, rollback.
  $rw = Invoke-TggScript -File $bootstrap -Arguments @('-Mode', 'Install', '-InstallRoot', $tmpWt, '-Json')
  $rwj = Convert-OutJson $rw.out
  Check 'Install with worktree exits 0' ($rw.exit -eq 0 -and $rwj -and $rwj.ok) ('exit=' + $rw.exit + ' ' + ($rwj.actions -join '; '))
  Check 'isolated worktree contains tgg-auto manifest' (Test-Path (Join-Path $tmpWt 'freebuff-suite\tgg-auto\manifest.json'))
  $vw = Invoke-TggScript -File $bootstrap -Arguments @('-Mode', 'Verify', '-InstallRoot', $tmpWt, '-Json')
  Check 'Verify with worktree exits 0' ($vw.exit -eq 0) ('exit=' + $vw.exit)
  $rbw = Invoke-TggScript -File $bootstrap -Arguments @('-Mode', 'Rollback', '-InstallRoot', $tmpWt, '-Json')
  $rbwj = Convert-OutJson $rbw.out
  Check 'Rollback with worktree exits 0' ($rbw.exit -eq 0 -and $rbwj -and $rbwj.ok) ('exit=' + $rbw.exit)
  Check 'Rollback removes worktree path' (-not (Test-Path $tmpWt))
  $wtList = (& git -C $repoRoot worktree list 2>$null | Out-String)
  Check 'Rollback unregisters worktree from git' ($wtList -notmatch [regex]::Escape($tmpWt.Replace('\', '/'))) 
  if ($rbwj -and $rbwj.backupPath -and (Test-Path $rbwj.backupPath)) { Remove-Item -Path $rbwj.backupPath -Recurse -Force }

  # 11. Files are ASCII only and the cmd wrapper points at the bootstrap.
  $nonAscii = @()
  foreach ($f in (Get-ChildItem -Path $root -File)) {
    if ($f.Name -like '*.json' -or $f.Name -like '*.ps1' -or $f.Name -like '*.cmd') {
      $bytes = [System.IO.File]::ReadAllBytes($f.FullName)
      if (@($bytes | Where-Object { $_ -gt 127 }).Count -gt 0) { $nonAscii += $f.Name }
    }
  }
  Check 'installer files are ASCII only' ($nonAscii.Count -eq 0) ($nonAscii -join ', ')
  Check 'TGG-Install.cmd calls the bootstrap' ((Test-Path $installCmd) -and ((Get-Content -Raw -Path $installCmd) -match 'Bootstrap-TggMvp\.ps1'))
}
finally {
  foreach ($p in @($tmp, $tmpWt)) {
    if (Test-Path $p) { Remove-Item -Path $p -Recurse -Force -ErrorAction SilentlyContinue }
  }
}

Write-Host ''
Write-Host ('RESULT: passed=' + $script:passed + ' failed=' + $script:failed)
if ($script:failed -gt 0) { exit 1 } else { exit 0 }
