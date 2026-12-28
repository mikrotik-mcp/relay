import { Hono } from "hono";
import { z } from "zod";
import { get } from "../../packages/db";
import { id, alias } from "../../packages/core/contracts";
import { connection } from "../../packages/core/security";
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
  const { device, revision, hours, field, port, until } = z
    .strictObject({
      device: alias,
      revision: id,
      hours: z.coerce.number().int().min(1).max(720),
      field: z.enum(Object.keys(units) as [Measure, ...Measure[]]),
      port: z.string().max(63).optional(),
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
  );
  const latest = samples.at(-1);
  if (latest) delete latest.ports;
  const ports =
    field === "rx" || field === "tx"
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
  const points = trend(samples, field, start, end, 240, port);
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
    devices.push(describeDevice(device, rows));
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
