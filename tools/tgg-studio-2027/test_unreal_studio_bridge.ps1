$ErrorActionPreference = 'Stop'

function Assert-Bridge {
    param([bool]$Condition, [string]$Message)
    if (-not $Condition) { throw $Message }
}

function Read-Host {
    if ($global:tggBridgeChoices.Count) { $global:tggBridgeChoices.Dequeue() } else { 'Q' }
}

function Start-Process {
    param([string]$FilePath, [string]$WorkingDirectory)
    $global:tggBridgeLaunched = $FilePath
    $global:tggBridgeLaunchDirectory = $WorkingDirectory
}

function Invoke-Menu {
    param([string[]]$Options)
    $global:tggBridgeChoices = [Collections.Generic.Queue[string]]::new()
    foreach ($option in ($Options + 'Q')) { $global:tggBridgeChoices.Enqueue($option) }
    & (Join-Path $launcherDir 'launch_studio_2027.ps1') -Mode Menu
}

$oldProfile = $env:USERPROFILE
$oldExport = $env:TGG_UNREAL_GLB_EXPORT_DIR
$root = Join-Path ([IO.Path]::GetTempPath()) ('tgg-unreal-bridge-test-' + [guid]::NewGuid().ToString('N'))
$repoRoot = Join-Path $root 'test checkout'
$launcherDir = Join-Path $repoRoot 'tools/tgg-studio-2027'
$validGlb = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../../world/test-support/assets/BoxAnimated.glb')).Path
try {
    New-Item -ItemType Directory -Path $launcherDir, (Join-Path $repoRoot 'world') | Out-Null
    foreach ($script in @('launch_studio_2027.ps1', 'unreal_studio_bridge.ps1')) {
        Copy-Item -LiteralPath (Join-Path $PSScriptRoot $script) -Destination $launcherDir
    }
    $env:USERPROFILE = Join-Path $root 'test user'
    $env:TGG_UNREAL_GLB_EXPORT_DIR = $null
    $preferredDir = Join-Path $env:USERPROFILE 'Documents/Unreal Projects/TGGWorldReboot'
    $fallbackDir = Join-Path $repoRoot 'game/unreal/TGGWorldReboot'
    $exports = Join-Path $preferredDir 'Exports/TGG/Chester Props'
    New-Item -ItemType Directory -Path $exports, $fallbackDir | Out-Null
    $preferred = Join-Path $preferredDir 'TGGWorldReboot.uproject'
    $fallback = Join-Path $fallbackDir 'TGGWorldReboot.uproject'
    Set-Content -LiteralPath $preferred '{}'
    Set-Content -LiteralPath $fallback '{}'
    Copy-Item -LiteralPath $validGlb -Destination (Join-Path $exports 'starter sedan.GLB')
    Set-Content -LiteralPath (Join-Path $exports 'ignore.uasset') 'editor data'

    Invoke-Menu @('7', '8')
    Assert-Bridge ($global:tggBridgeLaunched -eq $preferred) 'Menu did not choose the Documents project first.'
    Assert-Bridge ($global:tggBridgeLaunchDirectory -eq $preferredDir) 'Wrong Unreal launch directory.'
    $destination = Join-Path $repoRoot 'world/public/models/unreal/Chester Props'
    $model = Join-Path $destination 'starter sedan.GLB'
    Assert-Bridge ((Get-FileHash -LiteralPath $model).Hash -eq (Get-FileHash -LiteralPath $validGlb).Hash) 'GLB bytes changed during sync.'
    Assert-Bridge (-not (Test-Path -LiteralPath (Join-Path $destination 'ignore.uasset'))) 'Sync copied a non-GLB file.'

    $unchangedTime = (Get-Item -LiteralPath $model).LastWriteTimeUtc
    $unrelated = Join-Path $destination 'keep.txt'
    Set-Content -LiteralPath $unrelated 'unchanged'
    Invoke-Menu @('8')
    Assert-Bridge ((Get-Item -LiteralPath $model).LastWriteTimeUtc -eq $unchangedTime) 'Identical model was unnecessarily rewritten.'
    Assert-Bridge ((Get-Content -LiteralPath $unrelated) -eq 'unchanged') 'Sync changed an unrelated file.'

    Remove-Item -LiteralPath $preferred
    $env:TGG_UNREAL_GLB_EXPORT_DIR = $exports
    $override = Join-Path $repoRoot 'world/public/models/unreal/starter sedan.GLB'
    Set-Content -LiteralPath $override 'outdated export'
    Invoke-Menu @('7', '8')
    Assert-Bridge ($global:tggBridgeLaunched -eq $fallback) 'Menu did not choose the tracked Unreal fallback.'
    Assert-Bridge ((Get-FileHash -LiteralPath $override).Hash -eq (Get-FileHash -LiteralPath $validGlb).Hash) 'Export-folder override did not update the existing model.'

    Set-Content -LiteralPath (Join-Path $exports 'broken.glb') 'not a model'
    $warnings = @(Invoke-Menu @('8') 3>&1 | Where-Object { $_ -is [Management.Automation.WarningRecord] })
    Assert-Bridge ($warnings.Message -match 'Not a valid GLB') 'Malformed GLB was not reported.'
    Assert-Bridge (-not (Test-Path -LiteralPath (Join-Path $repoRoot 'world/public/models/unreal/broken.glb'))) 'Malformed GLB was copied.'
    if ($IsLinux) {
        Remove-Item -LiteralPath (Join-Path $exports 'broken.glb')
        $outside = Join-Path $root 'outside.glb'
        Set-Content -LiteralPath $outside 'leave me alone'
        Remove-Item -LiteralPath $override
        New-Item -ItemType SymbolicLink -Path $override -Target $outside | Out-Null
        $warnings = @(Invoke-Menu @('8') 3>&1 | Where-Object { $_ -is [Management.Automation.WarningRecord] })
        Assert-Bridge ($warnings.Message -match "Won't sync through a symbolic link") 'Sync accepted a redirected destination.'
        Assert-Bridge ((Get-Content -LiteralPath $outside) -eq 'leave me alone') 'Sync wrote outside the checkout.'
    }
    Write-Host 'Unreal Studio bridge menu checks passed.'
} finally {
    Remove-Variable -Scope Global -Name tggBridgeChoices,tggBridgeLaunchDirectory,tggBridgeLaunched -ErrorAction SilentlyContinue
    $env:USERPROFILE = $oldProfile
    $env:TGG_UNREAL_GLB_EXPORT_DIR = $oldExport
    if (Test-Path -LiteralPath $root) { Remove-Item -LiteralPath $root -Recurse -Force }
}
