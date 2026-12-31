import { retrySlots } from "./retry";
import { z } from "zod";
import { entries, entry, get, turns, uid, client } from "../db";
import { active } from "./runner";
import { alias, id, label, identityName } from "./contracts";
import { launch, next } from "./automation";
import { proposeOperation } from "./operations";
import { allowed, history } from "./collector";
import { frameTime, units, hour, type Measure, type Sample } from "./history";

const point = {
  key: id,
  x: z.number().min(-5000).max(5000),
  y: z.number().min(-5000).max(5000),
  next: id.optional(),
};
const step = z.discriminatedUnion("kind", [
  z.strictObject({
    ...point,
    kind: z.literal("if"),
    field: z.enum(Object.keys(units) as Measure[]),
    op: z.enum([">", "<", "="]),
    value: z.number(),
    otherwise: id.optional(),
  }),
  z.strictObject({
    ...point,
    kind: z.literal("team"),
    versions: z.array(id).min(1).max(4),
    retries: z.number().int().min(0).max(2).optional(),
  }),
  z.strictObject({ ...point, kind: z.literal("notice"), text: label }),
  z.strictObject({
    ...point,
    kind: z.literal("review"),
    identity: identityName,
  }),
]);
const structure = z.strictObject({
  name: label,
  mcp: id,
  revision: id,
  device: alias,
  start: id,
  timeoutSeconds: z.number().int().min(30).max(300).optional(),
  nodes: z.array(step).min(1).max(16),
  trigger: z.enum([
    "manual",
    "open",
    "recovered",
    "cron",
    "interval",
    "once",
    "webhook",
  ]),
  when: z.string().max(90),
  tz: z.string().max(80),
  missed: z.enum(["skip", "latest"]),
  enabled: z.boolean(),
});
export type Workflow = z.infer<typeof structure>;
export type Step = Workflow["nodes"][number];
export type Action = {
  key: string;
  kind: Step["kind"];
  value?: number;
  matches?: boolean;
  missing?: Measure;
  omitted?: number;
  text?: string;
  chats?: string[];
  retried?: string[][];
  operation?: string;
};
export function graph(raw: unknown) {
  const f = structure.parse(raw),
    seen = new Set<string>();
  function walk(k: string, path: string[]) {
    if (path.includes(k)) throw Error("cycle");
    if (seen.has(k)) return;
    const s = f.nodes.find((n) => n.key === k);
    if (!s) throw Error("missing");
    if (s.kind === "if" && !s.next && !s.otherwise) throw Error("branch");
    if (s.kind === "review" && s.next) throw Error("terminal");
    if (s.kind === "team" && new Set(s.versions).size !== s.versions.length)
      throw Error("duplicate");
    seen.add(k);
    if (s.next) walk(s.next, [...path, k]);
    if (s.kind === "if" && s.otherwise) walk(s.otherwise, [...path, k]);
  }
  walk(f.start, []);
  if (seen.size !== f.nodes.length) throw Error("unreachable");
  return f;
}
function due(f: Workflow, now: Date) {
  const kind = f.trigger;
  if (kind === "interval" || kind === "cron" || kind === "once")
    return next({ kind, when: f.when, tz: f.tz, version: f.start }, now)[0];
}
async function authorize(scope: string, f: Workflow) {
  if ((await active(scope)).role === "viewer") throw Error("role");
  await allowed(scope, f.mcp, f.revision, [f.device]);
}
export async function saveFlow(
  scope: string,
  raw: unknown,
  key = uid() as string,
  version?: string,
) {
  const f = graph(raw);
  await authorize(scope, f);
  const now = new Date(),
    date = due(f, now);
  if (f.enabled && f.trigger === "once" && !date) throw Error("past");
  for (const n of f.nodes)
    if (n.kind === "team") {
      const groups = new Set<string>();
      for (const v of n.versions) {
        const a = (await get(scope, "version", v))?.data;
        if (
          !a ||
          groups.has(a.group) ||
          a.mcp !== f.mcp ||
          a.mcpRevision !== f.revision ||
          !a.devices.includes(f.device)
        )
          throw Error("agent");
        groups.add(a.group);
      }
    }
  const data = { spec: f, version: uid(), due: date ?? null, cursor: +now };
  if (version) {
    const updated = await entries.updateOne(
      { scope, kind: "workflow", key, "data.version": version },
      { $set: { data } },
    );
    if (!updated.modifiedCount) throw Error("conflict");
  } else await entries.insertOne(entry(scope, "workflow", key, data));
  return { key, ...data };
}
export function route(f: Workflow, s?: Sample) {
  const actions: Action[] = [];
  let k: string | undefined = f.start;
  while (k) {
    const n: Step = f.nodes.find((n) => n.key === k)!;
    const a: Action = { key: k, kind: n.kind };
    actions.push(a);
    k = n.next;
    if (n.kind === "notice") a.text = n.text;
    if (n.kind === "if") {
      const v = s?.values[n.field];
      if (v === undefined) {
        a.missing = n.field;
        if ((n.field === "rx" || n.field === "tx") && s?.omitted)
          a.omitted = s.omitted;
        return { actions, status: "missing" };
      }
      a.value = v;
      a.matches =
        n.op === ">" ? v > n.value : n.op === "<" ? v < n.value : v === n.value;
      if (!a.matches) k = n.otherwise;
    }
  }
  return { actions, status: "ready" };
}
async function latest(scope: string, f: Workflow, now: number) {
  return (
    await history(scope, f.mcp, f.revision, f.device, now - hour, now, false)
  ).at(-1);
}
export async function preview(scope: string, raw: unknown, at = Date.now()) {
  const spec = graph(raw);
  await authorize(scope, spec);
  const s = (
    await history(
      scope,
      spec.mcp,
      spec.revision,
      spec.device,
      at - hour,
      at,
      false,
    )
  ).findLast((s) => frameTime(s) <= at);
  return { ...route(spec, s), at: s?.at };
}
export async function enqueue(
  scope: string,
  key: string,
  version: string,
  source = "manual",
  now = new Date(),
) {
  const flow = await get(scope, "workflow", key);
  if (!flow || flow.data.version !== version) throw Error("conflict");
  const f = graph(flow.data.spec);
  await authorize(scope, f);
  if (source !== "manual" && (!f.enabled || source !== f.trigger))
    throw Error("disabled");
  const where = {
    scope,
    kind: "workflow",
    key,
    "data.version": version,
    "data.cursor": flow.data.cursor,
  };
  const patch: Record<string, unknown> = {};
  let status = "queued",
    sample: Sample | undefined;
  if (source === "open" || source === "recovered") {
    const e = await entries.findOne(
      {
        scope,
        kind: "metric-alert",
        "data.mcp": f.mcp,
        "data.revision": f.revision,
        "data.device": f.device,
        "data.state": source,
        "data.at": { $gt: flow.data.cursor, $lte: +now },
      },
      { sort: { "data.at": -1 } },
    );
    if (!e) return;
    patch["data.cursor"] = e.data.at;
    if (+now - e.data.at > hour) status = "skipped";
    sample = {
      at: e.data.at,
      values: e.data.values,
      id: e.data.sample,
      source: "watch",
      errors: [],
      times: {},
    };
  } else if (source !== "manual" && source !== "webhook") {
    const date = flow.data.due;
    if (!date || date > now) return;
    const delay = +now - Number(date);
    if (delay >= (f.missed === "skip" ? 60000 : hour)) status = "skipped";
    const d = due(f, now);
    patch["data.cursor"] = +now;
    patch["data.due"] = d ?? null;
    if (!d) patch["data.spec.enabled"] = false;
  }
  sample ??= await latest(scope, f, +now);
  const run = uid(),
    plan = route(f, sample);
  if (plan.status === "missing" && status === "queued") status = "missing";
  const data = {
    flow: key,
    name: f.name,
    version,
    source,
    status,
    at: sample?.at,
    actions: plan.actions,
    index: 0,
  };
  return client.withSession((session) =>
    session.withTransaction(async () => {
      const r = await entries.updateOne(
        where,
        { $set: { ...patch, "data.last": run } },
        { session },
      );
      if (!r.modifiedCount) return;
      await entries.insertOne(entry(scope, "workflow-run", run, data), {
        session,
      });
      return run;
    }),
  );
}
async function advance(scope: string, key: string) {
  const where = { scope, key, kind: "workflow-run" };
  const run = await entries.findOneAndUpdate(
    { ...where, "data.status": { $in: ["queued", "waiting"] } },
    { $set: { "data.status": "running", "data.started": Date.now() } },
    { returnDocument: "before" },
  );
  if (!run) return;
  const { actions, flow, version } = run.data as {
    actions: Action[];
    flow: string;
    version: string;
  };
  let i = run.data.index;
  const finish = (status: string) =>
    entries.updateOne(
      { ...where, "data.status": "running" },
      {
        $set: {
          "data.status": status,
          "data.actions": actions,
          "data.index": i,
        },
      },
    );
  try {
    const current = await get(scope, "workflow", flow);
    if (current?.data.version !== version) return await finish("cancelled");
    const f = graph(current.data.spec);
    await authorize(scope, f);
    if (Date.now() - Number(run.created) > (f.timeoutSeconds ?? 300) * 1000)
      return await finish("expired");
    for (; i < actions.length; i++) {
      const a = actions[i],
        s = f.nodes.find((n) => n.key === a.key)!;
      if (s.kind === "if") continue;
      if ((await get(scope, "workflow", flow))?.data.version !== version)
        return await finish("cancelled");
      if (s.kind === "team") {
        if (!a.chats) {
          a.chats = s.versions.map(() => uid());
          const result = await Promise.allSettled(
            s.versions.map((v, j) => launch(scope, v, a.chats![j], true)),
          );
          if (result.some((r) => r.status === "rejected"))
            return await finish("denied");
          return await finish("waiting");
        }
        const rows = await turns
          .find(
            { scope, key: { $in: a.chats } },
            { projection: { key: 1, status: 1 } },
          )
          .toArray();
        if (
          rows.length !== a.chats.length ||
          rows.some((r) => r.status === "running")
        )
          return await finish("waiting");
        const retry = retrySlots(
          a.chats,
          rows.map((r) => ({ key: r.key, status: r.status })),
          s.retries ?? 0,
          a.retried?.length ?? 0,
        );
        if (retry.length) {
          (a.retried ??= []).push(retry.map((j) => a.chats![j]));
          for (const j of retry) a.chats[j] = uid();
          const results = await Promise.allSettled(
            retry.map((j) => launch(scope, s.versions[j], a.chats![j], true)),
          );
          return await finish(
            results.some((r) => r.status === "rejected") ? "denied" : "waiting",
          );
        }
        if (rows.some((r) => r.status !== "done"))
          return await finish("failed");
      } else if (s.kind === "notice") {
        await entries.insertOne(
          entry(scope, "notification", uid(), {
            chat: "",
            status: f.device + " · " + s.text,
            flow,
            seen: false,
          }),
        );
      } else {
        a.operation = await proposeOperation(scope, {
          kind: "safe",
          mcp: f.mcp,
          reason: f.name,
          targets: [{ device: f.device, name: s.identity }],
        });
        return await finish("review");
      }
    }
    await finish("done");
  } catch {
    await finish("failed");
  }
}
export async function workflowTick(now = new Date()) {
  const scheduled = await entries.find({
    kind: "workflow",
    "data.spec.enabled": true,
    $or: [
      { "data.due": { $type: "date", $lte: now } },
      { "data.spec.trigger": { $in: ["open", "recovered"] } },
    ],
  });
  for await (const row of scheduled) {
    try {
      await enqueue(
        row.scope,
        row.key,
        row.data.version,
        row.data.spec.trigger,
        now,
      );
    } catch {
      await entries.updateOne(
        { _id: row._id, "data.version": row.data.version },
        { $set: { "data.spec.enabled": false, "data.error": "denied" } },
      );
    }
  }
  // Never replay potentially dispatched side effects after a process crash.
  await entries.updateMany(
    {
      kind: "workflow-run",
      "data.status": "running",
      "data.started": { $lt: Date.now() - 300000 },
    },
    { $set: { "data.status": "interrupted" } },
  );
  const pending = await entries
    .find({
      kind: "workflow-run",
      "data.status": { $in: ["queued", "waiting"] },
    })
    .sort({ "data.started": 1 })
    .limit(16)
    .toArray();
  await Promise.all(pending.map((r) => advance(r.scope, r.key)));
}
