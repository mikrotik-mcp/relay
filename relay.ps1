# Windows PowerShell 5.1+ and Docker Desktop in Linux container mode.
param(
    [ValidateSet('menu','install','upgrade','status','start','stop','restart','logs','backup','remove','purge','help')]
    [string] $Action = 'menu',
    [string] $Value
)

$ErrorActionPreference = 'Stop'
$repository = 'alimaster/mikrotik-relay'
$instance = if ($env:RELAY_INSTANCE) { $env:RELAY_INSTANCE } else { 'production' }
if ($instance -cnotmatch '^[a-z0-9][a-z0-9-]{0,39}$') { throw 'Invalid RELAY_INSTANCE.' }
$project = "relay-$instance"
$root = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) "Relay/$instance"
$settings = Join-Path $root '.env'
$pointer = Join-Path $root 'current'
$volumes = 'mongo','key','redis','blobs'
$utf8 = [Text.UTF8Encoding]::new($false)

function Invoke-RelayDocker {
    & docker @args
    if ($LASTEXITCODE -ne 0) { throw "Docker $($args[0]) failed. Check Docker Desktop and the selected context." }
}

function Get-RelayDirectory($ReleaseHash) {
    Join-Path $root ($ReleaseHash.Replace(':','-'))
}

function Invoke-RelayCompose($ReleaseHash) {
    $directory = Get-RelayDirectory $ReleaseHash
    $env:RELAY_IMAGE = "$repository@$ReleaseHash"
    Invoke-RelayDocker compose -p $project --env-file $settings -f "$directory/compose.yml" -f "$directory/compose.prod.yml" @args
}

function Start-RelayStack($ReleaseHash) {
    Write-Host '  >> Waiting for the database, migrations and services' -ForegroundColor Cyan
    Invoke-RelayCompose $ReleaseHash up -d --no-build --wait --wait-timeout 180
    Invoke-RelayCompose $ReleaseHash exec -T web bun -e "fetch('http://127.0.0.1:4391/health').then(r=>r.json()).then(h=>process.exit(h.ready && h.demo===false ? 0 : 1))"
    Write-Host '  OK   Ready   /   demo off' -ForegroundColor Green
    Write-Host "     Dashboard   $($config.ORIGIN)"
    if ($Action -eq 'install') {
        Write-Host '     Username    owner'
        if ([Console]::IsOutputRedirected) {
            Write-Host "     Password    See OWNER_PASSWORD in $settings"
        } else {
            foreach ($line in [IO.File]::ReadLines($settings)) {
                if ($line.StartsWith('OWNER_PASSWORD=')) {
                    [Console]::WriteLine('     Password    ' + ($line -split '=', 2)[1])
                    break
                }
            }
            Write-Host "`n     Save this initial password in your password manager."
        }
    }
}

function New-RelayBackup {
    $destination = Join-Path $root ("backups/" + [DateTime]::UtcNow.ToString('yyyyMMddTHHmmssfffZ'))
    [IO.Directory]::CreateDirectory($destination) | Out-Null
    Copy-Item -LiteralPath $settings,$pointer -Destination $destination -Force
    Copy-Item -LiteralPath (Get-RelayDirectory $current) -Destination $destination -Recurse
    # Keep binary tar data out of PowerShell's text pipeline.
    $mounts = foreach ($volume in $volumes) {
        '-v'
        "$($project)_$($volume):/snapshot/$($volume):ro"
    }
    Invoke-RelayDocker run --rm --network none --read-only --user 0:0 --entrypoint sh @mounts -v "$($destination):/backup" "$repository@$current" -ec 'tar -C /snapshot -czf /backup/partial mongo key redis blobs && tar -tzf /backup/partial >/dev/null'
    Move-Item -LiteralPath "$destination/partial" -Destination "$destination/volumes.tar.gz"
    Write-Host "  OK   Backup saved in $destination" -ForegroundColor Green
}

function Set-RelayFile($Path, $Lines) {
    [IO.File]::WriteAllLines("$Path.new", [string[]]$Lines, $utf8)
    if ([IO.File]::Exists($Path)) { [IO.File]::Replace("$Path.new", $Path, "$Path.previous"); [IO.File]::Delete("$Path.previous") }
    else { [IO.File]::Move("$Path.new", $Path) }
}

function New-RelaySettings {
    $port = if ($env:RELAY_PORT) { $env:RELAY_PORT } else { '4391' }
    if ($port -notmatch '^[1-9][0-9]{0,4}$' -or [int]$port -gt 65535) { throw 'Invalid RELAY_PORT.' }
    $origin = if ($env:RELAY_ORIGIN) { $env:RELAY_ORIGIN } else { "http://localhost:$port" }
    if ($origin -ne "http://localhost:$port" -and $origin -notmatch '^https://[a-zA-Z0-9.-]+(:[0-9]{1,5})?$') { throw 'Invalid RELAY_ORIGIN.' }
    $lines = @("WEB_PORT=$port","ORIGIN=$origin",'DEMO=false')
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try {
        $bytes = [byte[]]::new(32)
        foreach ($key in 'RELAY_INSTALL_ID','MONGO_ROOT_PASSWORD','MONGO_PASSWORD','MASTER_KEY','OWNER_PASSWORD') {
            $rng.GetBytes($bytes)
            $lines += "$key=" + [BitConverter]::ToString($bytes).Replace('-','').ToLowerInvariant()
        }
    } finally { $rng.Dispose() }
    Set-RelayFile $settings $lines
}

Write-Host "`n  R E L A Y   /   $project" -ForegroundColor Cyan
Write-Host "  $root" -ForegroundColor DarkGray
if ($Action -eq 'menu') {
    Write-Host "`n  DEPLOY             OPERATE            DATA" -ForegroundColor Cyan
    Write-Host '  1  Install         3  Status          7  Backup
  2  Upgrade         4  Start           8  Remove (keep data)
  0  Exit            5  Stop            9  Logs
                     6  Restart'
    $choice = Read-Host '  Choose an action'
    if ($choice -eq '0') { return }
    if ($choice -notmatch '^[1-9]$') { throw 'Choose a number from 0 to 9.' }
    $Action = @('','install','upgrade','status','start','stop','restart','backup','remove','logs')[[int]$choice]
}
if ($Action -eq 'help') {
    Write-Host '  .\relay.ps1 install [version] | upgrade [version] | status | start | stop
              restart | logs [service] | backup | remove | purge'
    return
}
Invoke-RelayDocker compose version | Out-Null
if ((Invoke-RelayDocker info --format '{{.OSType}}') -ne 'linux') { throw 'Switch Docker Desktop to Linux containers.' }

# Compose must read the instance settings, even from a developer shell.
$saved = @{}
$lock = $null
try {
    foreach ($key in ('MONGO_PASSWORD MONGO_ROOT_PASSWORD MASTER_KEY OWNER_PASSWORD ORIGIN WEB_PORT DEMO RELAY_INSTALL_ID COMPOSE_FILE COMPOSE_PROJECT_NAME COMPOSE_PROFILES COMPOSE_ENV_FILES IMAGE_TAG RELAY_IMAGE' -split ' ')) {
        $saved[$key] = [Environment]::GetEnvironmentVariable($key)
        Remove-Item -LiteralPath "Env:$key" -ErrorAction SilentlyContinue
    }
    [IO.Directory]::CreateDirectory($root) | Out-Null
    if ($Action -notin 'status','logs') {
        $lock = [IO.File]::Open("$root/.lock", 'OpenOrCreate', 'ReadWrite', 'None')
    }
    $current = if (Test-Path -LiteralPath $pointer) { [IO.File]::ReadAllText($pointer).Trim() }
    if (Test-Path -LiteralPath $pointer) {
        if ($current -cnotmatch '^sha256:[a-f0-9]{64}$' -or !(Test-Path -LiteralPath $settings)) { throw 'Restore settings from backup.' }
    } elseif ($Action -ne 'install') { throw 'No installation found. Reopen the menu and choose [1] Install.' }
    if ($Action -eq 'install' -and $current) { throw 'Already installed. Use start or upgrade.' }
    $config = @{}
    if (Test-Path -LiteralPath $settings) {
        foreach ($line in [IO.File]::ReadAllLines($settings)) {
            if ($line -match '^(RELAY_INSTALL_ID|ORIGIN)=(.+)$') { $config[$Matches[1]] = $Matches[2] }
        }
        if (!$config.RELAY_INSTALL_ID) { throw 'Missing installation ID. Restore settings from backup.' }
    }
    $existing = @(Invoke-RelayDocker volume ls -q --filter "name=^$($project)_")
    foreach ($volume in $volumes) {
        $name = "$($project)_$volume"
        if ($existing -contains $name) {
            $labels = (Invoke-RelayDocker volume inspect $name | ConvertFrom-Json)[0].Labels
            if (!$config.RELAY_INSTALL_ID -or $labels.'relay.install' -cne $config.RELAY_INSTALL_ID) { throw "Volume ownership mismatch for $name." }
        } elseif ($current -and $Action -notin 'status','logs') { throw "Missing $name. Check the Docker context and backups." }
    }

    if ($Action -in 'install','upgrade') {
        $tag = if ($Value) { $Value } else { 'latest' }
        if ($tag -notmatch '^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,127}$') { throw 'Invalid release tag.' }
        $image = "$($repository):$tag"
        if ($env:RELAY_OFFLINE -eq '1') {
            $digests = (Invoke-RelayDocker image inspect $image | ConvertFrom-Json)[0].RepoDigests
            $next = $digests | Where-Object { $_.StartsWith("$repository@") } | Select-Object -First 1
            if (!$next) { throw 'Image digest unavailable.' }
            $next = $next.Split('@')[1]
        } else {
            # Resolve the multi-platform index directly so a stale mirror cannot select an older release.
            $next = (Invoke-RestMethod -Uri "https://hub.docker.com/v2/repositories/$repository/tags/$tag" -TimeoutSec 30 -ErrorAction Stop).digest
        }
        if ($next -cnotmatch '^sha256:[a-f0-9]{64}$') { throw 'Invalid image digest.' }
        if ($next -eq $current) { Write-Host "  Already on $next"; return }
        if ($env:RELAY_OFFLINE -ne '1') { Invoke-RelayDocker pull "$repository@$next" }
        $directory = Get-RelayDirectory $next
        [IO.Directory]::CreateDirectory($directory) | Out-Null
        foreach ($file in 'compose.yml','compose.prod.yml') {
            $content = Invoke-RelayDocker run --rm --network none --entrypoint cat "$repository@$next" "/opt/relay/$file"
            [IO.File]::WriteAllLines("$directory/$file", [string[]]$content, $utf8)
        }
        if (!(Test-Path -LiteralPath $settings)) {
            New-RelaySettings
            $config.ORIGIN = ([IO.File]::ReadAllLines($settings)[1] -split '=',2)[1]
        }
        Invoke-RelayCompose $next config --quiet
        if ($env:RELAY_OFFLINE -ne '1') { Invoke-RelayCompose $next pull --policy missing mongo redis }
    }
    if ($Action -eq 'backup' -or $Action -eq 'upgrade') {
        Invoke-RelayCompose $current stop
        try { New-RelayBackup } catch { Start-RelayStack $current; throw }
    }
    switch ($Action) {
        { $_ -in 'install','upgrade' } { Set-RelayFile $pointer @($next); Start-RelayStack $next }
        { $_ -in 'start','backup' } { Start-RelayStack $current }
        'restart' { Invoke-RelayCompose $current stop; Start-RelayStack $current }
        'stop' { Invoke-RelayCompose $current stop }
        'status' {
            Write-Host "  $($config.ORIGIN)   /   $repository@$current"
            Invoke-RelayCompose $current ps --all
        }
        'logs' {
            if ($Value -and $Value -notin 'web','worker','mongo','redis','init','migrate') { throw 'Unknown service.' }
            $services = if ($Value) { @($Value) }
            Invoke-RelayCompose $current logs --tail 80 --follow @services
        }
        'remove' {
            Invoke-RelayCompose $current down
            Write-Host '  Containers removed. Data kept. Reopen the menu and choose [4] Start to resume.'
        }
        'purge' {
            if ((Read-Host "Type 'purge $project' to delete active data and settings") -cne "purge $project") { throw 'Cancelled.' }
            Invoke-RelayCompose $current down --volumes
            Remove-Item -LiteralPath $settings,$pointer -Force
            Write-Host '  Removed the installation. Backups retained.'
        }
    }
} finally {
    if ($lock) { $lock.Dispose() }
    foreach ($key in $saved.Keys) {
        if ($null -eq $saved[$key]) { Remove-Item -LiteralPath "Env:$key" -ErrorAction SilentlyContinue }
        else { [Environment]::SetEnvironmentVariable($key, $saved[$key]) }
    }
}
