[CmdletBinding()]
param([ValidateSet('Menu','Check')][string]$Mode = 'Menu')
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$world = Join-Path $repo 'world'
$live = 'https://tggm803sc.github.io/tggm/world/world.html'
$preview = 'http://127.0.0.1:8088/world.html'
$dev = 'http://127.0.0.1:4173/world.html'
. (Join-Path $PSScriptRoot 'unreal_studio_bridge.ps1')

function Invoke-Checked {
    param([string]$Program, [string[]]$Arguments)
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Program exited with code $LASTEXITCODE." }
}

function Sync-TggMain {
    Push-Location $repo
    try {
        $remote = (git remote get-url origin)
        if ($LASTEXITCODE -ne 0 -or $remote -notmatch '^(https://github\.com/|git@github\.com:|ssh://git@github\.com/)tggm803sc/tggm(\.git)?$') {
            throw 'Origin is not the official TGG repository. No fetch attempted.'
        }
        Invoke-Checked 'git' @('fetch','origin','refs/heads/main:refs/remotes/origin/main')
        $current = (git branch --show-current)
        $changes = @(git status --porcelain)
        if ($current -eq 'main' -and $changes.Count -eq 0) {
            Invoke-Checked 'git' @('merge','--ff-only','origin/main')
            Write-Host 'Local main is up to date.'
        } else {
            Write-Host 'Fetched origin/main. Your current branch and edits were left alone.'
        }
    } finally { Pop-Location }
}

$player = 'scripts/tgg_vision_brain_player.mjs'
$critic = 'scripts/run_custom_tgg_brain.mjs'
if ($Mode -eq 'Check') {
    foreach ($program in @('git','node','npm.cmd')) {
        Get-Command $program -ErrorAction Stop | Out-Null
    }
    Push-Location $world
    try {
        Invoke-Checked 'node' @('--check', $player)
        Invoke-Checked 'node' @('--check', $critic)
        Write-Host 'Launcher and QA scripts are available.'
    } finally { Pop-Location }
    return
}

Push-Location $world
try {
    while ($true) {
        Write-Host ''
        Write-Host 'TGG Engine Studio 2027'
        Write-Host '1. Open live game'
        Write-Host '2. Open existing local preview (8088)'
        Write-Host '3. Serve this checkout locally (4173, separate window)'
        Write-Host '4. Run disposable Vision QA playthrough'
        Write-Host '5. Generate a local Ollama critic report'
        Write-Host '6. Sync local main safely'
        Write-Host '7. Launch Unreal Engine (TGGWorldReboot)'
        Write-Host '8. Sync Unreal .glb Models -> world/public/models/unreal/'
        Write-Host 'Q. Quit'
        try {
            switch ((Read-Host 'Choose an option').Trim().ToUpperInvariant()) {
                '1' { Start-Process $live }
                '2' { Start-Process $preview }
                '3' {
                    if (-not (Test-Path -LiteralPath 'node_modules/vite/bin/vite.js')) {
                        throw 'World dependencies are missing. See the Studio 2027 README.'
                    }
                    $node = (Get-Command node -ErrorAction Stop).Source
                    $process = Start-Process -FilePath $node -WorkingDirectory $world -PassThru -ArgumentList @('node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','4173','--strictPort','--open','/world.html')
                    Write-Host "Started the local preview process ($($process.Id)). Close its terminal to stop it."
                }
                '4' {
                    $targetChoice = Read-Host 'Target: 1 existing preview, 2 live, 3 this checkout'
                    $target = switch ($targetChoice) { '1' { $preview }; '2' { $live }; '3' { $dev }; default { throw 'Choose target 1, 2, or 3.' } }
                    $viewportChoice = Read-Host 'Viewport: 1 desktop, 2 Android portrait'
                    $viewport = switch ($viewportChoice) { '1' { 'desktop' }; '2' { 'portrait' }; default { throw 'Choose viewport 1 or 2.' } }
                    Invoke-Checked 'node' @($player,$target,$viewport)
                }
                '5' {
                    $latest = Get-ChildItem -LiteralPath '.tgg-studio-qa' -Directory -Filter 'playthrough-*' -ErrorAction SilentlyContinue |
                        ForEach-Object { Get-Item -LiteralPath (Join-Path $_.FullName 'playthrough.json') -ErrorAction SilentlyContinue } |
                        Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1
                    if (-not $latest) { throw 'Run a Vision QA playthrough first.' }
                    Write-Host "Input: $($latest.FullName)"
                    Invoke-Checked 'node' @($critic,$latest.FullName)
                }
                '6' { Sync-TggMain }
                '7' { Start-TggUnreal -RepoRoot $repo }
                '8' { Sync-TggUnrealGlbs -RepoRoot $repo }
                'Q' { return }
                default { Write-Host 'Choose 1-8 or Q.' }
            }
        } catch { Write-Warning $_.Exception.Message }
    }
} finally { Pop-Location }
