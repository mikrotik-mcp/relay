import { z } from "zod";
import { stream } from "hono/streaming";
import type { Context } from "hono";
import { entries } from "../../packages/db";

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

export async function usage(
  c: Context<{ Variables: { scope: string; role: string } }>,
) {
  const { from, to, group, csv } = z
    .strictObject({
      ...range,
      group: z
        .enum(["day", "month", "model", "provider", "agent"])
        .default("day"),
      csv: z.literal("1").optional(),
    })
    .parse(c.req.query());
  const where = { scope: c.get("scope"), kind: "usage", ...dates(from, to) };
  if (csv) {
    c.header("Content-Type", "text/csv; charset=utf-8");
    c.header("Content-Disposition", 'attachment; filename="usage.csv"');
    return stream(c, async (s) => {
      await s.write(
        "UTC,provider,model,agent,input,output,cached,USD,latencyMs,firstMs,audioMs,state\r\n",
      );
      for await (const { created, data: a } of entries
        .find(where)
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
          { $match: where },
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
