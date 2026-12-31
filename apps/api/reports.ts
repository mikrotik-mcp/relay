import { Hono } from "hono";
import { reportHeartbeat } from "./ops";
import { z } from "zod";
import { id } from "../../packages/core/contracts";
import { saveFlow, preview, enqueue } from "../../packages/core/workflow";
import {
  launch,
  publish,
  schedule,
  next,
  agent,
} from "../../packages/core/automation";
import {
  entries,
  events,
  list,
  get,
  schedules,
  turns,
  uid,
} from "../../packages/db";
export const reports = new Hono<{
  Variables: { scope: string; role: string };
}>();
reports.get("/", async (c) => {
  const scope = c.get("scope");
  const agents = await list(scope, "agent");
  const versions = (await list(scope, "version")).map((v) => ({
    key: v.key,
    ...v.data,
    archived:
      agents.find((a) => a.key === v.data.group)?.data.archived ?? false,
    paused: agents.find((a) => a.key === v.data.group)?.data.paused,
  }));
  const jobs = await schedules.find({ scope }).limit(150).toArray();
  const occurrences = await list(scope, "occurrence");
  const ids = { $in: occurrences.map((o) => o.key) };
  const [results, incomplete, heartbeat] = await Promise.all([
    turns
      .find({ scope, key: ids }, { projection: { key: 1, status: 1 } })
      .toArray(),
    events.distinct("run", { scope, run: ids, "data.type": "unavailable" }),
    reportHeartbeat().catch(() => null),
  ]);
  const statuses = new Map(results.map((r) => [r.key, r.status]));
  const history = occurrences.map((o) => ({
    key: o.key,
    ...o.data,
    status: statuses.get(o.key) ?? o.data.status,
    incomplete: incomplete.includes(o.key),
  }));
  return c.json({
    workerOnline: Date.now() - Number(heartbeat) < 45000,
    versions,
    flows: (await list(scope, "workflow")).map(({ key, data }) => ({
      key,
      ...data,
    })),
    runs: (await list(scope, "workflow-run"))
      .slice(0, 40)
      .map(({ key, data, created }) => ({ key, ...data, created })),
    history,
    jobs: jobs.map((j) => ({
      key: j.key,
      ...j.data,
      due: j.due,
      active: j.active,
    })),
  });
});
reports.post("/flows/preview", async (c) =>
  c.json(
    await preview(
      c.get("scope"),
      await c.req.json(),
      z.coerce
        .number()
        .int()
        .min(Date.now() - 30 * 86400000)
        .max(Date.now())
        .optional()
        .parse(c.req.query("at")),
    ),
  ),
);
reports.post("/flows", async (c) => {
  const { key, version, spec } = z
    .strictObject({
      key: id.optional(),
      version: id.optional(),
      spec: z.unknown(),
    })
    .parse(await c.req.json());
  if (!!key !== !!version) return c.body(null, 400);
  return c.json(await saveFlow(c.get("scope"), spec, key, version));
});
reports.post("/flows/:id/run", async (c) => {
  const { version } = z.strictObject({ version: id }).parse(await c.req.json());
  return c.json({
    key: await enqueue(c.get("scope"), id.parse(c.req.param("id")), version),
  });
});
reports.delete("/flows/:id", async (c) => {
  if (c.get("role") === "viewer") return c.body(null, 403);
  const r = await entries.deleteOne({
    scope: c.get("scope"),
    kind: "workflow",
    key: id.parse(c.req.param("id")),
    "data.version": id.parse(c.req.query("version")),
  });
  return r.deletedCount ? c.json({ ok: true }) : c.body(null, 409);
});
reports.post("/publish", async (c) =>
  c.json({
    key: await publish(c.get("scope"), agent.parse(await c.req.json())),
  }),
);
reports.post("/run/:id", async (c) =>
  c.json({
    chat: await launch(c.get("scope"), id.parse(c.req.param("id")), uid()),
  }),
);
reports.post("/agent/:id", async (c) => {
  const { paused, archived } = z
    .strictObject({ paused: z.boolean(), archived: z.boolean().optional() })
    .parse(await c.req.json());
  await entries.updateOne(
    { scope: c.get("scope"), kind: "agent", key: c.req.param("id") },
    {
      $set: {
        "data.paused": paused,
        ...(archived === undefined ? {} : { "data.archived": archived }),
      },
    },
  );
  return c.json({ ok: true });
});
reports.post("/preview", async (c) =>
  c.json(next(schedule.parse(await c.req.json()))),
);
reports.post("/schedules", async (c) => {
  const scope = c.get("scope");
  const { key = uid(), ...data } = schedule
    .extend({ key: z.uuid().optional() })
    .parse(await c.req.json());
  if (!(await get(scope, "version", data.version))) return c.body(null, 404);
  const due = next(data)[0];
  if (!due) return c.body(null, 400);
  await schedules.updateOne(
    { scope, key },
    { $set: { active: true, due, data } },
    { upsert: true },
  );
  return c.json({ key });
});
reports.post("/schedules/:id", async (c) => {
  const scope = c.get("scope"),
    key = c.req.param("id");
  const { active } = z
    .strictObject({ active: z.boolean() })
    .parse(await c.req.json());
  const row = await schedules.findOne({ scope, key });
  if (!row) return c.body(null, 404);
  const due = active ? next(schedule.parse(row.data))[0] : row.due;
  if (!due) return c.body(null, 400);
  await schedules.updateOne({ scope, key }, { $set: { active, due } });
  return c.json({ ok: true });
});
