import { test, expect } from "bun:test";
import {
  readIcon,
  cacheIcon,
  appIcon,
  iconKey,
} from "../../apps/api/app-icons";
import { inspectApp, launchOptions } from "../../packages/core/mcp-client";
import { connection } from "../../packages/core/security";
import { entries, save, uid } from "../../packages/db";

test("custom HTTP MCP uses an arbitrary local port without a server allowlist", async () => {
  const lab = await connection("test/http", "lab");
  const bridge = process.env.MCP_HOST_BRIDGE;
  try {
    // The test MCP is in this process, even when running inside a container.
    process.env.MCP_HOST_BRIDGE = "false";
    const info = await inspectApp({
      ...lab,
      key: uid(),
      url: lab.url.replace("127.0.0.1", "localhost"),
    });
    expect(info.tools.length).toBeGreaterThan(0);
  } finally {
    if (bridge == null) delete process.env.MCP_HOST_BRIDGE;
    else process.env.MCP_HOST_BRIDGE = bridge;
  }
});

test("icons are bounded and cached for a single account and profile revision", async () => {
  const p = await connection("test/icons", "lab"),
    redis = new Bun.RedisClient(process.env.REDIS_URL!);
  const scope = uid();
  try {
    const src =
      "data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'/%3E";
    const value = await cacheIcon(redis, scope, p, [{ src }]);
    expect(value?.type).toBe("image/svg+xml");
    expect(await appIcon(redis, scope, p)).toEqual(value);
    expect(await redis.ttl(iconKey(scope, p))).toBeGreaterThan(86000);
    expect(
      await redis.get(iconKey(scope, { ...p, revision: uid() })),
    ).toBeNull();
    expect(await redis.get(iconKey(uid(), p))).toBeNull();
    for (const bad of [
      "data:text/html,Hello",
      "data:image/png," + "x".repeat(262145),
      "file:///test",
      "http://localhost/test",
      "https://127.0.0.1/test",
      "https://[::1]/test",
      "https://localhost/test",
    ]) {
      await expect(readIcon(bad, p.url)).rejects.toThrow();
    }
  } finally {
    await redis.del(iconKey(scope, p));
    redis.close();
  }
});

test("launch permissions bind the entire argument list, directory and environment", () => {
  const spec = {
    command: "server",
    args: ["one path"],
    cwd: "/srv",
    variables: ["TEST"],
    passthrough: [],
  };
  const old = process.env.MCP_STDIO_LAUNCHES;
  try {
    process.env.MCP_STDIO_LAUNCHES = JSON.stringify([spec]);
    expect(launchOptions(spec, '{"TEST":"ok"}').env).toEqual({ TEST: "ok" });
    for (const change of [
      { args: [] },
      { cwd: "/" },
      { command: "other" },
      { passthrough: ["HOME"] },
    ])
      expect(() =>
        launchOptions({ ...spec, ...change }, '{"TEST":"ok"}'),
      ).toThrow();
  } finally {
    if (old === undefined) delete process.env.MCP_STDIO_LAUNCHES;
    else process.env.MCP_STDIO_LAUNCHES = old;
  }
});

test("workspace app restrictions apply even to direct connections", async () => {
  const ws = uid(),
    scope = ws + "/test";
  try {
    await save(ws, "app-access", "lab", { agents: ["permitted"] });
    expect((await connection(scope, "lab", "permitted")).key).toBe("lab");
    await expect(connection(scope, "lab", "other")).rejects.toThrow();
    await save(ws, "app-access", "lab", { removed: true });
    await expect(connection(scope, "lab")).rejects.toThrow();
  } finally {
    await entries.deleteMany({ scope: ws });
  }
});
