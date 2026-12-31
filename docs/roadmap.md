# Network and automation guide

[All guides](README.md) · [First device check](network.md) · [Connect an MCP](operator.md#apps-and-mcp-connections)

[Network history](#1-network-history) · [Network map](#2-network-map) · [Health and alerts](#3-health-and-alerts) · [Studio](#4-studio) · [Replay](#5-replay)

[Workflows](#6-workflows) · [Integrations](#7-integrations) · [Change center](#8-change-center) · [Model routing and knowledge](#9-model-routing-and-knowledge) · [Voice and desktop](#10-voice-and-desktop)

Use a disposable lab to test changes, alert delivery and failure recovery. The verification notes below describe past tests and their limits.

## 1. Network history

History, replay and dashboard charts start in By sample mode, which spaces readings evenly. By time preserves elapsed time between the first and last readings. Full range includes the entire requested window. Long gaps break the line in all three views. Drag across the chart or focus the slider and use the arrow keys to inspect a reading. The average weights each bucket by its sample count.

Open **Network history** (`/network`), choose the MCP connection and router and use Sample now. A sample runs eight approved read operations. The underlying MCP may batch interface reads. No sampling runs on page load. Administrators can select up to eight routers and a 5, 15 or 60 minute interval. Set the interval to Off and save to stop. Changing the connection revision invalidates that schedule and isolates old readings. Viewers cannot sample. Manual and scheduled reads share a 20 second minimum interval per router.

The worker expires hourly buckets after 30 days. Reads enforce the cutoff even before cleanup. Short histories preserve individual measurements. Longer histories show up to 240 time buckets with minimum, mean, maximum and count. CSV uses UTC and base units. Failed measurements stay missing. A sum of interface rates can include both an overlay and its underlying link.

Verified with unit, isolated Mongo/MCP and Playwright tests. Two manual samples per real router returned all eight readings each. Tested router selection and one-hour graphs in Chromium including a 390 px viewport. Scheduled reads and grant revocation were exercised only in the isolated lab.

## 2. Network map

Open **Network history → Network map**. The map refreshes from stored measurements every 30 seconds. Use Sample now or the existing opt-in schedule for new readings. The selected router fans out to up to five interfaces, with one active on small screens. Select any other interface from the comparison table. Flow direction is based on the larger instantaneous rate. Stale or failed samples stop moving. The 24-hour table shows running observations, transitions between adjacent observations, RX/TX means and passive RTT p95 where provided. No active latency probe runs.

Remote peers require a manual link between two observed ports. These notes are scoped to the Relay login and connection revision. Simulate outage highlights the measured rates at risk on the selected interface and the mapped endpoint. This does not predict alternate routing. No action is dispatched to RouterOS.

Verified tunnel filtering and simulation on 32, 12 and 18 interfaces across the three real routers. Repeated observations covered 9, 9 and 12 tunnel interfaces respectively. No passive RTT was returned. Local lab tests also cover permission denial, invalid endpoints, link management and missing data.

## 3. Health and alerts

Health & alerts shows the most recent sample within 24 hours for each router. The fleet mean excludes unscored routers. Scores require CPU, memory and interface data. They start at 100 and deduct points for CPU at 80/95 percent, memory at 85/95 percent, falling uptime, fewer running interfaces and loss of all observed IPv4 routes. Review timestamps and coverage before interpreting this as service health.

Rules combine up to four conditions with any or all, requiring 1 to 12 consecutive samples. Drop compares adjacent readings. Unusual requires eight prior readings and compares the absolute deviation to the largest of 4.5 median absolute deviations, 15 percent of the baseline median and a floor of five percentage points for CPU and memory or one unit otherwise. An unknown value cannot resolve an incident. Rules run on new samples only. Automatic sampling remains opt-in.

Forecasts require six observations over at least 30 minutes and R² of 0.6 or higher. Linear extrapolation is bounded by the observation span or one hour, whichever is shorter. Analyze causes sends only a numeric summary, tool errors, timestamps and up to eight samples to the API provider selected here. The optional watcher uses the same budget controls and runs once on opening an incident. It can provide hypotheses and has no access to router tools. A provider revision change requires recreating its watcher.

Verified threshold transitions, unknown values, deduplication, pause, recovery, forecasts, spend accounting and concurrent watcher claims with fixtures. Checked the scores against saved real observations from all three routers and tested the mobile layout. No automatic watcher or model billing was enabled on the live account.

## 4. Studio

Open Studio from the chat toolbar or a response. Context shows the recorded request size, previous turn IDs, selected aliases and billed tokens when available. Older runs can lack a manifest. Matching values link numeric statements to evidence for review. A shared value does not establish a causal claim. Follow-up prompts only fill the draft. Branches lets you continue from either side of a fork. Council sends the editable question to the selected API models and asks the first successful model to synthesize at least two responses. Evidence is opt-in. These calls use the existing quota meter and have no tools.

### Generate a dashboard

In **Overview**, choose a router, then **Create chart**. Check the model, MCP and default router before pressing Generate. Example prompts fill the editor. Enter submits and Shift+Enter adds a line. Try “Compare CPU and memory on all routers over 12 hours” or “وضعیت حسگرها و نمودار تعداد مسیرهای فعال IPv4 را برای هر سه روتر نشان بده”.

Generation sends the prompt, available router aliases and allowed measurement schema to the selected provider under the workspace privacy policy. Normal usage limits apply. API models request a dashboard through the `build_dashboard` tool. The interactive owner-only ChatGPT Plan bridge returns a structured plan in its answer. The server validates both formats against the same schema before issuing any read. The demo provider is restricted to the Lab fixture. Errors are visible and never switch providers or silently generate a default CPU chart.

A dashboard can cover up to eight authorized routers on one MCP connection and up to 48 widgets. Each distinct router and operation pair is read once per generation. Expand MCP tool calls to see progress, duration and failures. Stop cancels outstanding work. There is no model-generated code execution, router write path or automatic activation of monitoring. Router responses stay on the server and in the portal UI. The model supplies layout and titles, so check the device and metric labels on the data cards.

Trends, UTC heatmaps, KPI cards, bars and timestamped tables use 15 measurements across resources, interfaces, traffic, routes and VPN. Windows span 1–720 hours. Named interface rates are supported. These views re-read stored data every 30 seconds. Scoped dashboard samples remain separate from full collections and alert evaluation. Sample now requests one full collection for the selected router. Missing measurements stay blank and older readings are identified. Nine other supported read operations use timestamped snapshots, including sensors, DHCP, identity and configuration drift. Regenerate for a new snapshot. Snapshots expire after 30 days.

### Arrange a Canvas

In **Create**, choose **Live interfaces** as the widget type, select an MCP connection and save to Canvas. The widget reads all routers in that connection while visible. Click a router to filter, select **Inactive** to isolate down links, or search for a port, type or container. Pause freezes the view. Refresh requests new readings. The next automatic check starts 30 seconds after the last round finishes.

The widget distinguishes disabled interfaces, Ethernet ports with no physical link and VETH interfaces attached to stopped containers. An unconfirmed cause stays unknown. Zero is a measured rate. A dash means no verified rate. Each router shows its own sample time. The inventory displays up to 128 identified ports per router and flags incomplete results. If the connection revision changes, reselect the source. Operators and administrators can request readings. The widget does not start a schedule, store samples in history or modify routers.

Review individual widgets with **Edit chart** and save the group to **Canvas**. Canvas also supports Markdown notes, messages and tool results linked to accessible runs. Drag the title, select a widget for resize handles and use Save layout. NOC opens a full-screen display. A widget can open in document picture-in-picture or a popup where supported. Devices opens a split view with chat. Command-Shift-P or Control-Shift-P opens global search.

## 5. Replay

**Network history → Replay** reads completed samples from the selected connection revision. Pick a router, time window and speed. Play steps through up to 240 actual samples at a time. Earlier loads the preceding page. Pin a baseline before changing pages to keep it for comparison. The map uses only samples available at the cursor within the previous 24 hours. Previously removed manual links are not reconstructed. A missing measurement has no delta. Percentage changes are in percentage points.

The boundary test verifies that a sample cannot appear before it finishes. Playback, pinning and the narrow layout passed in Chromium. Real data from all three routers was compared to the map and per-frame CPU readings, including gaps during MCP timeouts. Playback issued GET requests only.

## 6. Workflows

For a scheduled report, [publish an agent](operator.md#publish-a-report). For conditional steps, open **Agents & schedules → Visual workflows** and start with a manual template. Choose a router, click a step, edit its branches or drag connections, then preview with the last sample from the previous hour. Missing values stop evaluation. Only a connected acyclic graph of up to 16 steps can be saved. Use Create agent from here on a chat turn to review selected messages before publishing. Team steps run up to four distinct published agents with their own device scopes, usage limits and permissions, then wait for all to succeed. Every execution records its chosen path and report links.

Use Run workflow for manual execution. Automatic triggers require an explicit enabled flag. Cron uses the selected time zone. Once uses UTC. Intervals use seconds. Late runs can be skipped after a minute or caught up once within an hour. Event triggers consume the newest matching transition per device and poll interval. Disabling or editing a workflow invalidates previously queued steps. Running agents can finish. Interrupted dispatches are not replayed. A repair can only propose the allowed device identity operation, ending at an explicit Safe Mode review in Approvals. No workflow node can prepare, commit or roll back a change.

Verified duplicate delivery, missed schedules, stale edits, team execution, notification, reviewed preparation and rollback using disposable fixtures. The live preview compared CPU against 15% for all three devices, exercising both branches with no job created. The renewed live readings also provided enough samples for two resource trends per router.

## 7. Integrations

Administrators choose the connection and up to eight devices in Settings → Integrations. Server credentials are encrypted and never returned on list. Only approved HTTPS destinations in **Server configuration → Integrations & push** are accepted for outbound webhooks, Home Assistant, NetBox and Kuma. Supply base origins for the last three and the exact callback URL for outgoing webhooks. Do not put credentials in the allowlist. Pausing discards missed alerts on resume. Recreate an integration after changing the MCP revision.

- Prometheus scrapes the displayed metrics path with bearer authorization. The Grafana JSON import prompts for the Prometheus source. Exports read the latest samples within one hour.
- Inbound webhooks POST a JSON object with a unique event string and the one-time bearer secret. Enable an explicit Webhook workflow first. Outbound webhooks receive alert transitions including event key, device, state and timestamp. Use the event key to deduplicate retries.
- Telegram requires a dedicated bot token, private numeric user ID and public HTTPS ORIGIN. Register webhook replaces the current Telegram callback. Use /start, /devices or /status. The Mini App verifies signed launch data and rejects launches older than five minutes. See [Telegram Mini Apps](https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app) and [setWebhook](https://core.telegram.org/bots/api#setwebhook).
- Home Assistant publishes CPU sensors and attributes using the [states API](https://developers.home-assistant.io/docs/api/rest/). Kuma receives up/down heartbeats using a push monitor token. Both poll stored observations every minute. NetBox matches exact names with [inventory reads](https://netbox.readthedocs.io/en/stable/integrations/rest-api/).
- Web Push requires HTTPS or localhost and browser permission. Set the Web Push contact in **Server configuration** with a monitored mailto address. Subscription and VAPID secrets remain encrypted. The service worker does not cache chat content.

Tested local receivers, concurrent alert timestamps, Telegram authentication, mobile data rendering, Grafana download and credential revocation. A temporary local exporter matched 13, 15 and 15 measurements respectively on home-ax3, Netherlands v3 and netherlands-v2 and was removed. No production message, external integration or push subscription was activated.

## 8. Change center

**Approvals → Change center** stores local versions of observed identity, interface type and enabled state, plus the MCP snapshot count and available drift summaries. Pick two versions to compare, add comments or filter audit events. The view shows up to 150 versions per device and connection revision. These records are for comparison and cannot restore a configuration. A failed read is marked unavailable. Preview impact reads the identity and Safe Mode and validates the proposed name against the current tool schema. This is a local plan check, not an execution or a simulation of external dependencies.

Admins can set proposal lifetime and require a second authorized operator on chat identity changes before the initiator can continue. Safe Mode preparation still has its own commit and rollback stages. Vault rotation replaces the locally encrypted provider or MCP credential, invalidates the revision and removes shared copies. It does not change the credential at the upstream service.

Optional workspace privacy masks common secret patterns, addresses and known aliases before text generation, titles and analyses. It refuses chat changes and attachments. Voice audio, existing history, notification delivery and free-form identifiers are outside this text filter. Do not rely on pattern matching for anonymization.

Fixture tests covered independent approval, expiry, rotation, scope, missing data and preview with zero writes. Live captures recorded 35, 15 and 21 fields respectively. The home router reported drift but snapshot diff was unavailable. The Netherlands routers had no usable drift result. No router was modified.

## 9. Model routing and knowledge

In **Settings → AI & knowledge**, opt into routing simple and complex prompts to approved models. Eligible text chats can try a fallback on quota, timeout, network or server errors before output or tool execution. Each attempt checks its policy and budget. Changes, voice, file, Plan and scheduled runs stay on their original path. [OpenAI](https://ai-sdk.dev/providers/ai-sdk-providers/openai) and [Anthropic](https://ai-sdk.dev/providers/ai-sdk-providers/anthropic) prompt cache hits depend on the provider. The short-lived answer cache covers standalone definitions only and separates device, profile revision, sources and policy.

Import reviewed RouterOS and organization documents as text or Markdown or save a reviewed chat report. Retrieval uses local vocabulary matching by default. For local embeddings register the [Ollama](https://docs.ollama.com/openai) or LM Studio OpenAI-compatible endpoint in **Settings → Providers**, choose an embedding model and reindex. The address must be reachable from the API container. Retrieved passages can be sent to the selected chat model.

Benchmarks compare four fields from the same observation. All three live router inputs matched the saved samples. The deterministic lab provider scored 0/4 on each because it returned canned prose. This checks scoring and rejected answers only. Neither external inference nor a running local embedding server was tested on the live stack.

## 10. Voice and desktop

In a Gemini Neon call, enable “Hey Relay” to require a local wake phrase for each command. Persian variants include «هی ریلی» and «هی رله». Start call still requires microphone permission. The wake window lasts eight seconds without further speech. A recognized interruption stops playback. A short silence joins fragments and the delay increases after conjunctions. This is transcript matching, not speaker authentication.

Voice memory is an editable local preference scoped to the login, provider and selection. Check Include for each call to append it to the sent messages. Forget clears the local copy. Previously sent messages remain in chat history. Changes cannot use this preference. Never save credentials here.

The monitor refreshes stored history every 30 seconds. Bars show up to 24 consecutive data points in the last day. Call activity shows the tool charts for this call. Optional spoken reports use billed TTS after the first successful response, only for new CPU samples up to five minutes old, with memory when available. They wait for idle playback. Scheduling samples remains a separate opt-in. Move a minimized call by its handle or arrow keys.

The [Tauri 2](https://v2.tauri.app/reference/config/) client requires the local Relay stack running at http://localhost:4391. From apps/desktop run `cargo test --locked` and `bunx @tauri-apps/cli@2 build --bundles app` on macOS with Rust and Xcode command line tools. The webview restricts navigation to that origin. There are no native commands exposed to the page. The macOS arm64 release bundle is signed ad hoc for local use and has not been notarized.

Chromium with a simulated microphone showed the same CPU values as the three live samples (60%, 0%, 51%). Non-GET requests from the page were blocked. The separate lab test used synthetic utterances and intercepted TTS to exercise gating, interruption, a spoken report, memory and charts. The extracted app passed signature verification and launch. Physical microphone recognition, paid synthesis and a desktop login were not tested.
