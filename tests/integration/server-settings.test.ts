import { test, expect } from "bun:test";
import { Hono } from "hono";
import { configuration } from "../../apps/api/server-settings";
import { entries, entry, uid } from "../../packages/db";
import {
  serverSettings,
  defaults,
  liveAudience,
} from "../../packages/core/server-settings";
import { blob } from "../../packages/core/files";
import {
  decrypt,
  encrypt,
  storedProfile,
  physicalKey,
} from "../../packages/core/security";

test("server configuration is owner-only, encrypted, revision checked and applied immediately", async () => {
  const app = new Hono<{ Variables: { role: string; scope: string } }>();
  const workspace = uid();
  let login = "member",
    role = "admin";
  app.use("*", async (c, next) => {
    c.set("scope", workspace + "/" + login);
    c.set("role", role);
    await next();
  });
  app.onError((_, c) => c.body(null, 400));
  app.route("/settings", configuration);
  const read = () => app.request("/settings");
  const put = (data: object) =>
    app.request("/settings", { method: "PUT", body: JSON.stringify(data) });
  expect((await read()).status).toBe(403);
  expect((await put({})).status).toBe(403);
  login = "owner";
  role = "viewer";
  expect((await read()).status).toBe(403);
  role = "admin";
  expect((await read()).status).toBe(200);
  expect((await serverSettings()).revision).toBe("");
  const key = uid(),
    secret = uid();
  let revision = "";
  const server = "https://router.example.org/mcp";
  const settings = {
    ...defaults,
    retentionDays: 1,
    devices: [{ server, alias: "edge", physical: "asset-42" }],
  };

  try {
    await entries.insertOne({
      ...entry(workspace, "file", key, { name: "sample.txt" }),
      created: new Date(Date.now() - 172800000),
    });
    expect((await blob(workspace, key)).name).toBe("sample.txt");
    for (const patch of [
      { retentionDays: -1 },
      { voskFa: "http://example.org" },
      { destinations: ["http://example.org"] },
      { mcpUrls: ["https://user:pass@example.org"] },
      {
        issuers: [
          { server: "https://router.example", issuer: "http://example.org" },
        ],
      },
    ]) {
      expect(
        (await put({ revision, settings: { ...settings, ...patch } })).status,
      ).toBe(400);
    }
    expect(
      (
        await put({
          revision,
          settings: { ...settings, launches: [{ command: "sample" }] },
        })
      ).status,
    ).toBe(403);
    const write = async (liveKey?: string | null) => {
      const response = await put({ settings, revision, liveKey });
      expect(response.status).toBe(200);
      const view = await response.json();
      revision = view.revision;
      expect(view).toEqual({
        revision,
        settings,
        hasLiveKey: liveKey !== null,
      });
    };
    await entries.insertOne(entry("system", "lock", key, { scope: workspace }));
    expect((await put({ settings, revision })).status).toBe(423);
    await entries.deleteOne({ scope: "system", kind: "lock", key });
    await entries.insertOne(
      entry(workspace, "profile", key, {
        url: server,
        devices: ["edge"],
        adapter: "mcp",
        name: "Test",
        model: "",
        tools: true,
        revision: "fixture",
        secret: await encrypt("fixture", workspace + key),
      }),
    );
    const before = await storedProfile(workspace, key);
    expect(() => physicalKey(before, "edge", true)).toThrow("isolation");
    await write(secret);
    expect(physicalKey(await storedProfile(workspace, key), "edge", true)).toBe(
      "physical/asset-42",
    );
    const stored = await serverSettings();
    expect(stored.liveSecret).not.toContain(secret);
    expect(await decrypt(stored.liveSecret, liveAudience)).toBe(secret);
    expect(await (await read()).text()).not.toContain(secret);
    await expect(blob(workspace, key)).rejects.toThrow("file");
    expect((await put({ revision: "", settings: defaults })).status).toBe(409);
    await write();
    expect((await serverSettings()).liveSecret).toBe(stored.liveSecret);
    await write(null);
    expect((await serverSettings()).liveSecret).toBe("");
  } finally {
    await entries.deleteOne({ scope: "system", kind: "lock", key });
    await entries.deleteMany({ scope: workspace, key });
    if (revision)
      await entries.deleteOne({
        scope: "system",
        kind: "settings",
        key: "runtime",
        "data.revision": revision,
      });
  }
});
