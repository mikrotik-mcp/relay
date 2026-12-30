import { accounts, db, entries, entry, get, uid } from "../db";
import { connection } from "./security";
import { connectForRead } from "./mcp";
import {
  sampleTools,
  measure,
  hour,
  retention,
  type Sample,
  type SampleTool,
} from "./history";
import { z } from "zod";
import { alias, id } from "./contracts";
import { evaluateAlerts } from "./alerts";

export const watchSpec = z.strictObject({
  minutes: z.union([z.literal(0), z.literal(5), z.literal(15), z.literal(60)]),
  devices: z.array(alias).max(8),
  revision: id,
});
type Watch = z.infer<typeof watchSpec>;
export async function allowed(
  scope: string,
  key: string,
  revision: string,
  devices: string[],
) {
  const p = await connection(scope, key);
  if (
    p.adapter !== "mcp" ||
    p.revision !== revision ||
    !devices.every((d) => p.devices.includes(d))
  )
    throw Error("scope");
  return p;
}

export async function configureWatch(scope: string, key: string, spec: Watch) {
  await allowed(scope, key, spec.revision, spec.devices);
  const devices = [...new Set(spec.devices)];
  if (spec.minutes && !devices.length) throw Error("devices");
  const data = { ...spec, devices, version: uid(), due: Date.now() };
  await entries.updateOne(
    { scope, kind: "collector", key },
    { $set: { data }, $setOnInsert: { created: new Date() } },
    { upsert: true },
  );
  await entries.insertOne(
    entry(scope, "audit", uid(), {
      action: "watch",
      mcp: key,
      minutes: spec.minutes,
      devices,
    }),
  );
}

async function checkWatch(scope: string, key: string, version: string) {
  const [workspace, login] = scope.split("/");
  const [account, watch] = await Promise.all([
    accounts.findOne(
      { workspace, login, active: true, role: "admin" },
      { projection: { _id: 1 } },
    ),
    get(scope, "collector", key),
  ]);
  if (!account || !watch?.data.minutes || watch.data.version !== version)
    throw Error("revoked");
}

const buckets = db.collection<{
  scope: string;
  kind: string;
  key: string;
  created: Date;
  data: { device: string; revision: string; mcp: string; samples: Sample[] };
}>("entries");
export async function recordSample(
  scope: string,
  mcp: string,
  revision: string,
  device: string,
  sample: Sample,
  kind: "metric-hour" | "studio-hour" = "metric-hour",
) {
  const slot = Math.floor(sample.at / hour);
  const key = [mcp, revision, device, slot].join("/");
  // A per-device hourly bucket keeps the existing scope/kind/date index useful.
  await buckets.updateOne(
    { scope, kind, key },
    {
      $setOnInsert: {
        created: new Date(slot * hour),
        "data.device": device,
        "data.revision": revision,
        "data.mcp": mcp,
      },
      $push: { "data.samples": { $each: [sample], $slice: -180 } },
    },
    { upsert: true },
  );
}

export async function history(
  scope: string,
  mcp: string,
  revision: string,
  device: string,
  start: number,
  end: number,
  flows: boolean | string = true,
  dashboardTool?: SampleTool,
) {
  await allowed(scope, mcp, revision, [device]);
  const from = Math.max(start, Date.now() - retention);
  const result: Sample[] = [];
  const cursor = buckets
    .find(
      {
        scope,
        kind: dashboardTool
          ? { $in: ["metric-hour", "studio-hour"] }
          : "metric-hour",
        "data.mcp": mcp,
        "data.device": device,
        "data.revision": revision,
        created: {
          $gte: new Date(Math.floor(from / hour) * hour),
          $lte: new Date(end),
        },
      },
      {
        projection: flows
          ? { "data.samples": 1, kind: 1 }
          : { "data.samples.flows": 0, "data.samples.ports": 0 },
      },
    )
    .sort({ created: 1 });
  for await (const row of cursor) {
    for (const s of row.data.samples)
      if (s.at >= from && s.at <= end) {
        // A targeted dashboard read is not a full network sample.
        if (
          row.kind === "studio-hour" &&
          (!dashboardTool ||
            !(dashboardTool in s.times || s.errors.includes(dashboardTool)))
        )
          continue;
        if (typeof flows === "string")
          s.flows = s.flows?.filter((row) => row.name === flows);
        result.push(s);
      }
  }
  return result.sort((a, b) => a.at - b.at);
}

export async function capture(
  scope: string,
  mcp: string,
  revision: string,
  device: string,
  version?: string,
) {
  const p = await allowed(scope, mcp, revision, [device]);
  if (version) await checkWatch(scope, mcp, version);
  const at = Date.now(),
    key = mcp + "/" + device;
  const guard = { scope, kind: "sampling", key };
  const sample: Sample = {
    at,
    id: uid(),
    source: version ? "watch" : "manual",
    values: {},
    errors: [],
    times: {},
  };
  // Serialize manual and worker reads even across web replicas. Expire leases after a crash.
  try {
    await entries.updateOne(
      { ...guard, "data.until": { $not: { $gt: at } } },
      {
        $setOnInsert: { created: new Date(at) },
        $set: { data: { id: sample.id, until: at + 90000 } },
      },
      { upsert: true },
    );
  } catch (e) {
    if ((e as { code?: number }).code === 11000) return null;
    throw e;
  }
  try {
    const signal = AbortSignal.timeout(70000);
    const session = await connectForRead(p, signal).catch(() => null);
    try {
      for (const tool of sampleTools) {
        if (!session || signal.aborted) {
          sample.errors.push(tool);
          continue;
        }
        if (version) await checkWatch(scope, mcp, version);
        await allowed(scope, mcp, revision, [device]);
        try {
          const reading = await session.observe(tool, device, true);
          if (reading.ports) sample.ports = reading.ports;
          if (measure(sample, reading))
            sample.times[tool] = Date.parse(reading.at);
          else sample.errors.push(tool);
        } catch {
          sample.errors.push(tool);
        }
      }
    } finally {
      await session?.close().catch(() => {});
    }
    await allowed(scope, mcp, revision, [device]);
    if (version) await checkWatch(scope, mcp, version);
    sample.finished = Date.now();
    await recordSample(scope, mcp, revision, device, sample);
    await evaluateAlerts(scope, mcp, revision, device, () =>
      history(scope, mcp, revision, device, at - 24 * hour, at, false),
    );
    return sample;
  } finally {
    await entries.updateOne(
      { ...guard, "data.id": sample.id },
      { $set: { "data.until": at + 20000 } },
    );
  }
}

export async function sampleDue(now = Date.now(), onlyScope?: string) {
  const jobs = await entries
    .find({
      ...(onlyScope ? { scope: onlyScope } : {}),
      kind: "collector",
      "data.minutes": { $gt: 0 },
      "data.due": { $lte: now },
    })
    .sort({ "data.due": 1 })
    .limit(12)
    .toArray();
  for (const { scope, key, data, _id } of jobs) {
    const spec = watchSpec.parse({
      minutes: data.minutes,
      devices: data.devices,
      revision: data.revision,
    });
    const claimed = await entries.updateOne(
      { _id, "data.version": data.version, "data.due": data.due },
      { $set: { "data.due": Date.now() + spec.minutes * 60000 } },
    );
    if (!claimed.modifiedCount) continue;
    try {
      await checkWatch(scope, key, data.version);
      await allowed(scope, key, spec.revision, spec.devices);
      for (let i = 0; i < spec.devices.length; i += 3) {
        await Promise.all(
          spec.devices
            .slice(i, i + 3)
            .map((d) => capture(scope, key, spec.revision, d, data.version)),
        );
      }
    } catch {
      await entries.updateOne(
        { _id, "data.version": data.version },
        { $set: { "data.minutes": 0, "data.stopped": true } },
      );
    }
  }
}

export async function expireSamples(now = Date.now(), onlyScope?: string) {
  return entries.deleteMany({
    ...(onlyScope ? { scope: onlyScope } : {}),
    kind: { $in: ["metric-hour", "studio-hour", "studio-reading"] },
    created: { $lt: new Date(now - retention - hour) },
  });
}
