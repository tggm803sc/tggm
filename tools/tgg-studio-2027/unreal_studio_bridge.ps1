function Get-TggUnrealProject {
    param([Parameter(Mandatory)][string]$RepoRoot)

    $homePath = $env:USERPROFILE
    if (-not $homePath) { $homePath = [Environment]::GetFolderPath('UserProfile') }
    $candidates = @(
        (Join-Path $homePath 'Documents/Unreal Projects/TGGWorldReboot/TGGWorldReboot.uproject')
        (Join-Path $RepoRoot 'game/unreal/TGGWorldReboot/TGGWorldReboot.uproject')
        (Join-Path $RepoRoot 'game/unreal/TGGWorldReboot.uproject')
        (Join-Path $RepoRoot 'game/unreal/TggWorld.uproject')
    )
    foreach ($candidate in $candidates) {
        if (Test-Path -LiteralPath $candidate -PathType Leaf) {
            return (Resolve-Path -LiteralPath $candidate).Path
        }
    }
    throw "Unreal project not found. Checked: $($candidates -join '; ')."
}

function Start-TggUnreal {
    param([Parameter(Mandatory)][string]$RepoRoot)

    $project = Get-TggUnrealProject -RepoRoot $RepoRoot
    Start-Process -FilePath $project -WorkingDirectory (Split-Path -Parent $project)
    Write-Host "Opening $project with the Windows Unreal project association."
}

function Test-TggGlbHeader {
    param([Parameter(Mandatory)][string]$Path)

    $reader = [IO.BinaryReader]::new([IO.File]::OpenRead($Path))
    try {
        # GLB v2: 12-byte header followed by at least a JSON chunk header and data.
        return ($reader.BaseStream.Length -ge 24 -and
            $reader.ReadUInt32() -eq 0x46546C67 -and
            $reader.ReadUInt32() -eq 2 -and
            $reader.ReadUInt32() -eq $reader.BaseStream.Length)
    } finally {
        $reader.Dispose()
    }
}

function Get-TggGlbExports {
    param([Parameter(Mandatory)][string]$Folder)

    foreach ($item in Get-ChildItem -LiteralPath $Folder -Force) {
        if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { continue }
        if ($item.PSIsContainer) { Get-TggGlbExports -Folder $item.FullName }
        elseif ($item.Extension -ieq '.glb') { $item }
    }
}

function Sync-TggUnrealGlbs {
    param([Parameter(Mandatory)][string]$RepoRoot)

    $source = $env:TGG_UNREAL_GLB_EXPORT_DIR
    if (-not $source) {
        $project = Get-TggUnrealProject -RepoRoot $RepoRoot
        $source = Join-Path (Split-Path -Parent $project) 'Exports/TGG'
    } elseif (-not [IO.Path]::IsPathRooted($source) -or $source -match '^[A-Za-z]:($|[^\\/])') {
        throw 'TGG_UNREAL_GLB_EXPORT_DIR must be an absolute directory path.'
    }
    if (-not (Test-Path -LiteralPath $source -PathType Container)) {
        throw "Export Binary glTF (.glb) models to '$source' first."
    }
    $source = (Resolve-Path -LiteralPath $source).Path
    $prefixLength = $source.TrimEnd([IO.Path]::DirectorySeparatorChar, [IO.Path]::AltDirectorySeparatorChar).Length + 1
    $files = @(Get-TggGlbExports -Folder $source)
    if (-not $files.Count) { throw "No .glb exports found in '$source'." }

    $copied = 0
    $unchanged = 0
    foreach ($file in $files) {
        if (-not (Test-TggGlbHeader -Path $file.FullName)) {
            throw "Not a valid GLB v2 file: $($file.FullName)"
        }
    }
    $destination = Join-Path $RepoRoot 'world/public/models/unreal'
    foreach ($file in $files) {
        $relative = $file.FullName.Substring($prefixLength)
        $parts = $relative.Split([IO.Path]::DirectorySeparatorChar)
        if ($parts -match '[\\/]' -or $parts -contains '..' -or $parts -contains '.') {
            throw "Unsupported GLB export path: $relative"
        }
        # Walk all output components, including public/models, to prevent a junction
        # or symlink from redirecting a write outside the checkout.
        $target = $RepoRoot
        foreach ($part in (@('world', 'public', 'models', 'unreal') + $parts)) {
            $target = Join-Path $target $part
            $existing = Get-Item -LiteralPath $target -Force -ErrorAction SilentlyContinue
            if ($existing -and ($existing.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
                throw "Won't sync through a symbolic link or junction: $target"
            }
        }
        if ((Test-Path -LiteralPath $target -PathType Leaf) -and
            (Get-FileHash -LiteralPath $target).Hash -eq (Get-FileHash -LiteralPath $file.FullName).Hash) {
            $unchanged++
            continue
        }
        $targetDir = Split-Path -Parent $target
        [IO.Directory]::CreateDirectory($targetDir) | Out-Null
        $temp = Join-Path $targetDir ('.tgg-glb-' + [guid]::NewGuid().ToString('N') + '.tmp')
        try {
            [IO.File]::Copy($file.FullName, $temp)
            if (Test-Path -LiteralPath $target -PathType Leaf) {
                [IO.File]::Replace($temp, $target, [NullString]::Value)
            } else {
                [IO.File]::Move($temp, $target)
            }
            $copied++
        } finally {
            [IO.File]::Delete($temp)
        }
    }

    Write-Host "Synced $copied model(s), $unchanged unchanged, to '$destination'. No files were deleted."
}
