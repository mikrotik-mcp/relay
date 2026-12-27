# Compatibility matrix

Local verification on macOS ARM64, Bun 1.5.0, Docker Engine 29.10.2, Compose 5.8.1. The Linux application container uses oven/bun:1.5.0. See the pinned workspace manifests and bun.lock for every package.

| Layer | Version | Evidence |
| --- | --- | --- |
| [MongoDB server](https://www.mongodb.com/docs/manual/release-notes/9.0/) | mongo:9.0.9 | Authenticated keyfile replica, PRIMARY, persistent volume and restart read |
| [Prisma MongoDB](https://www.prisma.io/docs/orm/overview/databases/mongodb) | CLI 8.0.1, orm-mongo, target and family 8.0.1-ea.0 | Early Access. The [quickstart](https://www.prisma.io/docs/prisma-orm/quickstart/mongodb) uses the Prisma 8 contract workflow. Prisma 7 lacks this connector. |
| MongoDB driver | 7.10.1 | One shared MongoClient. Prisma contract and typed account queries, direct collection operations for transactions, comparisons and scoped atomic claims. |
| Queue | redis:8.6.1-alpine, BullMQ 6.9.3, ioredis 6.2.0 | Append-only persistence, noeviction, duplicate and delayed jobs, scheduler, worker replacement. Explicit ioredis dependency is required under Bun. |
| Provider | AI SDK 7.1.21 | Local OpenAI-compatible streaming endpoint with typed tool loop. Native adapters compile. External models and billing untested. |
| MCP | TypeScript SDK 1.32.3, MikroTik MCP 7.21.2 | Streamable HTTP synthetic full and core fixtures. Real server initialized over isolated stdio with 13 initial tools and no network. |
| UI | React 19.3.1, Vite 8.4.6, Tailwind 4.3.5, shadcn 4.24.1 | Strict type check, build, Chromium desktop and mobile. Vite reports a main chunk over 500 kB. |

## Contracts

Prisma 8 takes the MongoDB URL from prisma.config.ts. Run from the workspace root with Bun. The typed facade and migration artifacts are checked in. The generated Prisma 8 MongoDB starter recommends using the shared driver for explicit transactions. The compatibility check tests both sides of that binding. The ORM's Early Access status remains a production risk.

```sh
bun run generate
# Only after changing the contract
bun --bun prisma migration plan --name describe_the_change
bun run migrate
bun run verify
bun run compat
```

The check writes a nested probe, asserts its ObjectId, UTC millisecond precision and 9007199254740993 counter, rejects a duplicate, and verifies transaction rollback and commit. Redis must be major 8. It enqueues the same delayed ID twice with the consumer stopped and requires exactly one receipt plus repeated scheduler deliveries. A separate integration test replaces the actual Bun worker across a scheduled occurrence.

## External protocol check

The reference was read at 1866a9f1f6b9cccdb812718ec14e71249e25510e. Reviewed the server, config, HTTP transport, registry, discovery gateway, approvals, access, inventory, Safe Mode, transaction, scheduler, memory and live resource implementations. The packaged upstream probe mounts only the disposable package installation in a container without networking. No sibling checkout or device config is needed.

```sh
probe=$(mktemp -d)
(cd "$probe" && echo '{"private":true}' >package.json && bun add --ignore-scripts @usex/mikrotik-mcp@7.21.2)
bun scripts/upstream.ts "$probe"
```

The probe checks initialization, advertised version and presence of the gateway or resources schema. Live HTTP sessions, OAuth flow, routers and mutation behavior require further validation. The local fixture's mutation is an in-memory rename only.
