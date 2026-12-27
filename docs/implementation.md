# Implementation checkpoints

The portal is a runnable development preview. The working directory started with IDE metadata and a Python virtual environment. Both were left intact. Upstream was inspected read-only. The app is separate from the MCP checkout.

## 1. Foundation and first chat

- [x] Strict Bun workspace, React/Vite, Prisma 8 MongoDB contract, replica set, Redis queue, separate worker, private owner bootstrap and Agents Kit sources.
- [x] Local compatible model over HTTP and MCP over Streamable HTTP. A Persian CPU question returns the fixture's 17% and uptime on lab-edge with dated evidence. Ordinary chat uses no MCP calls. Reload and service restart retain stored answers.
- [x] Configurable encrypted provider and MCP profiles with scoped grants, capability declarations, model discovery for compatible endpoints and device access checks.
- [ ] Test remote adapters against separately authorized endpoints and the real MCP HTTP authentication configuration. Implement OAuth discovery and renewal. The real handshake tested stdio only.

## 2. Conversation

- [x] English and Persian workspace, responsive navigation, themes, keyboard shortcuts, history search, folders, rename, pin, archive, deletion, Markdown/JSON download, local drafts, parent-linked branches, regeneration, stop and replayable SSE.
- [x] Versioned workspace and personal instructions, per-chat override, scoped conversation context and upload preview. File turns cannot dispatch tools. Images require declared vision.
- [ ] History is bounded to 150 recent rows per view. Search is by title. Add full pagination, date groups, branch navigation to complete descendants, dedicated typed route variants, and a complete translation and assistive-technology audit. Some technical labels remain English.
- [ ] Complete file retention, post-send file links, citation validation, stronger process isolation, image secret detection and image/PDF test coverage. Capability declarations are not automatic capability probes.

## 3. Operations

- [x] Full/core discovery, typed allowlist, device filter, preflight, one-shot visual approval, expiry, independent identity read-back, stale-state denial, progress events, uncertain-dispatch handling and read-only reconciliation. The policy admits only the reviewed identity write. No automatic mutation retry.
- [x] On-demand comparisons, Safe Mode status, bounded snapshots and drift summaries where schemas match. Unsafe operations and generic gateways are unavailable to models.
- [x] Stateful fixture expiry during a read reinitializes once and rechecks access. The dispatch path uses a single session without replay. CPU and identity support structured and text results.
- [ ] Next protocol acceptance test is a real two-reviewer elicitation with a trusted browser decision and a guarded continuation. Clients currently open a fresh session per operation. Additional structured result shapes, cache invalidation, resource subscriptions, elicitation and upstream four-eyes continuation are incomplete. A waiting state is recorded without retrying the write.
- [ ] Active Safe Mode control, coordinated fleet transactions, incident memory, upstream audit schedules and RouterOS Scheduler writes remain disabled. No exclusive SSH ownership proof or physical-device tests. The conflict lock is keyed by alias and requires consistent physical naming.

## 4. Agents and reporting

- [x] Immutable versions, duplicate, revise, publish, pause, manual execution, last-prompt conversion, reviewed read playbooks, previous observations, missing capabilities, notifications and scoped run history.
- [x] Portal-only once, interval and cron scheduling with IANA timezone previews, nominal UTC claims, editing, queues, stale skips and revoked-access checks.
- [x] Request reservations, model attempt records, price snapshots, unknown charges, recent daily/monthly/model totals, date filters and CSV.
- [ ] Complete agent archiving, full context review, live per-run timeline, missed-claim recovery, monetary budgets, currency configuration, provider usage reconciliation and full-history analytics. A crash after a schedule claim may leave it claimed. A failed model attempt may lack usage data.

## 5. Voice and release

- [x] Authenticated microphone relay, final-only utterances, partial transcript display, local speech synthesis when installed, mute/end/reconnect and text fallback. The browser test uses a Chromium fake media source and scripted recognition.
- [ ] Verify actual Persian and English Vosk recognition, local voices, echo, interruptions and permission denial on hardware. TTS begins after a final reply. Full streaming synthesis, audio metering and robust overlap handling remain incomplete.
- [x] Docker startup, migration, probes, local checks and count-based database restore rehearsal. See README for commands and operator.md for recovery.
- [ ] No production certification. CI is defined but was not run remotely. The single-node replica and shared application image are for self-hosted evaluation.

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
| bun run test | Exit 0, 3 unit tests |
| bun run integration | Exit 0, 13 scenarios |
| bun run browser | Exit 0, 6 Chromium cases |
| sh scripts/restore-check.sh | Exit 0, collection counts matched in a temporary restore |
| bun scripts/upstream.ts with isolated npm package | Exit 0, MCP 7.21.2 initialized and 13 tools listed |

The initial Redis worker check lacked ioredis and generated a large repeated error log. The process was stopped, its temporary log removed and the dependency pinned. The check now limits log size and has a watchdog. Transient install, build and test failures were resolved before the reported passes. No real device, paid API, externally supplied file, remote publication or cloud deployment was used.
