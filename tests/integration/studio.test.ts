import { test, expect, afterAll, beforeAll, spyOn } from "bun:test";
import { Hono } from "hono";
import { studio } from "../../apps/api/studio";
import { entries, accounts, uid, save, turns, events } from "../../packages/db";
import { acceptPlanRun, publish } from "../../packages/core/automation";
import { stats } from "../fixture";
import { history } from "../../packages/core/collector";
import {
  attach,
  planKey,
  localProfile,
} from "../../packages/core/subscription";
import { analyze } from "../../packages/core/analysis";
const workspace = uid(),
  scope = workspace + "/alice";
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
const app = new Hono<{ Variables: { scope: string; role: string } }>();
app.use("*", async (c, next) => {
  c.set("scope", scope);
  c.set("role", "admin");
  await next();
});
app.route("/", studio);
test("a model can bind live widgets only to the authorized read surface", async () => {
  const writes = stats.writes,
    start = stats.calls.length;
  async function generate(prompt: string, model = "relay-lab") {
    const r = await app.request("/generate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        provider: "demo",
        model,
        revision: "demo1",
        device: "lab-west",
        mcp: "lab",
        mcpRevision: "demo1",
        prompt,
        lang: "en",
      }),
    });
    expect(r.ok).toBe(true);
    return (await r.text())
      .trim()
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line));
  }
  for (const prompt of ["write", "foreign", "CPU 33 days"])
    expect((await generate(prompt)).at(-1).code).toBe("invalid");
  expect((await generate("custom layout", "other")).at(-1).code).toBe(
    "provider",
  );
  expect(stats.calls.length).toBe(start);
  const events = await generate("custom layout");
  expect(events[0].model).toBe("relay-lab");
  expect(events.at(-1).widgets).toHaveLength(6);
  expect(events.filter((e) => e.state === "done")).toHaveLength(2);
  expect(
    stats.calls.slice(start).filter((n) => n === "get_system_resources"),
  ).toHaveLength(2);
  expect(stats.writes).toBe(writes);
  const params = [
    scope,
    "lab",
    "demo1",
    "lab-edge",
    Date.now() - 60000,
    Date.now(),
  ] as const;
  expect(await history(...params)).toHaveLength(0);
  expect(
    (await history(...params, false, "get_system_resources"))[0].values.cpu,
  ).toBe(17);
  expect(await history(...params, false, "list_routes")).toHaveLength(0);
  const snapshots = await generate("sensors");
  const ref = snapshots.at(-1).widgets[0].ref;
  expect(ref).toBeTruthy();
  const { reading } = await (await app.request("/reading/" + ref)).json();
  expect(reading.device).toBe("lab-west");
  expect(reading.metric.kind).toBe("sensors");
  expect(stats.writes).toBe(writes);
});
test("the interactive plan bridge receives the selected model and tuning", async () => {
  const owner = workspace + "/owner";
  const plan = { speed: "standard", effort: "low" } as const;
  const catalog = [
    {
      id: "test-plan",
      name: "Plan",
      images: false,
      plan: { efforts: ["low"], speeds: ["standard"] },
    },
  ];
  const sent: object[] = [];
  // The seeded owner login is globally unique. Keep this bridge in the test workspace.
  const account = await accounts.findOne({ workspace, login: "alice" });
  const lookup = spyOn(accounts, "findOne").mockResolvedValue({
    ...account!,
    login: "owner",
  });
  const link = attach(owner, {
    send(payload) {
      const message = JSON.parse(payload);
      sent.push(message);
      queueMicrotask(() =>
        link.accept(
          JSON.stringify({
            id: message.id,
            answer: '{"widgets":[]}',
            calls: [],
          }),
        ),
      );
    },
  });
  try {
    link.accept(JSON.stringify({ catalog }));
    await save(owner, "subscription", planKey, { enabled: true });
    const r = await analyze(
      owner,
      planKey,
      localProfile(owner).revision,
      "dashboard",
      "Return JSON",
      "chart",
      "test-plan",
      { plan, devices: ["lab-edge"], signal: AbortSignal.timeout(5000) },
    );
    expect(sent[0]).toMatchObject({
      model: "test-plan",
      plan,
      inspect: false,
      suggest: false,
    });
    expect(r.dashboardInput).toBe('{"widgets":[]}');
    const report = {
      name: "Plan report", provider: planKey, model: "test-plan",
      mcp: "lab", devices: ["lab-edge"], input: "Report CPU",
      operations: ["get_system_resources" as const],
    };
    await expect(publish(owner, { ...report, model: "unknown" })).rejects.toThrow();
    const version = await publish(owner, report);
    const key = uid();
    await save(owner, "plan-launch", key, { version });
    await Promise.all([acceptPlanRun(owner), acceptPlanRun(owner)]);
    for (let i = 0; i < 80 && !(await entries.findOne({ scope: owner, kind: "notification", key })); i++)
      await Bun.sleep(50);
    expect(await turns.findOne({ scope: owner, key })).toMatchObject({
      status: "done", config: { agent: version, model: "test-plan", change: false },
    });
    expect(sent).toHaveLength(2);
    expect(sent[1]).toMatchObject({ model: "test-plan", inspect: false, suggest: false });
    await save(owner, "subscription", planKey, { enabled: false });
    const blocked = uid();
    await save(owner, "plan-launch", blocked, { version });
    await acceptPlanRun(owner);
    expect(await turns.countDocuments({ scope: owner, key: blocked })).toBe(0);
  } finally {
    link.detach();
    lookup.mockRestore();
    await turns.deleteMany({ scope: owner });
    await events.deleteMany({ scope: owner });
    await entries.deleteMany({ scope: owner });
  }
});
test("canvas updates require a matching version", async () => {
  const tiles = [
    {
      id: "tile",
      title: "Lab",
      kind: "note",
      text: "hello",
      x: 0,
      y: 0,
      w: 320,
      h: 300,
    },
  ];
  const put = (version: string) =>
    app.request("/board", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ tiles, version }),
    });
  const next = await (await put("empty")).json();
  expect((await put("empty")).status).toBe(409);
  expect((await put(next.version)).ok).toBe(true);
  expect((await (await app.request("/board")).json()).tiles).toEqual(tiles);
});
test("council meters both independent responses and synthesis without tools", async () => {
  const writes = stats.writes;
  await save(scope, "discovery", "demo", {
    revision: "demo1",
    models: ["second"],
  });
  const members = ["relay-lab", "second"].map((model) => ({
    model,
    revision: "demo1",
    provider: "demo",
  }));
  const result = await app.request("/council", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      members,
      question: "Compare memory 17% and 24%",
      lang: "en",
    }),
  });
  const body = await result.json();
  expect(body.answers.map((x: { model: string }) => x.model)).toEqual([
    "relay-lab",
    "second",
  ]);
  expect(body.summary?.text).toBeTruthy();
  expect(
    await entries.countDocuments({
      scope,
      kind: "usage",
      "data.purpose": { $in: ["council", "synthesis"] },
      "data.state": "done",
    }),
  ).toBe(3);
  expect(stats.writes).toBe(writes);
});
