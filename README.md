# Relay · MikroTik Chat Portal

Self-hosted English and Persian chat for inspecting MikroTik devices through an external MCP server. The portal is ready for local evaluation. Production qualification is still open. Start with the isolated demo. Read [implementation status](docs/implementation.md) before connecting infrastructure.

## Run locally

Use Docker Compose and Bun 1.5.0. Run commands from the repository root. Port 4391 must be available. The installation has no default password.

```sh
bun install --frozen-lockfile
bun run setup
docker compose config --quiet
docker compose build migrate
docker compose up -d --wait --wait-timeout 120
```

Setup creates a private, ignored `.env` and refuses to overwrite an existing one. Skip setup if the file already exists. Open [localhost:4391](http://localhost:4391), use the username `owner` and read `OWNER_PASSWORD` locally in that file. Keep the hostname consistent with `ORIGIN`. The bootstrap password is used once per empty database.

After sign-in the home page opens **Overview**. Choose a router, then **Refresh sample**. This runs nine read-only checks on the selected MCP profile. A page reload retrieves saved observations scoped to the current account and connection revision. Refresh is manual. Check the timestamps before comparing samples. A failed refresh keeps previous values visible with an error. For other checks open **Devices**. **Ask Relay** starts a chat with that router selected.

- **Rates** samples running interfaces in groups of up to ten. The groups are read sequentially. RX and TX are rates in bits per second. **Counters** shows cumulative bytes. The two directions share a scale and interfaces are ranked by their sum. Hover, tap or press the arrow keys to select an interface. Expand the table for exact values. Dynamic interfaces with names outside the allowed set are excluded from rates and counted separately.
- **Memory** is total minus free. The dashboard uses binary units. **WireGuard** counts recent handshakes within 180 seconds, separately from older, unknown and disabled peers. A recent handshake alone cannot prove reachability. PPP and IPsec show active sessions. **Routes** includes unnumbered dynamic entries, with separate IPv4 and IPv6 totals.
- The chat stores each chart with its tool evidence. The model receives a text summary. Raw route tables, VPN keys and configuration diffs stay out of chat. The interactive OpenAI-compatible Gemini Neon router read path allows up to 4096 output tokens per step and 120 seconds per turn, with the workspace budget checks still applied.

Open **New chat** for the examples below.

Try **مصرف CPU روتر lab-edge چقدره؟** (“What is the CPU usage on lab-edge?”). Expect 17% in the fixture. Expand evidence to see the timestamp and portal reference. Try **Hello** for ordinary chat. Select **Change**, enter **rename lab-edge to office-edge**, review the old and proposed values, then accept or reject. The demo identity is synthetic and resets with the fixture process. Conversation records survive restart. The demo microphone generates a scripted question when audio frames arrive.

In **Devices**, try **Monitor Safe Mode** for scoped status updates. Select **Safe Mode**, choose a lab device, and enter a temporary identity and a reason. **Review plan** reads state. **Approve temporary changes** stages the rename. Choose **Roll back** to verify the original identity. In **Agents & schedules**, publish a read-only report, preview its next occurrences, then activate it. **Usage** reports charged estimates separately from unavailable amounts. These examples use synthetic data.

Open **Skills** to search 24 built-in MikroTik procedures by purpose or MCP tool. Choose **Add skill** to enter a name, instructions and one to eight read-only operations. **Create and install** saves the skill to your account. Find it under **My skills** to edit or delete it. Install a skill, choose **Use in chat** or select it above a draft, then choose a router or @mention multiple devices. Skills run for one message and show their name and version alongside Relay’s answer. Disable or uninstall a skill to prevent new uses. Previous messages retain the original attribution. Each user has a separate library.

**Settings → Voice** defaults to on-device TinyASR and editable drafts. Download the models you need and leave **Speech language → Auto-detect** selected. Each recording uses one language from your downloaded models. If you previously saved a specific language, switch to **Auto-detect** and save once. The 38 models cover 94 language, dialect and script choices. The Downloaded filter lets you remove shared packs from this browser. Press the microphone in chat and allow microphone access. Live text appears above the composer. Pause or stop to finish the draft. Automatic submission and custom local or cloud speech endpoints are opt-in. See [speech setup](docs/operator.md#live-transcription) for the protocol and model downloads.

**Voice Agent** opens a full-screen [voice conversation](docs/operator.md#voice-agent). A compatible Sotoon connection defaults to Telegram TinyASR, Gemini Neon and Gemini Flash TTS. GPT Live remains selectable separately. Choose a router or mention a group in chat, check the provider and press **Start call**. The agent can speak while checking devices. Open **Call activity** for captions and MikroTik tool results. Review proposed changes in **Devices → Changes**.

For an isolated test stack alongside the demo, use a separate working directory and a fresh setup. Set `WEB_PORT=4491`, `IMAGE_TAG=verify` and `ORIGIN=http://localhost:4491` in its private environment. Only one stack may publish the host database ports from compose.local.yml at a time.

```sh
docker compose ps
docker compose stop
docker compose start
```

Use `docker compose down` to remove containers while retaining volumes. Rebuild the shared image with `docker compose build migrate` after code changes. See [operator notes](docs/operator.md) for credentials, permissions, storage, voice, recovery and real connections.

### Provider models

Allow the exact provider URL in `PROVIDER_URLS` for the web and worker containers. For Sotoon use `https://api.intelligence.sotoon.ir/v1`, the OpenAI-compatible protocol and `google/gemini-4-neon` as the default. Store the API key through **Settings → Providers → Custom provider**. Use **Test** to refresh the model catalog. Search by model or provider in the chat header on desktop or the composer on mobile. Router endpoints have their own **Settings → MCP servers** page. Catalog availability does not guarantee that each model accepts chat, tools or attachments. Check the selected provider before sending router evidence.

Each turn records the selected model. Catalog choices expire on profile revision changes. Other models have unknown prices and context limits, so workspaces with spending caps require separately priced profiles. Scheduled agents use the profile default. The activity panel replays observable stages, tool results and decisions. Private reasoning text is discarded.

### Apps

Open **Apps → Add custom** to configure Streamable HTTP or an approved STDIO launch. Test a server before saving, search installed connections and manage access from its details page. **Settings → MCP servers** opens the same catalog. [Configure server permissions and caching](docs/operator.md#apps-and-mcp-connections).

### Mentioning MCP connections, routers and tools

In a chat, type `@` or use the **@** button. Search a router name or an operation such as `get_system_resources`. Arrow keys and Enter select a match. The arrow beside an MCP browses its routers and tools. Selecting the MCP itself adds its accessible routers. Repeat to combine connections. Remove a chip to narrow the selection. Tags are saved per draft and restored when editing a previous message.

Mentions replace the header selection for that message. Each tool applies only to the routers in its own MCP group. Choosing a tool first uses the active router on that connection if available. A group without a named operation lets the model choose appropriate reads. The composer shows the minimum check count. Relay allows at most eight checks per turn, including combinations of explicit routers and operations. Mentions are read-only and incompatible with attachments and change mode. The menu shows only reviewed reads, not arbitrary tools advertised by an MCP server.

In **Settings → Chat visualizations**, choose which MikroTik read tools show charts or summary cards in chat. All are enabled by default. These display settings apply to new and saved messages in this browser. Hiding a card keeps the tool available and its result visible in run details. Revisiting a card uses the recorded observation and makes no new router request.

### Device memory in chat

In workspace settings, enable incident search and MCP device notes for admins. Connect a MikroTik MCP server with memory enabled and a device-scoped entity. Use **+ → MCP Memory** to check the ten most recent active notes or write a new one. **Save answer to MCP** opens the same editor with the answer filled in. Pick the destination when there are several routers.

In a single-router text chat with tools enabled, ask “Remember that this router is in rack 2.” The model can suggest a draft. Review the content and type, then select **Confirm & save**. Only this action calls `memory_remember`. No RouterOS operation runs during a save. Notes are shared according to the MCP server’s permissions. Conflicting facts may archive prior entries. Keep credentials and configuration exports out of notes. If confirmation fails, reload the notes before retrying.

Relay checks `memory_get_scope` and reads `memory_review` for the selected device. It does not automatically include saved notes in model prompts. The demo provider can propose drafts, but persistent device notes require an MCP server with memory support.

### Local subscriptions and chat titles

The owner can use [ChatGPT through Codex](https://developers.openai.com/codex/auth/) with Relay on a loopback HTTP origin. Run the following in the project directory on the host with the current Codex CLI, Bun and the local portal's `.env`. Select **Sign in with ChatGPT** during login.

```sh
codex login
bun run subscription
```

Leave the process running. In **Settings → Providers → ChatGPT** check the connection, enable **ChatGPT Plan**, then choose a model under **ChatGPT** in the model picker. The owner password authenticates the local connector to Relay. Codex handles its own sign-in. No subscription tokens are copied to the portal or Docker. Disconnect in Settings to remove the model and stop the process with Ctrl+C to close the link.

Relay reads the signed-in account’s visible models and supported reasoning levels and speeds from Codex. The picker saves these choices per model in this browser. Standard speed is the default. Fast and Ultrafast can consume more of your plan. Run details show the model, reasoning level and speed used for each message. On macOS, the connector prefers the CLI bundled with ChatGPT, then falls back to the CLI on PATH. Set `RELAY_CODEX_BIN` to an executable path to choose a specific installation.

Hover or tap the ChatGPT ring in the sidebar for the account name, remaining limits and reset countdowns. The eye shows the full email and plan. Refresh reads the current limits. The chart opens **Usage**. While the app is visible it checks every five minutes. The host uses [Codex app-server](https://developers.openai.com/codex/app-server/) over stdio. Only the local owner can request these details while the plan is enabled. Account details stay out of chat messages and are not saved to the database. Restart the host connector after updating Relay.

Only interactive text and selected read-only checks are supported. Conversation context and returned evidence go to the selected provider. The CLI returns completed responses, so text appears together. Attachments, changes and scheduled agents require an API profile. Usage counts against the signed-in plan. A workspace cost cap rejects unpriced models.

To read saved metrics from within [Claude Code](https://code.claude.com/docs/en/mcp), sign in using Claude Code's own flow. Register this project-local tool once in the project directory.

```sh
claude mcp add --scope local --transport stdio relay-portal -- "$(which bun)" --cwd "$PWD" scripts/claude-mcp.ts
claude mcp get relay-portal
```

Ask Claude Code to use `relay_resources`. It reads the local portal using the owner account and returns only temporary router numbers, timestamps and sampled CPU and memory percentages. It cannot refresh routers. Remove with `claude mcp remove --scope local relay-portal`. [Anthropic's credential rules](https://code.claude.com/docs/en/legal-and-compliance) prevent offering a Claude.ai login in Relay. Use an Anthropic API profile for Claude as an in-portal model.

New interactive chats without a supplied name use one extra metered request after the first successful turn. The same model receives a clipped question and answer with tools disabled. The title is saved with the chat. Renaming a chat invalidates pending titles. Use **Generate title with AI** in chat management to retry or retitle a previous chat. Old chats are never bulk-submitted.

## Development and verification

Work in a fresh checkout with a disposable .env. The test suite creates accounts and schedules and restarts a worker. Never point it at a live instance. Stop the regular stack first to free the web port. The local override publishes only loopback MongoDB and Redis ports. Use a distinct project and credentials for the tests.

```sh
bun install --frozen-lockfile
bun run setup
export COMPOSE_PROJECT_NAME=relay-check
export COMPOSE_FILE=compose.yml:compose.local.yml
docker compose config --quiet
docker compose build migrate
docker compose up -d --wait --wait-timeout 120
bun run generate
bun run migrate
bun run verify
bun run compat
bun run lint
bun run typecheck
bun run test
docker compose run --no-deps --rm -T -v "$PWD/scripts:/app/scripts:ro" migrate sh scripts/check.sh
docker compose run --no-deps --rm -T -v "$PWD/scripts:/app/scripts:ro" -e DEMO=false -e BIND=127.0.0.1 web bun scripts/production-check.ts
docker compose stop worker
bun run integration
bunx playwright install chromium --only-shell
bun run browser
bun run build
sh scripts/restore-check.sh
docker compose down
```

For host development, start only `mongo redis init migrate` with that override. Run `bun run build` then `bun run dev` and `bun run worker` in separate terminals. The API watches backend code and serves the built Vite bundle. Rebuild after UI changes. Use `bun run test` for the unit script. Browser tests use Playwright separately and its CLI needs Node.js. See [compatibility](docs/compatibility.md) for the MongoDB migration workflow and upstream handshake, [UI inventory](docs/ui-inventory.md) for source and license information, and [CI](.github/workflows/check.yml) for the disposable test job.

## Troubleshooting

- A 403 at login usually means the opened origin differs from the configured origin. Use localhost instead of changing the URL to the loopback IP.
- If Mongo fails to elect a primary, inspect `docker compose logs --tail=30 init mongo`. Keep the hostname `mongo`, replica name `rs0`, original key volume and both original database passwords. Restore the matching secrets before restarting.
- If a provider fails, verify the exact allowed base URL, adapter and model. The MCP dashboard password cannot be used as an MCP bearer. Check **Devices → Check access**. A configured name alone does not establish a live connection.
- An empty or unknown token count means the provider supplied no usable figure. The demo omits billing details deliberately.
- If port 4391 is occupied, stop the other portal stack. Keep the test instance separate from the deployment. Never remove unrelated Docker volumes.
