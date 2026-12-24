<#
TGG Auto Suite 2027 - TGG Auto PowerShell dashboard.
Reads the local TGG Mission Control HTTP API. Windows PowerShell 5.1 compatible.
No global installs, no admin rights, no secrets written to disk.
#>
[CmdletBinding()]
param(
  [string]$Url = 'http://127.0.0.1:10080',
  [string]$Token = $env:TGG_AUTO_TOKEN,
  [ValidateSet('status', 'tasks', 'evidence', 'capabilities', 'connectors', 'github', 'run-next', 'verify', 'definitions', 'stop', 'help')]
  [string]$Action = 'status',
  [switch]$Json,
  [int]$TimeoutSec = 20
)

$ErrorActionPreference = 'Stop'
$base = $Url.TrimEnd('/')

function Invoke-Tgg {
  param([string]$Path, [string]$Method = 'GET', [string]$Body = $null)
  $headers = @{ Accept = 'application/json' }
  if ($Token) { $headers['Authorization'] = 'Bearer ' + $Token }
  $params = @{
    Uri = ($base + $Path)
    Method = $Method
    Headers = $headers
    TimeoutSec = $TimeoutSec
    UseBasicParsing = $true
  }
  if ($Body) {
    $params['Body'] = $Body
    $params['ContentType'] = 'application/json'
  }
  $response = Invoke-WebRequest @params
  return ($response.Content | ConvertFrom-Json)
}

function Write-Title {
  param([string]$Text)
  Write-Host ''
  Write-Host '============================================================'
  Write-Host ('  TGG AUTO - ' + $Text)
  Write-Host '============================================================'
  Write-Host ''
}

function Show-Status {
  $s = Invoke-Tgg -Path '/v1/status'
  if ($Json) { $s | ConvertTo-Json -Depth 8; return }
  Write-Title 'MISSION CONTROL DASHBOARD'
  $sched = 'RUNNING'
  if ($s.scheduler.paused) { $sched = 'PAUSED' }
  Write-Host ('Branch       : ' + $s.branch)
  Write-Host ('Scheduler    : ' + $sched)
  $c = $s.tasks.counts
  Write-Host ('Tasks        : queued=' + $c.queued + ' running=' + $c.running + ' done=' + $c.done + ' failed=' + $c.failed + ' blocked=' + $c.blocked)
  $next = 'none'
  if ($s.tasks.nextReady.Count -gt 0) { $next = ($s.tasks.nextReady -join ', ') }
  Write-Host ('Next ready   : ' + $next)
  $vaultState = 'FAILED'
  if ($s.evidence.ok) { $vaultState = 'VERIFIED' }
  Write-Host ('Evidence     : ' + $vaultState + ' receipts=' + $s.evidence.count)
  Write-Host ('Capabilities : sources=' + $s.capabilities.serviceSources + ' unique=' + $s.capabilities.uniqueServiceCapabilities + ' suite=' + $s.capabilities.suiteCapabilities + ' framework=' + $s.capabilities.frameworkMaterialized + '/' + $s.capabilities.frameworkTarget)
  $conn = @()
  foreach ($item in $s.connectors) {
    $state = $item.status
    if ($item.online) { $state = 'online' }
    $conn += ($item.id + '=' + $state)
  }
  if ($conn.Count -eq 0) { $conn += 'none' }
  Write-Host ('Connectors   : ' + ($conn -join ' '))
  Write-Host ''
  Write-Host 'Tasks:'
  foreach ($task in $s.tasks.items) {
    $line = '  [' + $task.state + '] ' + $task.id + '  priority=' + $task.priority + ' attempts=' + $task.attempts + '/' + $task.maxAttempts
    if ($task.dependsOn.Count -gt 0) { $line += ' depends=' + ($task.dependsOn -join ',') }
    if ($task.blockedReason) { $line += ' reason=' + $task.blockedReason }
    Write-Host $line
  }
  Write-Host ''
  Write-Host ('Dashboard URL: ' + $base + '/  |  Mobile terminal: ' + $base + '/terminal')
}

function Show-Tasks {
  $data = Invoke-Tgg -Path '/v1/tasks'
  if ($Json) { $data | ConvertTo-Json -Depth 8; return }
  Write-Title 'TASKS'
  if ($data.tasks.Count -eq 0) { Write-Host 'No tasks.'; return }
  foreach ($task in $data.tasks) {
    Write-Host ('[' + $task.state + '] ' + $task.id + ' - ' + $task.title)
    Write-Host ('    priority=' + $task.priority + ' attempts=' + $task.attempts + '/' + $task.maxAttempts)
  }
}

function Show-Evidence {
  $verify = Invoke-Tgg -Path '/v1/evidence/verify'
  $list = Invoke-Tgg -Path '/v1/evidence'
  if ($Json) {
    $combined = [pscustomobject]@{ verify = $verify; receipts = $list.receipts }
    $combined | ConvertTo-Json -Depth 8
    return
  }
  Write-Title 'EVIDENCE VAULT'
  $state = 'FAILED'
  if ($verify.ok) { $state = 'VERIFIED' }
  Write-Host ('Chain  : ' + $state + ' receipts=' + $verify.count + ' head=' + $verify.head)
  if ($verify.issues.Count -gt 0) {
    Write-Host 'Issues :'
    foreach ($issue in $verify.issues) { Write-Host ('  - ' + $issue.issue) }
  }
  Write-Host ''
  foreach ($receipt in $list.receipts) {
    Write-Host ('#' + $receipt.seq + ' ' + $receipt.kind + ' ' + $receipt.status + ' exit=' + $receipt.exitCode + ' task=' + $receipt.taskId + ' sha=' + $receipt.receiptSha256.Substring(0, 12))
  }
}

function Show-Capabilities {
  $caps = Invoke-Tgg -Path '/v1/capabilities'
  if ($Json) { $caps | ConvertTo-Json -Depth 8; return }
  Write-Title 'CAPABILITY REGISTER'
  foreach ($source in $caps.sources) {
    Write-Host ('  ' + $source.id.PadRight(16) + ' ' + $source.capabilityCount + '  (' + $source.path + ')')
  }
  Write-Host ''
  Write-Host ('Unique service capabilities : ' + $caps.serviceCapabilities.uniqueCount)
  Write-Host ('Suite capabilities          : ' + $caps.suite.capabilities.Count)
  Write-Host ('Framework modules           : ' + $caps.framework.materializedCount + ' materialized of ' + $caps.framework.targetModuleCount + ' target')
  Write-Host ('Measured archive entries    : ' + $caps.measured.capabilityEntries + ' entries, ' + $caps.measured.uniqueServiceCapabilities + ' unique')
  Write-Host ('Note                        : ' + $caps.note)
}

function Show-Connectors {
  $data = Invoke-Tgg -Path '/v1/connectors'
  if ($Json) { $data | ConvertTo-Json -Depth 8; return }
  Write-Title 'CONNECTORS'
  Write-Host ('Source: ' + $data.source)
  if (-not $data.ok) { Write-Host ('Unavailable: ' + $data.error); return }
  foreach ($item in $data.connectors) {
    Write-Host ('  ' + $item.id.PadRight(28) + $item.status)
  }
}

function Show-Github {
  $data = Invoke-Tgg -Path '/v1/github/status'
  if ($Json) { $data | ConvertTo-Json -Depth 8; return }
  Write-Title 'GITHUB (READ-ONLY)'
  if (-not $data.ok) {
    Write-Host ('GitHub status unavailable: ' + $data.error)
    exit 1
  }
  Write-Host ('Repo         : ' + $data.repo + '  default=' + $data.defaultBranch)
  Write-Host ('Mode         : read-only  writesAllowed=' + $data.writesAllowed)
  if ($data.branches) {
    Write-Host ('Branches     : total=' + $data.branches.total + ' kilo=' + $data.branches.kiloBranchCount + ' writerPresent=' + $data.branches.writerBranchPresent)
  }
  Write-Host 'Recent runs:'
  foreach ($run in $data.recentRuns) {
    Write-Host ('  ' + $run.workflow + ' ' + $run.status + '/' + $run.conclusion + ' ' + $run.headSha)
  }
}

function Invoke-RunNext {
  if (-not $Token) {
    Write-Host 'Token required: set TGG_AUTO_TOKEN or pass -Token.'
    exit 3
  }
  $result = Invoke-Tgg -Path '/v1/next' -Method 'POST' -Body '{}'
  if ($Json) { $result | ConvertTo-Json -Depth 8; return }
  if ($result.reason) {
    Write-Host ('Next task: ' + $result.reason)
    return
  }
  if ($result.ok) {
    Write-Host ('Task ' + $result.task.id + ' DONE exit=0 receipt=' + $result.receipt.id)
  } else {
    Write-Host ('Task ' + $result.task.id + ' FAILED exit=' + $result.run.exitCode + ' receipt=' + $result.receipt.id)
    exit 1
  }
}

function Show-Verify {
  $result = Invoke-Tgg -Path '/v1/evidence/verify'
  if ($Json) { $result | ConvertTo-Json -Depth 8; return }
  $state = 'FAILED'
  if ($result.ok) { $state = 'VERIFIED' }
  Write-Host ('Evidence Vault ' + $state + ' receipts=' + $result.count + ' head=' + $result.head)
  if (-not $result.ok) { exit 1 }
}

function Show-Definitions {
  $data = Invoke-Tgg -Path '/v1/task-definitions'
  if ($Json) { $data | ConvertTo-Json -Depth 8; return }
  Write-Title 'REGISTERED TASK DEFINITIONS'
  foreach ($item in $data.definitions) {
    Write-Host ('  ' + $item.id.PadRight(24) + ' ' + $item.category)
  }
}

function Invoke-EmergencyStop {
  if (-not $Token) {
    Write-Host 'Token required: set TGG_AUTO_TOKEN or pass -Token.'
    exit 3
  }
  $result = Invoke-Tgg -Path '/v1/emergency/stop' -Method 'POST' -Body '{}'
  if ($Json) { $result | ConvertTo-Json -Depth 8; return }
  Write-Host ('Emergency stop: cancelled=' + $result.cancelled.Count + ' schedulerPaused=' + $result.scheduler.paused)
}

function Show-Help {
  Write-Host 'TGG Auto PowerShell dashboard'
  Write-Host ''
  Write-Host 'Usage:'
  Write-Host '  powershell -NoProfile -File tgg-auto/TGG-Auto.ps1 -Action status'
  Write-Host '  powershell -NoProfile -File tgg-auto/TGG-Auto.ps1 -Action tasks -Json'
  Write-Host ''
  Write-Host 'Actions: status, tasks, evidence, capabilities, connectors, github, run-next, verify, definitions, stop, help'
  Write-Host 'Options: -Url http://127.0.0.1:10080  -Token <operator token>  -Json  -TimeoutSec 20'
  Write-Host 'No execution policy change is requested. This dashboard is an API client of Mission Control; it never schedules work itself.'
}

try {
  switch ($Action) {
    'status' { Show-Status }
    'tasks' { Show-Tasks }
    'evidence' { Show-Evidence }
    'capabilities' { Show-Capabilities }
    'connectors' { Show-Connectors }
    'github' { Show-Github }
    'run-next' { Invoke-RunNext }
    'verify' { Show-Verify }
    'definitions' { Show-Definitions }
    'stop' { Invoke-EmergencyStop }
    'help' { Show-Help }
  }
  exit 0
} catch {
  $status = 0
  try {
    if ($_.Exception.Response) { $status = [int]$_.Exception.Response.StatusCode }
  } catch { $status = 0 }
  if ($status -eq 401 -or $status -eq 403 -or $status -eq 503) {
    Write-Host ('Token required or rejected (HTTP ' + $status + '). Set TGG_AUTO_TOKEN or pass -Token.')
    exit 3
  }
  Write-Host ('Mission Control unreachable at ' + $base + ': ' + $_.Exception.Message)
  exit 2
}
