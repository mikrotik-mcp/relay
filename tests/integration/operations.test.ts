import { incidents } from "../../packages/core/incidents";
import { save } from "../../packages/db";
import { test, expect, beforeAll, afterAll } from "bun:test";
import { entries, accounts, get, uid } from "../../packages/db";
import {
  applyOperation,
  proposeOperation,
} from "../../packages/core/operations";
import { stats } from "../fixture";
const workspace = uid(),
  owner = workspace + "/alice",
  other = workspace + "/bob";
const spec = {
  mcp: "lab",
  reason: "Change reviewed",
  kind: "safe",
  targets: [{ device: "lab-edge", name: "new-" + uid() }],
};
beforeAll(async () => {
  await accounts.insertMany(
    ["alice", "bob"].map((login) => ({
      login,
      workspace,
      role: "admin",
      active: true,
      hash: "!",
      epoch: 0,
    })),
  );
});
afterAll(async () => {
  await accounts.deleteMany({ workspace });
  await entries.deleteMany({ scope: { $in: [owner, other] } });
  await entries.deleteMany({
    scope: "system",
    kind: "lock",
    "data.scope": { $in: [owner, other] },
  });
});
async function read(key: string, scope = owner) {
  return (await get(scope, "operation", key))!.data;
}
async function act(key: string, action: string, scope = owner) {
  return applyOperation(scope, key, {
    action,
    token: (await read(key, scope)).token,
  });
}
test("exclusive SSH lock spans users and prevents inheritance and replay", async () => {
  const k = await proposeOperation(owner, spec),
    rival = await proposeOperation(other, spec);
  const { token } = await read(k);
  expect(await act(k, "prepare")).toBe("prepared");
  await expect(
    applyOperation(owner, k, { token, action: "prepare" }),
  ).rejects.toThrow();
  await expect(
    applyOperation(other, k, {
      token: (await read(k)).token,
      action: "commit",
    }),
  ).rejects.toThrow();
  expect(await act(rival, "prepare", other)).toBe("failed");
  await expect(proposeOperation(other, spec)).rejects.toThrow();
  await entries.updateOne(
    { scope: owner, key: k, kind: "operation" },
    { $set: { "data.expires": Date.now() - 1 } },
  );
  await expect(act(k, "commit")).rejects.toThrow();
  expect(await act(k, "rollback")).toBe("rolled_back");
  const next = await proposeOperation(other, spec);
  expect(await act(next, "prepare", other)).toBe("prepared");
  expect(await act(next, "commit", other)).toBe("verified");
}, 20000);
test("MCP audit binds explicit targets, verifies creation, run and removal", async () => {
  const body = {
    ...spec,
    kind: "audit",
    targets: [{ device: "lab-west" }],
    auditor: "firewall_audit",
    cron: "0 8 * * 1-5",
  };
  await expect(
    proposeOperation(owner, { ...body, targets: [] }),
  ).rejects.toThrow();
  const k = await proposeOperation(owner, body);
  expect(await act(k, "prepare")).toBe("scheduled");
  expect(await act(k, "run")).toBe("scheduled");
  expect(await act(k, "remove")).toBe("removed");
}, 15000);
test("fleet preparation requires explicit consent and retains device evidence for partial commit", async () => {
  const body = {
    ...spec,
    kind: "fleet",
    targets: [
      { device: "lab-edge", name: "a-" + uid() },
      { device: "lab-west", name: "b-" + uid() },
    ],
  };
  await expect(
    proposeOperation(owner, { ...body, command: "unsafe" }),
  ).rejects.toThrow();
  const k = await proposeOperation(owner, body);
  await expect(act(k, "commit")).rejects.toThrow();
  expect(await act(k, "prepare")).toBe("prepared");
  try {
    stats.partial = true;
    expect(await act(k, "commit")).toBe("partial");
  } finally {
    stats.partial = false;
  }
  const data = await read(k);
  expect(data.results[0].value).toBe(body.targets[0].name);
  expect(data.results[1].value).toBe(data.before[1].value);
  await expect(act(k, "commit")).rejects.toThrow();
}, 20000);

test("incident search is opt-in and strips unscoped event fields", async () => {
  const q = { mcp: "lab", device: "lab-edge", query: "identity" };
  await expect(incidents(owner, q)).rejects.toThrow();
  await save(workspace, "policy", "active", { memory: true });
  try {
    const history = await incidents(owner, q);
    expect(history[0].tool).toBe("get_system_identity");
    expect(JSON.stringify(history)).not.toContain("sensitive");
    await expect(
      incidents(owner, { ...q, device: "lab-west" }),
    ).rejects.toThrow();
  } finally {
    await entries.deleteMany({ scope: workspace });
  }
});

test("MCP notes require consent, permissions and exact device scope", async () => {
  const { deviceMemory } = await import("../../packages/core/chat-memory");
  const target = { mcp: "lab", revision: "demo1", device: "lab-edge" };
  const note = { kind: "fact", content: "دستگاه آزمایش\nMain rack" };
  const request = { ...target, action: "save", note, confirmed: true };
  const writes = () =>
    stats.calls.filter((x) => x === "memory_remember").length;
  const before = writes();
  await save(workspace, "policy", "active", { memory: false });
  await expect(deviceMemory(owner, request)).rejects.toThrow();
  await save(workspace, "policy", "active", { memory: true });
  try {
    for (const invalid of [
      { confirmed: false },
      { device: "lab-west" },
      { revision: "old" },
      { run: "unknown" },
      { note: { ...note, content: "password=hidden" } },
    ]) {
      await expect(
        deviceMemory(owner, { ...request, ...invalid }),
      ).rejects.toThrow();
    }
    expect(writes()).toBe(before);
    expect(await deviceMemory(owner, { ...target, action: "review" })).toEqual({
      items: [],
    });
    expect(await deviceMemory(owner, request)).toMatchObject({
      ...target,
      id: 1,
    });
    expect(writes()).toBe(before + 1);
  } finally {
    await entries.deleteOne({
      scope: workspace,
      kind: "policy",
      key: "active",
    });
  }
});
