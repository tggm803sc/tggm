$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest
$Root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$WorkspaceRoot = Split-Path $Root -Parent
$TggOs = Join-Path $WorkspaceRoot "tgg-os"
$EnvFile = Join-Path $PSScriptRoot "tgg-deploy.env"
$Example = Join-Path $PSScriptRoot "tgg-deploy.env.example"
$Compose = Join-Path $PSScriptRoot "TGGDeployCompose.yml"
$DataDir = Join-Path $PSScriptRoot "tgg-deploy-data"
$Artifacts = Join-Path $PSScriptRoot "tgg-deploy-artifacts"
$ConnectData = Join-Path $PSScriptRoot "tgg-connect-data"
$SourceData = Join-Path $PSScriptRoot "tgg-source-data"
$ProjectsData = Join-Path $PSScriptRoot "tgg-projects-data"

foreach ($Command in @("node", "npm", "docker", "git")) {
  if (-not (Get-Command $Command -ErrorAction SilentlyContinue)) { throw "Missing required command: $Command" }
}
docker compose version | Out-Null
if (-not (Test-Path $TggOs -PathType Container)) {
  Write-Host "TGG OS checkout not found; cloning the official TGG OS repository..."
  git clone --depth 1 --branch main https://github.com/tggm803sc/tgg-os.git $TggOs
  if ($LASTEXITCODE -ne 0) { throw "Could not clone the TGG OS repository" }
}
if (-not (Test-Path (Join-Path $TggOs "package.json") -PathType Leaf)) { throw "TGG OS checkout is incomplete at $TggOs." }

New-Item -ItemType Directory -Force -Path $DataDir, $Artifacts, $ConnectData, $SourceData, $ProjectsData | Out-Null
if (-not (Test-Path $EnvFile)) { Copy-Item $Example $EnvFile }
$Lines = [System.Collections.Generic.List[string]]::new()
$Lines.AddRange([string[]](Get-Content $EnvFile))
$RandomBytes = New-Object byte[] 32
$RandomGenerator = [System.Security.Cryptography.RandomNumberGenerator]::Create()
try { $RandomGenerator.GetBytes($RandomBytes) } finally { $RandomGenerator.Dispose() }
$DeployToken = ([BitConverter]::ToString($RandomBytes)).Replace("-", "").ToLowerInvariant()
$ConnectBytes = New-Object byte[] 32
$RandomGenerator = [System.Security.Cryptography.RandomNumberGenerator]::Create()
try { $RandomGenerator.GetBytes($ConnectBytes) } finally { $RandomGenerator.Dispose() }
$ConnectToken = ([BitConverter]::ToString($ConnectBytes)).Replace("-", "").ToLowerInvariant()
$SourceBytes = New-Object byte[] 32
$RandomGenerator = [System.Security.Cryptography.RandomNumberGenerator]::Create()
try { $RandomGenerator.GetBytes($SourceBytes) } finally { $RandomGenerator.Dispose() }
$SourceToken = ([BitConverter]::ToString($SourceBytes)).Replace("-", "").ToLowerInvariant()
$Updates = @{ "TGG_DEPLOY_TOKEN" = $DeployToken; "TGG_CONNECT_TOKEN" = $ConnectToken; "TGG_SOURCE_GIT_TOKEN" = $SourceToken; "TGG_DEPLOY_UID" = "1000"; "TGG_DEPLOY_GID" = "1000"; "TGG_CONNECT_UID" = "1000"; "TGG_CONNECT_GID" = "1000"; "TGG_SOURCE_UID" = "1000"; "TGG_SOURCE_GID" = "1000"; "TGG_PROJECTS_UID" = "1000"; "TGG_PROJECTS_GID" = "1000" }
$Seen = @{}
for ($i = 0; $i -lt $Lines.Count; $i++) {
  if ($Lines[$i] -match '^([A-Z0-9_]+)=(.*)$') {
    $Key = $Matches[1]
    if ($Updates.ContainsKey($Key)) {
      if (($Key -eq "TGG_DEPLOY_TOKEN" -or $Key -eq "TGG_CONNECT_TOKEN" -or $Key -eq "TGG_SOURCE_GIT_TOKEN") -and $Matches[2] -and $Matches[2] -notlike "replace-with-*") { $Updates[$Key] = $Matches[2] }
      $Lines[$i] = "$Key=$($Updates[$Key])"
      $Seen[$Key] = $true
    }
  }
}
foreach ($Key in $Updates.Keys) { if (-not $Seen.ContainsKey($Key)) { $Lines.Add("$Key=$($Updates[$Key])") } }
[System.IO.File]::WriteAllLines($EnvFile, $Lines, [System.Text.UTF8Encoding]::new($false))
try {
  $CurrentUser = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
  & icacls.exe $EnvFile /inheritance:r /grant:r "$($CurrentUser):(F)" | Out-Null
  if ($LASTEXITCODE -ne 0) { Write-Warning "Could not restrict env-file ACL; protect deployment/tgg-deploy.env manually." }
} catch { Write-Warning "Could not set env-file ACL: $_" }

$env:TGG_WORKSPACE_ROOT = $WorkspaceRoot
$env:TGG_DEPLOY_DATA = $DataDir
$DomainLine = $Lines | Where-Object { $_ -match '^TGG_DEPLOY_DOMAIN=' } | Select-Object -First 1
$DomainsLine = $Lines | Where-Object { $_ -match '^TGG_DEPLOY_DOMAINS=' } | Select-Object -First 1
$PublicLine = $Lines | Where-Object { $_ -match '^TGG_DEPLOY_PUBLIC_URL=' } | Select-Object -First 1
$ConnectDomainLine = $Lines | Where-Object { $_ -match '^TGG_CONNECT_DOMAIN=' } | Select-Object -First 1
$ConnectDomain = if ($ConnectDomainLine) { $ConnectDomainLine -replace '^TGG_CONNECT_DOMAIN=', '' } else { '' }
$Domain = if ($DomainLine) { $DomainLine -replace '^TGG_DEPLOY_DOMAIN=', '' } else { '' }
$Domains = if ($DomainsLine) { $DomainsLine -replace '^TGG_DEPLOY_DOMAINS=', '' } else { '' }
if (-not $Domains) { $Domains = $Domain }
if (-not $Domain -and $Domains) { $Domain = ($Domains -split ',')[0].Trim() }
$DomainList = @($Domains -split ',' | ForEach-Object { $_.Trim().ToLowerInvariant() })
if ($ConnectDomain -and $DomainList -notcontains $ConnectDomain.Trim().ToLowerInvariant()) { throw "TGG_CONNECT_DOMAIN must also appear in TGG_DEPLOY_DOMAINS" }
if ($ConnectDomain -and (-not $Domain -or $Domain.Trim().ToLowerInvariant() -eq $ConnectDomain.Trim().ToLowerInvariant())) { throw "Set a separate TGG_DEPLOY_DOMAIN for TGG Deploy and TGG_CONNECT_DOMAIN for the API." }
$PublicUrl = if ($PublicLine) { $PublicLine -replace '^TGG_DEPLOY_PUBLIC_URL=', '' } else { '' }
if (-not $PublicUrl -and $Domain) { $PublicUrl = "https://$Domain" }
$env:VITE_TGG_DEPLOY_URL = $PublicUrl

Push-Location $Root
try {
  Write-Host "[1/5] Building and publishing TGG OS through TGG Deploy..."
  npm run tgg:deploy:build -- tgg-os
  if ($LASTEXITCODE -ne 0) { throw "TGG OS build/deploy failed with exit code $LASTEXITCODE" }
  Write-Host "[2/5] Testing, building and publishing TGG World Act I..."
  npm run tgg:deploy:build -- tgg-world
  if ($LASTEXITCODE -ne 0) { throw "TGG World build/deploy failed with exit code $LASTEXITCODE" }
  Write-Host "[3/6] Testing, building and publishing TGG Living City..."
  npm run tgg:deploy:build -- tgg-living-city
  if ($LASTEXITCODE -ne 0) { throw "TGG Living City build/deploy failed with exit code $LASTEXITCODE" }
  Write-Host "[4/6] Validating TGG Deploy container configuration..."
  docker compose --env-file $EnvFile -f $Compose config --quiet
  if ($LASTEXITCODE -ne 0) { throw "Docker Compose validation failed" }
  Write-Host "[5/6] Building and starting TGG Deploy..."
  if ($Domains) {
    Write-Host "Public HTTPS edge enabled for $Domains. Confirm DNS and ports 80/443 first."
    docker compose --env-file $EnvFile -f $Compose --profile public-edge up -d --build
  } else {
    Write-Host "No TGG_DEPLOY_DOMAIN set; starting private loopback-only mode."
    docker compose --env-file $EnvFile -f $Compose up -d --build tgg-deploy tgg-projects tgg-source tgg-connect
  }
  if ($LASTEXITCODE -ne 0) { throw "TGG Deploy container startup failed" }
  Write-Host "[6/6] Waiting for the local health endpoints..."
  $Healthy = $false
  for ($Attempt = 0; $Attempt -lt 30; $Attempt++) {
    try { $Health = Invoke-RestMethod -Uri "http://127.0.0.1:8788/v1/health" -TimeoutSec 3; $ConnectHealth = Invoke-RestMethod -Uri "http://127.0.0.1:10050/health" -TimeoutSec 3; $SourceHealth = Invoke-RestMethod -Uri "http://127.0.0.1:10030/health" -TimeoutSec 3; $ProjectsHealth = Invoke-RestMethod -Uri "http://127.0.0.1:10020/health" -TimeoutSec 3; if ($Health.ok -and $ConnectHealth.ok -and $SourceHealth.ok -and $ProjectsHealth.ok) { $Healthy = $true; break } } catch {}
    Start-Sleep -Seconds 2
  }
  if (-not $Healthy) { docker compose --env-file $EnvFile -f $Compose logs --tail=80 tgg-deploy; throw "TGG Deploy did not pass its health check" }
  Write-Host "TGG Native Deploy is healthy at http://127.0.0.1:8788"
  Write-Host "TGG CONNECT is healthy at http://127.0.0.1:10050"
  Write-Host "TGG Projects is healthy at http://127.0.0.1:10020"
  Write-Host "TGG Source is healthy at http://127.0.0.1:10030"
  if ($Domain) { Write-Host "HTTPS endpoint: https://$Domain" }
  Write-Host "Persistent release storage: $DataDir"
} finally { Pop-Location }
