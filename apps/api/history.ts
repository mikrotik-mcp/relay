import { Hono } from "hono";
import { z } from "zod";
import { get } from "../../packages/db";
import { id, alias } from "../../packages/core/contracts";
import { connection } from "../../packages/core/security";
import { sources } from "../../packages/core/dashboard";
import {
  capture,
  history,
  configureWatch,
  watchSpec,
} from "../../packages/core/collector";
import {
  hour,
  retention,
  units,
  trend,
  hourlyTrend,
  frameTime,
  type Measure,
} from "../../packages/core/history";

export const metrics = new Hono<{
  Variables: { scope: string; role: string };
}>();
metrics.get("/:mcp", async (c) => {
  const scope = c.get("scope"),
    key = id.parse(c.req.param("mcp"));
  const p = await connection(scope, key);
  if (p.adapter !== "mcp") return c.body(null, 403);
  const watch = (await get(scope, "collector", key))?.data;
  const current = watch?.revision === p.revision;
  return c.json({
    revision: p.revision,
    devices: p.devices,
    minutes: current ? watch?.minutes : 0,
    selected: current ? watch?.devices : [],
    stopped: !!watch && (!current || !!watch.stopped),
    retention,
  });
});
metrics.put("/:mcp/watch", async (c) => {
  if (c.get("role") !== "admin") return c.body(null, 403);
  await configureWatch(
    c.get("scope"),
    id.parse(c.req.param("mcp")),
    watchSpec.parse(await c.req.json()),
  );
  return c.json({ ok: true });
});
metrics.post("/:mcp/sample", async (c) => {
  if (c.get("role") === "viewer") return c.body(null, 403);
  const { revision, device } = z
    .strictObject({ revision: id, device: alias })
    .parse(await c.req.json());
  const sample = await capture(
    c.get("scope"),
    id.parse(c.req.param("mcp")),
    revision,
    device,
  );
  return sample ? c.json(sample) : c.json({ error: "busy" }, 409);
});
metrics.get("/:mcp/series", async (c) => {
  const scope = c.get("scope"),
    key = id.parse(c.req.param("mcp"));
  const { device, revision, hours, field, port, until, studio } = z
    .strictObject({
      device: alias,
      revision: id,
      hours: z.coerce.number().int().min(1).max(720),
      field: z.enum(Object.keys(units) as [Measure, ...Measure[]]),
      port: z.string().max(63).optional(),
      hourly: z.literal("1").optional(),
      studio: z.literal("1").optional(),
      until: z.coerce
        .number()
        .int()
        .positive()
        .max(Date.now() + 60000)
        .optional(),
    })
    .parse(c.req.query());
  const end = Math.min(Date.now(), until ?? Date.now()),
    start = end - hours * hour;
  const samples = await history(
    scope,
    key,
    revision,
    device,
    start,
    end,
    port || false,
    studio ? sources[field] : undefined,
  );
  const latest = samples.at(-1);
  if (latest) delete latest.ports;
  const ports =
    !studio && (field === "rx" || field === "tx")
      ? [
          ...new Set(
            (
              await history(
                scope,
                key,
                revision,
                device,
                Math.max(start, (latest?.at ?? end) - hour),
                end,
              )
            ).flatMap((s) => s.flows?.map((f) => f.name) ?? []),
          ),
        ]
      : [];
  const points =
    c.req.query("hourly") === "1"
      ? hourlyTrend(samples, field, start, end, port)
      : trend(samples, field, start, end, 240, port);
  return c.json({
    start,
    end,
    device,
    field,
    ports,
    points,
    count: samples.length,
    latest,
    failed: samples.filter((s) => s.errors.length).length,
  });
});

import { describeDevice, same, type Link } from "../../packages/core/twin";
import { allowed } from "../../packages/core/collector";
import { save } from "../../packages/db";

const endPoint = z.strictObject({
  device: alias,
  port: z.string().regex(/^[\w.-][\w. -]{0,62}$/),
});
metrics.get("/:mcp/frames", async (c) => {
  const { revision, device, hours, before } = z
    .strictObject({
      revision: id,
      device: alias,
      hours: z.coerce.number().int().min(1).max(720),
      before: z.coerce.number().int().positive().optional(),
    })
    .parse(c.req.query());
  const now = Date.now(),
    end = Math.min(now, (before ?? now + 1) - 1);
  const rows = (
    await history(
      c.get("scope"),
      id.parse(c.req.param("mcp")),
      revision,
      device,
      now - hours * hour,
      end,
      false,
    )
  )
    .map((s) => ({ ...s, at: frameTime(s) }))
    .filter((s) => s.at <= end)
    .sort((a, b) => a.at - b.at);
  const frames = rows.slice(-240);
  return c.json({
    frames,
    older: rows.length > frames.length ? frames[0].at : undefined,
  });
});
metrics.get("/:mcp/twin", async (c) => {
  const scope = c.get("scope"),
    key = id.parse(c.req.param("mcp"));
  const { revision, until } = z
    .strictObject({
      revision: id,
      until: z.coerce
        .number()
        .int()
        .min(Date.now() - retention)
        .max(Date.now() + 60000)
        .optional(),
    })
    .parse(c.req.query());
  const profile = await allowed(scope, key, revision, []);
  const at = Math.min(Date.now(), until ?? Date.now());
  const devices = [];
  for (const device of profile.devices) {
    const rows = await history(
      scope,
      key,
      revision,
      device,
      at - 24 * hour,
      at,
    );
    devices.push(
      describeDevice(
        device,
        rows.filter((s) => frameTime(s) <= at),
      ),
    );
  }
  const stored = await get(scope, "map-links", key + "/" + revision);
  const links: Link[] = stored?.data.links ?? [];
  return c.json({
    devices,
    at,
    links: links.filter(
      (l) =>
        l.at <= at &&
        [l.a, l.b].every((p) => profile.devices.includes(p.device)),
    ),
  });
});
metrics.put("/:mcp/link", async (c) => {
  if (c.get("role") === "viewer") return c.body(null, 403);
  const scope = c.get("scope"),
    key = id.parse(c.req.param("mcp"));
  const { revision, a, b } = z
    .strictObject({ revision: id, a: endPoint, b: endPoint.optional() })
    .parse(await c.req.json());
  await allowed(scope, key, revision, b ? [a.device, b.device] : [a.device]);
  const bucket = key + "/" + revision;
  const stored: Link[] =
    (await get(scope, "map-links", bucket))?.data.links ?? [];
  const links = stored.filter((l) => !same(a, l.a) && !same(a, l.b));
  if (b) {
    if (
      a.device === b.device ||
      links.length >= 128 ||
      links.some((l) => same(b, l.a) || same(b, l.b))
    )
      return c.body(null, 409);
    const at = Date.now();
    for (const p of [a, b]) {
      const latest = (
        await history(scope, key, revision, p.device, at - 24 * hour, at)
      ).at(-1);
      if (!latest?.ports?.some((x) => x.name === p.port))
        return c.body(null, 400);
    }
    links.push({ a, b, at });
  }
  await save(scope, "map-links", bucket, { links });
  return c.json({ ok: true });
});

import { entries, entry, uid } from "../../packages/db";
import { health } from "../../packages/core/health";
import { diagnose } from "../../packages/core/analysis";
const target = { revision: id, device: alias };
const condition = z.strictObject({
  field: z.enum(Object.keys(units) as [Measure, ...Measure[]]),
  op: z.enum(["above", "below", "drop", "missing", "unusual"]),
  value: z.number().min(0).max(Number.MAX_SAFE_INTEGER),
});
metrics.get("/:mcp/health", async (c) => {
  const scope = c.get("scope"),
    mcp = id.parse(c.req.param("mcp"));
  const { revision } = z.strictObject({ revision: id }).parse(c.req.query());
  const profile = await allowed(scope, mcp, revision, []);
  const devices = [];
  const now = Date.now();
  for (const device of profile.devices) {
    const rows = await history(
      scope,
      mcp,
      revision,
      device,
      now - 24 * hour,
      now,
      false,
    );
    devices.push({ device, ...health(rows) });
  }
  const where = {
    scope,
    "data.mcp": mcp,
    "data.revision": revision,
    "data.device": { $in: profile.devices },
  };
  const rules = (
    await entries
      .find({ ...where, kind: "metric-rule" })
      .limit(64)
      .toArray()
  ).map((r) => ({ ...r.data, key: r.key }));
  const alerts = (
    await entries
      .find({ ...where, kind: "metric-alert" })
      .sort({ created: -1 })
      .limit(80)
      .toArray()
  ).map((r) => r.data);
  const scores = devices.flatMap((d) => (d.score === null ? [] : [d.score]));
  return c.json({
    devices,
    rules,
    alerts,
    score: scores.length
      ? Math.round(scores.reduce((a, b) => a + b) / scores.length)
      : null,
    covered: scores.length,
  });
});
metrics.post("/:mcp/rule", async (c) => {
  if (c.get("role") === "viewer") return c.body(null, 403);
  const scope = c.get("scope"),
    mcp = id.parse(c.req.param("mcp"));
  const rule = z
    .strictObject({
      ...target,
      watcher: z
        .strictObject({
          provider: id,
          priceRevision: id,
          lang: z.enum(["en", "fa"]),
        })
        .optional(),
      conditions: z.array(condition).min(1).max(4),
      match: z.enum(["any", "all"]),
      repeat: z.number().int().min(1).max(12),
    })
    .parse(await c.req.json());
  await allowed(scope, mcp, rule.revision, [rule.device]);
  if (rule.watcher) {
    const provider = await connection(scope, rule.watcher.provider);
    if (
      provider.key === "local-codex" ||
      provider.adapter === "mcp" ||
      provider.revision !== rule.watcher.priceRevision
    )
      return c.body(null, 400);
  }
  if (
    (await entries.countDocuments({
      scope,
      kind: "metric-rule",
      "data.mcp": mcp,
      "data.revision": rule.revision,
    })) >= 64
  )
    return c.body(null, 409);
  const key = uid();
  await entries.insertOne(
    entry(scope, "metric-rule", key, {
      ...rule,
      mcp,
      enabled: true,
      version: uid(),
    }),
  );
  return c.json({ key });
});
metrics.put("/:mcp/rule", async (c) => {
  if (c.get("role") === "viewer") return c.body(null, 403);
  const scope = c.get("scope"),
    mcp = id.parse(c.req.param("mcp"));
  const { revision, device, key, action } = z
    .strictObject({
      ...target,
      key: id,
      action: z.enum(["pause", "resume", "remove", "seen"]),
    })
    .parse(await c.req.json());
  await allowed(scope, mcp, revision, [device]);
  const where = {
    scope,
    kind: action === "seen" ? "metric-alert" : "metric-rule",
    key,
    "data.mcp": mcp,
    "data.device": device,
    "data.revision": revision,
  };
  const count =
    action === "remove"
      ? (await entries.deleteOne(where)).deletedCount
      : (
          await entries.updateOne(where, {
            $set:
              action === "seen"
                ? { "data.seen": true }
                : {
                    "data.enabled": action === "resume",
                    "data.version": uid(),
                    "data.active": false,
                    "data.hits": 0,
                    "data.since": null,
                  },
          })
        ).matchedCount;
  return count ? c.json({ ok: true }) : c.body(null, 404);
});
metrics.post("/:mcp/diagnose", async (c) => {
  if (c.get("role") === "viewer") return c.body(null, 403);
  const scope = c.get("scope"),
    mcp = id.parse(c.req.param("mcp"));
  const { revision, device, provider, priceRevision, sample, lang } = z
    .strictObject({
      ...target,
      provider: id,
      priceRevision: id,
      sample: id,
      lang: z.enum(["en", "fa"]),
    })
    .parse(await c.req.json());
  const now = Date.now();
  const rows = await history(
    scope,
    mcp,
    revision,
    device,
    now - 24 * hour,
    now,
    false,
  );
  if (rows.at(-1)?.id !== sample) return c.body(null, 409);
  const result = await diagnose(scope, rows, provider, priceRevision, lang);
  await allowed(scope, mcp, revision, [device]);
  return c.json({ ...result, sample });
});
