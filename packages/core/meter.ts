import { entries, entry } from "../db";
export async function reserve(scope: string, limit: number, now = new Date()) {
  const key = now.toISOString().slice(0, 7);
  const where = { scope, kind: "monthly", key };
  await entries.updateOne(
    where,
    { $setOnInsert: entry(scope, "monthly", key, { requests: 0 }) },
    { upsert: true },
  );
  const r = await entries.updateOne(
    { ...where, "data.requests": { $lt: limit } },
    { $inc: { "data.requests": 1 } },
  );
  if (!r.modifiedCount) throw Error("budget");
}
