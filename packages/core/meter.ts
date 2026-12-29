import { client, entries, entry } from "../db";
import type { Profile } from "./contracts";

// The operator supplies the provider's hard context limit, including image and cached input.
export function estimate(
  p: Pick<Profile, "contextTokens" | "inputPrice" | "outputPrice">,
  input = p.contextTokens,
  output: number | null = 1400,
) {
  if (
    input == null ||
    output == null ||
    p.inputPrice == null ||
    p.outputPrice == null
  )
    return null;
  const cost = input * p.inputPrice + output * p.outputPrice;
  if (![input, output, cost].every((v) => Number.isSafeInteger(v) && v >= 0))
    return null;
  return cost;
}

export async function reserve(
  scope: string,
  limit: number,
  now = new Date(),
  bill?: { attempt: string; cap: number | null; max: number | null },
) {
  const key = now.toISOString().slice(0, 7),
    where = { scope, kind: "monthly", key };
  const hold = bill?.max ?? 0;
  if (!Number.isSafeInteger(hold) || hold < 0) throw Error("cost");
  if (bill?.cap != null && bill.max == null) throw Error("unpriced");
  await entries.updateOne(
    where,
    { $setOnInsert: entry(scope, "monthly", key, { requests: 0, micros: 0 }) },
    { upsert: true },
  );
  await client.withSession((session) =>
    session.withTransaction(async () => {
      const costCheck =
        bill?.cap == null
          ? {}
          : {
              $expr: {
                $and: [
                  { $eq: [{ $ifNull: ["$data.unpriced", 0] }, 0] },
                  {
                    $lte: [
                      { $add: [{ $ifNull: ["$data.micros", 0] }, hold] },
                      bill.cap,
                    ],
                  },
                ],
              },
            };
      const r = await entries.updateOne(
        { ...where, ...costCheck, "data.requests": { $lt: limit } },
        {
          $inc: {
            "data.requests": 1,
            "data.micros": hold,
            "data.unpriced": bill && bill.max == null ? 1 : 0,
          },
        },
        { session },
      );
      if (!r.modifiedCount) throw Error("budget");
      const workspace = scope.split("/")[0];
      const org = (
        await entries.findOne(
          { scope: workspace, kind: "organization", key: "active" },
          { session },
        )
      )?.data;
      if (org) {
        const meter = { scope: workspace, kind: "org-meter", key };
        const updated = await entries.findOneAndUpdate(
          meter,
          {
            $inc: { "data.requests": 1, "data.total": org.cents },
            $setOnInsert: { created: new Date() },
          },
          { session, upsert: true, returnDocument: "after" },
        );
        if (!updated || updated.data.requests > org.limit)
          throw Error("budget");
      }
      if (!bill) return;
      const claimed = await entries.updateOne(
        {
          scope,
          kind: "usage",
          key: bill.attempt,
          "data.month": { $exists: false },
          "data.state": "started",
        },
        { $set: { "data.month": key, "data.hold": bill.max } },
        { session },
      );
      if (!claimed.modifiedCount) throw Error("duplicate");
    }),
  );
}
export async function settle(
  scope: string,
  attempt: string,
  cost: number | null,
  details: Record<string, unknown>,
) {
  await client.withSession((session) =>
    session.withTransaction(async () => {
      const row = await entries.findOneAndUpdate(
        {
          scope,
          kind: "usage",
          key: attempt,
          "data.month": { $exists: true },
          "data.state": "started",
        },
        { $set: { ...details, "data.state": "done", "data.micros": cost } },
        { session, returnDocument: "before" },
      );
      if (!row || cost === null) return;
      const { month, hold } = row.data;
      await entries.updateOne(
        { scope, kind: "monthly", key: month },
        {
          $inc: {
            "data.micros": cost - (hold ?? 0),
            "data.unpriced": hold == null ? -1 : 0,
          },
        },
        { session },
      );
    }),
  );
}
