# Windows PowerShell 5.1. Fresh dedicated native QA worktree only.
[CmdletBinding()]
param(
 [Parameter(Mandatory=$true)][string]$Worktree,
 [Parameter(Mandatory=$true)][string]$SourceDir,
 [Parameter(Mandatory=$true)][string]$QaRoot,
 [Parameter(Mandatory=$true)][ValidatePattern('^[a-f0-9]{32}$')][string]$RunId,
 [Parameter(Mandatory=$true)][ValidateRange(1,2147483647)][int]$Fence,
 [string]$UE='C:\Program Files\Epic Games\UE_5.8',
 [ValidatePattern('^[A-Za-z0-9_]+$')][string]$Target='TGGWorldRebootEditor'
)
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
function SafePath([string]$Path) {
 $Full=[IO.Path]::GetFullPath($Path)
 $p=$Full
 while ($p) {
  $item=Get-Item -LiteralPath $p -Force -ErrorAction SilentlyContinue
  if ($null -ne $item -and ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw "Reparse path: $p" }
  $parent=[IO.Directory]::GetParent($p)
  if ($null -eq $parent) { break }
  $p=$parent.FullName
 }
 return $Full
}
function CheckTree([string]$Path) {
 $null=SafePath $Path
 if (-not (Test-Path -LiteralPath $Path)) { return }
 $queue=New-Object 'System.Collections.Generic.Queue[string]'
 $queue.Enqueue($Path)
 while ($queue.Count -gt 0) {
  foreach ($item in Get-ChildItem -LiteralPath ($queue.Dequeue()) -Force) {
   if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Reparse entry: $($item.FullName)" }
   if ($item.PSIsContainer) { $queue.Enqueue($item.FullName) }
  }
 }
}
function GitValue([string[]]$Arguments) {
 $v=@(& git -C $Root @Arguments)
 if ($LASTEXITCODE -ne 0) { throw "Git failed: $Arguments" }
 return $v
}
function Hash([string]$Path) { return (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant() }
function Within([string]$Child,[string]$Parent) {
 $p=$Parent.TrimEnd([char[]]'\/')
 return $Child.Equals($p,[StringComparison]::OrdinalIgnoreCase) -or $Child.StartsWith($p+'\',[StringComparison]::OrdinalIgnoreCase)
}
$Root=(Resolve-Path -LiteralPath (SafePath $Worktree)).Path
$Source=SafePath $SourceDir
$Output=SafePath $QaRoot
if ([IO.Path]::GetFileName($Output) -ne 'isolated_qa' -or ($Output -split '[\\/]' | Where-Object { $_ -in @('Saved','SaveGames','saves','live') })) { throw 'Output must be isolated_qa outside saves' }
if ((Resolve-Path -LiteralPath ((GitValue @('rev-parse','--show-toplevel')) -join '')).Path -ne $Root) { throw 'Repository root required' }
$Branch=(GitValue @('branch','--show-current')) -join ''
$Commit=(GitValue @('rev-parse','HEAD')) -join ''
if ($Branch -notmatch '^qa/tgg-native-import-[A-Za-z0-9-]+$') { throw 'Dedicated QA branch required' }
$Trees=@(GitValue @('worktree','list','--porcelain') | Where-Object { $_ -like 'worktree *' } | ForEach-Object { (Resolve-Path -LiteralPath $_.Substring(9)).Path })
if ($Trees.Count -lt 2 -or $Trees[0] -eq $Root -or $Trees -notcontains $Root) { throw 'Primary or unregistered checkout refused' }
foreach ($tree in $Trees) {
 if ((Within $Output $tree) -or (Within $tree $Output) -or (Within $Source $tree) -or (Within $tree $Source)) { throw 'Source and receipt root must be external to all worktrees' }
}
if ((Within $Source $Output) -or (Within $Output $Source)) { throw 'Separate source and QA output required' }
if (@(GitValue @('status','--porcelain')).Count -ne 0) { throw 'Clean committed worktree required' }
foreach ($pin in @('75e1a51ec02300dd6b6ef001b1e96522d5f34889','1641219b26000ed7c41ece02a37df60ef9b3f00d','c5ba25c25d824087bbae8822ee01f65361ff266a')) {
 & git -C $Root merge-base --is-ancestor $pin HEAD
 if ($LASTEXITCODE -ne 0) { throw "Review/integrate native commit before running: $pin" }
}
# The prior #1179 pin predates the scripted InterchangeManager API correction.
# An ancestor alone permits a later revert; pin the reviewed Git tree blob too.
$PinnedSceneImporterBlob='514c98cdbbb2423b54fa423ecfd85e5fc5ebc32d'
$SceneImporterTreeBlob=(GitValue @('rev-parse', ('{0}:tools/star-native-authored-assets/ImportFamilyHouse.py' -f $Commit))) -join ''
if ($SceneImporterTreeBlob -cne $PinnedSceneImporterBlob) { throw 'Reviewed UE 5.8 scene importer bytes differ; review exact source before running' }
if (Get-Process UnrealEditor,UnrealEditor-Cmd -ErrorAction SilentlyContinue) { throw 'Editor already running; no process stopped' }
$Project=Join-Path $Root 'game\unreal\TGGWorldReboot'
$UProject=Join-Path $Project 'TGGWorldReboot.uproject'
$Saved=Join-Path $Project 'Saved'
$NativeQa=Join-Path $Saved 'TGGQA'
$Inputs=Join-Path $NativeQa 'authored-assets'
$Importer=Join-Path $Root 'tools\star-native-authored-assets\Invoke-TGGNativeImport.ps1'
$SceneImporter=Join-Path $Root 'tools\star-native-authored-assets\ImportFamilyHouse.py'
$Editor=Join-Path $UE 'Engine\Binaries\Win64\UnrealEditor-Cmd.exe'
foreach ($p in @($UProject,$Importer,$SceneImporter,$Editor)) {
 $null=SafePath $p
 if (-not (Test-Path -LiteralPath $p -PathType Leaf)) { throw "Missing: $p" }
}
foreach ($folder in @('Saved','Content','Config','Source','Plugins','Intermediate','Binaries','DerivedDataCache')) { CheckTree (Join-Path $Project $folder) }
if ((Test-Path -LiteralPath (Join-Path $Saved 'SaveGames')) -or (Test-Path -LiteralPath $NativeQa)) { throw 'Use fresh worktree: existing save or TGGQA directory refused' }
$hashes=[ordered]@{
 'chester-family-house.glb'='beb38029a2398659ef21d2292765850efa635713f2c84d70a5e8917ce3912779'
 'meridian-horizon.glb'='ce22e90065ba8be36eb7ced8f3bdf3bea9ffdb90b5afb9ecf4b40e1e504107d3'
 'chester-family-house-layout.json'='60618f410b03df47b798049a5b6c5c6386427bf4a3b0ebcad21cb3cbd5b5bd4b'
 'export-receipt.json'='808c494822c946ce3a3aea4d39fde5ff85d2b32101ffd9d3b6e4e3421f0d0b69'
}
foreach ($name in $hashes.Keys) {
 $p=SafePath (Join-Path $Source $name)
 if (-not (Test-Path -LiteralPath $p -PathType Leaf) -or (Hash $p) -ne $hashes[$name]) { throw "Invalid original: $name" }
}
$Out=SafePath (Join-Path $Output $RunId)
if (Test-Path -LiteralPath $Out) { throw 'Receipt run already exists' }
New-Item -ItemType Directory -Path $Out -ErrorAction Stop | Out-Null
$r=[ordered]@{
 format='tgg.phase73-75.native-run.v1'; run_id=$RunId; fence=$Fence; branch=$Branch; commit=$Commit
 qa_root="isolated_qa/$RunId"; source_sha256=$hashes; project_before_sha256=(Hash $UProject); project_after_sha256=$null
 importer_exit=$null; importer_run_id=$null; startup_exit=$null
 compile='NOT_RUN'; asset_import='NOT_RUN'; startup='NOT_RUN'; gameplay='NOT_VERIFIED'
 play_tested=$false; status='HOLD'; failure=$null; files=@()
}
$Failed=$false
try {
 New-Item -ItemType Directory -Path $Inputs -ErrorAction Stop | Out-Null
 foreach ($name in $hashes.Keys) {
  $dest=Join-Path $Inputs $name
  if (Test-Path -LiteralPath $dest) { throw 'Refusing overwrite' }
  Copy-Item -LiteralPath (Join-Path $Source $name) -Destination $dest
  if ((Hash $dest) -ne $hashes[$name]) { throw 'Staged digest drift' }
 }
 if (@(GitValue @('status','--porcelain')).Count -ne 0) { throw 'QA assets must not dirty tracked files' }
 $Shell=Join-Path $PSHOME 'powershell.exe'
 if (-not (Test-Path -LiteralPath $Shell)) { throw 'Run in Windows PowerShell 5.1' }
 $Previous=$ErrorActionPreference
 $ErrorActionPreference='Continue'
 try {
  & $Shell -NoProfile -NonInteractive -File $Importer -Worktree $Root -UE $UE -Target $Target 2>&1 | Tee-Object -FilePath (Join-Path $Out 'importer-console.log') | Out-Host
  $r.importer_exit=$LASTEXITCODE
 } finally { $ErrorActionPreference=$Previous }
 $Runs=@(Get-ChildItem -LiteralPath $NativeQa -Directory | Where-Object { $_.Name -cmatch '^[a-f0-9]{32}$' })
 if ($Runs.Count -ne 1) { throw 'Expected a single new native importer run; see console' }
 $NativeRun=SafePath $Runs[0].FullName
 $r.importer_run_id=$Runs[0].Name
 foreach ($name in @('ubt-before-plugin.log','ubt-with-python-plugin.log','ubt-build-receipt.json','editor-import.log','native-import-receipt.json')) {
  $p=SafePath (Join-Path $NativeRun $name)
  if (Test-Path -LiteralPath $p -PathType Leaf) { Copy-Item -LiteralPath $p -Destination (Join-Path $Out $name) }
 }
 $buildPath=Join-Path $Out 'ubt-build-receipt.json'
 if (Test-Path -LiteralPath $buildPath) {
  $b=Get-Content -LiteralPath $buildPath -Raw | ConvertFrom-Json
  if ($b.run_id -eq $r.importer_run_id -and $b.branch -eq $Branch -and $b.exit_code -eq 0 -and $b.plugin_rebuild_exit_code -eq 0) { $r.compile='BUILD_RECEIPTS_PRESENT' }
 }
 if ($r.importer_exit -ne 0 -or $r.compile -ne 'BUILD_RECEIPTS_PRESENT') { throw 'Native build/import failed; retain logs' }
 $i=Get-Content -LiteralPath (Join-Path $Out 'native-import-receipt.json') -Raw | ConvertFrom-Json
 if ($i.run_id -ne $r.importer_run_id -or $i.native_import -ne 'SCENE_IMPORT_SAVED' -or $i.content_root -ne ('/Game/TGGWorld/IsolatedImport/QA_'+$r.importer_run_id)) { throw 'Invalid scene import receipt' }
 $r.asset_import='SCENE_IMPORT_RECEIPT_PRESENT'
 # Actual startup safety suite; not a fictitious movement or parity commandlet.
 $Report=Join-Path $Out 'automation-report'
 $EditorArgs=@($UProject,'-TGGNativeQA','-NullRHI','-NoSound','-Unattended','-nop4',
  '-ExecCmds=Automation RunTests TGG.Native.Startup','-TestExit=Automation Test Queue Empty',
  "-ReportExportPath=$Report","-abslog=$(Join-Path $Out 'startup-editor.log')")
 $Previous=$ErrorActionPreference
 $ErrorActionPreference='Continue'
 try {
  & $Editor @EditorArgs 2>&1 | Tee-Object -FilePath (Join-Path $Out 'startup-console.log') | Out-Host
  $r.startup_exit=$LASTEXITCODE
 } finally { $ErrorActionPreference=$Previous }
 if ($r.startup_exit -ne 0 -or -not (Test-Path -LiteralPath (Join-Path $Report 'index.json') -PathType Leaf)) { throw 'Startup report/exit missing; do not certify' }
 $r.startup='REPORT_PRESENT_REVIEW_REQUIRED'
 $r.status='NATIVE_RECEIPTS_REVIEW_REQUIRED'
} catch {
 $Failed=$true
 $r.failure=$_.Exception.Message
 Write-Warning $r.failure
} finally {
 $r.project_after_sha256=Hash $UProject
 $names=@('importer-console.log','ubt-before-plugin.log','ubt-with-python-plugin.log','ubt-build-receipt.json','editor-import.log','native-import-receipt.json','startup-editor.log','startup-console.log','automation-report/index.json')
 $r.files=@(foreach ($name in $names) {
  $p=SafePath (Join-Path $Out $name)
  if (Test-Path -LiteralPath $p -PathType Leaf) { @{path=$name;sha256=(Hash $p);bytes=(Get-Item -LiteralPath $p).Length} }
 })
 [IO.File]::WriteAllText((Join-Path $Out 'native-qa-receipt.json'),($r | ConvertTo-Json -Depth 20)+[Environment]::NewLine,(New-Object System.Text.UTF8Encoding($false)))
}
Write-Host "QA receipt: $Out\native-qa-receipt.json; never marks PLAY-TESTED."
if ($Failed) { exit 1 }
