import { test, expect, afterAll } from "bun:test";
import { Hono } from "hono";
import { metrics } from "../../apps/api/history";
import { capture } from "../../packages/core/collector";
import { entries, uid } from "../../packages/db";
import { stats } from "../fixture";
const scope = uid() + "/alice",
  revision = "demo1";
afterAll(async () => {
  await entries.deleteMany({ scope });
});
test("manual topology notes validate observed ports and never write to RouterOS", async () => {
  const app = new Hono<{ Variables: { scope: string; role: string } }>();
  app.use("*", async (c, next) => {
    c.set("scope", scope);
    c.set("role", c.req.header("user") ?? "admin");
    await next();
  });
  app.route("/", metrics);
  const writes = stats.writes;
  const a = { device: "lab-edge", port: "ether1" },
    b = { device: "lab-west", port: "ether2" };
  const put = (body: object, user = "admin") =>
    app.request("/lab/link", {
      method: "PUT",
      body: JSON.stringify({ revision, ...body }),
      headers: { user, "content-type": "application/json" },
    });
  const read = async () =>
    await (await app.request("/lab/twin?revision=demo1")).json();
  await Promise.all(
    [a, b].map((p) => capture(scope, "lab", revision, p.device)),
  );
  expect((await put({ a, b }, "viewer")).status).toBe(403);
  expect((await put({ a, b: { ...b, port: "nonexistent" } })).status).toBe(400);
  expect((await put({ a, b })).ok).toBe(true);
  expect((await read()).links).toMatchObject([{ a, b }]);
  expect((await read()).devices[0].ports[0]).toMatchObject({
    name: "ether1",
    type: "ether",
    rx: 3200000,
  });
  expect((await put({ a })).ok).toBe(true);
  expect((await read()).links).toEqual([]);
  expect(stats.writes).toBe(writes);
});
