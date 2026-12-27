import { Worker, Queue } from "bullmq";
import { tick } from "../../packages/core/automation";
import { client } from "../../packages/db";
const connection = { url: process.env.REDIS_URL! };
const name = "relay-reports";
const queue = new Queue(name, { connection });
await queue.upsertJobScheduler(
  "clock",
  { every: 5000 },
  { name: "tick", opts: { removeOnComplete: 20, removeOnFail: 100 } },
);
const worker = new Worker(
  name,
  async () => {
    await tick();
    await Bun.write("/tmp/relay-tick", String(Date.now()));
  },
  { connection, concurrency: 1 },
);
worker.on("failed", () => console.error("Report tick failed"));
await worker.waitUntilReady();
console.log("Report worker ready");
process.on("SIGTERM", async () => {
  await worker.close();
  await queue.close();
  await client.close();
  process.exit();
});
