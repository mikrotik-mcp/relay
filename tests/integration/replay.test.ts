import { test, expect, afterAll } from "bun:test";
import { Hono } from "hono";
import { metrics } from "../../apps/api/history";
import { recordSample } from "../../packages/core/collector";
import { entries, uid } from "../../packages/db";
import { stats } from "../fixture";
const scope = uid() + "/viewer";
afterAll(async () => {
  await entries.deleteMany({ scope });
});
test("replay includes only completed samples and never contacts the router", async () => {
  const app = new Hono<{ Variables: { scope: string; role: string } }>();
  app.use("*", async (c, next) => {
    c.set("scope", scope);
    c.set("role", "viewer");
    await next();
  });
  app.route("/", metrics);
  const writes = stats.writes,
    now = Date.now() - 4000;
  const read = async (path: string) =>
    await (await app.request("/lab/" + path + "&revision=demo1")).json();
  await recordSample(scope, "lab", "demo1", "lab-edge", {
    id: uid(),
    source: "manual",
    at: now,
    finished: now + 2000,
    times: { list_interfaces: now + 1000 },
    values: { cpu: 5 },
    errors: [],
    ports: [],
    flows: [],
  });
  const path = "frames?device=lab-edge&hours=1";
  expect((await read(path + "&before=" + (now + 2000))).frames).toHaveLength(0);
  const { frames } = await read(path);
  expect(frames[0].at).toBe(now + 2000);
  expect(frames[0].ports).toBeUndefined();
  expect(frames[0].flows).toBeUndefined();
  const state = async (t: number) =>
    (await read("twin?until=" + t)).devices.find(
      (d: { device: string }) => d.device === "lab-edge",
    );
  expect((await state(now + 1999)).at).toBeUndefined();
  expect((await state(now + 2000)).at).toBe(now);
  expect(stats.writes).toBe(writes);
});
