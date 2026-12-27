const watchdog = setTimeout(() => process.exit(1), 30000);
import { client, db, prisma } from "../packages/db";
import assert from "node:assert/strict";
import { ObjectId, Long } from "mongodb";
import { Queue, Worker } from "bullmq";
const key = crypto.randomUUID();
const created = new Date(),
  counter = 9007199254740993n,
  parts = [{ text: "سلام", nested: { ok: true } }];
const coll = db.collection("probes");
assert.match((await db.command({ buildInfo: 1 })).version, /^9\./);
assert.equal((await db.command({ hello: 1 })).isWritablePrimary, true);
const probe = { key, created, counter, parts };
await prisma.orm.probes.create(probe);
const p = await prisma.orm.probes.where({ key }).first();
assert(p && ObjectId.isValid(String(p.id)));
assert.equal(String(p.counter), String(counter));
assert.equal(p.created.toISOString(), created.toISOString());
assert.deepEqual(p.parts, parts);
await assert.rejects(prisma.orm.probes.create(probe));
await client.withSession(async (session) => {
  for (const commit of [false, true]) {
    session.startTransaction();
    await coll.insertOne(
      { ...probe, counter: Long.fromBigInt(counter), key: key + "tx" },
      { session },
    );
    if (commit) await session.commitTransaction();
    else await session.abortTransaction();
    assert.equal(
      await coll.countDocuments({ key: key + "tx" }),
      Number(commit),
    );
  }
});
await coll.deleteMany({ key: { $in: [key, key + "tx"] } });
await client.close();
console.log("MongoDB/Prisma checks passed");
const connection = { url: process.env.REDIS_URL! };
const q = new Queue("compat-" + key, { connection });
const redis = new Bun.RedisClient(connection.url);
assert.match(String(await redis.send("INFO", [])), /redis_version:8[.]/);
redis.close();
const seen: string[] = [];
let w = new Worker(
  q.name,
  async (j) => {
    seen.push(j.name);
  },
  { connection },
);
await w.waitUntilReady();
await w.close();
for (let i = 0; i < 2; i++) await q.add("once", {}, { jobId: key, delay: 250 });
await q.upsertJobScheduler("repeat", { every: 500 }, { name: "repeat" });
w = new Worker(
  q.name,
  async (j) => {
    seen.push(j.name);
  },
  { connection },
);
await Bun.sleep(2200);
await w.close();
await q.obliterate({ force: true });
await q.close();
assert.equal(seen.filter((x) => x === "once").length, 1);
assert(seen.filter((x) => x === "repeat").length >= 2);
console.log("Redis/BullMQ checks passed");
clearTimeout(watchdog);
