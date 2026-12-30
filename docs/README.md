# Relay documentation

[Docker installation, upgrades and backups](docker.md) · [Quickstart](../README.md#quickstart) · [API](api.md) · [Development](development.md) · [Troubleshooting](development.md#troubleshooting)

**Installing with an AI agent?** Give it the [installation guide](agent-install.md) and the [copyable prompt](../README.md#install-with-an-ai-agent).

**New here?** Start with [two synthetic routers](network.md#compare-devices). Ask the same question in [chat](chat.md#first-conversation), then inspect the evidence. When those agree, [connect your own server](operator.md#real-services).

## Use the workspace

| Task | Guide |
| --- | --- |
| Walk through setup, telemetry, recovery and multi-team administration | [Operations guide](operations.md) |
| Navigate, search, resize panels or change send shortcuts | [Workspace navigation](operator.md#navigate-the-workspace) |
| Check CPU, memory, uptime, traffic, routes, DHCP or VPNs | [Overview](network.md#overview) · [All 18 reads](network.md#read-operations) |
| Choose routers and tools across connections | [Mentions and chart preferences](chat.md#mentions) |
| Install or author a procedure | [Skills in chat](chat.md#skills) · [Personal skills](operator.md#personal-skills) |
| Find files, edit prompts and manage conversations | [Files and history](chat.md#files-and-history) · [Composer controls](agents-kit.md#operator-guide) |
| Save an answer as an MCP note | [Device memory and confirmation](chat.md#device-memory-in-chat) |
| Review tool calls, compare runs or export a report | [Run workspace](chat.md#inspect-a-reply) · [Export formats](agents-kit.md#operator-guide) |
| Examine context, branch an answer or compare models | [Studio and Council](roadmap.md#4-studio) |
| Turn a prompt into widgets, save a Canvas or run a NOC screen | [Dashboard generation and layout](roadmap.md#4-studio) |
| Dictate in multiple languages or talk hands-free | [Voice Agent](operator.md#voice-agent) · [TinyASR packs and Vosk](operator.md#live-transcription) · [GPT Live](operator.md#gpt-live-calls) |
| Use wake phrases, interruptions, spoken reports or the desktop client | [Voice and desktop](roadmap.md#10-voice-and-desktop) |

## Monitor and automate

| Task | Guide |
| --- | --- |
| Sample on demand, schedule collections or export CSV | [Network history](roadmap.md#1-network-history) |
| Inspect links, tunnels and inferred relationships | [Network map](roadmap.md#2-network-map) |
| Investigate alerts, anomalies or forecasts | [Health and alerts](roadmap.md#3-health-and-alerts) · [Replay](roadmap.md#5-replay) |
| Publish an agent, preview a schedule or build a workflow | [Agents and triggers](roadmap.md#6-workflows) · [Worker behavior](operator.md#schedules) |
| Connect Telegram, webhooks, Prometheus, Grafana, Kuma, Home Assistant, NetBox or Web Push | [Integrations](roadmap.md#7-integrations) · [Bridge API](api.md#integration-bridge) |
| Review configuration versions, assess impact or investigate drift | [Change center](roadmap.md#8-change-center) |
| Review an identity change, monitor Safe Mode or recover a partial operation | [Review and recovery](operator.md#review-and-recovery) · [Policies and isolation](operator.md#optional-policies) |

## Configure Relay

| Settings or page | Guide |
| --- | --- |
| General, appearance, keyboard and usage | [Personal preferences and costs](operator.md#navigate-the-workspace) |
| Profile, instructions and files | [Account context](operator.md#account-context) · [Retention](operator.md#retention-and-restore) |
| Providers | [Adapters](operator.md#providers-and-mcp-servers) · [Local detection](operator.md#local-detection) · [Models and limits](operator.md#provider-models) · [ChatGPT Plan and Claude Code](operator.md#local-subscriptions-and-chat-titles) |
| Apps and MCP servers | [HTTP, STDIO, credentials, icons and access](operator.md#apps-and-mcp-connections) |
| AI and knowledge | [Routing, fallback, caching, benchmarks and retrieval](roadmap.md#9-model-routing-and-knowledge) |
| Workspace | [Roles and grants](operator.md#boundaries-and-credentials) · [Budgets and incidents](operator.md#optional-policies) · [Privacy and approval controls](roadmap.md#8-change-center) |

## Build and operate

- [Development](development.md) covers service boundaries, environment variables, host processes, builds and the isolated test sequence.
- [API reference](api.md) covers sessions, all handler groups, event streams and a runnable demo request.
- [Compatibility](compatibility.md) explains the MongoDB contract, toolchain and upstream checks. [Implementation checkpoints](implementation.md) distinguish historical lab results from open release checks.
- [Component inventory](ui-inventory.md) and [Agents Kit](agents-kit.md) list UI sources, usage and licenses.
- [Brand assets](brand.md) includes the light and dark logos, monochrome mark, favicon and social preview.
