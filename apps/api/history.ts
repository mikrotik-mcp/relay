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
