import { test, afterAll, beforeAll, expect } from "bun:test";
import {
  accounts,
  entry,
  entries,
  turns,
  events,
  save,
  uid,
} from "../../packages/db";
import {
  classify,
  settings,
  indexDocument,
  retrieve,
  general,
  similarity,
} from "../../packages/core/intelligence";
import { start } from "../../packages/core/runner";
import "../fixture";
const workspace = uid(),
  login = "test",
  scope = workspace + "/" + login;
const prefs = { provider: "demo", revision: "demo1", model: "relay-lab" };
const question = {
  provider: "demo",
  input: "What is WireGuard?",
  mcp: "",
  devices: [],
  voice: false,
  change: false,
  files: [],
  key: uid(),
  parent: "",
};
beforeAll(async () => {
  await accounts.insertOne({
    workspace,
    login,
    role: "admin",
    active: true,
    hash: "!",
    epoch: 0,
  });
  await save(scope, "discovery", "demo", {
    revision: "demo1",
    models: ["quota-fixture"],
  });
});
afterAll(async () => {
  await accounts.deleteMany({ workspace });
  for (const c of [entries, turns, events]) await c.deleteMany({ scope });
});
async function run(input: string) {
  const key = uid(),
    chat = uid();
  await entries.insertOne(
    entry(scope, "chat", chat, { title: "test", titleMode: "manual" }),
  );
  await start(scope, chat, { ...question, key, input });
  for (let i = 0; i < 80; i++) {
    if (await events.findOne({ scope, run: key, "data.type": "end" })) break;
    await Bun.sleep(100);
  }
  const rows = await events
    .find({ scope, run: key })
    .sort({ seq: 1 })
    .toArray();
  expect(rows.filter((r) => r.data.type === "end")).toHaveLength(1);
  expect((await turns.findOne({ scope, key }))?.status).toBe("done");
  return rows.map((r) => r.data);
}
test("routing retries only a rejected first request, with one final stream and separate billing", async () => {
  expect(classify("چرا سرعت کم شده؟")).toBe("complex");
  await save(scope, "intelligence", "settings", {
    simple: { ...prefs, model: "quota-fixture" },
    backup: prefs,
  });
  const rows = await run("hello");
  expect(rows.some((d) => d.model?.startsWith("Fallback"))).toBe(true);
  expect(rows.some((d) => d.type === "text")).toBe(true);
  const bills = await entries
    .find({ scope, kind: "usage", "data.purpose": { $exists: false } })
    .toArray();
  expect(bills.map((r) => r.data.state).sort()).toEqual(["done", "failed"]);
}, 15000);
test("retrieval and equivalent definitions use scoped cache, excluding current state and changes", async () => {
  await save(scope, "intelligence", "settings", { ttl: 5, retrieval: true });
  const prefs = await settings(scope);
  const k = await indexDocument(scope, {
    title: "VPN",
    category: "RouterOS",
    text: "WireGuard tunnel peer interface",
  });
  expect((await retrieve(scope, "تونل وایرگارد", prefs))[0].key).toBe(k);
  expect(await retrieve(workspace + "/other", "WireGuard", prefs)).toEqual([]);
  expect(general({ ...question, input: "Explain my current traffic" })).toBe(
    false,
  );
  expect(general({ ...question, change: true })).toBe(false);
  expect(similarity("What is WireGuard?", "Define wireguard")).toBeCloseTo(1);
  const r = await run(question.input);
  expect(r.some((d) => d.model?.startsWith("Sources"))).toBe(true);
  const second = await run("Define WireGuard");
  expect(second.some((d) => d.model?.startsWith("Cache"))).toBe(true);
  expect(second.some((d) => d.type === "usage")).toBe(false);
  await entries.deleteOne({ scope, kind: "knowledge", key: k });
  expect(
    (await run(question.input)).some((d) => d.model?.startsWith("Cache")),
  ).toBe(false);
}, 18000);
