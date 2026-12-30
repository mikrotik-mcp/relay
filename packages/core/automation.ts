import { CronExpressionParser } from "cron-parser";
import { z } from "zod";
import { id, label, alias, reads } from "./contracts";
import { entries, schedules, entry, get, turns, uid, client } from "../db";
import { active, staleRunMs, start } from "./runner";
import { connection } from "./security";
export const agent = z.strictObject({
  name: label,
  input: z.string().trim().min(1).max(4000),
  provider: id.refine((k) => k !== "local-codex"),
  mcp: id.or(z.literal("")),
  devices: z.array(alias).max(8),
  previous: id.optional(),
  timeout: z.number().int().min(5).max(60).optional(),
  tokens: z.number().int().min(32).max(1400).optional(),
  format: z.enum(["brief", "table", "changes"]).optional(),
  operations: z.array(z.enum(reads)).min(1).max(4).optional(),
});
export const schedule = z.strictObject({
  version: id,
  kind: z.enum(["once", "interval", "cron"]),
  when: z.string().min(1).max(90),
  tz: z.string().max(80),
});
export function next(spec: z.infer<typeof schedule>, now = new Date()) {
  const { kind, when, tz } = spec;
  new Intl.DateTimeFormat("en", { timeZone: tz });
  if (kind === "once") {
    const date = new Date(z.iso.datetime().parse(when));
    return date > now ? [date] : [];
  }
  if (kind === "interval") {
    const seconds = z.coerce.number().int().min(60).max(31536000).parse(when);
    return Array.from(
      { length: 5 },
      (_, i) => new Date(+now + 1000 * seconds * (i + 1)),
    );
  }
  if (when.trim().split(/\s+/).length !== 5) throw Error("cron");
  const cron = CronExpressionParser.parse(when, { tz, currentDate: now });
  return Array.from({ length: 5 }, () => cron.next().toDate());
}
export async function publish(scope: string, args: z.infer<typeof agent>) {
  const prev = args.previous
    ? await get(scope, "version", args.previous)
    : null;
  if (args.previous && !prev) throw Error("version");
  if (
    args.operations &&
    (!args.devices.length || args.operations.length * args.devices.length > 8)
  )
    throw Error("scope");
  const provider = await connection(scope, args.provider);
  if (
    provider.adapter === "mcp" ||
    (args.devices.length && !args.operations && !provider.tools)
  )
    throw Error("capabilities");
  const mcp = args.mcp ? await connection(scope, args.mcp) : null;
  if (args.devices.some((d) => !mcp?.devices.includes(d)))
    throw Error("devices");
  const key = uid(),
    group = prev?.data.group ?? uid();
  await entries.insertOne(
    entry(scope, "version", key, {
      timeout: 60,
      tokens: 1400,
      format: "brief",
      ...args,
      model: provider.model,
      approvalPolicy: "read-only",
      attachments: [],
      group,
      revision: provider.revision,
      mcpRevision: mcp?.revision ?? "",
    }),
  );
  await entries.updateOne(
    { scope, kind: "agent", key: group },
    {
      $set: { "data.current": key, "data.paused": false },
      $setOnInsert: { created: new Date() },
    },
    { upsert: true },
  );
  return key;
}
export async function launch(scope: string, version: string, key: string) {
  await active(scope);
  if (await turns.findOne({ scope, key })) return key;
  const v = await get(scope, "version", version);
  if (!v) throw Error("version");
  const a = v.data,
    group = await get(scope, "agent", a.group);
  if (
    !group ||
    group.data.paused ||
    (await connection(scope, a.provider)).revision !== a.revision ||
    (a.mcp &&
      (await connection(scope, a.mcp, a.group)).revision !== a.mcpRevision)
  )
    throw Error("denied");
  const claimed = await entries.updateOne(
    {
      _id: group._id,
      scope,
      "data.paused": false,
      "data.archived": { $ne: true },
      $or: [
        { "data.lease": { $exists: false } },
        { "data.lease": { $lte: new Date() } },
      ],
    },
    {
      $set: {
        "data.running": key,
        "data.lease": new Date(Date.now() + 120000),
      },
    },
  );
  if (!claimed.modifiedCount) throw Error("overlap");
  try {
    await entries.updateOne(
      { scope, kind: "chat", key },
      {
        $setOnInsert: entry(scope, "chat", key, {
          title: a.name,
          updated: Date.now(),
        }),
      },
      { upsert: true },
    );
    await start(
      scope,
      key,
      {
        key,
        input: a.input,
        provider: a.provider,
        mcp: a.mcp,
        devices: a.devices,
        parent: "",
        files: [],
        change: false,
        voice: false,
      },
      version,
    );
    return key;
  } catch (e) {
    await entries.updateOne(
      { _id: group._id, scope, "data.running": key },
      { $unset: { "data.running": "", "data.lease": "" } },
    );
    throw e;
  }
}
async function dispatch(
  scope: string,
  run: string,
  version: string,
  due: Date,
  now: Date,
) {
  const where = {
    scope,
    kind: "occurrence",
    key: run,
    "data.status": "claimed",
  };
  let status = "skipped";
  if (await turns.findOne({ scope, key: run })) status = "started";
  else if (+now - Number(due) < 60000) {
    try {
      await launch(scope, version, run);
      status = "started";
    } catch {
      status = "denied";
    }
  }
  await entries.updateOne(where, { $set: { "data.status": status } });
}
export async function tick(now = new Date()) {
  const stale = new Date(+now - staleRunMs);
  await turns.updateMany(
    {
      status: "running",
      created: { $lt: stale },
      $or: [
        { "config.heartbeat": { $exists: false } },
        { "config.heartbeat": { $lt: stale } },
      ],
    },
    { $set: { status: "unknown" } },
  );
  await entries.updateMany(
    {
      kind: "approval",
      "data.status": { $in: ["proposed", "waiting", "reviewed"] },
      "data.expires": { $lte: +now },
    },
    { $set: { "data.status": "expired" } },
  );
  await entries.updateMany(
    {
      kind: "approval",
      "data.status": { $in: ["checking", "dispatched", "confirm"] },
      created: { $lt: new Date(+now - 300000) },
    },
    { $set: { "data.status": "unknown" } },
  );
  await entries.updateMany(
    {
      kind: "operation",
      "data.status": "checking",
      "data.checked": { $lt: new Date(+now - 180000) },
    },
    { $set: { "data.status": "unknown" } },
  );
  await entries.updateMany(
    {
      kind: "operation",
      "data.status": "review",
      "data.expires": { $lte: +now },
    },
    { $set: { "data.status": "expired" } },
  );
  for await (const row of schedules
    .find({ active: true, due: { $lte: now } })
    .limit(100)) {
    const { scope, key, due, data } = row;
    const spec = schedule.parse(data);
    const nextDue = next(
      spec,
      spec.kind === "interval" && +now - Number(due) < 60000 ? due : now,
    )[0];
    const run = key + "-" + Number(due);
    const claimed = await client.withSession((session) =>
      session.withTransaction(async () => {
        const r = await schedules.updateOne(
          { _id: row._id, scope, due, active: true },
          { $set: { active: !!nextDue, due: nextDue ?? due } },
          { session },
        );
        if (!r.modifiedCount) return false;
        await entries.insertOne(
          entry(scope, "occurrence", run, {
            schedule: key,
            due,
            status: "claimed",
            version: data.version,
          }),
          { session },
        );
        return true;
      }),
    );
    if (!claimed) continue;
    await dispatch(scope, run, data.version, due, now);
  }
  for await (const row of entries
    .find({
      kind: "occurrence",
      "data.status": "claimed",
      created: { $lt: new Date(+now - 15000) },
    })
    .limit(100)) {
    await dispatch(row.scope, row.key, row.data.version, row.data.due, now);
  }
}
