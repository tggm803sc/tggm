#Requires -Version 7.0
# Read-only, explicit Windows host command. Not a scheduler input.
function New-TggStorageReport {
    param([string]$Reason, [string]$Bus = $null)
    [pscustomobject][ordered]@{
        schema = 1
        drive = 'C:'
        state = if ($Reason -eq 'os-direct-bus-observed') { 'direct-bus-observed' } else { 'unknown' }
        reason = $Reason
        bus = if ($Bus) { $Bus } else { $null }
        safetyAdmission = 'not-assessed'
    }
}

function Resolve-TggStorageObservation {
    param([object[]]$Partitions, [object[]]$Disks)
    if ($Partitions.Count -ne 1 -or $Disks.Count -ne 1) { return (New-TggStorageReport 'ambiguous-association') }
    $partition = $Partitions[0]
    $disk = $Disks[0]
    if ($null -eq $partition.DiskNumber -or $null -eq $disk.Number -or
        $partition.DriveLetter -ne 'C' -or $disk.Number -ne $partition.DiskNumber) {
        return (New-TggStorageReport 'ambiguous-association')
    }
    if ($disk.IsOffline -ne $false -or $disk.HealthStatus -ne 'Healthy') {
        return (New-TggStorageReport 'offline-or-health-unverified')
    }
    $bus = ([string]$disk.BusType).ToUpperInvariant()
    if ($bus -notin @('NVME', 'SATA', 'ATA', 'SAS')) {
        return (New-TggStorageReport 'virtual-or-unrecognized-bus')
    }
    return (New-TggStorageReport 'os-direct-bus-observed' $bus)
}

function Get-TggPhysicalSystemStorageReport {
    if (-not $IsWindows) { return (New-TggStorageReport 'native-windows-required') }
    if ($env:RUNNER_ENVIRONMENT -eq 'github-hosted' -or $env:CONTAINER_SANDBOX_MOUNT_POINT -or
        $env:DOTNET_RUNNING_IN_CONTAINER -eq 'true') {
        return (New-TggStorageReport 'hosted-or-container-context')
    }
    try {
        $parts = @(Get-Partition -DriveLetter C -ErrorAction Stop)
        if ($parts.Count -ne 1 -or $null -eq $parts[0].DiskNumber) {
            return (New-TggStorageReport 'ambiguous-association')
        }
        $disks = @(Get-Disk -Number $parts[0].DiskNumber -ErrorAction Stop)
        return (Resolve-TggStorageObservation -Partitions $parts -Disks $disks)
    } catch {
        # Do not send Windows errors containing device paths or unrelated identifiers.
        return (New-TggStorageReport 'windows-storage-query-unavailable')
    }
}

if ($MyInvocation.InvocationName -ne '.') { Get-TggPhysicalSystemStorageReport | ConvertTo-Json -Compress }
