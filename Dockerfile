FROM oven/bun:1.5.0 AS manifests
WORKDIR /app
COPY package.json bun.lock bunfig.toml ./
COPY apps/web/package.json apps/web/
COPY apps/api/package.json apps/api/
COPY apps/worker/package.json apps/worker/
COPY packages/db/package.json packages/db/
COPY packages/core/package.json packages/core/

FROM manifests AS web-build
RUN bun install --frozen-lockfile
COPY packages/core/tinyasr.ts packages/core/
COPY scripts/tinyasr.ts scripts/
COPY apps/web/public/tinyasr apps/web/public/tinyasr
RUN bun scripts/tinyasr.ts
COPY apps/web apps/web
COPY packages/core/catalog.ts packages/core/live.ts packages/core/history.ts packages/core/duration.ts packages/core/
COPY tsconfig.json .
RUN bun run build

FROM manifests AS runtime
RUN bun install --production --frozen-lockfile --filter '!@portal/web' && rm -r /root/.bun/install/cache
COPY --from=web-build /app/apps/web/dist apps/web/dist
COPY apps/api apps/api
COPY apps/worker apps/worker
COPY packages packages
COPY tests/fixture.ts tests/
COPY prisma.config.ts .
COPY --chown=bun:bun migrations migrations
RUN mkdir -p /app/.data && chown bun:bun /app/.data
USER bun
CMD ["bun","apps/api/server.ts"]
