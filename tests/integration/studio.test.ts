import { test, expect, afterAll, beforeAll } from "bun:test";
import { Hono } from "hono";
import { studio } from "../../apps/api/studio";
import { entries, accounts, uid, save } from "../../packages/db";
import { stats } from "../fixture";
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
      "data.state": "done",
    }),
  ).toBe(3);
  expect(stats.writes).toBe(writes);
});
