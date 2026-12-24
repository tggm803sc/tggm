# Windows PowerShell 5.1; run only from a dedicated clean, committed QA git worktree.
param(
    [Parameter(Mandatory=$true)][string]$Worktree,
    [string]$UE = "C:\Program Files\Epic Games\UE_5.8",
    [string]$Target = "TGGWorldRebootEditor",
    [switch]$BuildOnly
)
$ErrorActionPreference = "Stop"
$Root = (Resolve-Path -LiteralPath $Worktree).Path
$GitRoot = (& git -C $Root rev-parse --show-toplevel)
if ($LASTEXITCODE -ne 0 -or (Resolve-Path -LiteralPath $GitRoot).Path -ne $Root) {
    throw "Worktree must be a repository root"
}
$Branch = (& git -C $Root branch --show-current)
if ($LASTEXITCODE -ne 0 -or $Branch -notmatch '^qa/tgg-native-import-[A-Za-z0-9_-]+$') {
    throw "Use a dedicated qa/tgg-native-import-* branch; never main or the master worktree"
}
$GitWorktrees = @(& git -C $Root worktree list --porcelain)
if ($LASTEXITCODE -ne 0 -or $GitWorktrees.Count -eq 0 -or $GitWorktrees[0] -notmatch '^worktree (.+)$') {
    throw "Cannot establish linked worktree"
}
if ((Resolve-Path -LiteralPath $Matches[1]).Path -eq $Root) {
    throw "Refusing to run in primary checkout"
}
& git -C $Root merge-base --is-ancestor 75e1a51ec02300dd6b6ef001b1e96522d5f34889 HEAD
if ($LASTEXITCODE -ne 0) { throw "Native startup-safety commit is not an ancestor" }
$Dirty = @(& git -C $Root status --porcelain)
if ($LASTEXITCODE -ne 0 -or $Dirty.Count -ne 0) {
    throw "Commit/review isolated source changes first; do not stash, reset or discard them"
}
if (Get-Process UnrealEditor, UnrealEditor-Cmd -ErrorAction SilentlyContinue) {
    throw "An editor is running. Finish or close it voluntarily before isolated build/import."
}
$ProjectDir = Join-Path $Root "game\unreal\TGGWorldReboot"
$UProject = Join-Path $ProjectDir "TGGWorldReboot.uproject"
$Saved = Join-Path $ProjectDir "Saved"
foreach ($Folder in @($Root, (Join-Path $Root "game"), (Join-Path $Root "game\unreal"), $ProjectDir,
    $Saved, (Join-Path $ProjectDir "Content"), (Join-Path $ProjectDir "Config"), (Join-Path $Saved "TGGQA"))) {
    if ((Test-Path -LiteralPath $Folder) -and ((Get-Item -LiteralPath $Folder -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw "Refusing redirected directory: $Folder"
    }
}
$LiveSlots = Join-Path $Saved "SaveGames"
if ((Test-Path -LiteralPath $LiveSlots) -and @(Get-ChildItem -LiteralPath $LiveSlots -Force -Recurse -File).Count -gt 0) {
    throw "Existing save files detected in QA worktree; refusing to run"
}
$Build = Join-Path $UE "Engine\Build\BatchFiles\Build.bat"
$Editor = Join-Path $UE "Engine\Binaries\Win64\UnrealEditor-Cmd.exe"
$Importer = Join-Path $PSScriptRoot "ImportFamilyHouse.py"
foreach ($File in @($Build, $Editor, $UProject, $Importer, (Join-Path $ProjectDir "Source\$Target.Target.cs"))) {
    if (-not (Test-Path -LiteralPath $File -PathType Leaf)) { throw "Missing: $File" }
}
$RunId = [Guid]::NewGuid().ToString("N")
$Qa = Join-Path $Saved "TGGQA\$RunId"
New-Item -ItemType Directory -Path $Qa -ErrorAction Stop | Out-Null
Write-Host "Isolated build logs: $Qa"
function Invoke-UBT([string]$Name) {
    $Previous = $ErrorActionPreference
    try {
        $ErrorActionPreference = "Continue"
        & $Build $Target Win64 Development $UProject -WaitMutex 2>&1 |
            Tee-Object -FilePath (Join-Path $Qa "$Name.log") | Out-Host
        $ExitCode = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $Previous
    }
    if ($ExitCode -ne 0) { throw "UBT $Name failed (exit $ExitCode); see $Qa" }
    return $ExitCode
}
$FirstBuild = Invoke-UBT "ubt-before-plugin"
if ($BuildOnly) {
    Write-Host "UBT passed; no plugin or asset changes made"
    return
}
$Assets = Join-Path $Saved "TGGQA\authored-assets"
$Hashes = @{
    "chester-family-house.glb" = "beb38029a2398659ef21d2292765850efa635713f2c84d70a5e8917ce3912779"
    "meridian-horizon.glb" = "ce22e90065ba8be36eb7ced8f3bdf3bea9ffdb90b5afb9ecf4b40e1e504107d3"
    "chester-family-house-layout.json" = "60618f410b03df47b798049a5b6c5c6386427bf4a3b0ebcad21cb3cbd5b5bd4b"
    "export-receipt.json" = "808c494822c946ce3a3aea4d39fde5ff85d2b32101ffd9d3b6e4e3421f0d0b69"
}
foreach ($Name in $Hashes.Keys) {
    $Asset = Join-Path $Assets $Name
    if (-not (Test-Path -LiteralPath $Asset -PathType Leaf)) { throw "Missing authored asset: $Asset" }
    if ((Get-FileHash -LiteralPath $Asset -Algorithm SHA256).Hash.ToLowerInvariant() -ne $Hashes[$Name]) {
        throw "Asset SHA-256 mismatch: $Name"
    }
}
$Config = Get-Content -LiteralPath $UProject -Raw | ConvertFrom-Json
$Plugins = @($Config.Plugins | Where-Object { $_.Name -eq "PythonScriptPlugin" })
if ($Plugins.Count -ne 1) { throw "Expected one existing PythonScriptPlugin entry" }
if ($Plugins[0].Enabled -ne $true) {
    $Plugins[0].Enabled = $true
    $Json = $Config | ConvertTo-Json -Depth 100
    [System.IO.File]::WriteAllText($UProject, $Json + [Environment]::NewLine, (New-Object System.Text.UTF8Encoding($false)))
}
$SecondBuild = Invoke-UBT "ubt-with-python-plugin"
@{run_id=$RunId; exit_code=$FirstBuild; plugin_rebuild_exit_code=$SecondBuild; branch=$Branch; target=$Target} |
    ConvertTo-Json | Set-Content -LiteralPath (Join-Path $Qa "ubt-build-receipt.json") -Encoding UTF8
$env:TGG_NATIVE_IMPORT_RUN_ID = $RunId
$env:TGG_NATIVE_IMPORT_CONFIRM = "isolated_qa"
try {
    $Args = @($UProject, "-ExecutePythonScript=$Importer", "-TGGNativeQA", "-NullRHI", "-NoSound",
        "-Unattended", "-nop4", "-abslog=$(Join-Path $Qa 'editor-import.log')")
    & $Editor @Args
    $EditorExit = $LASTEXITCODE
    if ($EditorExit -ne 0) { throw "Unreal editor import failed (exit $EditorExit)" }
    $ImportReceipt = Join-Path $Qa "native-import-receipt.json"
    if (-not (Test-Path -LiteralPath $ImportReceipt)) { throw "No native import receipt; cannot certify import" }
    $Result = Get-Content -LiteralPath $ImportReceipt -Raw | ConvertFrom-Json
    if ($Result.run_id -ne $RunId -or $Result.native_import -ne "SCENE_IMPORT_SAVED") {
        throw "Import receipt does not certify both scene saves"
    }
    Write-Host "Scene import saved. Transform, collision and playable route verification still required: $Qa"
} finally {
    Remove-Item Env:TGG_NATIVE_IMPORT_RUN_ID -ErrorAction SilentlyContinue
    Remove-Item Env:TGG_NATIVE_IMPORT_CONFIRM -ErrorAction SilentlyContinue
}
