FROM oven/bun:1.5.0
WORKDIR /app
COPY package.json bun.lock bunfig.toml ./
COPY apps/web/package.json apps/web/
COPY apps/api/package.json apps/api/
COPY apps/worker/package.json apps/worker/
COPY packages/db/package.json packages/db/
COPY packages/core/package.json packages/core/
RUN bun install --frozen-lockfile
COPY . .
RUN bun run build && mkdir -p /app/.data && chown -R bun:bun /app/.data /app/migrations
USER bun
CMD ["bun","apps/api/server.ts"]
