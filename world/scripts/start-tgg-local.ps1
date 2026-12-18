$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Node.js 22 is required' }
npm.cmd ci
if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed' }
npm.cmd run build
if ($LASTEXITCODE -ne 0) { throw 'TGG build failed' }
$env:TGG_HOST_BIND = '127.0.0.1'
$env:TGG_HOST_PORT = '8080'
$env:TGG_HOST_ROOT = Join-Path (Get-Location) 'dist'
Write-Host 'TGG Server: http://127.0.0.1:8080/'
node scripts/tgg-hosting.mjs
if ($LASTEXITCODE -ne 0) { throw 'TGG Server exited with an error' }
