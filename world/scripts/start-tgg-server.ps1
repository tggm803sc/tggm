param([switch]$Stop)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
if ($Stop) {
  docker compose -f compose.tgg-server.yml down
  if ($LASTEXITCODE -ne 0) { throw 'TGG Server stop failed' }
  exit
}
docker compose -f compose.tgg-server.yml up -d --build
if ($LASTEXITCODE -ne 0) { throw 'TGG Server startup failed' }
for ($i=0; $i -lt 60; $i++) {
  try {
    $health = Invoke-RestMethod -Uri 'http://127.0.0.1:8080/healthz' -TimeoutSec 2
    if ($health.status -eq 'ok') {
      Start-Process 'http://127.0.0.1:8080/'
      exit
    }
  } catch {}
  Start-Sleep -Seconds 1
}
throw 'TGG Server did not become healthy'
