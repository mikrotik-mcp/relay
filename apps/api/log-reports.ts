import { Hono } from "hono";
import { z } from "zod";
import { db, uid } from "../../packages/db";
import { id, alias, label } from "../../packages/core/contracts";
import { planOptions } from "../../packages/core/plan-models";
import { analyze } from "../../packages/core/analysis";
import { policyFor } from "../../packages/core/governance";
import { active } from "../../packages/core/runner";
import { temporaryReadError } from "../../packages/core/mcp";
import { verifyWatchInventory } from "./log-progress";
import {
  clean,
  connection,
  decrypt,
  encrypt,
} from "../../packages/core/security";
import {
  capture,
  collect,
  evidenceFor,
  logInstructions,
  type Capture,
  type Evidence,
  type LogReport,
} from "../../packages/core/log-report";
import { allowed, clear, followLogs, load } from "./pulse";

const request = z.strictObject({
  revision: id,
  provider: id,
  monitorRevision: id,
  model: label,
  plan: planOptions.optional(),
  lang: z.enum(["fa", "en"]),
  question: z.string().trim().max(800),
  devices: z.array(alias).min(1).max(16),
  minutes: z.number().int().min(0).max(120),
  selected: z
    .array(
      z.strictObject({
        device: alias,
        at: z.number().int().nonnegative().nullable(),
        level: z.string().max(32),
        topic: z.string().max(64),
        summary: z.string().min(1).max(320),
      }),
    )
    .max(48),
});
type Options = Omit<
  z.infer<typeof request>,
  "question" | "selected" | "devices" | "minutes" | "model"
>;
type Job = LogReport &
  Options & {
    scope: string;
    mcp: string;
    version: string;
    encrypted: string;
    expires: Date;
    running: boolean;
    lease: number;
    owner: string;
    watch: boolean;
  };
type Payload = { question: string; selected: Evidence[]; sources: Capture[] };
const reports = db.collection<Job>("logReports");
const leaseMs = 45000;
const context = (j: Job) =>
  JSON.stringify(["log-report", j.scope, j.mcp, j.key]);
const route = new Hono<{ Variables: { scope: string; role: string } }>();
export { route as logReports };

async function access(
  scope: string,
  mcp: string,
  devices: string[],
  revision: string,
  completedWatch?: Job,
) {
  const { p, cfg } = await load(scope, mcp);
  if (
    p.revision !== revision ||
    (await active(scope)).role !== "admin" ||
    (await policyFor(scope)).privacy
  )
    throw Error("access");
  const names = completedWatch && !p.launch
    ? await verifyWatchInventory(
        p.timeoutMs,
        cfg.retry * 1000,
        async (signal) => {
          // Keep the checkpoint owned until the final read settles. Cancellation
          // removes the job, so a delayed retry cannot submit a model request.
          const renewed = await reports.updateOne(owned(completedWatch), {
            $set: { lease: Date.now() + p.timeoutMs + leaseMs },
          });
          if (!renewed.matchedCount) throw Error("cancelled");
          return allowed(p, signal);
        },
        temporaryReadError,
      )
    : await allowed(p, AbortSignal.timeout(p.timeoutMs));
  if (!devices.every((d) => names.includes(d))) throw Error("device");
  return { p, cfg };
}

route.use("*", async (c, next) => {
  if (c.get("role") !== "admin" || (await policyFor(c.get("scope"))).privacy)
    return c.body(null, 403);
  await next();
});

route.get("/:mcp", async (c) => {
  const scope = c.get("scope"),
    mcp = id.parse(c.req.param("mcp"));
  const p = await connection(scope, mcp);
  const items = await reports
    .find({ scope, mcp, revision: p.revision, expires: { $gt: new Date() } })
    .sort({ running: -1, start: -1 })
    .limit(10)
    .toArray();
  return c.json(
    await Promise.all(
      items.map(async (j) => {
        const {
          key,
          model,
          devices,
          start,
          end,
          minutes,
          status,
          counts,
          gaps,
        } = j;
        const view: LogReport = {
          key,
          model,
          devices,
          start,
          end,
          minutes,
          status,
          counts,
          gaps,
        };
        if (status === "done")
          view.text = await decrypt(j.encrypted, context(j));
        return view;
      }),
    ),
  );
});

route.post("/:mcp", async (c) => {
  const scope = c.get("scope"),
    mcp = id.parse(c.req.param("mcp"));
  const { selected, devices, minutes, question, model, ...opts } =
    request.parse(await c.req.json());
  const watch = minutes > 0;
  if (opts.provider === "demo" && mcp !== "lab") return c.body(null, 403);
  if (
    watch === !!selected.length ||
    new Set(devices).size !== devices.length ||
    selected.some((e) => !devices.includes(e.device)) ||
    (!watch && devices.some((d) => !selected.some((e) => e.device === d)))
  )
    return c.body(null, 400);
  const { cfg } = await access(scope, mcp, devices, opts.revision);
  const provider = await connection(scope, opts.provider);
  if (provider.adapter === "mcp" || provider.revision !== opts.monitorRevision)
    return c.body(null, 400);
  const start = Date.now();
  const job: Job = {
    ...opts,
    scope,
    mcp,
    model,
    devices,
    minutes,
    watch,
    version: cfg.version,
    key: uid(),
    start,
    end: start + minutes * 60000,
    status: watch ? "collecting" : "analyzing",
    counts: devices.map((d) => selected.filter((e) => e.device === d).length),
    gaps: [],
    running: true,
    owner: uid(),
    lease: start + leaseMs,
    expires: new Date(start + 86400000),
    encrypted: "",
  };
  const payload: Payload = {
    question: clean(question),
    selected: selected.map((e) => ({
      ...e,
      summary: clean(e.summary),
      topic: clean(e.topic),
      level: clean(e.level),
    })),
    sources: devices.map(capture),
  };
  job.encrypted = await encrypt(JSON.stringify(payload), context(job));
  await ensureIndexes();
  try {
    await reports.insertOne({ ...job });
  } catch (e) {
    if ((e as { code?: number }).code === 11000) return c.body(null, 409);
    throw e;
  }
  run(job);
  return c.json({ key: job.key }, 202);
});

route.delete("/:mcp/:id", async (c) => {
  const removed = await reports.deleteOne({
    scope: c.get("scope"),
    mcp: id.parse(c.req.param("mcp")),
    key: id.parse(c.req.param("id")),
    status: { $ne: "analyzing" },
  });
  return removed.deletedCount ? c.json({ ok: true }) : c.body(null, 409);
});

function owned(j: Job) {
  return { scope: j.scope, key: j.key, owner: j.owner, running: true };
}
async function finish(j: Job, status: "failed" | "done" | "empty", text = "") {
  const encrypted = text ? await encrypt(text, context(j)) : "";
  await reports.updateOne(owned(j), {
    $set: { status, encrypted, running: false, counts: j.counts, gaps: j.gaps },
  });
}

async function monitor(j: Job, payload: Payload, signal: AbortSignal) {
  const { p, cfg } = await access(j.scope, j.mcp, j.devices, j.revision);
  if (cfg.version !== j.version) throw Error("changed");
  const resolved = await clear(cfg, j.scope, p);
  const streams = new AbortController();
  const stop = AbortSignal.any([signal, streams.signal]);
  const sockets = payload.sources.map(async (source) => {
    while (!stop.aborted && Date.now() < j.end) {
      try {
        await followLogs(
          resolved,
          p,
          source.device,
          (packet) => {
            collect(source, packet, j.start, j.end, Date.now(), clean);
          },
          stop,
        );
      } catch {
        if (stop.aborted) return;
        source.gap = true;
        await Bun.sleep(
          Math.min(cfg.retry * 1000, Math.max(0, j.end - Date.now())),
        );
      }
    }
  });
  try {
    while (Date.now() < j.end) {
      await Bun.sleep(Math.max(0, Math.min(8000, j.end - Date.now())));
      signal.throwIfAborted();
      if (
        (await active(j.scope)).role !== "admin" ||
        (await policyFor(j.scope)).privacy ||
        (await load(j.scope, j.mcp)).cfg.version !== j.version
      )
        throw Error("revoked");
      j.counts = payload.sources.map((s) => s.total);
      j.gaps = payload.sources
        .filter((s) => s.gap || !s.connected)
        .map((s) => s.device);
      const encrypted = await encrypt(JSON.stringify(payload), context(j));
      const saved = await reports.updateOne(owned(j), {
        $set: {
          encrypted,
          counts: j.counts,
          gaps: j.gaps,
          lease: Date.now() + leaseMs,
        },
      });
      if (!saved.matchedCount) throw Error("cancelled");
    }
  } finally {
    streams.abort();
    void Promise.allSettled(sockets);
  }
  j.counts = payload.sources.map((s) => s.total);
  j.gaps = payload.sources
    .filter((s) => s.gap || !s.connected)
    .map((s) => s.device);
}

async function processReport(j: Job) {
  const payload: Payload = JSON.parse(await decrypt(j.encrypted, context(j)));
  if (j.watch) {
    if (j.gaps.length) for (const source of payload.sources) source.gap = true;
    await monitor(
      j,
      payload,
      AbortSignal.timeout(Math.max(0, j.end - Date.now()) + 60000),
    );
    if (!j.counts.some(Boolean)) return finish(j, "empty");
  }
  await access(j.scope, j.mcp, j.devices, j.revision, j.watch ? j : undefined);
  if (
    (await load(j.scope, j.mcp)).cfg.version !== j.version ||
    (await active(j.scope)).role !== "admin" ||
    (await policyFor(j.scope)).privacy
  ) throw Error("changed");
  // Never replay an inference after a crash. It may have incurred a provider charge.
  const claim = await reports.updateOne(owned(j), {
    $set: {
      status: "analyzing",
      lease: Date.now() + 360000,
      encrypted: "",
      counts: j.counts,
      gaps: j.gaps,
    },
  });
  if (!claim.matchedCount) return;
  const result = await analyze(
    j.scope,
    j.provider,
    j.monitorRevision,
    "log-report",
    logInstructions(j.lang),
    evidenceFor(j, payload.sources, payload.selected, payload.question),
    j.model,
    {
      mode: "logs",
      devices: j.devices,
      plan: j.plan,
      signal: AbortSignal.timeout(300000),
    },
  );
  if (
    (await active(j.scope)).role !== "admin" ||
    (await policyFor(j.scope)).privacy
  )
    throw Error("revoked");
  await finish(j, "done", result.text);
}
function run(j: Job) {
  void processReport(j)
    .catch(() => finish(j, "failed"))
    .catch(() => console.error("Log report storage unavailable"));
}

let indexes: Promise<unknown> | undefined;
function ensureIndexes() {
  return (indexes ??= Promise.all([
    reports.createIndex({ expires: 1 }, { expireAfterSeconds: 0 }),
    reports.createIndex(
      { scope: 1, mcp: 1, watch: 1 },
      { unique: true, partialFilterExpression: { running: true } },
    ),
    reports.createIndex({ running: 1, lease: 1 }),
  ]).catch((e) => {
    indexes = undefined;
    throw e;
  }));
}
async function recover() {
  await ensureIndexes();
  const stale = { running: true, lease: { $lte: Date.now() } };
  await reports.updateMany(
    { ...stale, status: "analyzing" },
    { $set: { status: "failed", running: false, encrypted: "" } },
  );
  const j = await reports.findOneAndUpdate(
    { ...stale, status: "collecting", expires: { $gt: new Date() } },
    { $set: { lease: Date.now() + leaseMs, owner: uid() } },
    { returnDocument: "after" },
  );
  if (j) run({ ...j, gaps: j.devices });
}
export function recoverLogReports() {
  setInterval(
    () =>
      void recover().catch(() =>
        console.error("Log report recovery unavailable"),
      ),
    15000,
  ).unref();
}
