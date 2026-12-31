import { test, afterAll, beforeAll, expect } from "bun:test";
import {
  accounts,
  entry,
  entries,
  turns,
  events,
  get,
  uid,
} from "../../packages/db";
import {
  saveFlow,
  graph,
  preview,
  workflowTick,
  enqueue,
  type Workflow,
} from "../../packages/core/workflow";
import { publish } from "../../packages/core/automation";
import { applyOperation } from "../../packages/core/operations";
import { recordSample } from "../../packages/core/collector";
import { stats } from "../fixture";
const workspace = uid(),
  login = "tester",
  scope = workspace + "/" + login;
const f: Workflow = {
  name: "Watch",
  revision: "demo1",
  device: "lab-edge",
  mcp: "lab",
  start: "cpu",
  enabled: false,
  trigger: "manual",
  when: "60",
  tz: "UTC",
  missed: "skip",
  nodes: [
    {
      key: "cpu",
      kind: "if",
      field: "cpu",
      op: ">",
      value: 15,
      x: 0,
      y: 0,
      next: "warn",
    },
    { key: "warn", kind: "notice", x: 1, y: 0, text: "Busy" },
  ],
};
beforeAll(async () => {
  await accounts.insertOne({
    workspace,
    login,
    active: true,
    role: "admin",
    hash: "!",
    epoch: 0,
  });
});
afterAll(async () => {
  await accounts.deleteMany({ workspace });
  for (const c of [entries, turns, events]) await c.deleteMany({ scope });
  await entries.deleteMany({
    scope: "system",
    kind: "lock",
    "data.scope": scope,
  });
});
test("reject cycles, distinguish unavailable, coalesce concurrent alert dispatch", async () => {
  expect(() =>
    graph({ ...f, nodes: [f.nodes[0], { ...f.nodes[1], next: "cpu" }] }),
  ).toThrow("cycle");
  expect((await preview(scope, f)).status).toBe("missing");
  await recordSample(scope, "lab", "demo1", f.device, {
    at: Date.now(),
    id: uid(),
    source: "manual",
    values: { cpu: 17 },
    omitted: 2,
    times: {},
    errors: [],
  });
  expect((await preview(scope, f)).actions[0].matches).toBe(true);
  const partial = await preview(scope, {
    ...f,
    nodes: f.nodes.map(n => n.kind === "if" ? { ...n, field: "rx" } : n),
  });
  expect(partial.status).toBe("missing");
  expect(partial.actions).toMatchObject([{ missing: "rx", omitted: 2 }]);
  const flow = await saveFlow(scope, { ...f, enabled: true, trigger: "open" });
  const now = new Date(Date.now() + 20);
  await entries.insertOne(
    entry(scope, "metric-alert", uid(), {
      mcp: f.mcp,
      revision: f.revision,
      device: f.device,
      at: +now,
      state: "open",
      values: { cpu: 20 },
      sample: uid(),
    }),
  );
  await Promise.all([workflowTick(now), workflowTick(now)]);
  await workflowTick(now);
  expect(
    await entries.countDocuments({
      scope,
      kind: "workflow-run",
      "data.flow": flow.key,
      "data.status": "done",
    }),
  ).toBe(1);
  expect(
    await entries.countDocuments({
      scope,
      kind: "notification",
      "data.flow": flow.key,
    }),
  ).toBe(1);
  const job = await saveFlow(scope, {
    ...f,
    enabled: true,
    trigger: "interval",
  });
  const later = new Date(+now + 140000);
  await workflowTick(later);
  expect(
    await entries.countDocuments({
      scope,
      kind: "workflow-run",
      "data.flow": job.key,
      "data.status": "skipped",
    }),
  ).toBe(1);
  await saveFlow(
    scope,
    { ...f, enabled: true, trigger: "interval", missed: "latest" },
    job.key,
    job.version,
  );
  await workflowTick(later);
  expect(
    await entries.countDocuments({
      scope,
      kind: "workflow-run",
      "data.flow": job.key,
      "data.status": "done",
    }),
  ).toBe(1);
  await expect(enqueue(scope, job.key, job.version)).rejects.toThrow(
    "conflict",
  );
});
test("two agents complete before notifying and a remediation stops at review", async () => {
  const versions = await Promise.all(
    ["a", "b"].map((name) =>
      publish(scope, {
        name,
        input: "CPU lab-edge",
        provider: "demo",
        mcp: "lab",
        devices: [f.device],
        operations: ["get_system_resources"],
      }),
    ),
  );
  const team = await saveFlow(scope, {
    ...f,
    nodes: [
      { key: "cpu", kind: "team", versions, x: 0, y: 0, next: "warn" },
      f.nodes[1],
    ],
  });
  const key = (await enqueue(scope, team.key, team.version))!;
  const read = async () => (await get(scope, "workflow-run", key))!.data;
  await workflowTick();
  expect((await read()).status).toBe("waiting");
  for (let i = 0; i < 60 && (await read()).status === "waiting"; i++) {
    await Bun.sleep(100);
    await workflowTick();
  }
  expect((await read()).status).toBe("done");
  expect(await turns.countDocuments({ scope, status: "done" })).toBe(2);
  const repair = await saveFlow(scope, {
    ...f,
    nodes: [
      { key: "cpu", x: 0, y: 0, kind: "review", identity: "demo-" + uid() },
    ],
  });
  const writes = stats.writes;
  const k = await enqueue(scope, repair.key, repair.version);
  await workflowTick();
  expect(stats.writes).toBe(writes);
  const r = (await get(scope, "workflow-run", k!))!.data;
  expect(r.status).toBe("review");
  const op = r.actions[0].operation;
  const decide = async (action: string) =>
    applyOperation(scope, op, {
      action,
      token: (await get(scope, "operation", op))!.data.token,
    });
  expect(await decide("prepare")).toBe("prepared");
  expect(await decide("rollback")).toBe("rolled_back");
}, 20000);
