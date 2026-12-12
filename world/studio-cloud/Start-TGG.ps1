[CmdletBinding()]
param(
    [switch]$Start,
    [uri]$StudioCloudUrl,
    [string]$CodexModel
)

$ErrorActionPreference = 'Stop'
$cloudDirectory = $PSScriptRoot

function Test-TggEndpoint([string]$Service, [uri]$Uri) {
    try {
        $data = Invoke-RestMethod -Uri $Uri -TimeoutSec 8 -MaximumRedirection 0
        [pscustomobject]@{ Service = $Service; State = 'Responded'; Data = $data }
    } catch {
        [pscustomobject]@{ Service = $Service; State = 'Probe failed'; Data = $_.Exception.Message }
    }
}

if ($StudioCloudUrl -and (
    !$StudioCloudUrl.IsAbsoluteUri -or $StudioCloudUrl.Scheme -ne 'https' -or
    !$StudioCloudUrl.Host.EndsWith('.ts.net') -or $StudioCloudUrl.UserInfo -or
    $StudioCloudUrl.AbsolutePath.TrimEnd('/') -ne '/studio-cloud' -or
    $StudioCloudUrl.Query -or $StudioCloudUrl.Fragment
)) {
    throw 'Use the existing private HTTPS Studio Cloud URL ending in /studio-cloud.'
}

if ($Start) {
    $compose = Join-Path $cloudDirectory 'compose.yaml'
    if (!(Test-Path -LiteralPath (Join-Path $cloudDirectory '.env') -PathType Leaf)) {
        throw 'The existing Studio Cloud .env is required. Restore it from the studio deployment before starting.'
    }
    Push-Location -LiteralPath $cloudDirectory
    try {
        & docker compose -f $compose up -d --wait --wait-timeout 90 --pull never
        if ($LASTEXITCODE -ne 0) { throw "Studio Cloud startup failed (Docker exit $LASTEXITCODE)." }
    } finally {
        Pop-Location
    }
}

$ssh = Get-Service -Name sshd -ErrorAction SilentlyContinue
[pscustomobject]@{ Service = 'Windows OpenSSH'; State = if ($ssh) { $ssh.Status.ToString() } else { 'Missing' }; Data = $null }

foreach ($tool in 'tailscale', 'docker', 'git', 'codex', 'kilo', 'cline') {
    $command = Get-Command $tool -ErrorAction SilentlyContinue | Select-Object -First 1
    [pscustomobject]@{ Service = $tool; State = if ($command) { 'CLI found' } else { 'CLI missing from PATH' }; Data = $command.Source }
}

$ollama = Test-TggEndpoint 'Ollama model catalog' 'http://127.0.0.1:11434/api/tags'
[pscustomobject]@{ Service = $ollama.Service; State = $ollama.State; Data = if ($ollama.State -eq 'Responded') { @($ollama.Data.models.name) } else { $ollama.Data } }
Test-TggEndpoint 'Studio Cloud loopback' 'http://127.0.0.1:8789/health'

if ($StudioCloudUrl) {
    $base = $StudioCloudUrl.AbsoluteUri.TrimEnd('/')
    Test-TggEndpoint 'Studio Cloud tailnet health' "$base/health"
    $status = Test-TggEndpoint 'Studio Cloud tailnet operator access' "$base/status"
    [pscustomobject]@{ Service = $status.Service; State = $status.State; Data = if ($status.State -eq 'Responded') { $status.Data.operator } else { $status.Data } }
}

if ($CodexModel) {
    if ($CodexModel -match '(^cloud:|[-:]cloud$)' -or
        $ollama.State -ne 'Responded' -or @($ollama.Data.models.name) -cnotcontains $CodexModel) {
        throw 'Choose an installed local model from the Ollama catalog above.'
    }
    # Use a session-only provider and skip the automatic model pull path.
    & codex -m $CodexModel -c 'model_provider="tgg-ollama"' `
        -c 'model_providers.tgg-ollama.name="TGG Ollama"' `
        -c 'model_providers.tgg-ollama.base_url="http://127.0.0.1:11434/v1"' `
        -c 'model_providers.tgg-ollama.wire_api="responses"' `
        -c 'web_search="disabled"'
    if ($LASTEXITCODE -ne 0) { throw "Codex exited with code $LASTEXITCODE." }
}
