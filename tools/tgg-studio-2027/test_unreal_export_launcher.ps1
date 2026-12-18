$ErrorActionPreference = 'Stop'

function Assert-Launcher {
    param([bool]$Condition, [string]$Message)
    if (-not $Condition) { throw $Message }
}

function Read-Host {
    if ($global:tggExportSelections.Count) { $global:tggExportSelections.Dequeue() } else { 'Q' }
}

function Invoke-WebRequest {
    param([string]$Uri, [string]$Method, [switch]$UseBasicParsing, [int]$TimeoutSec, [int]$MaximumRedirection)
    if ($Uri -ne 'http://127.0.0.1:8088/world.html' -or $Method -ne 'Head') {
        throw "Unexpected preview check: $Method $Uri"
    }
    if (-not $global:tggExportPreviewAvailable) { throw 'Fixture preview is offline.' }
    [pscustomobject]@{StatusCode = 200}
}

function Start-Process {
    param([string]$FilePath, [string]$WorkingDirectory, [switch]$PassThru, [string[]]$ArgumentList)
    $global:tggExportStarts.Add([pscustomobject]@{File = $FilePath; Directory = $WorkingDirectory; Arguments = $ArgumentList})
    if ($PassThru) { [pscustomobject]@{Id = 1234; HasExited = $false} }
}

function Invoke-FixtureMenu {
    param([string[]]$Options)
    $global:tggExportSelections = [Collections.Generic.Queue[string]]::new()
    foreach ($option in ($Options + 'Q')) { $global:tggExportSelections.Enqueue($option) }
    & (Join-Path $launcherDir 'launch_studio_2027.ps1')
}

$root = Join-Path ([IO.Path]::GetTempPath()) ('tgg-unreal-export-test-' + [guid]::NewGuid().ToString('N'))
$launcherDir = Join-Path $root 'test checkout/tools/tgg-studio-2027'
$world = Join-Path $root 'test checkout/world'
try {
    $viteFixture = Join-Path $world 'node_modules/vite/bin'
    New-Item -ItemType Directory -Path $launcherDir, $viteFixture | Out-Null
    # Other Studio integrations may be present after this branch is merged.
    Copy-Item -Path (Join-Path $PSScriptRoot '*.ps1') -Destination $launcherDir
    Set-Content -LiteralPath (Join-Path $viteFixture 'vite.js') '// fixture'

    $global:tggExportStarts = [Collections.Generic.List[object]]::new()
    $global:tggExportPreviewAvailable = $true
    Invoke-FixtureMenu @('E')
    Assert-Launcher ($global:tggExportStarts.Count -eq 1) 'Existing preview should open without a process restart.'
    Assert-Launcher ($global:tggExportStarts[0].File -eq 'http://127.0.0.1:8088/world.html?unrealExport=1') 'The existing preview did not open at its export URL.'
    Assert-Launcher (Test-Path -LiteralPath (Join-Path $world 'public/models/unreal') -PathType Container) 'The checkout model export directory was not prepared.'

    $global:tggExportStarts.Clear()
    $global:tggExportPreviewAvailable = $false
    Invoke-FixtureMenu @('E', 'E')
    Assert-Launcher ($global:tggExportStarts.Count -eq 2) 'Expected one checkout process and reopening of its export panel.'
    Assert-Launcher ($global:tggExportStarts[0].File -eq (Get-Command node).Source) 'Checkout export did not start with Node.'
    Assert-Launcher ($global:tggExportStarts[0].Directory -eq (Resolve-Path -LiteralPath $world).Path) "Checkout export started in $($global:tggExportStarts[0].Directory), expected $world."
    Assert-Launcher ($global:tggExportStarts[0].Arguments[0] -eq 'scripts/launch-studio-unreal-export.mjs') 'Wrong checkout export command.'
    Assert-Launcher ($global:tggExportStarts[1].File -eq 'http://127.0.0.1:4174/world.html?unrealExport=1') 'The second export should reuse the checkout preview.'
    Write-Host 'Unreal export launcher checks passed.'
} finally {
    Remove-Variable -Name tggExportSelections,tggExportStarts,tggExportPreviewAvailable -Scope Global -ErrorAction SilentlyContinue
    if (Test-Path -LiteralPath $root) { Remove-Item -LiteralPath $root -Recurse -Force }
}
