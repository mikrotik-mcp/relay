# Install Relay with an AI agent

Use this guide when the user asks you to install or start **Relay**, the MikroTik chat portal. The default is a local Docker deployment with demo mode off. You need shell access on the target machine. No router credentials, API keys, Git checkout or Bun installation are required.

## 1. Check the host

Run these commands as the OS user who will manage Relay.

```sh
docker context show
docker info --format '{{.OSType}}/{{.Architecture}}'
docker compose version --short
docker compose ls --all
docker volume ls --filter "name=^relay-production_"
```

Use the intended local Docker engine with Linux containers on AMD64 (x86_64) or ARM64 (aarch64) and Compose 2.24.4+. On Windows, use Docker Desktop in Linux container mode. If Docker is unavailable, report the missing prerequisite. Do not switch Docker contexts or change system policy on your own.

The default project is `relay-production`. Keep the same user, Docker context and `RELAY_INSTANCE` for every command. Check for the controller's `current` file and private `.env` **by existence only** in the instance directory.

| Platform | Default instance directory | Controller |
| --- | --- | --- |
| Linux / macOS | `${XDG_DATA_HOME:-$HOME/.local/share}/relay/production` | `./relay` |
| Windows | `%LOCALAPPDATA%\Relay\production` | `.\relay.ps1` |

If the user specified another instance, replace `production` in both the project name and directory. A source checkout running via Compose is a separate installation. Never take over its port or volumes.

## 2. Load the controller

Use a trusted checkout's controller directly if available. Otherwise, load the current controller in memory. Inspect the source before running it and stop if retrieval fails. Keep the same shell for the commands below or repeat the load step in a new shell.

**Linux / macOS** requires Bash, curl, OpenSSL, tar and either Docker Buildx or `jq`.

```bash
relay=$(curl -fsSL https://raw.githubusercontent.com/mikrotik-mcp/relay/master/relay)
```

**Windows** supports Windows PowerShell 5.1 and PowerShell 7.

```powershell
$relay = [scriptblock]::Create((Invoke-RestMethod https://raw.githubusercontent.com/mikrotik-mcp/relay/master/relay.ps1 -ErrorAction Stop))
```

For a trusted checkout, substitute `./relay` for `bash -c "$relay" --` or `.\relay.ps1` for `& $relay` below.

## 3. Choose one action

| Situation | Linux / macOS | Windows |
| --- | --- | --- |
| Both files exist | `bash -c "$relay" -- status` | `& $relay status` |
| Existing installation is stopped and the user wants it running | `bash -c "$relay" -- start` | `& $relay start` |
| Fresh install with no existing project, files or volumes | `bash -c "$relay" -- install > /dev/null` | `& $relay install 6>$null` |

- If already healthy, go straight to verification. If the files disagree, volumes are missing, or the controller reports an ownership mismatch, stop and report the exact issue. Preserve the settings, volumes and backups.
- On a fresh install, check port **4391** first. If busy, choose a free local port, for example `export RELAY_PORT=4492` in Bash or `$env:RELAY_PORT = '4492'` in PowerShell. Set it in the same shell **before** installing. Leave public access disabled.
- Install pulls `latest` and pins the resolved image digest. Allow time for the image pull, database setup and health checks.
- Keep install output private. The commands above suppress the initial credential display in agent logs. Never print the settings file or paste secrets into chat. Do not upgrade, reset credentials, remove data or connect to a router as part of setup.

## 4. Verify and hand off

Run the matching block. Use the actual local port from `status` if it differs from 4391.

```bash
bash -c "$relay" -- status
curl -fsS --max-time 10 http://localhost:4391/health
```

```powershell
& $relay status
Invoke-RestMethod -Uri http://localhost:4391/health -TimeoutSec 10
```

Confirm that **web, worker, mongo and redis** are healthy and the response contains **`ready: true` and `demo: false`**. The one-time `init` and `migrate` jobs may exit with code 0. If verification fails, report the failed step and a redacted error. Avoid retrying a fresh install over partially created data.

Return the dashboard URL, service health, controller source and a self-contained status command. For a fresh install, tell the user to sign in as **`owner`** and privately retrieve **`OWNER_PASSWORD`** from the instance's `.env` file. Give the exact path. On an existing installation the password may have changed.

The user can now add a model under **Settings → Providers** and a server under **Apps → Add custom**. See the [Docker guide](https://github.com/mikrotik-mcp/relay/blob/master/docs/docker.md) for recovery or remote HTTPS access.
