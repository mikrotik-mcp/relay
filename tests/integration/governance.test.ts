import { test, afterAll, expect } from "bun:test";
import { Hono } from "hono";
import { governance } from "../../apps/api/governance";
import { entry, entries, get, uid } from "../../packages/db";
import { encrypt, storedProfile } from "../../packages/core/security";
import {
  masker,
  compareVersions,
  captureConfig,
  impact,
  rotate,
} from "../../packages/core/governance";
import { stats } from "../fixture";
const workspace = uid(),
  scope = workspace + "/admin",
  guest = workspace + "/guest";
afterAll(async () => {
  await entries.deleteMany({ scope: { $in: [scope, guest, workspace] } });
});
const target = { mcp: "lab", device: "lab-edge", revision: "demo1" };
test("configuration metadata, missing readings, notes and identity preview never mutate routers", async () => {
  const writes = stats.writes;
  const v = await captureConfig(scope, target, "test");
  expect(v.fields.get_system_identity).toBeTruthy();
  const missing = {
    ...v,
    fields: { get_system_identity: v.fields.get_system_identity },
    missing: ["list_interfaces"],
  };
  expect(
    compareVersions(v, missing).filter((r) => r.field.startsWith("interface/")),
  ).toHaveLength(0);
  expect((await impact(scope, target, "demo-name")).before).toBe(
    v.fields.get_system_identity,
  );
  expect(stats.writes).toBe(writes);
  const app = new Hono<{ Variables: { scope: string; role: string } }>();
  app.use("*", async (c, next) => {
    c.set("scope", scope);
    c.set("role", c.req.header("user") ?? "admin");
    await next();
  });
  app.route("/", governance);
  const url = "/config?" + new URLSearchParams(target);
  expect((await app.request(url, { headers: { user: "viewer" } })).status).toBe(
    403,
  );
  const r = await app.request("/comment/" + v.key, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text: "Reviewed" }),
  });
  expect(r.status).toBe(200);
  expect((await get(scope, "configuration", v.key))!.data.notes).toHaveLength(
    2,
  );
  expect((await app.request(url)).status).toBe(200);
});
test("private text masks selected aliases and addresses without changing protocol names", () => {
  const m = masker(["lab-edge", "lab", "edge.2"]);
  expect(m.resolve(m.hide("lab-edge"))).toBe("lab-edge");
  const text = m.hide(
    "lab-edge edge.2 lab inspect 10.1.1.12 2001:db8::1 00:11:22:33:44:55 user@example.com password=secret123",
  );
  expect(text).not.toMatch(/lab|edge|10\.1|db8|00:11|example|secret123/);
  expect(text).toContain("inspect");
});
test("vault rotation invalidates separately encrypted grants, rejecting stale revisions", async () => {
  const key = uid(),
    rev = uid(),
    old = uid(),
    value = uid();
  for (const user of [scope, guest])
    await entries.insertOne(
      entry(user, "profile", key, {
        name: "provider",
        url: "https://example.com/v1",
        adapter: "openai",
        devices: [],
        model: "demo",
        tools: true,
        revision: user === scope ? rev : uid(),
        secret: await encrypt(old, user + key),
      }),
    );
  await rotate(scope, key, rev, value);
  expect((await storedProfile(scope, key)).secret).toBe(value);
  expect(await get(guest, "profile", key)).toBeNull();
  expect(JSON.stringify(await get(scope, "profile", key))).not.toContain(value);
  await expect(rotate(scope, key, rev, old)).rejects.toThrow();
});
