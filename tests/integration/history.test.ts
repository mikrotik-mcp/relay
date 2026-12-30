import { test, expect, afterAll, beforeAll } from "bun:test";
import { accounts, entries, get, uid } from "../../packages/db";
import {
  capture,
  history,
  recordSample,
  configureWatch,
  sampleDue,
  expireSamples,
} from "../../packages/core/collector";
import { hour, retention } from "../../packages/core/history";
import { fixtureURL, stats } from "../fixture";
import { connectForRead } from "../../packages/core/mcp";
import { storedProfile } from "../../packages/core/security";
import { reads } from "../../packages/core/catalog";
const workspace = uid(),
  login = "admin",
  scope = workspace + "/" + login;
const revision = "demo1",
  device = "lab-edge",
  key = "lab";
beforeAll(async () => {
  await accounts.insertOne({
    workspace,
    login,
    role: "admin",
    active: true,
    hash: "!",
    epoch: 0,
  });
});
afterAll(async () => {
  await accounts.deleteMany({ workspace });
  await entries.deleteMany({ scope });
});
test("read discovery retries a gateway outage once and never retries a denial", async () => {
  let attempts = 0,
    status = 503;
  const proxy = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(req) {
      if (
        req.method === "POST" &&
        (await req.clone().json()).method === "initialize"
      ) {
        attempts++;
        if (attempts === 1 || status === 403)
          return new Response(null, { status });
      }
      return fetch(new Request(fixtureURL + "/core", req));
    },
  });
  try {
    const p = { ...(await storedProfile(scope, key)), url: proxy.url.href };
    const start = stats.calls.length;
    const session = await connectForRead(p, AbortSignal.timeout(5000));
    try {
      expect(await session.availableReads()).toEqual([...reads]);
      expect(stats.calls.slice(start)).not.toContain("find_tools");
      expect(attempts).toBe(2);
    } finally {
      await session.close();
    }
    status = 403;
    await expect(
      connectForRead(p, AbortSignal.timeout(5000)),
    ).rejects.toThrow();
    expect(attempts).toBe(3);
  } finally {
    proxy.stop(true);
  }
});
test("only one read-only collector can sample a device, scoped to a connection revision", async () => {
  const writes = stats.writes;
  const samples = await Promise.all([
    capture(scope, key, revision, device),
    capture(scope, key, revision, device),
  ]);
  expect(samples.filter(Boolean)).toHaveLength(1);
  const now = Date.now();
  const rows = await history(scope, key, revision, device, now - hour, now);
  expect(rows).toHaveLength(1);
  expect(rows[0].values.cpu).toBe(17);
  expect(rows[0].errors).toEqual([]);
  expect(rows[0].flows?.length).toBeGreaterThan(0);
  expect(
    (await history(scope, key, revision, device, now - hour, now, false))[0]
      .flows,
  ).toBeUndefined();
  expect(
    (
      await history(
        scope,
        key,
        revision,
        device,
        now - hour,
        now,
        rows[0].flows![0].name,
      )
    )[0].flows,
  ).toHaveLength(1);
  expect(
    await history(workspace + "/other", key, revision, device, now - hour, now),
  ).toEqual([]);
  await expect(capture(scope, key, revision, "foreign")).rejects.toThrow();
  await expect(history(scope, key, "stale", device, 0, now)).rejects.toThrow();
  await recordSample(scope, key, revision, device, {
    ...rows[0],
    at: now - retention - 2 * hour,
  });
  expect(await history(scope, key, revision, device, 0, now)).toHaveLength(1);
  await expireSamples(Date.now(), scope);
  expect(await entries.countDocuments({ scope, kind: "metric-hour" })).toBe(1);
  expect(stats.writes).toBe(writes);
});
test("a worker claims each due job once and stops on revocation", async () => {
  const devices = ["lab-west"];
  const writes = stats.writes;
  await configureWatch(scope, key, { minutes: 5, devices, revision });
  await Promise.all([
    sampleDue(Date.now(), scope),
    sampleDue(Date.now(), scope),
  ]);
  const rows = await history(scope, key, revision, devices[0], 0, Date.now());
  expect(rows).toHaveLength(1);
  expect(rows[0].source).toBe("watch");
  await accounts.updateOne({ workspace }, { $set: { active: false } });
  await sampleDue(Date.now() + hour, scope);
  expect((await get(scope, "collector", key))?.data.stopped).toBe(true);
  expect(stats.writes).toBe(writes);
});
