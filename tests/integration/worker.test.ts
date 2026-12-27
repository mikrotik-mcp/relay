import { test, expect } from "bun:test";
import {
  accounts,
  schedules,
  entries,
  turns,
  uid,
  events,
} from "../../packages/db";
import { publish } from "../../packages/core/automation";
test("scheduled reports survive Bun worker replacement", async () => {
  if (process.env.DEMO !== "true") throw Error("Demo only");
  const workspace = uid(),
    login = uid(),
    scope = workspace + "/" + login,
    key = uid();
  const spawn = () =>
    Bun.spawn([process.execPath, "apps/worker/index.ts"], { stdout: "ignore" });
  let worker = spawn();
  try {
    await accounts.insertOne({
      workspace,
      login,
      role: "operator",
      epoch: 0,
      active: true,
      hash: "!",
    });
    const version = await publish(scope, {
      name: "Health",
      input: "CPU lab-edge",
      devices: ["lab-edge"],
      provider: "demo",
      mcp: "lab",
    });
    const due = new Date(Date.now() + 3000);
    await schedules.insertOne({
      scope,
      key,
      active: true,
      due,
      data: {
        version,
        kind: "once",
        when: due.toISOString(),
        tz: "Asia/Tehran",
      },
    });
    await Bun.sleep(1400);
    worker.kill();
    await worker.exited;
    worker = spawn();
    for (
      let i = 0;
      i < 35 && !(await turns.findOne({ scope, status: "done" }));
      i++
    )
      await Bun.sleep(500);
    expect(await turns.countDocuments({ scope })).toBe(1);
    expect((await turns.findOne({ scope }))?.output).toContain("17%");
    expect(await entries.countDocuments({ scope, kind: "occurrence" })).toBe(1);
  } finally {
    worker.kill();
    await worker.exited;
    await schedules.deleteMany({ scope });
    await turns.deleteMany({ scope });
    await entries.deleteMany({ scope });
    await events.deleteMany({ scope });
    await accounts.deleteMany({ workspace });
  }
}, 30000);
