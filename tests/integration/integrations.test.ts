import { temporarySettings } from "./temporary-settings";
import { test, afterAll, beforeAll, expect } from "bun:test";
import { createHmac } from "node:crypto";
import { accounts, entry, entries, get, uid } from "../../packages/db";
import { bridge } from "../../apps/api/integrations";
import {
  createChannel,
  deliverTick,
  deliver,
  resolveChannel,
  vapid,
} from "../../packages/core/integrations";
import { saveFlow } from "../../packages/core/workflow";
import { recordSample } from "../../packages/core/collector";
import "../fixture";
const workspace = uid(),
  login = "test",
  scope = workspace + "/" + login;
const opts = {
  name: "Lab",
  mcp: "lab",
  revision: "demo1",
  devices: ["lab-edge"],
};
let restore: () => Promise<void>;
const seen: string[] = [];
const server = Bun.serve({
  port: 0,
  hostname: "127.0.0.1",
  async fetch(r) {
    const url = new URL(r.url);
    seen.push(r.method + " " + url.pathname + " " + (await r.text()));
    return Response.json({
      ok: true,
      results: [
        {
          name: "lab-edge",
          site: { name: "Office" },
          status: { value: "active" },
        },
      ],
    });
  },
});
const target = "http://127.0.0.1:" + server.port;
beforeAll(async () => {
  restore = await temporarySettings({
    destinations: [target],
    pushSubject: "mailto:admin@example.org",
  });
  await accounts.insertOne({
    workspace,
    login,
    role: "admin",
    active: true,
    hash: "!",
    epoch: 0,
  });
  await recordSample(scope, "lab", "demo1", "lab-edge", {
    id: uid(),
    at: Date.now(),
    source: "manual",
    values: { cpu: 17 },
    errors: [],
    times: {},
  });
});
afterAll(async () => {
  await restore?.();
  server.stop(true);
  await accounts.deleteMany({ workspace });
  await entries.deleteMany({ scope });
});
test("scoped Prometheus metrics require the bearer secret and respect pause", async () => {
  const c = await createChannel(scope, { ...opts, kind: "prometheus" });
  const url = "/" + c.key + "/metrics";
  expect((await bridge.request(url)).status).toBe(403);
  const call = () =>
    bridge.request(url, { headers: { authorization: "Bearer " + c.secret } });
  const result = await (await call()).text();
  expect(result).toContain('relay_cpu{device="lab-edge"} 17');
  expect(result).not.toContain("lab-west");
  expect(JSON.stringify(await get(scope, "integration", c.key))).not.toContain(
    c.secret!,
  );
  await entries.updateOne(
    { scope, key: c.key },
    { $set: { "data.enabled": false } },
  );
  expect((await call()).status).toBe(403);
});
test("inbound webhook binds a single published workflow, rejecting duplicate events and custom parameters", async () => {
  const flow = await saveFlow(scope, {
    name: opts.name,
    mcp: opts.mcp,
    revision: opts.revision,
    device: "lab-edge",
    trigger: "webhook",
    enabled: true,
    when: "",
    tz: "UTC",
    missed: "skip",
    start: "a",
    nodes: [{ key: "a", kind: "notice", x: 0, y: 0, text: "ok" }],
  });
  const c = await createChannel(scope, {
    ...opts,
    kind: "incoming",
    flow: flow.key,
  });
  const request = (body: object) =>
    bridge.request("/" + c.key + "/hook", {
      method: "POST",
      headers: {
        authorization: "Bearer " + c.secret,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    });
  expect((await request({ event: "id", command: "no" })).status).toBe(403);
  expect(await (await request({ event: "id" })).json()).toEqual({
    accepted: true,
  });
  expect(await (await request({ event: "id" })).json()).toEqual({
    accepted: false,
  });
});
test("private Telegram identity, expiry and signed Mini App data", async () => {
  const token = "12345:" + uid(),
    user = "1234";
  const c = await createChannel(scope, {
    ...opts,
    kind: "telegram",
    token,
    user,
  });
  const sign = (at: number) => {
    const fields = new URLSearchParams({
      auth_date: String(at),
      user: JSON.stringify({ id: 1234 }),
    });
    const seed = createHmac("sha256", "WebAppData").update(token).digest();
    fields.set(
      "hash",
      createHmac("sha256", seed)
        .update("auth_date=" + at + "\nuser=" + fields.get("user"))
        .digest("hex"),
    );
    return fields.toString();
  };
  const mini = (init: string) =>
    bridge.request("/" + c.key + "/mini", {
      method: "POST",
      body: JSON.stringify({ init }),
      headers: { "content-type": "application/json" },
    });
  const now = Math.floor(Date.now() / 1000);
  expect((await mini(sign(now))).status).toBe(200);
  expect((await mini(sign(now - 600))).status).toBe(403);
  expect((await mini(sign(now) + "&user=bad")).status).toBe(403);
  expect(
    (await bridge.request("/" + c.key + "/telegram", { method: "POST" }))
      .status,
  ).toBe(403);
  await entries.deleteOne({ scope, key: c.key });
  expect((await vapid(scope)).publicKey).toBe((await vapid(scope)).publicKey);
  await expect(
    createChannel(scope, {
      ...opts,
      kind: "push",
      subscription: { endpoint: target, keys: { auth: "x", p256dh: "y" } },
    }),
  ).rejects.toThrow();
});
test("allowlisted receivers get only selected events, NetBox inventory is read only", async () => {
  await expect(
    createChannel(scope, {
      ...opts,
      kind: "outgoing",
      target: target + "/unknown",
    }),
  ).rejects.toThrow();
  for (const kind of ["kuma", "ha", "netbox", "outgoing"]) {
    const c = await createChannel(scope, {
      ...opts,
      kind,
      token: "fixture",
      target,
    });
    if (kind === "netbox")
      expect((await deliver(await resolveChannel(c.key)))?.[0].site).toBe(
        "Office",
      );
  }
  const now = Date.now() + 100;
  for (const k of ["a", "b"])
    await entries.insertOne(
      entry(scope, "metric-alert", k, {
        device: "lab-edge",
        mcp: "lab",
        revision: "demo1",
        state: "open",
        at: now,
      }),
    );
  await deliverTick(now);
  await deliverTick(now + 16000);
  expect(seen.filter((r) => r.startsWith("POST / "))).toHaveLength(2);
  expect(seen.some((r) => r.startsWith("POST /api/states/sensor.relay"))).toBe(
    true,
  );
  expect(seen.some((r) => r.startsWith("GET /api/push/fixture"))).toBe(true);
  expect(seen.some((r) => r.startsWith("GET /api/dcim/devices/"))).toBe(true);
});
test("public API confines HTTP and MCP snapshots to the issued grant and honors revocation", async () => {
  const api = await createChannel(scope, { ...opts, kind: "api" });
  const base = "/" + api.key + "/v1";
  expect((await bridge.request(base + "/snapshot")).status).toBe(403);
  const headers = {
    authorization: "Bearer " + api.secret,
    accept: "application/json, text/event-stream",
    "content-type": "application/json",
  };
  const r = await bridge.request(base + "/snapshot", { headers });
  expect(r.status).toBe(200);
  expect((await r.json()).map((d: { device: string }) => d.device)).toEqual(
    opts.devices,
  );
  const m = await bridge.request(base + "/mcp", {
    method: "POST",
    headers,
    body: JSON.stringify({
      id: 1,
      jsonrpc: "2.0",
      method: "tools/call",
      params: { name: "network_snapshot", arguments: {} },
    }),
  });
  expect(m.status).toBe(200);
  expect((await m.json()).result.content[0].text).toContain(opts.devices[0]);
  await entries.updateOne(
    { scope, kind: "integration", key: api.key },
    { $set: { "data.enabled": false } },
  );
  expect((await bridge.request(base + "/snapshot", { headers })).status).toBe(
    403,
  );
});
