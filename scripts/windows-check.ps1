# Windows runners cannot run Linux containers. Exercise the host side with a Docker CLI stub.
$ErrorActionPreference = 'Stop'
$env:RELAY_INSTANCE = 'check-' + [guid]::NewGuid().ToString('N')
$root = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) "Relay/$env:RELAY_INSTANCE"
$env:RELAY_PORT = '4495'
$env:RELAY_OFFLINE = '1'
$env:MASTER_KEY = 'must-be-restored'
$digest = 'sha256:' + ('a' * 64)
$controller = Join-Path (Split-Path $PSScriptRoot) 'relay.ps1'
$events = [Collections.Generic.List[string]]::new()
function docker {
    $global:LASTEXITCODE = 0
    $command = $args -join ' '
    $events.Add($command)
    switch -Wildcard ($command) {
        'compose version' { return 'v2.40.0' }
        'info --format *' { return 'linux' }
        'volume ls *' { if ($foreign) { return "relay-$($env:RELAY_INSTANCE)_mongo" }; return }
        'volume inspect *' { return '[{"Labels":{"relay.install":"someone-else"}}]' }
        'image inspect *' { return ('[{"RepoDigests":["alimaster/mikrotik-relay@' + $digest + '"]}]') }
        'run *--entrypoint cat *' { return 'services: {}' }
        'compose -p *' {
            if ($env:MASTER_KEY -or $env:RELAY_IMAGE -ne "alimaster/mikrotik-relay@$digest") { throw 'Incorrect Compose environment' }
            return
        }
        default { throw "Unexpected Docker arguments: $command" }
    }
}

if (Test-Path -LiteralPath $root) { throw 'Test directory already in use.' }
try {
    $output = & $controller install 0.14.1 6>&1 | Out-String -Width 512
    if ($output -notmatch 'Dashboard\s+http://localhost:4495' -or $output -notmatch 'Username\s+owner') { throw 'Missing sign-in details.' }
    if ([Console]::IsOutputRedirected -and ($output -notmatch 'See OWNER_PASSWORD in' -or $output -match 'Password\s+[0-9a-f]{64}')) { throw 'Unexpected redirected password output.' }
    if ($env:MASTER_KEY -ne 'must-be-restored') { throw 'Shell environment changed.' }
    if ((Get-Content -LiteralPath "$root/current") -ne $digest) { throw 'Digest not pinned.' }
    if (!(Test-Path -LiteralPath "$root/$($digest.Replace(':','-'))/compose.prod.yml")) { throw 'Invalid Windows path.' }
    if (!(Select-String -Quiet -LiteralPath "$root/.env" -Pattern '^OWNER_PASSWORD=[0-9a-f]{64}$')) { throw 'Missing owner password.' }
    if (!($events -like '* up -d --no-build --wait *')) { throw 'Missing startup health checks.' }
    $foreign = $true
    try {
        & $controller remove
        throw 'Foreign volume accepted.'
    } catch {
        if ($_.Exception.Message -notlike '*ownership mismatch*') { throw }
    }
    Write-Host 'Controller paths, environment, startup and volume ownership passed.'
} finally {
    if (Test-Path -LiteralPath $root) { Remove-Item -LiteralPath $root -Recurse -Force }
}
