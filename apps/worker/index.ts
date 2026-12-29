import { Worker, Queue } from "bullmq";
import { tick } from "../../packages/core/automation";
import { workflowTick } from "../../packages/core/workflow";
import { deliverTick } from "../../packages/core/integrations";
import { sampleDue, expireSamples } from "../../packages/core/collector";
import { diagnoseNext } from "../../packages/core/watcher";
import { client } from "../../packages/db";
const connection = { url: process.env.REDIS_URL! };
const heartbeat = new Bun.RedisClient(connection.url);
const name = "relay-reports";
let collecting: Promise<void> | undefined;
let flows: Promise<void> | undefined;
let sending: Promise<void> | undefined;
let diagnosing: Promise<void> | undefined;
let cleanup = 0;
const monitor = setInterval(() => {
  sending ??= deliverTick()
    .catch(() => console.error("Integration delivery failed"))
    .finally(() => {
      sending = undefined;
    });
  flows ??= workflowTick()
    .catch(() => console.error("Workflow check failed"))
    .finally(() => {
      flows = undefined;
    });
  diagnosing ??= diagnoseNext()
    .catch(() => console.error("Alert analysis unavailable"))
    .finally(() => {
      diagnosing = undefined;
    });
  if (collecting) return;
  collecting = (async () => {
    if (Date.now() >= cleanup) {
      await expireSamples();
      cleanup = Date.now() + 3600000;
    }
    await sampleDue();
  })()
    .catch(() => console.error("Metric collection failed"))
    .finally(() => {
      collecting = undefined;
    });
}, 15000);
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
    await heartbeat.send("SET", [
      "relay:heartbeat",
      String(Date.now()),
      "EX",
      "120",
    ]);
    await Bun.write("/tmp/relay-tick", String(Date.now()));
  },
  { connection, concurrency: 1 },
);
worker.on("failed", () => console.error("Report tick failed"));
await worker.waitUntilReady();
console.log("Report worker ready");
process.on("SIGTERM", async () => {
  clearInterval(monitor);
  await worker.close();
  await collecting;
  await flows;
  await sending;
  await diagnosing;
  heartbeat.close();
  await queue.close();
  await client.close();
  process.exit();
});
