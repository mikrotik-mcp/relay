# Operating Relay

[All guides](README.md) · [Real services](#real-services) · [Recovery](#review-and-recovery) · [Voice](#voice-agent)

## Boundaries and credentials

Keep this preview on a private host. The generated owner has an Argon2 password hash. The demo uses a loopback HTTP origin. Set the exact HTTPS origin behind a trusted reverse proxy for remote use. Preserve Host, Origin and WebSocket upgrade headers and disable proxy buffering for server-sent events. Keep the two database passwords and the random 32-byte MASTER_KEY in deployment secrets. Keep .env out of images, Git, screenshots and logs.

The owner can create viewers and operators and disable accounts in Settings. Login names are unique. Each account has private history, files, usage and schedules. The owner shares individual connections with a restricted device list. The underlying upstream credential is copied into an authenticated, separately encrypted grant. Issue a dedicated least-privilege upstream identity for each operator. Revoking the grant removes that copy. Editing or removing the original connection revokes member grants. Regrant explicitly after rotating it. The master key must remain stable until every credential can be re-entered or re-encrypted. There is no automatic master key rollover.

## Passkeys

Use a stable hostname and set `ORIGIN` to the exact browser origin, including any non-default port. Use HTTPS in production or `http://localhost:4391` for local development. Use the hostname instead of a numeric IP. A different hostname requires a new passkey.

1. Sign in with your password. Open **Settings → Passkeys** and choose **Add passkey**.
2. Name the key, confirm your current Relay password and choose **Continue**. Complete the device or password manager prompt. You can register more than one key.
3. Sign out. Focus **Username** to see saved passkeys in supported autofill menus, or choose **Sign in with a passkey**. Confirm with your device. Password sign-in stays available if you cancel or your browser lacks support.
4. In **Passkeys**, check the registered name, creation time, last use and backup status reported by the authenticator. Rename a key with the pencil. To revoke access, choose the trash icon and confirm with your Relay password. Delete any saved copy separately in your password manager.

**Seeing keys for other apps on localhost?** WebAuthn uses the hostname across ports. After upgrading, sign in once with your password and sign out. Then use **Sign in with a passkey** to show keys registered for your last Relay account. If you are already signed in, reload and sign out. You do not need to register an existing key again. **Use another account’s passkey** and username autofill keep the full browser picker available.

The browser stores an encrypted account hint in local storage for this origin. It expires after 30 days and is refreshed by sign-in, registration or sign-out. Clear site data to forget it. In another browser or with storage blocked, select the correct key manually.

Relay shows the provider name and logo next to your own key label when the registration AAGUID matches the offline directory. Expand **AAGUID** to inspect the identifier. It describes the authenticator model or service that created the key. It cannot identify a specific device or prove where the key is stored now. A zero or unrecognized identifier shows **Unknown provider**. Keys registered before Relay recorded AAGUIDs show **Provider not recorded** and continue to work.

The directory combines [FIDO Convenience Metadata](https://fidoalliance.org/metadata/) with the [community AAGUID list](https://github.com/passkeydeveloper/passkey-authenticator-aaguids). The dashboard makes no external lookups. Maintainers can run `bun scripts/passkey-providers.ts` to refresh the bundled data, or supply two local JSON paths in FIDO and community order. Review the generated file before rebuilding.

Keep your password available for recovery. If you lose a device, remove its key and confirm **Sign out of all devices** in **Operations → Security and privacy** to end existing sessions. Removal alone prevents future sign-ins with that key. Relay stores a credential ID, public key, counter and metadata. Device PINs and biometric data stay with the authenticator.

## Navigate the workspace

Use the icon rail to switch sections. On small screens, open **Menu** to reach the rail and conversation list. **Chat** restores the last selected conversation. Use **+** by the search field to start a new one. Press **Ctrl/⌘ K** to search and **Ctrl/⌘ B** to toggle the conversation list.

Drag the divider or focus it and press the arrow keys to resize the conversation list. Double-click the divider to reset it. Open **Settings** and search in Persian or English. Press Enter to open the first match. Close with **×** to return to the previous page.

- **General** controls conversation order, previews, compact rows and whether completed agent steps start expanded. In **General** or **Keyboard**, choose Enter or Ctrl/⌘ Enter to send. Shift Enter always inserts a line break.
- **Appearance** controls the theme, language, message colors, fonts and text spacing. Display and keyboard choices stay in this browser. They can apply to other accounts using the same browser profile.
- **Voice** manages local recognition packs, dictation and playback. Save changes to keep them for your account on this browser. **Read replies aloud** and speed apply to automatically sent dictation with a compatible offline voice. Voice Agent has separate audio controls.
- **Files** searches your uploads by name and filters by file type. **Providers** manages AI services. **MCP servers** manages router endpoints, OAuth and device aliases. **Workspace** is available to administrators.
- **Usage** opens on the last 30 UTC days. Choose an agent version, metric and period in the top bar. **Custom** opens the two date pickers. **Your plans** keeps the monthly allowance and any connected ChatGPT quota independent of these filters. Refresh updates both the plan and the report.
- The chart stacks providers by day, by Monday-based week for 46–120 days and by calendar month for longer periods. Edge buckets include only the selected dates. Focus a column for the breakdown or choose **View daily data** for exact figures. **Breakdown** also groups by model, agent version, skill, provider or month.
- The initial metric uses estimated cost when prices exist, then tokens or request count when they do not. An asterisk marks partial costs. A dash means unavailable. Tokens exclude reported cache reads. The cache hit rate uses only inputs with reported cache data. Requests include dictation and title generation. One chat message can generate several requests.

The list shows up to 100 characters of the latest prompt on each conversation’s active branch. Hide it before screen sharing if your prompts contain private details. Open a row’s **…** menu to rename or manage the conversation. **Archive** shows archived chats.

In chat, use **Network context** in the top bar to inspect the selected router. Finished replies keep charts visible. Expand **Run details** to inspect the tool calls and their results. In the message bar, **+** opens the attachment, mention and skill menu, **@** selects routers or tools, the waveform opens **Voice Agent**, and the microphone dictates text.

### Replies and follow-ups

Use **Copy question** beneath your message or **Reply** beneath either message. The preview shows what you are answering. Press Escape or use the close button to cancel without losing your draft. A reply continues the active branch. Select the quote in a sent message to jump to the original when it is loaded.

Relay sends up to 4,000 characters from the selected message as quoted context to the model handling your new request. Check the provider before sending. Quoting a message does not repeat its tools, attachments or router selection.

After a text response, the model can suggest a relevant next question in the empty composer. Press **Tab** or **→** to insert it, or tap the shortcut on a touchscreen. Edit it and use your usual send shortcut. **Escape** dismisses the suggestion. Suggestions use the same model response and never submit a message on their own.

### Account context

Open **Settings → Profile** to check your username and role. In **Instructions**, review the workspace policy before saving **Personal defaults**. Use **Chat instructions** for a request that belongs to a single conversation. For example, set a personal preference for English labels and ask for a Persian summary in one chat. Instructions cannot grant access to new devices or operations.

Administrators can change workspace instructions and account permissions in **Workspace**. After editing a shared connection, review grants before scheduling another run.

## Providers and MCP servers

Open the sparkle in the rail or **Settings → Providers**. Existing bookmarks for `/settings/connections` redirect there. Search by service, URL or model. The default and model visibility choices affect the current account in this browser. The **Use** switch controls availability in the picker and voice panel. It does not revoke member grants or stop scheduled agents. Use **Workspace** to revoke access.

1. Choose **Custom provider → Add** for Ollama, LM Studio or an OpenAI-compatible endpoint. The named services offer API presets or a compatible bridge. The Connected list reflects saved Relay connections. Local suggestions appear separately.
2. Enter a reachable HTTP or HTTPS base URL, adapter and credentials. Use the API root without a query string or fragment. Relay appends paths such as `/models`. Use **Find models** to query the endpoint without saving. Add up to 100 explicit model IDs. Each can have a display name, image support, context ceiling and maximum output. The lower of the model and run output limits applies. For compatible and Responses adapters, select a reasoning effort supported by the endpoint. **No reasoning** omits the option.
3. In **Advanced** choose the primary model, tools, timeout and prices. Secondary models do not inherit the primary model's prices. The configured cap blocks unpriced calls.
4. Save, then **Test** to populate discovery, including the Neon and speech models required for voice. Repeat the test after editing an endpoint. Editing revokes existing member grants. An empty key or header value retains a saved credential only when the URL and adapter are unchanged. Use **Remove saved key** or remove the header row to clear it. Custom Authorization and permitted X- headers are encrypted with the API key. Routing headers are rejected.

### Local detection

Open **Settings → Providers**. Relay checks for suggestions when the page opens or regains focus. **Scan again** refreshes the list. Turn off **Look for local models and agents** to disable automatic checks in this browser for this login. The switch leaves saved connections and the host process intact.

| Suggested item | What Relay verified | Next step |
| --- | --- | --- |
| ChatGPT Plan | Codex returned a ChatGPT account and selectable models | Review the username, plan and model count, then choose **Connect ChatGPT**. |
| Ollama or LM Studio | The server returned a model list | Select the server and choose models in the prefilled editor. The model server must be running and reachable from Relay. |
| Claude Code, Gemini CLI and other local tools | A known executable is installed on the Relay host | **Set up** opens the matching provider or compatible bridge editor. CLI sign-in and API credentials are separate. |
| Goose, Qwen Code, Oh My Pi or Kiro CLI | A known ACP program is present | Supply its OpenAI-compatible bridge. Relay never executes a discovered agent on selection. |

With the [host helper](#local-subscriptions-and-chat-titles) running, Relay asks `lms server status --json` for the live LM Studio port. **Local detection** checks the suggested OpenAI base and the addresses you enter, skipping saved connections. The helper also checks known commands and the Ollama and LM Studio app bundles on macOS. It does not import provider keys or start model servers.

For Ollama, proxies, LAN servers or a host without the helper, enter the actual API base under **Local detection** and choose **Scan again**, or add a custom provider directly. Select **Model server** in the editor. Relay saves the runtime independently from the URL, model ID and display name. Changing the base URL keeps the runtime. Existing generic profiles stay generic until edited. Compose bridges loopback addresses on custom ports. Private document embeddings remain restricted to loopback servers.

**Search registry** fetches the [public ACP registry](https://agentclientprotocol.com/get-started/registry) on demand. Search terms stay in the browser. **Add agent** connects an existing OpenAI-compatible HTTP bridge. Relay does not load desktop credentials, install executables or launch arbitrary commands from the dashboard.

### Server configuration

Sign in as the owner and open **Settings → Server configuration**. Save once to update the whole installation. Web and worker processes read the new values from MongoDB on subsequent operations. Reconnect open voice sessions to switch endpoints.

| Section | What to set |
| --- | --- |
| Connection suggestions | One provider or MCP address per line. These are optional editor suggestions. Set the exact Sotoon HTTPS base separately to enable voice and usage detection. |
| Voice services | Persian and English Vosk WebSocket endpoints and an optional direct GPT Live key. Relay encrypts the key. Leave it blank to keep it or select **Remove saved key** to revoke its use in Relay. |
| Integrations & push | One approved HTTPS destination per line, without credentials or query strings. Set a monitored `mailto:` address or HTTPS contact for Web Push. |
| Upload retention | Set 0 for indefinite retention or 1–3650 days for automatic expiry. Shortening retention can permanently delete older uploads. |
| OAuth issuers | Pair each HTTPS MCP resource with its trusted issuer. |
| Device isolation | Map server URL and alias to the same physical ID for every reference to an exclusively managed router. |
| STDIO permissions | Approve exact program launches and confirm with the owner password. Keep secrets in the connection editor. |

**Upgrading an existing installation** — Before upgrading, keep a private copy of the previous settings. Enter any custom values here after upgrading, verify the connections, then remove the obsolete entries from your deployment files. The server does not import environment values. Unconfigured launch permissions, destinations and issuer mappings start empty.

### Apps and MCP connections

On a new installation, open **Overview** and choose **Connect by URL** or **Run a local program**. If all servers are disabled, choose **Enable** next to a saved server. For an enabled server with no routers, choose **Add routers** and enter its device aliases. Only administrators can manage connections.

Open **Apps** in the rail or **Settings → MCP servers**. Search by name, address or device alias. An enabled status means the connection is available to Relay. **Test connection** performs a fresh handshake and lists advertised tools. It does not execute those tools or save edits. The **Devices** page checks MikroTik access and inventory separately.

- **Add custom → Streamable HTTP** accepts an HTTP or HTTPS address reachable from Relay. No restart is required to add or edit a server. Enter a bearer, an Authorization header, or OAuth client credentials. Additional X- headers are supported. Add allowed MikroTik aliases for chat, mentions, dashboards and voice. A server with no aliases remains available for management and tool discovery in Apps.
- **Add custom → STDIO** launches a program installed in Relay's runtime. In Docker, install or mount it in the web and worker containers. Approve the launch under **Server configuration → STDIO permissions**. Use an absolute command path or a command on the container PATH. For example, the owner could approve the following installed server.

```json
[{"command":"/opt/mcp/server","args":["--stdio"],"cwd":"/opt/mcp","variables":["SERVICE_TOKEN"],"passthrough":["LANG"]}]
```

The command, argument order and working directory must match. Put each argument on its own row. Provide secret values in **Environment variables**. Relay encrypts these values with the connection credentials. Arguments are visible to users with access. Use **Environment variable passthrough** for approved names present in the service environment. Approve only trusted executables and safe options. Do not approve a shell, dynamic code arguments or environment names that override executable loading.

Select an app to edit, test, disable or remove it. Editing revokes existing member grants. **Agents** limits scheduled and manual report agents. **Roles** grants or revokes access per workspace member. Workspace settings also support limiting a grant to a subset of aliases. Disabling preserves settings. Removing a custom server deletes settings and grants. Removing Lab MCP hides the built-in demo and blocks access for the workspace until **Restore Lab MCP** is selected.

Relay uses icons advertised in MCP initialization metadata. HTTPS icons on public hosts and inline image data are limited to 256 KiB. Relay never sends server credentials to the logo host. Icons are cached privately for an hour in the browser and up to 24 hours in Redis per account and connection revision. An explicit test refreshes the icon. For STDIO, test the connection to populate the cache. Viewing Apps never launches a local process to retrieve its logo.

### Provider models

Add or edit provider addresses directly in **Settings → Providers**. For Sotoon-specific features, enter the exact HTTPS API base URL of the saved connection in **Server configuration → Connection suggestions**. This enables streaming token counts and voice model detection for that endpoint only. Use the OpenAI-compatible protocol and `google/gemini-4-neon` as the default. Store the API key through **Settings → Providers → Custom provider**. Use **Test** to refresh the model catalog. Search by model or provider in the chat header on desktop or the composer on mobile. Router endpoints have their own **Settings → MCP servers** page. Catalog availability does not guarantee that each model accepts chat, tools or attachments. Check the selected provider before sending router evidence.

Each turn records the selected model. Catalog choices expire on profile revision changes. Other models have unknown prices and context limits, so workspaces with spending caps require separately priced profiles. Scheduled agents use the profile default. The activity panel replays observable stages, tool results and decisions. Private reasoning text is discarded.

### Local subscriptions and chat titles

For the owner on a loopback HTTP deployment, run `bun run local` from the checkout on the host after the [initial build](../README.md#quickstart). It starts Compose and keeps the local connector in the foreground. With Relay already running, use `bun run subscription` alone. Docker cannot see a host login by itself. Keep one helper running for each local portal. Ctrl+C stops the foreground helper and leaves the containers running.

The helper uses the project’s private `.env` and owner login. On macOS it tries the ChatGPT desktop app’s Codex binary and then the Codex CLI on PATH. Set `RELAY_CODEX_BIN` on the host to pin an executable. If Codex needs a login, run `codex login` and choose **Sign in with ChatGPT**. See [Codex authentication](https://developers.openai.com/codex/auth/).

Go to **Settings → Providers → ChatGPT**. Confirm the detected account before connecting. Discovery reads account metadata and models without sending a chat request. The existing API key connection stays independent. The helper keeps Codex credentials on the host. Only the local owner can access the host report. Previously enabled plans resume when the connector returns. **Disconnect ChatGPT** removes Plan access without signing out of Codex.

Relay reads the signed-in account’s visible models and supported reasoning levels and speeds from Codex. The picker saves these choices per model in this browser. Standard speed is the default. Fast and Ultrafast can consume more of your plan. Run details show the model, reasoning level and speed used for each message. On macOS, the connector prefers the CLI bundled with ChatGPT, then falls back to the CLI on PATH. Set `RELAY_CODEX_BIN` to an executable path to choose a specific installation.

Hover or tap the ChatGPT ring in the sidebar for the account name, remaining limits and reset countdowns. The eye shows the full email and plan. Refresh reads the current limits. The chart opens **Usage**. While the app is visible it checks every five minutes. The host uses [Codex app-server](https://developers.openai.com/codex/app-server/) over stdio. Only the local owner can request these details while the plan is enabled. Account details stay out of chat messages and are not saved to the database. Restart the host connector after updating Relay.

The local owner can use ChatGPT Plan for text chats, read-only checks and reports. Conversation context and returned evidence go to the selected provider. The CLI returns completed responses, so text appears together. Attachments and changes require an API profile. Usage counts against the signed-in plan. A workspace cost cap rejects unpriced models.

To read saved metrics from within [Claude Code](https://code.claude.com/docs/en/mcp), sign in using Claude Code's own flow. Register this project-local tool once in the project directory.

```sh
claude mcp add --scope local --transport stdio relay-portal -- "$(which bun)" --cwd "$PWD" scripts/claude-mcp.ts
claude mcp get relay-portal
```

Ask Claude Code to use `relay_resources`. It reads the local portal using the owner account and returns only temporary router numbers, timestamps and sampled CPU and memory percentages. It cannot refresh routers. Remove with `claude mcp remove --scope local relay-portal`. [Anthropic's credential rules](https://code.claude.com/docs/en/legal-and-compliance) prevent offering a Claude.ai login in Relay. Use an Anthropic API profile for Claude as an in-portal model.

New interactive chats without a supplied name use one extra metered request after the first successful turn. The same model receives a clipped question and answer with tools disabled. The title is saved with the chat. Renaming a chat invalidates pending titles. Use **Generate title with AI** in chat management to retry or retitle a previous chat. Old chats are never bulk-submitted.

## Real services

Set DEMO=false and recreate the web and worker containers after changing deployment variables. Existing demo history remains in its original database. Use a separate deployment and new secrets for real data.

- Administrators can point Relay at public and private providers and MCP servers, including LAN addresses and Docker service names. Use HTTPS for remote connections and keep credentials out of URLs. Relay checks resolved addresses before connecting, blocks link-local and known metadata destinations, and rejects redirects. Restrict outbound access at the network layer to the services Relay should reach. See [OWASP SSRF prevention](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html) and [MCP security guidance](https://modelcontextprotocol.io/specification/latest/basic/security_best_practices).
- In **Settings → Providers** enter the adapter, model ID, secret and capabilities. The discovery test reads the first page of the configured models endpoint and retains up to 2,000 model names, the check time and a match flag. A returned list does not guarantee streaming or tools. Use the native Anthropic or Google adapter for the corresponding API. Only declare vision when supported. Each price is an integer USD amount per million tokens. Cached input is included once at the configured input price. Unknown amounts stay unknown. The per-member monthly request cap is atomic and UTC-based. Failed attempts can consume a slot. Set a provider-side currency limit independently.
- For a server on the Docker Desktop host, enter its loopback URL directly, for example `http://127.0.0.1:8000/mcp`. With `MCP_HOST_BRIDGE=true`, Relay routes `127.0.0.1`, `localhost` and `[::1]` to the private IPv4 address of `host.docker.internal` and preserves the HTTP Host. The port and path come from the form. If the bridge is unavailable, use a reachable network address. Native Bun uses loopback by default. Check access in **Devices**. The demo provider only understands scripted lab questions.
- For MikroTik MCP, use a scoped bearer or dedicated service client. Enter the exact router aliases separated by commas. The server must advertise access introspection and device inventory. Check **Devices** before using chat. For an isolated local service, use `compose.mcp.yml` with `compose.yml`, the `mcp` profile and `MIKROTIK_CONFIG_PATH` pointing to your private configuration. Enter `http://mikrotik-mcp:8000/mcp` in **Apps**. Keep the host allowlist and upstream access controls active. This optional image and live setup have not been exercised.
- Microphone access requires HTTPS or localhost. See [live transcription](#live-transcription).
- File imports accept UTF-8 TXT, LOG, CSV, RSC, PDF, JPEG, PNG and WebP. Limits are three files per turn, 4 MB each, 20 saved files per principal, 12 million decoded pixels, 30 PDF pages and a bounded text preview. The portal stores the sanitized derivative. Review it before sending. Pattern-based redaction can miss secrets, particularly in images. File turns disable router tools. The child process has a timeout and empty environment but shares the application's OS identity. Isolate untrusted uploads further before accepting them in production.

## Review and recovery

Chat can propose only set_system_identity. Keep one stable alias per physical device across every endpoint. Require exclusive management and limit upstream permissions. In Devices, the operator can explicitly select a separate reviewed workflow. RouterOS Scheduler writes, arbitrary scripts and unrestricted tool invocation remain disabled.

### Optional policies

- For OAuth machine credentials, map each exact MCP URL to its exact HTTPS issuer under **Server configuration → OAuth issuers**. For example, use `{"https://router.example/mcp":"https://auth.example"}`. Enter the issuer, client ID, exact space-delimited scopes and client secret in Settings. Relay uses [MCP authorization discovery](https://modelcontextprotocol.io/specification/latest/basic/authorization) and obtains a new token per session. The token endpoint must be on the issuer origin. Both discovery documents, the resource, the client credentials grant and the returned scopes must match. A deployment requiring interactive user consent needs a separate integration. Keep portal cookies and provider keys out of MCP configuration.
- To enable isolated SSH operations, establish exclusive control of the MCP process and its SSH managers. Prevent other dashboards, clients and users from opening sessions outside Relay. Map every alias to a stable physical identifier under **Server configuration → Device isolation**, for example `{"https://router.example/mcp":{"edge":"asset-42","west":"asset-73"}}`. This is an operator assertion. Relay cannot independently prove physical isolation. Leave the map empty if in doubt. Never change mappings during an operation. Safe Mode monitoring remains available. The portal uses resource notifications as refresh signals and fetches fresh scoped status for up to eight devices.
- A preparation changes live configuration. Review each device, order and name. The fleet coordinator can leave a partial commit. Commit requires a second decision within 90 seconds of preparation. If the commit window expires, use rollback only after reviewing the live state. Compare identity and Safe Mode per participant. Partial or unknown outcomes retain locks for investigation. Never retry a mutation to check its status.
- Creating an upstream MCP audit also requires the isolated mapping, admin rights, explicit devices and a five-field cron. Its clock and retention belong to MCP. Review the job in MCP before revoking access, as it can outlive a portal account. The portal manages only jobs it created. Portal report schedules stay separate.
- Incident search defaults off. Enable it in the workspace policy only with permission to access historical calls. An admin can search one selected device in Devices. Queries go to MCP. Results contain bounded historical metadata for verified device matches. Shared cases, private inputs and task transcripts are excluded.
- For a monthly per-member USD ceiling, declare the actual provider context ceiling and integer USD rates per million tokens. Each provider request reserves that full input ceiling and the requested maximum output. Reported usage settles the reservation once. Unknown charges retain the reservation. Missing prices or context bounds block capped requests. Unpriced previous activity can block later capped requests in the same UTC month. The limits use the configured price and cannot enforce an external invoice. Set provider hard limits independently. Usage totals and the streamed CSV cover the entire selected UTC date range. Individual records load in pages of 150. A blank cost stays unavailable even if other rows have prices.

Check the expiry time on each single-use decision before you act. The portal checks risk, identity, schema, user, device, grant and Safe Mode again. A verified result requires an independent read. A waiting upstream approval is a separate state. Complete review in the upstream system. A second active operator or admin with a device grant can acknowledge the dashboard request in Approvals. Only the original requester can continue once. An interactive form is bound to the displayed device and operation. Do not resend a pending or ambiguous change. For an unknown outcome select **Read current identity**, compare evidence and consult scoped upstream call history. A matching read alone does not establish who applied the change. A process crash can leave a conflict lock. Investigate with the operator before any manual lock removal. Create a fresh proposal to revert a confirmed change. The portal cannot guarantee exactly-once router effects.

## Schedules

### Publish a report

1. Open **Agents & schedules → Builder**. Start with **Router health**, **Interfaces**, **VPN sessions** or **Routing**, or write your own instructions. **Undo template** restores the preceding name, instructions, checks and output format. When starting from a chat, review **Select chat context** before including messages.
2. Select up to eight authorized routers on one MCP connection. Choose up to four checks in **Playbook**. Each check runs once per router, with a maximum of eight calls. For automatic selection, remove the fixed checks and choose a tool-capable provider. A report without routers or checks uses text only.
3. In **Run preview**, choose a provider. API connections use their configured model. For **ChatGPT Plan**, choose **Plan model** from the connected owner’s catalog. Keep the host connector online. Each published version pins that model. If the connector is offline or the model disappears, Relay cannot run that version. Plan reports use standard speed, the model’s default reasoning level and the signed-in account’s quota. The CLI controls output length. Choose **Brief**, **Table** or **Changes only** and review **Run limits**. The diagram previews the configuration without contacting routers. An unknown price can block the run under a workspace budget.
4. Choose **Publish agent**. Scheduling is optional. Open **Versions** to search by name, instructions, router, model or tool. Choose **Run** to review a report in chat before scheduling it.
5. Use **Revise** to publish another version or **Duplicate** for a separate agent. **Pause** suspends the selected agent. **Archive group** moves the group out of the active list. Restoring or revising a paused group leaves it paused. Resume it explicitly.

### Schedule a version

Choose **Schedule** on the version you reviewed. Choose a preset or enter a five-field cron expression, an interval in seconds (at least 60) or a future UTC timestamp. Set the time zone and choose **Preview**. Check up to five times before you **Activate**. A warning highlights exact matches with other active schedules’ next due times. Editing the settings requires another preview. **Run history** links completed scheduled runs to chat. Use **Run now** for a manual check and **Pause** to stop that schedule. Review [workflow triggers](roadmap.md#6-workflows) separately. Check notifications and usage after the first scheduled report.

The worker scans due records every five seconds using a BullMQ scheduler. MongoDB records a unique nominal UTC occurrence and advances the due date in one transaction. Runs over 60 seconds late are skipped and the cursor advances past the backlog. A stopped agent or revoked connection yields a denied occurrence. Cron follows cron-parser 5.12.1 and IANA zone rules. Inspect the next five results before activation, especially around missing or repeated local hours. The fixture verifies 23- and 25-hour intervals for an 08:00 job. In America/New_York in 2026 a missing 02:30 shifts to 03:30 and a repeated 01:30 runs at the first occurrence only. Portal jobs create no scripts or upstream schedules. A worker rechecks claims after 15 seconds, uses the original run ID and skips expired occurrences. All versions of an agent share a lock for the run limit plus a minute, released when the run finishes. Local runtimes and Plan reports allow up to five minutes. Local runtimes allow up to 4,096 output tokens. Other API providers retain the 60-second and 1,400-token limits. Existing versions keep their saved limits.

If **Worker offline** appears, manual reports still work. Check **Operations → System health** before relying on schedules or workflows. **Incomplete readings** means a check was unavailable even though the model returned a report. Open the chat to review the individual checks. Traffic conditions skip a branch when a total would exclude interfaces.

## Retention and restore

Deleting a folder preserves chats. Deleting a chat removes its turns and stream events. Audit, approval, usage and agent records remain. File derivatives are independent and require deletion in Settings. **Server configuration → Upload retention** defaults to zero. A positive integer enables immediate age checks and hourly removal of expired derivatives plus orphaned UUID files older than one day. Use a dedicated private blob directory. Retained chat text and audit evidence have separate lifetimes. Restrict access to all persistent volumes and periodically review retained records and storage use.

For a consistent backup stop web and worker, archive the relay database with mongodump, snapshot the blob volume and securely back up the matching encryption key and deployment configuration separately. Save the original replica key when preserving the database volume. Keep Redis AOF if queue continuity is needed. Restore the archive to a fresh authenticated replica, restore blobs with the application UID, restore matching keys, run migrations and verify the contract before re-enabling workers. Inspect pending decisions and schedules before permitting outbound traffic.

Run `sh scripts/restore-check.sh` only with the idle disposable demo and the regular worker stopped. It restores a MongoDB archive into a randomly named database, compares counts and ordered document digests for every collection, and drops the restored database. It also compares an extracted blob archive including a temporary file and replays a copy of the Redis append-only files on a temporary Unix socket. It checks a short-lived synthetic key and shuts down the temporary instance. This rehearsal still uses the original host and does not establish recovery time or successful encryption-key restoration on a replacement host.

## Voice Agent

Choose a router or mention a set of devices, then select **Voice Agent → Start call**. When an OpenAI-compatible Sotoon profile has tools enabled and discovery lists both `google/gemini-4-neon` and `google/gemini-3.8-flash-tts`, Relay selects Gemini Neon by default. Refresh the connection's model list if the option is missing. This mode needs no GPT Live socket.

During a call, **Minimize call** keeps the session open above the conversation. You can type without ending the call. Select the avatar or press Escape in the compact controls to expand. The activity button opens the transcript and tool results. The microphone remains live until you mute or end the call. Neon playback speed applies to the current session.

Telegram TinyASR transcribes 16 kHz microphone audio in the browser. Choose Persian or English, or Auto-detect to identify one language per call from downloaded packs. With an empty library Auto-detect loads Persian. Pause after speaking. Partial captions stay local. Each completed turn and the reply are saved in the current chat, with the selected devices and tools held for the call. The typed draft and attachments are excluded. The normal chat history and tool authorization rules apply. Change previews still require a separate visual approval.

Relay sends recognized text and scoped results to Gemini Neon. It reads progress and replies through the same Sotoon profile's `/audio/speech` endpoint using the Kore voice. The browser plays WAV audio as sentences become available. Speaking interrupts playback. Muting the speaker stops pending playback and keeps captions. Long answers are spoken up to 1,440 characters, with full text in the chat. Each synthesis request counts against workspace requests and may incur provider charges. TTS costs are unpriced in Relay, so a workspace with a monetary cap blocks synthesis. If playback fails, read the transcript. No raw microphone recording is uploaded in this mode.

## GPT Live calls

The optional OpenAI mode uses [GPT Live WebSockets](https://developers.openai.com/api/docs/guides/voice-websockets) with `gpt-live-1.2` and [Responses delegation](https://developers.openai.com/api/docs/guides/live-delegation) with `gpt-6-luna`. Both models must be available to the API project. A ChatGPT subscription does not supply these API credentials.

- For the local owner, enter the GPT Live API key under **Server configuration → Voice services**. The owner must have the admin role.
- For member access, save an OpenAI or Responses connection at `https://api.openai.com/v1` with tools enabled and a valid key in **Settings → Providers**. This sends calls to the selected API project.
- [Sotoon AI Workspace](https://docs.sotoon.ir/products/ai/Introduction) documents Bearer authentication and HTTP streaming. It does not specify a GPT Live WebSocket endpoint. Relay can try the OpenAI Live path on that host if both models are listed. A catalog entry marked `realtime` does not verify Live support.
- HTTP 401 during connection indicates an authentication failure. For HTTP 403, confirm the WebSocket URL and workspace access with the provider. A working connection requires an HTTP 101 upgrade followed by `session.started` and support for Live delegation. Relay waits for that event before requesting the microphone. It never switches providers automatically.

Selecting **Start call** connects to the displayed provider. Audio flows over the authenticated Relay socket as mono 16 kHz PCM. The server sends the selected aliases and tool results to the provider. Relay keeps captions in the open dialog and logs tool metadata and call duration. No audio is stored by Relay. Each call reserves one unpriced request against the monthly limit. A workspace USD cap blocks calls because a reliable upper price is unavailable. Sessions expire after ten minutes or 48 function calls.

The chat selector or mentions restrict tool access. Spoken questions are separate from draft text, chat history and skills. Only approved catalog reads are available by default. With **Change** enabled for one router, the agent can propose a Safe Mode identity change for review on a device with exclusive isolation configured. Speech cannot approve, commit or roll back changes. Use **Devices → Changes** to inspect and approve a proposal.

## Live transcription

The first build downloads five SHA-256 verified assets (runtime, Silero VAD, TinyLID and two recognition packs) from the [pinned TinyASR source tree](https://github.com/dkaraush/tinyasr/tree/39021c5372df3d311c9968583c60331e03ab097b). For an offline image build, stage those assets first with `bun scripts/tinyasr.ts` on a connected build host. The generated files in `apps/web/public/tinyasr/` are ignored by Git. The Persian decoder uses the dedicated `fa.tzf` weights. The English decoder uses the bilingual weights matching [TelegramMessenger/TinyASR](https://huggingface.co/TelegramMessenger/TinyASR/tree/7a22af6ecb5b28aab96afb92be6b528b079a4d7d/models). Review the [upstream GPLv3+ terms and attribution](https://github.com/dkaraush/tinyasr#license) before redistribution. The browser serves both TinyASR and Silero VAD license notices.

The model library in **Settings → Voice** offers all 38 compressed speech recognition packs in the [pinned model directory](https://github.com/dkaraush/tinyasr/tree/39021c5372df3d311c9968583c60331e03ab097b/models). It covers 94 distinct language, dialect and script codes. English, Persian and Bengali have alternate packs. Variants from the same pack share a single download. Choose **Auto-detect** or a specific language and save. Existing manual choices are preserved.

Only the Persian and English/Persian packs ship in the image. They load from Relay on first use. For other packs, the authenticated model route streams a fixed GitHub URL over HTTPS on demand. Allow outbound HTTPS to `raw.githubusercontent.com` on the web service. The browser checks the expected byte length and SHA-256 before storing the compressed weights in Cache Storage and checks them again before use. Model files are shared within a browser profile on the same origin. Speech preferences remain per login. Deleting a pack removes that browser copy for every language in it. A selected optional pack must be downloaded again or replaced if removed or evicted. Browser storage limits apply. Switching dictation languages does not change GPT Live or the available server Vosk models.

TinyASR runs in a dedicated Web Worker using WebAssembly, gzip decompression and 16 kHz microphone samples. After microphone permission, the worker buffers audio while loading the local model. With **Auto-detect** (the default for new profiles), [TinyLID](https://github.com/dkaraush/tinyasr/blob/39021c5372df3d311c9968583c60331e03ab097b/include/tinylid.h) considers only codes from downloaded packs. Relay rechecks the list at the start of each recording. With an empty library and no saved preference, Relay offers to load Persian with confirmation. After saving Auto-detect, an empty library requires a download in Settings.

The worker checks the first 15 seconds for speech and replays the buffered audio through the selected decoder. If the language is unclear, no transcript is submitted. The choice lasts until you stop recording. Start another recording to switch languages. Select a language manually for a specific script or alternate decoder. **Match interface** follows the interface language instead.

Default dictation keeps raw audio on the device and appends final text to the existing draft. Review names and numbers before sending. Selecting automatic submission sends final text to the chat provider and enables local speech playback when available. Voice never approves an operation. Speech preferences are saved per login in that browser. Switching models does not change the chat provider.

For a custom model, use a trusted Vosk-compatible streaming WebSocket gateway. Local URLs use localhost or 127.0.0.1. Cloud URLs require WSS. Supply a model ID and a model-specific path. Do not put credentials in the address. The browser sends the following configuration, then mono signed 16-bit little-endian PCM in 200 ms frames. Gateways should honor the model ID or bind a specific model to the supplied path.

```json
{ "config": { "sample_rate": 16000, "model": "your-model", "language": "fa" } }
```

Return JSON messages with a string `partial` for live previews and `text` for each final segment, up to 2,000 characters per message. On draft stop, accept the trailing audio fragment and `{"eof":1}`, send any final text, then close. The browser connects directly to the chosen service after confirmation. It may incur provider charges and is outside Relay’s server usage accounting. No fallback sends audio to another service. The optional server Vosk relay uses the English and Persian endpoints in **Server configuration → Voice services** in non-demo deployments. The simulated microphone is a separate choice only in demo mode.

## Personal skills

In **Skills → Add skill**, give the skill a name and instructions in the language you prefer. Choose one to eight approved MCP reads and click **Create and install**. For example, select `get_system_resources` and ask Relay to compare memory usage and flag missing results. Use **My skills** to find personal entries. Each account can store up to 126 personal skills alongside the 24 built-ins.

The server stores personal definitions per account. Built-ins store only the installation flag. Editing a personal skill increments its version and preserves its enabled state. Disabling or deleting one prevents further use. Existing turns keep their original definitions and attribution.

Selecting a skill applies it to one message. The instructions are sent to the chosen provider as user text, so keep secrets out of them. Relay never executes uploaded scripts. The server validates read operations, merges explicit mentions and allows up to eight reads per message across all routers. Select fewer routers if a combination would exceed that limit.
