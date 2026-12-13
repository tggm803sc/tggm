#Requires -Version 7.0
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'Get-PhysicalSystemStorageReport.ps1')
function Check-Report($Name, $Report, $Expected, $Reason) {
    if ($Report.state -ne $Expected -or $Report.reason -ne $Reason -or $Report.drive -ne 'C:' -or
        $Report.safetyAdmission -ne 'not-assessed') { throw "Fixture failed: $Name" }
    $keys = @($Report.PSObject.Properties.Name)
    if ($keys.Count -ne 6 -or ($keys -join ',') -ne 'schema,drive,state,reason,bus,safetyAdmission') {
        throw "Report disclosed unexpected fields: $Name"
    }
    Write-Output "PASS $Name"
}
$part = [pscustomobject]@{ DriveLetter='C'; DiskNumber=1 }
function Disk($Bus, $IsOffline=$false, $Health='Healthy', $Number=1) {
    [pscustomobject]@{ Number=$Number; BusType=$Bus; IsOffline=$IsOffline; HealthStatus=$Health; SerialNumber='forbidden-fixture-data' }
}
Check-Report 'NVMe only reports the OS observation' (Resolve-TggStorageObservation @($part) @(Disk 'NVMe')) 'direct-bus-observed' 'os-direct-bus-observed'
Check-Report 'file-backed virtual disk is unknown' (Resolve-TggStorageObservation @($part) @(Disk 'File Backed Virtual')) 'unknown' 'virtual-or-unrecognized-bus'
Check-Report 'unrecognized USB disk is unknown' (Resolve-TggStorageObservation @($part) @(Disk 'USB')) 'unknown' 'virtual-or-unrecognized-bus'
Check-Report 'offline disk is unknown' (Resolve-TggStorageObservation @($part) @(Disk 'NVMe' $true)) 'unknown' 'offline-or-health-unverified'
Check-Report 'warning health is unknown' (Resolve-TggStorageObservation @($part) @(Disk 'NVMe' $false 'Warning')) 'unknown' 'offline-or-health-unverified'
Check-Report 'multiple partitions are unknown' (Resolve-TggStorageObservation @($part,$part) @(Disk 'NVMe')) 'unknown' 'ambiguous-association'
Check-Report 'unmatched disk is unknown' (Resolve-TggStorageObservation @($part) @(Disk 'NVMe' $false 'Healthy' 2)) 'unknown' 'ambiguous-association'
$seen = Get-TggPhysicalSystemStorageReport
if ($IsWindows -and $env:RUNNER_ENVIRONMENT -eq 'github-hosted') {
    Check-Report 'GitHub Windows cannot attest physical storage' $seen 'unknown' 'hosted-or-container-context'
} elseif (-not $IsWindows) {
    Check-Report 'non-Windows collector is not evidence' $seen 'unknown' 'native-windows-required'
}
