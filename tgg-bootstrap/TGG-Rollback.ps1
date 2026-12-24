<#
TGG MVP Rollback 2027 - remove only installer-owned paths.
Windows PowerShell 5.1. ASCII only. Calls Bootstrap-TggMvp.ps1 -Mode Rollback.
The Recovery Engine database and all Windows services are left untouched.
#>
[CmdletBinding()]
param(
  [string]$RepoRoot = '',
  [string]$InstallRoot = '',
  [switch]$Json
)

$ErrorActionPreference = 'Stop'
$bootstrap = Join-Path $PSScriptRoot 'Bootstrap-TggMvp.ps1'
$argList = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $bootstrap, '-Mode', 'Rollback')
if ($RepoRoot) { $argList += @('-RepoRoot', $RepoRoot) }
if ($InstallRoot) { $argList += @('-InstallRoot', $InstallRoot) }
if ($Json) { $argList += '-Json' }

& powershell.exe @argList
exit $LASTEXITCODE
