# Implementation checkpoints

These notes track specific builds and lab runs. For current instructions use the [feature index](README.md) and [verification guide](development.md#development-and-verification).

The portal is a runnable self-hosted preview. The next release gate is an isolated authenticated end-to-end run against the intended provider and a dedicated SSH lab. Keep device changes disabled until ownership and recovery are verified. The working directory started with IDE metadata and a Python virtual environment. Both were left intact. Upstream was inspected read-only. The app is separate from the MCP checkout.

## 1. Foundation and first chat

- [x] Strict Bun workspace, React/Vite, Prisma 8 MongoDB contract, replica set, Redis queue, separate worker, private owner bootstrap and Agents Kit sources.
- [x] Local compatible model over HTTP and MCP over Streamable HTTP. A Persian CPU question returns the fixture's 17% and uptime on lab-edge with dated evidence. Ordinary chat uses no MCP calls. Reload and service restart retain stored answers.
- [x] Configurable encrypted provider and MCP profiles with scoped grants, capability declarations, provider-specific model discovery and device access checks.
- [x] Isolated 7.21.2 Streamable HTTP initialization and 18 schema checks. Pinned OAuth client credentials discovery, audience, issuer and scope checks in a synthetic identity service. Native Responses, Anthropic and Google SSE streams and model listing fixtures.
- [ ] Next external acceptance test requires an authorized deployment with the intended issuer and client. Interactive end-user OAuth is unsupported. External provider capabilities, real tokens and billing need verification.

## 2. Conversation

- [x] Per-user skill library with built-in and versioned personal skills, explicit single-message activation, server-enforced read scopes and historical attribution.

- [x] English and Persian workspace, responsive navigation, themes, keyboard shortcuts, history search, folders, rename, pin, archive, deletion, Markdown/JSON download, local drafts, parent-linked branches, regeneration, stop and replayable SSE.
- [x] Versioned workspace and personal instructions, per-chat override, scoped conversation context and upload preview. File turns cannot dispatch tools. Images require declared vision.
- [x] Scoped title and message search, date groups, previous history pages, branch descendant selection, file links, and multi-page chat exports.
- [ ] Test very large histories and stale selections across concurrent edits. Some views such as folders and approvals still use recent pages. Typed deep links for every management subview and a complete translation and screen-reader audit remain open.
- [x] Configurable derivative expiry and orphan cleanup. PDF text masking, PNG, JPEG and WebP metadata removal and cross-user download checks.
- [ ] Image content has no OCR secret detector. Stronger parser isolation, validation of generated citations and automatic capability probing remain open.

## 3. Operations

- [x] Full/core discovery, typed allowlist, device filter, preflight, one-shot visual approval, expiry, independent identity read-back, stale-state denial, progress events, uncertain-dispatch handling and read-only reconciliation. The policy admits only the reviewed identity write. No automatic mutation retry.
- [x] On-demand comparisons, Safe Mode status, bounded snapshots and drift summaries where schemas match. Unsafe operations and generic gateways are unavailable to models.
- [x] Stateful fixture expiry during a read reinitializes once and rechecks access. The dispatch path uses a single session without replay. CPU and identity support structured and text results.
- [x] A second granted principal can review an explicit dashboard waiting request. Only the requester can resume once. A trusted interactive form receives a single nonce-bound decision. List change notifications invalidate a session. Resource subscriptions trigger scoped refreshes with bounded polling fallback.
- [ ] Verify the two-person and elicitation workflows against a real authenticated upstream. Transcript storage and automatic call-history reconciliation remain off. Unknown dispatches require operator investigation.
- [x] Explicit device mappings, cross-user locking, temporary identity changes under Safe Mode, fleet preparation and separate commit, rollback, scoped audit schedules and opt-in incident history. The tests cover partial commit, expired approval, ownership and replay.
- [ ] No physical SSH isolation or device recovery test. Only identity changes are supported. RouterOS Scheduler writes and destructive snapshot management stay disabled.

## 4. Agents and reporting

- [x] Immutable versions, duplicate, revise, publish, pause, manual execution, last-prompt conversion, reviewed read playbooks, previous observations, missing capabilities, notifications and scoped run history.
- [x] Portal-only once, interval and cron scheduling with IANA timezone previews, nominal UTC claims, editing, queues, stale skips and revoked-access checks.
- [x] Request reservations, model attempt records, price snapshots, unknown charges, recent daily/monthly/model totals, date filters and CSV.
- [x] Agent group archiving and leases, timeout and generation limits, output choice, timeline, prior comparisons, recovery after a missed claim, paged usage, server-side date aggregates and CSV, UTC request and monetary holds with settlement. Worker restart and duplicate receipts are covered.
- [ ] Agent conversion uses the last prompt. Review of arbitrary chat context and agent attachments, non-USD pricing, fractional rates and automatic invoice reconciliation remain open.

## 5. Voice and release

- [x] Full-screen GPT Live sessions using server-side Responses function calls, spoken progress, captions, scoped reads and review-only identity proposals.
- [x] On-device TinyASR with 38 verified packs, browser download and removal, editable drafts and custom local or cloud speech gateways.

- [x] Authenticated microphone relay, final-only utterances, partial transcript display, local speech synthesis when installed, mute/end/reconnect and text fallback. Browser tests load the real TinyASR model and explicitly select the simulated engine for conversation fixtures.
- [x] Incremental sentence playback, interruption cancellation, deduplicated final transcript IDs and STT session duration. Chromium exercises microphone denial and a simulated spoken confirmation that never authorizes a write.
- [ ] Verify Persian and English Vosk recognition, local speaker playback, acoustic echo and reconnect on hardware. Browser TTS playback time is unmetered.
- [x] Docker startup, migration, probes, local checks and document, blob and Redis restore rehearsal. See [development](development.md) for commands and [operations](operator.md) for recovery.
- [x] Separate build and filtered production stages. Smoke-tested a non-demo container against the isolated database and confirmed authentication, cross-origin rejection and fixture isolation.
- [ ] No production certification. Remote CI has not run. A single replica member does not provide high availability. Recovery on an independent host and encryption key rotation remain untested.

## Local checks

Tests use synthetic data only. The disposable Compose project uses a different owner password, encryption key and isolated volumes from the final local demo. The host override exposes MongoDB and Redis on loopback only. The worker is stopped while the integration suite runs its own process replacement test.

| Command | Result |
| --- | --- |
| bun install --frozen-lockfile | Exit 0 on host and clean Linux image |
| bun run generate, bun run migrate, bun run verify | Exit 0, including an already-current migration |
| docker compose config --quiet | Exit 0 for default, local and optional MCP definitions |
| docker compose build migrate and docker compose up -d --wait | Exit 0 with healthy web, worker, Mongo and Redis |
| bun run compat | Exit 0, real MongoDB 9.0.9 and Redis 8.6.1 |
| bun run lint, bun run typecheck, bun run build | Exit 0. Bundle-size warning remains |
| bun run test | Exit 0, 4 unit tests |
| bun run integration | Exit 0, 27 scenarios |
| bun run browser | Exit 0, 9 Chromium cases |
| sh scripts/restore-check.sh | Exit 0, all collection contents and counts matched, blob archive compared and Redis AOF replay verified |
| bun scripts/upstream.ts with isolated npm package | Exit 0, MCP 7.21.2 initialized and 13 tools listed |

The commands below supplement the exact setup and test commands in [development](development.md).

| Command | Result |
| --- | --- |
| bun scripts/upstream-http.ts "$probe" | Exit 0, real MCP HTTP initialization, 18 schemas, 3 subscription and unsubscribe pairs |
| docker compose run --no-deps --rm -T -v "$PWD/scripts:/app/scripts:ro" migrate sh scripts/check.sh | Exit 0, Linux production dependency graph and database contract |
| docker compose run --no-deps --rm -T -v "$PWD/scripts:/app/scripts:ro" -e DEMO=false -e BIND=127.0.0.1 web bun scripts/production-check.ts | Exit 0, local non-demo smoke check |

The production check runs in a disposable container against the synthetic database. Do not use the test scripts against live data. Earlier failures in the BSON probe, Hono adapter imports and overlapping AI stream settlement were reproduced and corrected. The native adapters use synthetic responses. Browser tests include fake microphone frames, a denied microphone and intercepted transcript events. No hardware microphone, recognizer, paid account, real SSH session or production deployment was involved.

The initial Redis worker check lacked ioredis and generated a large repeated error log. The process was stopped, its temporary log removed and the dependency pinned. The check now limits log size and has a watchdog. Transient install, build and test failures were resolved before the reported passes. No real device, paid API, externally supplied file, remote publication or cloud deployment was used.
