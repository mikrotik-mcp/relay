# Operations

Open **All tools** from Overview or Network history, or use **Operations** in the sidebar. The directory at `/operations` groups 25 tools by purpose. Choose **All tools** inside an Operations page to return. Tools that live in Canvas, Skills, Agents or Integrations open there directly. Telegram and API links preselect a connection type without creating a connection. Restricted actions show the required role. Backup & recovery lists host commands for controller-managed installations.

### Find and pin tools

- Press `/` in the directory to search by name, category or task. Press **Enter** to open a single matching tool or **Escape** to clear the filters.
- Use **List view** for descriptions or **Grid view** for quick access. The browser remembers the layout.
- Hover over a tool, focus it with the keyboard or use the pin icon on touchscreens. Open **Pinned** to see your shortcuts. Pins stay in this browser for the current account.
- Switch between related tools below a page title. **Universal search** also finds tools from other parts of Relay and shows their category.

## 1. Setup

Open **Operations → Setup**. A new admin in a fresh non-demo deployment also sees this guide in an empty chat. Select any step or choose **Set up later**. Relay saves the current step per login. Changing the password invalidates other sessions. Save it privately since the initial installer password will no longer work. Enroll a passkey, add a provider and MCP, test access, discover allowed devices and tools, then open the dashboard generator to review the scope before running it.

## 2. System health

Administrators can refresh service health and download a numeric snapshot under **Operations → System health**. CPU samples one web process, disk reports free upload space, the heartbeat expires after 45 seconds. Request metrics and tool events cover your previous 24 hours. Unavailable events do not include every upstream error. Test each connection explicitly. The release button contacts GitHub on demand.

## 3. Device explorer

Select a server and device. The top strip uses the last recorded sample within 24 hours. Tool buttons issue individual scoped reads, while Sample now records a full sample and may trigger configured notifications. Chat with device switches the chat target. Open AI insights to send numeric history to a configured model. This catalog exposes DHCP aggregates and read history. Firewall rules are not exposed. A dash means no value was observed.

MCP sessions allow up to 30 seconds for the handshake, inventory and each catalog page. Setup checks up to four read schemas at once. Setup and sampling can retry one transient HTTP connection failure before collecting device data. The eight sampled reads allow up to 45 seconds per tool call, within the 70-second collection deadline.

Device explorer flags incomplete samples and shows both the reported and identified interface counts. When MCP supports RouterOS interface IDs, Relay samples dynamic VPN interfaces by ID. The inventory and traffic history display a session label such as `ovpn-in #AB12` to keep account names private. The ID can change on reconnect. Older servers without IDs may leave these interfaces unmeasured.

Traffic arrives in groups of up to ten active interfaces. A temporary SSH timeout or reset can trigger one retry per traffic reading. Relay keeps validated rates from successful groups and hides totals when any interface is missing. A missing rate is distinct from a measured zero. The sum covers all interfaces, so traffic through a tunnel can also appear on its underlying link.

## 4. Live topology

Open Operations → Live topology. Select a node, zoom and pan, switch to chat, or drill into the existing port map. The map polls stored data every 30 seconds. Animated links require fresh readings and measured traffic. Suggest tunnel matches shows dotted candidates for unique matching tunnel names and types. Only manually recorded peer links count as dependencies. Replay never animates the fleet graph. RTT needs actual measurements. Link thickness reflects observed interface activity, not measured end-to-end capacity.

## 5. Connection quality

Run `bun scripts/probe.ts edge https://your-service.example/health >> checks.ndjson` on a host you control, optionally on a scheduler. The command checks DNS, TCP, HTTPS HEAD (2xx), and available Unix ping once. Measurements describe that host’s path. Use only a permitted service. Relay never launches these checks remotely.

In Operations → Connection quality, choose a router and replace its imported series with up to 5,000 rows (400 KB) from the last 30 days. Upload the cumulative file. Only explicit failures count against the selected SLO. ICMP loss counts failed ping attempts. Jitter is mean absolute consecutive difference, with no interpolation across misses. Hourly bars display P95. The projected median extends the change across two half-windows with at least four replies each. Passive port RTT never implies availability.

## 6. Incident investigator

Refresh stored telemetry, review source IDs and select a provider before sending. Each numbered router contributes up to eight samples, newest first. Samples include numeric readings, errors and health findings. Names and raw ports are omitted. Your question is included. Normal provider pricing and workspace limits apply. Export the Markdown report with evidence. IDs are checked for presence and membership only, so review each inference. A refresh with changed evidence clears the displayed answer.

## 7. Log explorer

Select the router associated with a local syslog or MCP text export. Search the last 5,000 lines (up to 1 MB) locally. Browsers with file handles can follow a local log every three seconds. Stop following before analysis for a stable view. Clear or leave to discard it. Review counts, first and last times, level, topic and sampled telemetry before asking a question. Raw lines stay in the tab. Undated times cannot establish cross-day ordering. This does not start a syslog listener or require router configuration.

## 8. Canvas templates

Expand Templates and saved layouts. Review the device mapping before replacing a board. Each template uses your connected servers in order, within the 48-tile limit. Undo/redo tracks ten successful saves in this Studio session, using version checks against concurrent writes. Save a layout before using NOC full screen. Share layout generates a one-hour, workspace-only URL. The recipient previews a copy mapped to their own devices. Shared templates exclude titles, port filters, notes, messages, snapshots and credentials.

## 9. Notification center

Review the newest 150 events per connection. Groups show the latest status, timeline and drill-down into chat. An unseen open alert older than 15 minutes moves up. The digest downloads locally. Admin mute applies to events recorded in the current window for a server revision. This skips delivery and advances channel cursors. It does not recall deliveries or pause metrics. Configure approved HTTPS destinations under Integrations for Slack, Discord or a mail gateway accepting JSON with subject and text. Treat endpoint paths as sensitive. Test with a private destination first.

## 10. Encrypted recovery

On the installation host install Restic and Bun. Set RESTIC_REPOSITORY (local path or s3:https://minio.example/bucket/relay), RESTIC_PASSWORD_FILE and object store credentials outside the checkout. Use a separate repository per deployment. Run restic init once and keep the password separately. Schedule `scripts/vault.sh snapshot` in a maintenance window, for example daily at 03:00 via the host scheduler. This invokes the Bash controller’s cold backup, including downtime. Use `archive` instead to encrypt an existing completed backup. Source files remain sensitive.

Run `status` from monitoring to alert on missing or stale snapshots (>36h). Schedule `verify` to read every pack, restore to a fresh temporary folder, verify files and check all four volume names. No applications start. Budget space for a full copy. Follow the [isolated restore procedure](docker.md) to rehearse startup separately.

## 11. Security and privacy

**Sign out** in the sidebar ends the current session, including tabs that share its cookie. Other devices stay signed in.

Open **Operations → Security and privacy → Sign-in history**. Choose **Revoke** for a specific session or **Sign out of all devices** and confirm to end every session for your account, including this one. You can also review passkeys and export audit history on this page. Configure privacy controls in Devices → Changes.

Enroll a backup passkey first. Start TOTP with your password and enter the key into an authenticator (six digits every 30 seconds). Confirm a new code within five minutes. Future password logins require an unused code. Passkeys remain independent. To disable, provide your password and a fresh code, or sign in with a passkey within five minutes and leave the code blank. Losing both factors may lock you out.

## 12. Network memory

Admins with workspace memory consent can read the ten most recent device notes and draft roles, peer dependencies, fixes, runbooks and preferences. Review the destination, kind and rendered text. Confirm explicitly to call MCP memory_remember. These labels describe context, never authorize device actions. Existing chat suggestions still require individual review.

## 13. MCP inspector

Admins can list tool signatures, prompts and resources. Inspection lists metadata only, without invoking tools or reading resource contents. Compare with the last successful inspect for this connection revision. Signatures show up to 100 top-level field names, types and required flags per tool, excluding values and defaults. Inventory is capped at 256 per list. Device explorer handles approved read tests separately.

## 14. Morning briefing

Preview a daily summary, download it or listen with the browser's speech engine. Supported voices depend on the browser. The preview uses the last 240 samples in 24 hours. Admins can opt a Telegram or webhook integration into one daily dispatch at a selected UTC hour. Dispatch uses the full day of stored measurements for that channel’s granted devices. Disable delivery separately from alert muting. Check delivery status after the scheduled time. Failed summaries wait until the next day.

## 15. Telegram assistant

Enable an API provider on a Telegram integration. Private /ask, /incident and /skill <installed-id> [question] requests use the latest authorized hourly measurements. A skill supplies guidance only. The assistant does not execute chat tools. One analysis per channel per 15 seconds. The question and stored measurements may reach the selected model. The Mini App adds dictation where browser speech recognition is available, speech playback and printable metrics for Save as PDF. Dictation may use the browser vendor’s service. Voice note attachments are not processed.

## 16. Portable skills

Download SKILL.md from a card. Inside the editor load a file or a public raw.githubusercontent.com URL ending in /SKILL.md. Prefer a commit-pinned URL. Compare its displayed version and instructions before applying and saving. The Relay format accepts a single-line name, optional version and space-separated allowed-tools in front matter, then Markdown instructions. No scripts run. Select at least one approved read manually if tools are absent. Earlier versions keeps up to five definitions per personal skill. Restoring one saves a new revision.

## 17. Universal search

Use Cmd/Ctrl Shift P everywhere or Cmd/Ctrl K outside chat. Chat retains its sidebar shortcut. Search skill names and tools in either language, chat previews, Operations and up to 500 interfaces from the first eight devices on the current server. Persian/Arabic spelling and numerals are normalized. Prefix a query with ? to explicitly search knowledge excerpts using your configured retrieval method.

## 18. Time machine

Choose a completed sample from the latest 240 within 30 days. See the latest measurements, prior alerts, configuration drift records and the historical port map. Only links still known and declared by the selected time can appear. Click Traffic history on the selected router to see recorded rates. The model question uses up to eight completed samples and 20 preceding events for the original selected device. Imported local log files are not retained.

## 19. Investigation team

Choose the provider for each role and a request cap. Capacity, routing and VPN review separate numeric projections of the same six recent observations in parallel. Each receives the same user question. The optional fourth request sends successful reviews to the first provider for reconciliation. Workspace cost controls still apply. No specialist receives router tools.

## 20. Visual workflows

In Agents → Visual workflows, preview a branch against a prior hour without executing any steps. Team steps already run in parallel. Opt into up to two retries for failed reports only. Each retry creates another metered report. Previous attempts remain linked. The timeout stops advancing the workflow at the next worker checkpoint and leaves previously dispatched jobs under their own deadlines. Notices and approvals are never retried automatically.

## 21. Review and learning

Review a completed chat answer, record a lesson, and optionally separate required phrases with |. Operations → Review and learning compares pasted replies locally. Coverage counts text matches, not factual correctness. Download a skill draft using the observed read tools and your correction. Import it from Skills to explicitly opt in. Feedback does not train a model or change future requests automatically.

## 22. Public snapshots

Create an API integration in Settings → Integrations. Choose the permitted devices and copy the token once. Use HTTPS. The base path is /bridge/{key}/v1. GET /snapshot and POST /mcp (network_snapshot) use Authorization: Bearer <secret>. See [OpenAPI](openapi.json) and the [TypeScript](../sdk/relay.ts) and [Python](../sdk/relay.py) clients. Connect to /stream over WSS, sending Bearer <secret> as the first text frame within five seconds. Each update checks authorization again at 30-second intervals. All transports share 60 reads/minute per integration and the bridge's aggregate limit. Remove access in Integrations. All three expose stored readings from the last hour and cannot execute commands.

## 23. Mobile and offline

Open Operations → Mobile and add Relay to the home screen over HTTPS or localhost. Set up passkeys and Web Push or open Chat to start voice. Save offline opts in on this browser only. The offline screen displays the last numbered CPU and RAM readings for the selected page of devices for up to 24 hours after sampling. Anyone using the browser can see them. The offline page discards expired copies on access. Erase or sign out to remove the copy. Only a static offline page and its assets are cached. No offline commands or chat queue.

## 24. Digital twin

Select a router with sampled interfaces. Edit the local IPv4 example JSON to match your hypothetical routes and allow/drop rules. Select an active interface to simulate its loss. Forwarding uses longest prefix, lowest distance and then input order on running interfaces. Filters match source, destination and optional outgoing interface in order. The baseline and result show the selected path and matching rule or default. Rates are observed, not predicted loss. This is a simplified simulation without RouterOS NAT, connection tracking, policy tables or dynamic convergence. It never writes to the router.

## 25. Organizations

The installation owner provisions trusted teams under Operations → Organizations. Choose a unique domain identifier, brand name and color, an initial admin login and password. Usernames are globally unique. Members and roles are managed in the new administrator's workspace. The header and assistant name use that team's branding. Installation settings, host and network remain shared. Run separate deployments for untrusted administrators. The organization domain selects a team for SSO. It does not configure DNS, TLS or a new WebAuthn origin.

Set a shared UTC monthly request allowance and a unit rate in US cents. The meter reserves one unit per accepted provider attempt alongside the existing per-user budgets, including failed attempts. Rate changes apply to future reservations only. Select the month to download a CSV statement. Collection of payments and tax invoicing are external.

For optional SSO, register an OpenID Connect public client with authorization code + PKCE S256 and callback `/sso/callback` on Relay’s origin. Use a public HTTPS issuer with same-origin discovery, authorization, token and JWKS endpoints. ID tokens must use RS256 or ES256. Map exact subject IDs to existing team logins. Enter the domain under Organization sign-in. A local TOTP factor blocks SSO for that login. Use a passkey or password plus code instead. Clear both issuer and client ID to remove SSO.
