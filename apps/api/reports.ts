import { Hono } from "hono";
import { z } from "zod";
import { id } from "../../packages/core/contracts";
import {
  launch,
  publish,
  schedule,
  next,
  agent,
} from "../../packages/core/automation";
import { entries, list, get, schedules, turns, uid } from "../../packages/db";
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
  const history = await Promise.all(
    (await list(scope, "occurrence")).map(async (o) => ({
      key: o.key,
      ...o.data,
      status:
        (await turns.findOne({ scope, key: o.key }))?.status ?? o.data.status,
    })),
  );
  return c.json({
    versions,
    history,
    jobs: jobs.map((j) => ({
      key: j.key,
      ...j.data,
      due: j.due,
      active: j.active,
    })),
  });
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
