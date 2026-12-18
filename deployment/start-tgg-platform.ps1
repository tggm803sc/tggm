# TGG Platform one-shot local host for Windows PowerShell 7+
$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest
$Root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
foreach ($Command in @("node", "git")) {
  if (-not (Get-Command $Command -ErrorAction SilentlyContinue)) { throw "Missing required command: $Command" }
}
Push-Location $Root
try {
  node scripts/tgg-platform-start.mjs @args
  if ($LASTEXITCODE -ne 0) { throw "TGG platform launcher failed with exit code $LASTEXITCODE" }
} finally { Pop-Location }
