ARG BUN_IMAGE=oven/bun:1.5.0
FROM --platform=$BUILDPLATFORM ${BUN_IMAGE} AS manifests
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
COPY packages/core packages/core
COPY tsconfig.json .
RUN bun run build

FROM ${BUN_IMAGE} AS runtime
WORKDIR /app
COPY --from=manifests /app/ /app/
RUN bun install --production --frozen-lockfile --filter '!@portal/web' && rm -r /root/.bun/install/cache
COPY --from=web-build /app/apps/web/dist apps/web/dist
COPY apps/api apps/api
COPY apps/worker apps/worker
COPY packages packages
COPY tests/fixture.ts tests/openvpn-fixture.ts tests/
COPY prisma.config.ts .
COPY --chown=bun:bun migrations migrations
RUN mkdir -p /app/.data && chown bun:bun /app/.data
COPY compose.yml compose.prod.yml relay /opt/relay/
ARG VERSION=dev
ARG REVISION=unknown
RUN printf "%s" "$VERSION" > /opt/relay/version
LABEL org.opencontainers.image.title="MikroTik MCP Relay" \
      org.opencontainers.image.description="Self-hosted MikroTik chat, diagnostics and automation" \
      org.opencontainers.image.source="https://github.com/mikrotik-mcp/relay" \
      org.opencontainers.image.version="${VERSION}" \
      org.opencontainers.image.revision="${REVISION}" \
      org.opencontainers.image.authors="Ali Torki"
USER bun
EXPOSE 4391
CMD ["bun","apps/api/server.ts"]
