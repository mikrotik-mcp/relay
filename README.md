<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
    <img src="assets/logo.svg" width="216" alt="Relay">
  </picture>
</h1>

<p align="center"><strong>Chat with your MikroTik routers.</strong><br>
Compare devices, trace answers to tool calls and build dashboards in English or Persian.</p>

<p align="center">
  <a href="#dashboard-gallery">Gallery</a> ·
  <a href="#docker-production">Docker</a> ·
  <a href="#install-with-an-ai-agent">AI install</a> ·
  <a href="#quickstart">Demo</a> ·
  <a href="#connect-your-routers">Routers</a> ·
  <a href="docs/README.md">Guides</a> ·
  <a href="docs/api.md">API</a> ·
  <a href="docs/development.md">Develop</a>
</p>

Relay is a self-hosted web app. It connects your chosen model to an external MikroTik server through the Model Context Protocol (MCP). Each diagnostic answer keeps its observations, timestamps and charts so you can check what the model saw.

[![Full Relay dashboard with the navigation rail, chat history and an English conversation about active IPv6 routes](assets/gallery/routeros-dashboard.png)](assets/gallery/routeros-dashboard.png)

<p align="center">
  <strong>Active IPv6 routes</strong> · English translation of a read-only RouterOS chat · <a href="#dashboard-gallery">Tour the dashboard ↓</a>
</p>

Run the [built-in lab](#quickstart) without a router or API key. Live connections require your own credentials. Review the [deployment limits](docs/implementation.md) before using real infrastructure.

## Docker production

[**Get Relay on Docker Hub**](https://hub.docker.com/r/alimaster/mikrotik-relay) · Linux AMD64 + ARM64 · [Installation and recovery guide](docs/docker.md)

Start Docker with Linux containers and Compose 2.24.4+. Run the command for your platform in an interactive terminal. It opens the Relay menu without saving a script file. **Choose 1 to install or 2 to upgrade.** Both use the current `alimaster/mikrotik-relay:latest` from Docker Hub.

### Linux & macOS

```bash
relay=$(curl -fsSL https://raw.githubusercontent.com/mikrotik-mcp/relay/master/relay) && bash -c "$relay"
```

Requires Bash, curl, OpenSSL, tar and either Docker Buildx or `jq`. [Review the Bash script](relay).

### Windows

```powershell
$relay = [scriptblock]::Create((Invoke-RestMethod https://raw.githubusercontent.com/mikrotik-mcp/relay/master/relay.ps1 -ErrorAction Stop)); & $relay
```

Use Windows PowerShell 5.1 or PowerShell 7 with Docker Desktop in Linux containers mode. [Review the PowerShell script](relay.ps1).

### Sign in and manage Relay

```text
  ◉───╮   R E L A Y   / relay-production
  ╰───◉   Docker control

  DEPLOY              OPERATE              DATA
  1  Install          3  Status            7  Backup
  2  Upgrade          4  Start             8  Remove (keep data)
  0  Exit             5  Stop              9  Logs
                      6  Restart
```

Run the same command whenever you need the menu. **Upgrade** backs up the installation before switching images. **Start** uses the installed image. **Remove** keeps your data.

**After installation, both scripts show the dashboard URL, username and initial password in your terminal.** Open the displayed URL (default [localhost:4391](http://localhost:4391)), sign in as `owner` and save the password in a password manager.

Redirected output shows where to find `OWNER_PASSWORD` instead. The default files are `~/.local/share/relay/production/.env` on Linux and macOS and `%LOCALAPPDATA%\Relay\production\.env` on Windows. Starts and upgrades keep your existing credentials private.

If port 4391 is occupied, set `RELAY_PORT` before installing. See [first launch](docs/docker.md#first-launch), [remote HTTPS access](docs/docker.md#remote-access) and [deployment limits](docs/implementation.md).

### Install with an AI agent

Give an agent with terminal access the [installation guide](docs/agent-install.md) and paste this prompt. It works with a local checkout or the standalone guide.

```text
Install or start Relay on this machine. Follow the attached guide or the
local docs/agent-install.md. If neither is available, read this file first:
https://raw.githubusercontent.com/mikrotik-mcp/relay/master/docs/agent-install.md
Detect my OS and check Docker first. Reuse an existing installation and
preserve its data. For a fresh install, use a free local port and the
official controller. Verify all four services and ready=true, demo=false.
Give me the dashboard URL, username, private password file location and
status command. Keep secrets out of chat and leave my routers untouched.
```

With a checkout open, agents that read [AGENTS.md](AGENTS.md) can start from “Install Relay and verify it locally.”

## Quickstart

**Local demo from source** · This separate stack uses synthetic routers. Choose another port for production if running both.

You need Git, a POSIX shell, OpenSSL and Docker Compose with `--wait` support. Keep port `4391` free. Docker builds the web app and worker from one image.

```sh
git clone https://github.com/mikrotik-mcp/relay.git
cd relay
sh scripts/setup.sh
docker compose config --quiet
docker compose build migrate
docker compose up -d --wait --wait-timeout 120
curl -fsS http://localhost:4391/health
```

Expect `{"ready":true,"demo":true}`. Open **[localhost:4391](http://localhost:4391)** and sign in as **`owner`** with `OWNER_PASSWORD` from the generated `.env`. Setup refuses to overwrite an existing file. The bootstrap password applies only to an empty database. Keep `.env` private.

**Prefer a passkey?** Go to **Settings → Passkeys → Add passkey**. Next time, pick your account in the username field or choose **Sign in with a passkey**. [Setup and recovery](docs/operator.md#passkeys)

### Check the demo

1. Open **Devices → Diagnostics**. With **Lab MCP** and **System resources** selected, click **Compare 2 routers**. Expect **17% CPU** on `lab-edge` and **24%** on `lab-west`.
2. Start a **Chat** with `lab-edge`. Ask **CPU and uptime for lab-edge** or **مصرف CPU روتر lab-edge چقدره؟**
3. Open **Inspect run → Evidence**. Find `get_system_resources` and compare the reading with the answer.

The demo uses scripted answers and synthetic observations. Run `docker compose stop` to pause it and `docker compose start` to resume. [Troubleshooting](docs/development.md#troubleshooting) · [Try the same check with the API](docs/api.md#compare-two-demo-routers)

## Dashboard gallery

**Which router is busier?** Start with the network overview, compare both routers, then open Operations for a closer look. Select any screenshot to view it at full size.

<table>
  <tr>
    <td width="33%" align="center" valign="top"><a href="assets/gallery/overview.png"><img src="assets/gallery/overview.png" alt="Network overview with traffic, memory, VPN peers and active routes"><br><strong>Overview</strong></a></td>
    <td width="33%" align="center" valign="top"><a href="assets/devices.png"><img src="assets/devices.png" alt="Side-by-side system readings show 17% CPU on lab-edge and 24% on lab-west"><br><strong>Devices</strong></a></td>
    <td width="33%" align="center" valign="top"><a href="assets/gallery/operations.png"><img src="assets/gallery/operations.png" alt="Operations directory with device, investigation and reporting tools"><br><strong>Operations</strong></a></td>
  </tr>
</table>

**Where did the 17% come from?** Follow one question about `lab-edge` from the chat to the `get_system_resources` call and its timestamped result.

<table>
  <tr>
    <td width="33%" align="center" valign="top"><a href="assets/gallery/chat.png"><img src="assets/gallery/chat.png" alt="Chat answer showing CPU, memory and uptime for lab-edge"><br><strong>Chat</strong></a></td>
    <td width="33%" align="center" valign="top"><a href="assets/gallery/flow.png"><img src="assets/gallery/flow.png" alt="Run flow linking the question, MCP tool and model response"><br><strong>Flow</strong></a></td>
    <td width="33%" align="center" valign="top"><a href="assets/gallery/evidence.png"><img src="assets/gallery/evidence.png" alt="Evidence panel with the original tool parameters, readings and timestamp"><br><strong>Evidence</strong></a></td>
  </tr>
</table>

**What’s happening right now?** The live view tracks CPU, RAM, uptime and traffic in both directions. The two lab routers below use simulated traffic.

[![Live network showing resource usage and two-way traffic charts for two lab routers](assets/gallery/live.png)](assets/gallery/live.png)

## Connect your routers

Use a separate deployment with fresh secrets and storage. Start with a read-only MCP credential. The following example assumes a MikroTik MCP server on the Docker Desktop host and an OpenAI-compatible provider.

1. The production controller starts with demo mode off. For a source deployment, set `DEMO=false` in its `.env` and run `docker compose up -d --force-recreate web worker`.
2. In **Overview → Connect by URL** or **Apps → Add custom → Streamable HTTP**, enter your server URL (for example `http://127.0.0.1:8000/mcp`), scoped credential and allowed device aliases. Test and save. Adding an HTTP MCP server requires no environment change or restart. In **Devices**, use **Check access** and read one router.
3. In **Settings → Providers**, add the matching adapter and key. For an OpenAI-compatible service, choose **Custom provider**, enter its base URL (for example `https://provider.example.com/v1`), then select **Find models**. Choose a model and submit. No environment changes or restart are required to add providers. See [provider-specific settings](docs/operator.md#real-services). Test the connection and select a tool-capable model in chat.

**Server settings** · The owner manages voice services, address suggestions, integration destinations, push contact, upload retention and MCP permissions in [Settings → Server configuration](docs/operator.md#server-configuration). Existing installations should transfer custom values there when upgrading.

**Data boundary** · The selected provider can receive prompts and device summaries. Review [provider access, MCP permissions and OAuth](docs/operator.md#real-services). Router changes require a separate [review and recovery workflow](docs/operator.md#review-and-recovery).

**Already signed in to Codex?** Start the built stack with `bun run local` on your computer, or run `bun run subscription` alongside an existing stack. Open **Settings → Providers → Found on this computer** and confirm the account. [Local provider detection](docs/operator.md#local-detection)

## Explore Relay

| I want to… | Start here |
| --- | --- |
| Set up, diagnose or operate Relay | [Operations guide](docs/operations.md) · [Public API](docs/operations.md#22-public-snapshots) · [Organizations and SSO](docs/operations.md#25-organizations) |
| Ask about multiple routers or run a skill | [Mentions, files, memory and evidence](docs/chat.md) |
| Investigate traffic, VPNs or configuration drift | [Overview and 17 diagnostics](docs/network.md) |
| Watch router traffic and investigate a spike | [Live network, chat widgets, AI watch and replay](docs/live.md) |
| Follow MCP events, inspect interfaces and replay incidents | [MCP subscriptions](docs/live.md#mcp-subscriptions) |
| Reconstruct an incident | [History, map, health, alerts and replay](docs/roadmap.md#1-network-history) |
| Describe a dashboard in plain language | [Studio, Canvas and NOC](docs/roadmap.md#4-studio) |
| Dictate a prompt or talk with a model | [Voice Agent and offline language packs](docs/operator.md#voice-agent) |
| Schedule checks or send alerts | [Agents and workflows](docs/roadmap.md#6-workflows) · [Integrations](docs/roadmap.md#7-integrations) |
| Manage models, spend and access | [Providers](docs/operator.md#providers-and-mcp-servers) · [AI and knowledge](docs/roadmap.md#9-model-routing-and-knowledge) · [Operations](docs/operator.md) |

## Develop locally

Use **Bun 1.5.0** at the repository root. These checks run without starting the browser suite.

```sh
bun install --frozen-lockfile
bun run lint
bun run typecheck
bun run test
```

The [development guide](docs/development.md) covers the API, worker, database, build and disposable integration environment. Integration and browser tests create data and restart services. Keep them separate from a live deployment.

[All documentation](docs/README.md) · [HTTP and streams](docs/api.md) · [Compatibility](docs/compatibility.md) · [Logo and social preview](docs/brand.md)
