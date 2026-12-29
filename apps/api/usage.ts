import { z } from "zod";
import { stream } from "hono/streaming";
import type { Context } from "hono";
import { entries, turns } from "../../packages/db";

export const range = {
  from: z.iso.date().or(z.literal("")).default(""),
  to: z.iso.date().or(z.literal("")).default(""),
};
export function dates(from: string, to: string) {
  if (from && to && to < from) throw Error("dates");
  return from || to
    ? {
        created: {
          ...(from ? { $gte: new Date(from) } : {}),
          ...(to ? { $lt: new Date(Date.parse(to) + 86400000) } : {}),
        },
      }
    : {};
}

export const usageAgent = z.string().max(128).default("");
export function agentFilter(agent: string) {
  if (!agent) return {};
  return { "data.agent": agent === "direct" ? { $in: [null, ""] } : agent };
}

const day = {
  $dateToString: { date: "$created", format: "%Y-%m-%d", timezone: "UTC" },
};
const field = (path: string) => ({ $ifNull: ["$data." + path, ""] });
const reported = (path: string) => ({
  $sum: { $cond: [{ $isNumber: "$data." + path }, 1, 0] },
});
function metrics(_id: unknown) {
  return {
    $group: {
      _id,
      n: { $sum: 1 },
      cost: { $sum: "$data.micros" },
      priced: reported("micros"),
      input: { $sum: "$data.input" },
      output: { $sum: "$data.output" },
      measured: reported("input"),
      generated: reported("output"),
      writes: { $sum: "$data.cacheWrite" },
      writeReports: reported("cacheWrite"),
      cached: { $sum: "$data.cached" },
      cacheReports: reported("cached"),
      cacheInput: {
        $sum: { $cond: [{ $isNumber: "$data.cached" }, "$data.input", 0] },
      },
      audioMs: { $sum: "$data.audioMs" },
      completed: { $sum: { $cond: [{ $eq: ["$data.state", "done"] }, 1, 0] } },
    },
  };
}

export async function usage(
  c: Context<{ Variables: { scope: string; role: string } }>,
) {
  const { from, to, group, csv, agent } = z
    .strictObject({
      ...range,
      agent: usageAgent,
      group: z
        .enum(["day", "month", "model", "provider", "agent", "dashboard"])
        .default("day"),
      csv: z.literal("1").optional(),
    })
    .parse(c.req.query());
  const where = { scope: c.get("scope"), kind: "usage", ...dates(from, to) };
  const selected = { ...where, ...agentFilter(agent) };
  if (csv) {
    c.header("Content-Type", "text/csv; charset=utf-8");
    c.header("Content-Disposition", 'attachment; filename="usage.csv"');
    return stream(c, async (s) => {
      await s.write(
        "UTC,provider,model,agent,input,output,cached,USD,latencyMs,firstMs,audioMs,state\r\n",
      );
      for await (const { created, data: a } of entries
        .find(selected)
        .sort({ created: -1 })
        .maxTimeMS(30000)) {
        if (s.aborted) break;
        const safe = (v?: string) => v?.replace(/[^\w.]/g, "_");
        await s.write(
          [
            created.toISOString(),
            safe(a.provider),
            safe(a.model),
            safe(a.agent),
            a.input,
            a.output,
            a.cached,
            a.micros == null ? "" : a.micros / 1e6,
            a.ms,
            a.first,
            a.audioMs,
            safe(a.state),
          ].join(",") + "\r\n",
        );
      }
    });
  }
  if (group === "dashboard") {
    // All panels cover the same records, independent of the history cursor.
    const [report] = await entries
      .aggregate(
        [
          { $match: where },
          {
            $facet: {
              agents: [{ $group: { _id: field("agent") } }],
              ...Object.fromEntries(
                Object.entries({
                  daily: { day, provider: field("provider") },
                  model: field("model"),
                  agent: field("agent"),
                  skill: field("context.skill"),
                }).map(([key, id]) => [
                  key,
                  [{ $match: agentFilter(agent) }, metrics(id)],
                ]),
              ),
              sessions: [
                {
                  $match: {
                    ...agentFilter(agent),
                    "data.chat": { $type: "string", $ne: "" },
                  },
                },
                { $group: { _id: "$data.chat" } },
                { $count: "n" },
              ],
            },
          },
        ],
        { maxTimeMS: 10000 },
      )
      .toArray();
    const [messages] = await turns
      .aggregate(
        [
          {
            $match: {
              scope: where.scope,
              ...dates(from, to),
              ...(agent
                ? { "config.agent": agentFilter(agent)["data.agent"] }
                : {}),
            },
          },
          {
            $group: {
              _id: null,
              user: { $sum: 1 },
              assistant: {
                $sum: { $cond: [{ $eq: ["$status", "done"] }, 1, 0] },
              },
            },
          },
        ],
        { maxTimeMS: 3000 },
      )
      .toArray();
    const ids = report.agents
      .map((r: { _id: string }) => r._id)
      .filter(Boolean);
    const versions = ids.length
      ? await entries
          .find(
            { scope: where.scope, kind: "version", key: { $in: ids } },
            { projection: { key: 1, "data.name": 1 }, maxTimeMS: 3000 },
          )
          .toArray()
      : [];
    return c.json({
      ...report,
      user: messages?.user ?? 0,
      assistant: messages?.assistant ?? 0,
      sessions: report.sessions[0]?.n ?? 0,
      agents: ids.map((id: string) => [
        id,
        versions.find((v) => v.key === id)?.data.name ?? id,
      ]),
    });
  }
  const bucket =
    group === "day" || group === "month"
      ? {
          $dateToString: {
            date: "$created",
            format: group === "day" ? "%Y-%m-%d" : "%Y-%m",
            timezone: "UTC",
          },
        }
      : { $ifNull: ["$data." + group, ""] };
  return c.json(
    await entries
      .aggregate(
        [
          { $match: selected },
          {
            $group: {
              _id: bucket,
              n: { $sum: 1 },
              cost: { $sum: "$data.micros" },
              unknown: {
                $sum: { $cond: [{ $isNumber: "$data.micros" }, 0, 1] },
              },
              audioMs: { $sum: "$data.audioMs" },
            },
          },
          { $sort: { _id: -1 } },
        ],
        { maxTimeMS: 10000 },
      )
      .toArray(),
  );
}
