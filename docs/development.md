# Develop Relay

[All guides](README.md) · [API](api.md) · [Compatibility](compatibility.md)

## Where to make a change

| Area | Entry points | Check |
| --- | --- | --- |
| Browser | [React workspace](../apps/web/src/main.tsx) · [UI inventory](ui-inventory.md) | Build and run Playwright. Check both languages and narrow screens. |
| API | [Hono server](../apps/api/server.ts) · [routes](api.md) | Validate input, scope and response. Test a denied request too. |
| Device reads | [Tool catalog](../packages/core/catalog.ts) · [MCP client](../packages/core/mcp-client.ts) · [metrics UI](../apps/web/src/metrics.tsx) | Keep the allowlist, observation, chart and fixture in sync. |
| Dashboard | [Dashboard contract](../packages/core/dashboard.ts) · [Studio handlers](../apps/api/studio.ts) | Check metric, router and time range against the request. |
| Automation | [Worker](../apps/worker/index.ts) · [workflows](../packages/core/automation.ts) | Exercise duplicate jobs, revocation and failures in the lab. |
| Storage | [Prisma contract](../packages/db/contract.prisma) · [database entry](../packages/db/index.ts) | Regenerate, migrate and verify against disposable MongoDB. |
| Desktop | [Tauri client](../apps/desktop/) · [build notes](roadmap.md#10-voice-and-desktop) | Start the local portal before opening the client. |

The browser connects to the Bun server for static files, API requests, event streams and audio sockets. The server and background worker share core logic. MongoDB stores account data, observations and run records. Redis backs the BullMQ queue. The model provider and MikroTik MCP are separate connections.

## Configuration

Run commands from the repository root. Use Bun 1.5.0 and Node.js 24 to match CI. Start with `sh scripts/setup.sh` or its alias `bun run setup` once. The generated demo differs from [the example environment](../.env.example), which has empty secrets and demo mode off. Keep secrets in the private environment. Avoid printing resolved Compose configuration in logs.

| Variable | Purpose |
| --- | --- |
| `ORIGIN`, `WEB_PORT` | Exact browser origin and loopback port. Change both together. |
| `DEMO` | Enables the lab fixtures. Use a fresh database and credentials when moving to real services. |
| `OWNER_PASSWORD`, `MASTER_KEY` | Initial owner login and persistent encryption key. Back up the key separately. |
| `MONGO_PASSWORD`, `MONGO_ROOT_PASSWORD` | Database application and bootstrap credentials. Retain them with the data volumes. |
| `DATABASE_URL`, `REDIS_URL` | Host process connections. Compose supplies its own internal addresses. |
| `COMPOSE_PROJECT_NAME`, `IMAGE_TAG` | Namespace the containers and volumes, and distinguish the application image. |

The [server configuration](operator.md#server-configuration) lives in one MongoDB record. The owner reads and updates it via `GET` and `PUT /api/server-settings`. Include the returned revision on writes. A stale revision returns 409. The GPT Live key is write-only. Omit it to preserve the value or send null to clear it.

For changes to the deployment environment, recreate the affected services. A restart alone retains their previous configuration.

## Container lifecycle

For an isolated test stack alongside the demo, use a separate directory, a fresh setup and a distinct Compose project name (for example, `export COMPOSE_PROJECT_NAME=relay-verify`). Set `WEB_PORT=4491`, `IMAGE_TAG=verify` and `ORIGIN=http://localhost:4491` in its private environment. Only one stack may publish the host database ports from compose.local.yml at a time.

```sh
docker compose ps
docker compose stop
docker compose start
```

Use `docker compose down` to remove containers while retaining volumes. Rebuild the shared image with `docker compose build migrate` after code changes. See [operator notes](operator.md) for credentials, permissions, storage, voice, recovery and real connections.

## Host development

In a fresh checkout, install dependencies, create local secrets, and start only the dependencies and migration job. The [local override](../compose.local.yml) publishes MongoDB on `127.0.0.1:27391` and Redis on `127.0.0.1:26391`.

```sh
bun install --frozen-lockfile
bun run setup
export COMPOSE_PROJECT_NAME=relay-dev
export COMPOSE_FILE=compose.yml:compose.local.yml
docker compose build migrate
docker compose up -d mongo redis init migrate
docker compose wait migrate
bun run verify
bun run build
bun run dev
```

In another terminal at the repository root, run `bun run worker`. The API watches backend code and serves the built Vite bundle. Rebuild after UI changes. For schema work, run `bun run generate`, review the diff, then use `bun run migrate` and `bun run verify` on your disposable database. See [driver alignment](compatibility.md#driver-alignment).

## Development and verification

Work in a fresh checkout with a disposable .env. The test suite creates accounts and schedules and restarts a worker. Never point it at a live instance. Stop the regular stack first to free the web port. The local override publishes only loopback MongoDB and Redis ports. Use a distinct project and credentials for the tests.

```sh
bun install --frozen-lockfile
bun run setup
bun run generate
git diff --exit-code -- packages/db
bun run lint && bun run typecheck && bun run test && bun run build
export COMPOSE_PROJECT_NAME=relay-check
export COMPOSE_FILE=compose.yml:compose.local.yml
docker compose config --quiet
docker compose build migrate
docker compose up -d --wait --wait-timeout 120
bun run verify && bun run compat
docker compose run --no-deps --rm -T -v "$PWD/scripts:/app/scripts:ro" migrate sh scripts/check.sh
docker compose run --no-deps --rm -T -v "$PWD/scripts:/app/scripts:ro" -e DEMO=false -e BIND=127.0.0.1 web bun scripts/production-check.ts
docker compose stop worker
bun run integration
bunx playwright install chromium --only-shell
bun run browser
sh scripts/restore-check.sh
docker compose down
```

Use `bun run test` for the unit suite alone. On fresh Linux runners, install Chromium system libraries as shown in [CI](../.github/workflows/check.yml). The restore rehearsal targets disposable data. Keep the same Compose project and file variables for the entire sequence.

### Operations replay

The standard browser run skips seven scenarios that need recorded measurements or disposable accounts. To run the full Operations suite, use an isolated demo database with a replay profile (`key=capture`, `revision=readonly`) as the owner's first MCP. Load samples for three distinct router aliases from the last 24 hours, including interface inventories, CPU and memory. Keep the built-in Lab MCP and Relay Demo provider available. The suite creates separate test users for two-factor enrollment and multi-session sign-out.

```sh
RELAY_REPLAY=1 bun run browser tests/browser/operations.spec.ts
```

The suite creates an organization and changes the test owner's workspace. Use a disposable instance with no production credentials. Keep captures and Playwright failure artifacts private.

## Troubleshooting

- A 403 at login usually means the opened origin differs from the configured origin. Use localhost instead of changing the URL to the loopback IP.
- If Mongo fails to elect a primary, inspect `docker compose logs --tail=30 init mongo`. Keep the hostname `mongo`, replica name `rs0`, original key volume and both original database passwords. Restore the matching secrets before restarting.
- If a provider fails, verify the base URL, network access from Relay, adapter and model. The MCP dashboard password cannot be used as an MCP bearer. Check **Devices → Check access**. A configured name alone does not establish a live connection.
- An empty or unknown token count means the provider supplied no usable figure. The demo omits billing details deliberately.
- If port 4391 is occupied, stop the other portal stack. Keep the test instance separate from the deployment. Never remove unrelated Docker volumes.
