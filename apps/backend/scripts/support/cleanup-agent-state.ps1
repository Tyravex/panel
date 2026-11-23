param([switch]$ConfirmLocalPanel)
$ErrorActionPreference = 'Stop'
if (-not $ConfirmLocalPanel) { throw 'Explicit confirmation is required' }
$workspaceRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../../..'))
$evidenceDirectory = Join-Path $workspaceRoot 'local-data/support-live-validation'
$run = Get-Content -LiteralPath (Join-Path $evidenceDirectory 'run.json') -Raw -Encoding UTF8 | ConvertFrom-Json
if ($run.kind -ne 'tyravex-support-live-validation' -or $run.stage -ne 'CLEANED') { throw 'The owned database and Docker cleanup must finish first' }
$agentRoot = 'D:\GitHub\Tyravex\agent'
$expectedExecutable = Join-Path $agentRoot 'bin\review-minecraft-final\windows-amd64\tyravex-agent.exe'
$stateRoot = [System.IO.Path]::GetFullPath((Join-Path $agentRoot 'local-data\services'))
$agents = @(Get-CimInstance Win32_Process -Filter "Name='tyravex-agent.exe'" | Where-Object { $_.ExecutablePath -eq $expectedExecutable })
if ($agents.Count -ne 1) { throw 'Refusing to restart an unexpected Agent process' }
$agent = $agents[0]
if ($agent.CommandLine -notmatch ('^\s*"?' + [regex]::Escape($expectedExecutable) + '"?\s*$')) { throw 'Refusing to change unexpected Agent launch arguments' }
$running = & docker container ls --filter 'label=dev.tyravex.managed=true' --format '{{.ID}}'
if ($LASTEXITCODE -ne 0 -or $running) { throw 'Managed applications must remain stopped during the Agent-only restart' }
$ownedFiles = @()
foreach ($serviceId in $run.serviceIds) {
    if ($serviceId -notmatch '^[a-zA-Z0-9_-]{1,64}$') { throw 'Invalid owned service ID' }
    $file = [System.IO.Path]::GetFullPath((Join-Path $stateRoot ($serviceId + '.json')))
    if ([System.IO.Path]::GetDirectoryName($file) -ne $stateRoot) { throw 'State file escaped its verified root' }
    if (Test-Path -LiteralPath $file) {
        $item = Get-Item -LiteralPath $file
        if (($item.Attributes -band [System.IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'Refusing a linked state file' }
        $state = Get-Content -LiteralPath $file -Raw -Encoding UTF8 | ConvertFrom-Json
        if ($state.serviceId -ne $serviceId -or $state.nodeId -ne $run.nodeId) { throw 'State identity mismatch' }
        $ownedFiles += $file
    }
}
# Stop only the verified Agent; existing application containers are never touched.
Stop-Process -Id $agent.ProcessId
try {
    foreach ($file in $ownedFiles) { Remove-Item -LiteralPath $file }
} finally {
    $restarted = Start-Process -FilePath $expectedExecutable -WorkingDirectory $agentRoot -WindowStyle Hidden -PassThru `
        -RedirectStandardOutput (Join-Path $evidenceDirectory 'agent.stdout.log') `
        -RedirectStandardError (Join-Path $evidenceDirectory 'agent.stderr.log')
}
Start-Sleep -Seconds 2
if ($restarted.HasExited) { throw 'Agent did not resume; inspect the owned restart logs' }
foreach ($file in $ownedFiles) { if (Test-Path -LiteralPath $file) { throw 'Owned state was recreated after restart' } }
Write-Output ('PASS: Restarted the same Agent binary/configuration; removed only {0} verified temporary state file(s)' -f $ownedFiles.Count)
