import { Hono } from "hono";
import { upgradeWebSocket } from "@hono/bun";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import {
  authentic,
  resolveChannel,
  snapshot,
} from "../../packages/core/integrations";
import { entries } from "../../packages/db";
import { id } from "../../packages/core/contracts";
const counter = new Bun.RedisClient(process.env.REDIS_URL!);
async function authorize(key: string, auth: string) {
  const ctx = await resolveChannel(id.parse(key));
  if (ctx.s.kind !== "api" || !authentic(auth, "Bearer " + ctx.secret))
    throw Error();
  const bucket = "public:" + key + ":" + Math.floor(Date.now() / 60000);
  const n = await counter.incr(bucket);
  if (n === 1) await counter.expire(bucket, 70);
  if (n > 60) throw Error("quota");
  const changed = await entries.updateOne(
    { scope: ctx.scope, key, kind: "integration", "data.enabled": true },
    { $inc: { "data.requests": 1 } },
  );
  if (!changed.modifiedCount) throw Error();
  return ctx;
}
export const publicApi = new Hono();
publicApi.onError((e, c) => c.body(null, e.message === "quota" ? 429 : 403));
publicApi.get("/:key/v1/snapshot", async (c) =>
  c.json(
    await snapshot(
      await authorize(c.req.param("key"), c.req.header("authorization") ?? ""),
    ),
  ),
);
publicApi.get(
  "/:key/v1/stream",
  upgradeWebSocket((c) => {
    const key = id.parse(c.req.param("key"));
    let timer: Timer,
      closed = false,
      started = false;
    return {
      onOpen(_, ws) {
        timer = setTimeout(() => ws.close(1008), 5000);
      },
      async onMessage(e, ws) {
        if (started || typeof e.data !== "string" || e.data.length > 128) {
          ws.close(1008);
          return;
        }
        started = true;
        clearTimeout(timer);
        const auth = e.data;
        const tick = async () => {
          try {
            const rows = await snapshot(await authorize(key, auth));
            if (closed) return;
            ws.send(JSON.stringify(rows));
            timer = setTimeout(tick, 30000);
          } catch {
            ws.close(1008);
          }
        };
        await tick();
      },
      onClose() {
        closed = true;
        clearTimeout(timer);
      },
    };
  }),
);
publicApi.post("/:key/v1/mcp", async (c) => {
  const ctx = await authorize(
    c.req.param("key"),
    c.req.header("authorization") ?? "",
  );
  const server = new McpServer({
    name: "relay-observations",
    version: "1.0.0",
  });
  server.registerTool(
    "network_snapshot",
    {
      description: "Stored hourly router observations. No device requests.",
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => ({
      content: [{ type: "text", text: JSON.stringify(await snapshot(ctx)) }],
    }),
  );
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  try {
    await server.connect(transport);
    return await transport.handleRequest(c.req.raw, {
      parsedBody: await c.req.json(),
    });
  } finally {
    await server.close();
  }
});
