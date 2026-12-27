import { test, expect } from "bun:test";
import {
  entries,
  entry,
  uid,
  get,
  accounts,
  turns,
  events,
} from "../../packages/db";
import { reserve, settle, estimate } from "../../packages/core/meter";
import { launch, publish, tick } from "../../packages/core/automation";
import "../fixture";
test("concurrent cost reservations with one settlement, missing prices and duplicate receipts", async () => {
  const scope = uid(),
    now = new Date(),
    key = now.toISOString().slice(0, 7);
  try {
    const max = estimate({ inputPrice: 1, outputPrice: 2, contextTokens: 200 }),
      cap = 3000;
    expect(max).toBe(3000);
    const ids = [uid(), uid()];
    await entries.insertMany(
      ids.map((id) => entry(scope, "usage", id, { state: "started" })),
    );
    const result = await Promise.allSettled(
      ids.map((attempt) => reserve(scope, 10, now, { cap, attempt, max })),
    );
    expect(result.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const id = ids[result.findIndex((r) => r.status === "fulfilled")];
    await Promise.all([settle(scope, id, 41, {}), settle(scope, id, 41, {})]);
    expect((await get(scope, "monthly", key))?.data.micros).toBe(41);
    await expect(
      reserve(scope, 10, now, { max: null, attempt: uid(), cap }),
    ).rejects.toThrow();
  } finally {
    await entries.deleteMany({ scope });
  }
});
test("orphaned nominal claim recovers once and includes an agent group lease", async () => {
  const login = uid(),
    workspace = uid(),
    scope = workspace + "/" + login,
    key = uid();
  try {
    await accounts.insertOne({
      login,
      workspace,
      role: "operator",
      active: true,
      hash: "!",
      epoch: 0,
    });
    const version = await publish(scope, {
      name: "Daily",
      input: "CPU lab-edge",
      provider: "demo",
      mcp: "lab",
      devices: ["lab-edge"],
    });
    const due = new Date(Date.now() - 20000);
    await entries.insertOne({
      ...entry(scope, "occurrence", key, { version, status: "claimed", due }),
      created: due,
    });
    await tick();
    await expect(launch(scope, version, uid())).rejects.toThrow();
    await tick();
    for (let n = 0; n < 50 && !(await get(scope, "notification", key)); n++)
      await Bun.sleep(100);
    expect(await turns.countDocuments({ scope })).toBe(1);
    expect((await get(scope, "occurrence", key))?.data.status).toBe("started");
    expect((await get(scope, "notification", key))?.data.status).toBe("done");
    expect(
      await entries.countDocuments({
        scope,
        kind: "usage",
        "data.run": key,
        "data.state": "done",
        "data.month": { $exists: true },
      }),
    ).toBe(2);
    expect(
      await entries.countDocuments({
        scope,
        kind: "usage",
        "data.state": "started",
      }),
    ).toBe(0);
  } finally {
    await Promise.all([
      accounts.deleteMany({ workspace }),
      entries.deleteMany({ scope }),
      events.deleteMany({ scope }),
      turns.deleteMany({ scope }),
    ]);
  }
}, 12000);
