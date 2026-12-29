import { serverSettings } from "../../packages/core/server-settings";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { entries, list } from "../../packages/db";
import { id } from "../../packages/core/contracts";
import {
  authentic,
  createChannel,
  deliver,
  exposition,
  inbound,
  resolveChannel,
  snapshot,
  telegram,
  telegramIdentity,
  registerBot,
  vapid,
} from "../../packages/core/integrations";

export const integrations = new Hono<{
  Variables: { scope: string; role: string };
}>();
integrations.use("*", async (c, next) => {
  if (c.get("role") !== "admin") return c.body(null, 403);
  await next();
});
integrations.get("/", async (c) => {
  const scope = c.get("scope");
  const channels = (await list(scope, "integration")).map(({ key, data }) => ({
    key,
    name: data.name,
    brief: data.brief,
    mcp: data.mcp,
    revision: data.revision,
    kind: data.kind,
    devices: data.devices,
    enabled: data.enabled,
    status: data.status,
    last: data.last,
  }));
  const flows = (await list(scope, "workflow"))
    .filter((r) => r.data.spec.enabled && r.data.spec.trigger === "webhook")
    .map((r) => ({
      key: r.key,
      name: r.data.spec.name,
      device: r.data.spec.device,
      mcp: r.data.spec.mcp,
    }));
  const { settings } = await serverSettings();
  return c.json({
    channels,
    flows,
    destinations: settings.destinations,
    pushReady: !!settings.pushSubject,
  });
});
integrations.post("/vapid", async (c) =>
  c.json({ publicKey: (await vapid(c.get("scope"))).publicKey }),
);
integrations.post("/", async (c) =>
  c.json(await createChannel(c.get("scope"), await c.req.json())),
);
integrations.post("/:key/register", async (c) => {
  await registerBot(
    await resolveChannel(id.parse(c.req.param("key")), c.get("scope")),
  );
  return c.json({ ok: true });
});
integrations.post("/:key/test", async (c) => {
  const ctx = await resolveChannel(
    id.parse(c.req.param("key")),
    c.get("scope"),
  );
  return c.json({ rows: await deliver(ctx), ok: true });
});
integrations.put("/:key", async (c) => {
  const { enabled } = z
    .strictObject({ enabled: z.boolean() })
    .parse(await c.req.json());
  const r = await entries.updateOne(
    {
      scope: c.get("scope"),
      kind: "integration",
      key: id.parse(c.req.param("key")),
    },
    {
      $set: {
        "data.enabled": enabled,
        "data.cursor": Date.now(),
        "data.due": 0,
        "data.status": "",
      },
    },
  );
  return c.json({ ok: !!r.matchedCount });
});
integrations.delete("/:key", async (c) => {
  const r = await entries.deleteOne({
    scope: c.get("scope"),
    kind: "integration",
    key: id.parse(c.req.param("key")),
  });
  return c.json({ ok: !!r.deletedCount });
});

export const bridge = new Hono();
bridge.use("*", bodyLimit({ maxSize: 32768 }), async (c, next) => {
  c.header("Cache-Control", "no-store");
  await next();
});
bridge.onError((_, c) => c.body(null, 403));
bridge.get("/:key/metrics", async (c) => {
  const ctx = await resolveChannel(id.parse(c.req.param("key")));
  if (
    ctx.s.kind !== "prometheus" ||
    !authentic(c.req.header("authorization") ?? "", "Bearer " + ctx.secret)
  )
    return c.body(null, 403);
  return c.body(exposition(await snapshot(ctx)), 200, {
    "content-type": "text/plain; version=0.0.4; charset=utf-8",
  });
});
bridge.post("/:key/hook", async (c) => {
  const ctx = await resolveChannel(id.parse(c.req.param("key")));
  if (
    ctx.s.kind !== "incoming" ||
    !authentic(c.req.header("authorization") ?? "", "Bearer " + ctx.secret)
  )
    return c.body(null, 403);
  const { event } = z.strictObject({ event: id }).parse(await c.req.json());
  return c.json({ accepted: await inbound(ctx, event) });
});
bridge.post("/:key/telegram", async (c) => {
  const ctx = await resolveChannel(id.parse(c.req.param("key")));
  if (
    ctx.s.kind !== "telegram" ||
    !authentic(
      c.req.header("X-Telegram-Bot-Api-Secret-Token") ?? "",
      ctx.secret,
    )
  )
    return c.body(null, 403);
  const raw = z
      .object({
        update_id: z.number(),
        message: z
          .object({
            text: z.string().optional(),
            chat: z.object({ type: z.string(), id: z.number() }),
            from: z.object({ id: z.number() }).optional(),
          })
          .optional(),
      })
      .parse(await c.req.json()),
    msg = raw.message;
  if (
    msg?.chat?.type !== "private" ||
    String(msg.chat.id) !== ctx.s.user ||
    String(msg.from?.id) !== ctx.s.user ||
    typeof msg.text !== "string"
  )
    return c.json({ ok: true });
  const update = z.number().int().nonnegative().parse(raw.update_id);
  const r = await entries.updateOne(
    {
      scope: ctx.scope,
      key: ctx.key,
      kind: "integration",
      "data.enabled": true,
      "data.update": { $not: { $gte: update } },
    },
    { $set: { "data.update": update } },
  );
  if (r.modifiedCount)
    await telegram(
      ctx,
      ["/status", "/devices", "/start"].includes(msg.text)
        ? msg.text
        : "/start",
    );
  return c.json({ ok: true });
});
bridge.post("/:key/mini", async (c) => {
  const ctx = await resolveChannel(id.parse(c.req.param("key")));
  const { init } = z
    .strictObject({ init: z.string().min(1).max(8192) })
    .parse(await c.req.json());
  if (
    ctx.s.kind !== "telegram" ||
    !telegramIdentity(init, ctx.s.token, ctx.s.user)
  )
    return c.body(null, 403);
  return c.json(await snapshot(ctx));
});
bridge.all("*", (c) => c.body(null, 404));
