import { diagnoseNext } from "../../packages/core/watcher";
import { test, expect, afterAll, beforeAll } from "bun:test";
import { Hono } from "hono";
import { metrics } from "../../apps/api/history";
import { recordSample } from "../../packages/core/collector";
import { evaluateAlerts } from "../../packages/core/alerts";
import type { Sample } from "../../packages/core/history";
import { entries, accounts, uid } from "../../packages/db";
import { stats } from "../fixture";
const workspace = uid(),
  scope = workspace + "/alice",
  revision = "demo1",
  device = "lab-edge";
beforeAll(async () => {
  await accounts.insertOne({
    workspace,
    login: "alice",
    active: true,
    role: "admin",
    epoch: 0,
    hash: "!",
  });
});
afterAll(async () => {
  await entries.deleteMany({ scope });
  await accounts.deleteMany({ workspace });
});
test("only incident transitions notify, watches can pause and analysis never calls routers", async () => {
  const app = new Hono<{ Variables: { scope: string; role: string } }>();
  app.use("*", async (c, next) => {
    c.set("scope", scope);
    c.set("role", c.req.header("user") ?? "admin");
    await next();
  });
  app.route("/", metrics);
  const writes = stats.writes;
  const post = (path: string, data: object, method = "POST", user = "admin") =>
    app.request("/lab/" + path, {
      method,
      headers: { "content-type": "application/json", user },
      body: JSON.stringify({ revision, device, ...data }),
    });
  const spec = {
    watcher: { provider: "demo", priceRevision: revision, lang: "en" },
    match: "all",
    repeat: 2,
    conditions: [{ field: "cpu", op: "above", value: 80 }],
  };
  expect((await post("rule", spec, "POST", "viewer")).status).toBe(403);
  const { key } = await (await post("rule", spec)).json();
  const now = Date.now() - 200000;
  const rows: Sample[] = [];
  async function emit(cpu?: number) {
    const s: Sample = {
      id: uid(),
      at: now + rows.length * 1000,
      source: "manual",
      times: {},
      errors: [],
      values: { cpu, memory: 5, portsUp: 3 },
    };
    rows.push(s);
    await recordSample(scope, "lab", revision, device, s);
    await evaluateAlerts(scope, "lab", revision, device, async () => rows);
  }
  const count = () => entries.countDocuments({ scope, kind: "metric-alert" });
  await emit(91);
  expect(await count()).toBe(0);
  await emit(92);
  await Promise.all([diagnoseNext(scope), diagnoseNext(scope)]);
  expect(
    await entries.countDocuments({
      scope,
      kind: "metric-alert",
      "data.analysis": "done",
    }),
  ).toBe(1);
  await emit(90);
  await emit();
  expect(await count()).toBe(1);
  await emit(0);
  expect(await count()).toBe(2);
  expect((await post("rule", { action: "pause", key }, "PUT")).ok).toBe(true);
  await emit(91);
  await emit(92);
  expect(await count()).toBe(2);
  const status = await (await app.request("/lab/health?revision=demo1")).json();
  expect(status.alerts.map((a: { state: string }) => a.state).sort()).toEqual([
    "open",
    "recovered",
  ]);
  expect(status.covered).toBe(1);
  const result = await post("diagnose", {
    provider: "demo",
    priceRevision: revision,
    sample: rows.at(-1)!.id,
    lang: "en",
  });
  expect(result.status).toBe(200);
  expect((await result.json()).text).toBeTruthy();
  expect(
    await entries.countDocuments({
      scope,
      kind: "usage",
      "data.state": "done",
    }),
  ).toBe(2);
  expect(stats.writes).toBe(writes);
});
