import { pulse } from "./pulse";
import { logReports, recoverLogReports } from "./log-reports";
import { acceptPlanRun } from "../../packages/core/automation";
import { subscriptions } from "./subscriptions";
import type { Mention } from "../../packages/core/contracts";
import { organizations, oidc } from "./organizations";
import { issueFactor, stepFor } from "./factors";
import { ops } from "./ops";
import { serverSettings } from "../../packages/core/server-settings";
import { inspectApp, launchOptions } from "../../packages/core/mcp-client";
import { appIcon, cacheIcon, iconKey, previewProfile } from "./app-icons";
import { presentReply } from "../../packages/core/reply";
import { deviceMemory } from "../../packages/core/chat-memory";
import { tinyBase, tinyPacks, bundled } from "../../packages/core/tinyasr";
import { skills, customSkill, resolveSkill } from "../../packages/core/skills";
import {
  attach,
  linked,
  detectLocal,
  localStatus,
  online,
  readPlan,
  localProfile,
  planKey,
} from "../../packages/core/subscription";
import { upgradeWebSocket } from "@hono/bun";
import { usage, dates, range, usageAgent, agentFilter } from "./usage";
import { discover } from "../../packages/core/discovery";
import { ObjectId } from "mongodb";
import { incidents } from "../../packages/core/incidents";
import {
  proposeOperation,
  applyOperation,
} from "../../packages/core/operations";
import { answer, inbox, secondReview } from "../../packages/core/review";
import { configuration } from "./server-settings";
import { admin } from "./admin";
import { live } from "./live";
import { synthesize } from "./speech";
import { voice } from "./voice";
import { websocket } from "@hono/bun";
import { upload, blob, remove, sweepFiles } from "../../packages/core/files";
import { reports } from "./reports";
import { bridge, integrations } from "./integrations";
import { metrics } from "./history";
import { policyFor } from "../../packages/core/governance";
import type { VpnSnapshot } from "../../packages/core/openvpn";
import { governance } from "./governance";
import { intelligence } from "./intelligence";
import { studio } from "./studio";
import { Hono } from "hono";
import { signedIn, passkeys, pickerHint } from "./passkeys";
import { getCookie, deleteCookie } from "hono/cookie";
import { serveStatic } from "@hono/bun";
import { streamSSE } from "hono/streaming";
import { secureHeaders } from "hono/secure-headers";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import {
  accounts,
  client as dbClient,
  db,
  entries,
  turns,
  events,
  entry,
  get,
  list,
  save,
  uid,
  prisma,
} from "../../packages/db";
import {
  id,
  label,
  turn,
  profile,
  guidance,
  read,
} from "../../packages/core/contracts";
import {
  start,
  decide,
  cancel,
  active,
  requestTitle,
} from "../../packages/core/runner";
import {
  clean,
  encrypt,
  decrypt,
  scopeOf,
  connection,
  appAccess,
  storedProfile,
  demo,
  endpoint,
} from "../../packages/core/security";
import { connect, connectForRead, openSession } from "../../packages/core/mcp";
const origin = z.url().parse(process.env.ORIGIN);
const secure = origin.startsWith("https:");
if (!secure && !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin))
  throw Error("Use HTTPS");
if (!(await prisma.orm.accounts.where({ login: "owner" }).first())) {
  const password = z.string().min(14).parse(process.env.OWNER_PASSWORD);
  await accounts.updateOne(
    { login: "owner" },
    {
      $setOnInsert: {
        workspace: uid(),
        hash: await Bun.password.hash(password),
        role: "admin",
        active: true,
        epoch: 0,
      },
    },
    { upsert: true },
  );
}
type Env = { Variables: { scope: string; role: string; sid?: string } };
const app = new Hono<Env>();
const redis = new Bun.RedisClient(process.env.REDIS_URL!);
// Only the isolated speech worker may compile WASM and stream to a chosen ASR service.
app.use("/api/apps/:id/icon", async (c, next) => {
  await next();
  c.header(
    "Content-Security-Policy",
    "default-src 'none'; style-src 'unsafe-inline'; sandbox",
  );
  c.header("X-Content-Type-Options", "nosniff");
});
app.use("/asr-worker.js", async (c, next) => {
  await next();
  c.header(
    "Content-Security-Policy",
    "default-src 'none'; script-src 'wasm-unsafe-eval'; connect-src 'self' ws://localhost:* ws://127.0.0.1:* wss:",
  );
});
app.use(
  "*",
  secureHeaders({
    contentSecurityPolicy: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
      baseUri: ["'none'"],
      mediaSrc: ["'self'", "blob:"],
      imgSrc: ["'self'", "blob:", "data:"],
    },
  }),
);
app.onError((e, c) =>
  c.json({ error: e instanceof z.ZodError ? "invalid" : "unavailable" }, 400),
);
app.get("/health", async (c) => {
  await db.command({ ping: 1 });
  await redis.send("PING", []);
  return c.json({ ready: true, demo });
});
app.use("/bridge/*", async (c, next) => {
  const k = "bridge:" + Math.floor(Date.now() / 60000);
  const count = await redis.incr(k);
  if (count === 1) await redis.expire(k, 70);
  if (count > 300) return c.body(null, 429);
  await next();
});
app.route("/bridge", bridge);
app.route("/sso", oidc(origin, redis));
app.use("/api/*", bodyLimit({ maxSize: 4_000_000 }), async (c, next) => {
  c.header("Cache-Control", "no-store");
  if (
    c.req.method !== "GET" &&
    (c.req.header("origin") !== origin || c.req.header("x-relay") !== "1")
  )
    return c.body(null, 403);
  const options = c.req.path === "/api/login/passkey/options";
  const login =
    options ||
    c.req.path === "/api/login" ||
    c.req.path === "/api/login/passkey";
  if (!login) {
    const token = getCookie(c, "relay");
    if (!token) return c.body(null, 401);
    try {
      const { scope, epoch, expires, sid } = JSON.parse(
        await decrypt(token, "session"),
      );
      const user = await active(scope);
      if (expires < Date.now() || epoch !== user.epoch) throw Error();
      if (
        !sid ||
        !(await entries.findOne(
          {
            scope,
            kind: "login-session",
            key: sid,
            "data.revoked": { $ne: true },
          },
          { projection: { _id: 1 } },
        ))
      )
        throw Error();
      c.set("sid", sid);
      c.set("scope", scope);
      c.set("role", user.role);
    } catch {
      return c.body(null, 401);
    }
  }
  const confirmPassword =
    (c.req.method === "PUT" && c.req.path === "/api/server-settings") ||
    c.req.path === "/api/passkeys/options" ||
    c.req.path === "/api/setup/password" ||
    c.req.path === "/api/factor" ||
    (c.req.method === "DELETE" && c.req.path.startsWith("/api/passkeys/"));
  const key =
    "rate:" +
    Math.floor(Date.now() / 60000) +
    ":" +
    (options
      ? "passkey-options"
      : login
        ? "login"
        : (confirmPassword ? "reauth:" : "") + c.get("scope"));
  const attempts = await redis.incr(key);
  if (attempts === 1) await redis.expire(key, 70);
  if (attempts > ((login && !options) || confirmPassword ? 24 : 300))
    return c.body(null, 429);
  await next();
});
// Only serve known model weights. Browser storage owns installation and deletion.
app.get("/api/tinyasr/:pack", async (c) => {
  const pack = tinyPacks.find((p) => p.id === c.req.param("pack"));
  if (!pack || bundled(pack)) return c.body(null, 404);
  const signal = AbortSignal.any([
    c.req.raw.signal,
    AbortSignal.timeout(180000),
  ]);
  const response = await fetch(tinyBase + "models/" + pack.id + ".tzf.gz", {
    redirect: "error",
    signal,
  });
  if (!response.ok || !response.body) return c.body(null, 502);
  return c.body(response.body, 200, {
    "Content-Type": "application/octet-stream",
    "Content-Length": String(pack.bytes),
  });
});
app.post("/api/speech", async (c) =>
  synthesize(c.get("scope"), await c.req.json(), c.req.raw.signal),
);
app.get(
  "/api/live",
  async (c, next) => {
    if (c.req.header("origin") !== origin) return c.body(null, 403);
    await next();
  },
  live(),
);
app.get(
  "/api/voice/:lang",
  async (c, next) => {
    if (
      c.req.header("origin") !== origin ||
      !["fa", "en"].includes(c.req.param("lang"))
    )
      return c.body(null, 403);
    await next();
  },
  voice,
);
app.post("/api/login", async (c) => {
  const { login, password, code } = z
    .strictObject({
      login: id,
      password: z.string().max(200),
      code: z.string().max(6).optional(),
    })
    .parse(await c.req.json());
  const a = await prisma.orm.accounts.where({ login }).first();
  if (!a?.active || !(await Bun.password.verify(password, a.hash)))
    return c.body(null, 401);
  const scope = scopeOf(a);
  const account = await accounts.findOne({
    _id: new ObjectId(a.id),
    epoch: a.epoch,
    active: true,
  });
  if (!account) return c.body(null, 401);
  const factor = (await get(scope, "otp", "auth"))?.data.factor;
  if (factor) {
    if (!code) return c.json({ needsCode: true });
    const step = stepFor(await decrypt(factor, scope + "/otp"), code);
    if (
      step === null ||
      !(
        await entries.updateOne(
          {
            scope,
            kind: "otp",
            key: "auth",
            "data.factor": factor,
            "data.step": { $lt: step },
          },
          { $set: { "data.step": step } },
        )
      ).modifiedCount
    )
      return c.body(null, 401);
  }
  return signedIn(
    c,
    scope,
    a.epoch,
    account._id,
    factor ? "password + TOTP" : "password",
  );
});
app.route("/api", passkeys(origin, redis));
function revokeSession(scope: string, key: string) {
  return entries.updateOne(
    { scope, kind: "login-session", key },
    { $set: { "data.revoked": true } },
  );
}
app.on("POST", ["/api/logout", "/api/logout-all"], async (c) => {
  const scope = c.get("scope"),
    user = await active(scope);
  if (c.req.path === "/api/logout-all")
    await accounts.updateOne({ _id: user._id }, { $inc: { epoch: 1 } });
  else await revokeSession(scope, c.get("sid")!);
  deleteCookie(c, "relay", { path: "/" });
  return c.json({ ok: true, passkeyHint: await pickerHint(user._id) });
});
app.get(
  "/api/subscription/link",
  async (c, next) => {
    if (
      secure ||
      c.req.header("origin") !== origin ||
      c.req.header("x-relay-worker") !== "codex" ||
      !c.get("scope").endsWith("/owner") ||
      c.get("role") !== "admin" ||
      linked(c.get("scope"))
    )
      return c.body(null, 403);
    await next();
  },
  upgradeWebSocket((c) => {
    const scope = c.get("scope");
    let binding: ReturnType<typeof attach> | undefined;
    let expiry: ReturnType<typeof setTimeout>;
    let reports: ReturnType<typeof setInterval>;
    return {
      onOpen(_, ws) {
        try {
          binding = attach(scope, { send: (text) => ws.send(text) });
          reports = setInterval(() => {
            void acceptPlanRun(scope).catch(() => console.error("Plan dispatch failed"));
          }, 1000);
          expiry = setTimeout(() => ws.close(), 11 * 3600000);
        } catch {
          ws.close(1008);
        }
      },
      onMessage(e, ws) {
        try {
          binding?.accept(String(e.data));
        } catch {
          ws.close(1008);
        }
      },
      onClose() {
        clearInterval(reports);
        clearTimeout(expiry);
        binding?.detach();
      },
      onError() {
        clearInterval(reports);
        clearTimeout(expiry);
        binding?.detach();
      },
    };
  }),
);
app.post("/api/subscription/detect", async (c) => {
  const scope = c.get("scope");
  if (secure || !scope.endsWith("/owner") || c.get("role") !== "admin")
    return c.body(null, 403);
  await detectLocal(scope);
  return c.json({ online: online(scope), host: localStatus(scope) });
});
app.post("/api/subscription/account", async (c) => {
  const scope = c.get("scope");
  if (
    secure ||
    !scope.endsWith("/owner") ||
    c.get("role") !== "admin" ||
    !(await get(scope, "subscription", planKey))?.data.enabled
  )
    return c.body(null, 403);
  try {
    return c.json(await readPlan(scope));
  } catch {
    return c.body(null, 503);
  }
});
app.post("/api/subscription", async (c) => {
  const scope = c.get("scope");
  if (secure || !scope.endsWith("/owner") || c.get("role") !== "admin")
    return c.body(null, 403);
  const data = z
    .strictObject({ enabled: z.boolean() })
    .parse(await c.req.json());
  if (data.enabled && !online(scope)) return c.body(null, 409);
  await save(scope, "subscription", planKey, data);
  return c.json({ ok: true });
});
app.get("/api/sessions", async (c) => {
  const scope = c.get("scope"),
    user = await active(scope);
  const rows = await list(scope, "login-session");
  return c.json({
    enabled: !!(await get(scope, "otp", "auth")),
    sessions: rows.map(({ key, data, created }) => ({
      key,
      agent: data.agent,
      method: data.method,
      created,
      current: key === c.get("sid"),
      active:
        data.epoch === user.epoch && !data.revoked && data.expires > Date.now(),
    })),
  });
});
app.delete("/api/sessions/:id", async (c) => {
  const key = z.uuid().parse(c.req.param("id"));
  if (key === c.get("sid")) return c.body(null, 400);
  await revokeSession(c.get("scope"), key);
  return c.json({ ok: true });
});
app.post("/api/factor", async (c) => {
  const scope = c.get("scope"),
    user = await active(scope);
  const { password, code, action } = z
    .strictObject({
      password: z.string().max(200),
      code: z.string().max(6),
      action: z.enum(["start", "enable", "disable"]),
    })
    .parse(await c.req.json());
  if (!(await Bun.password.verify(password, user.hash)))
    return c.body(null, 403);
  const otp = (await get(scope, "otp", "auth"))?.data;
  const challenge = "factor:" + c.get("sid"),
    aad = scope + "/otp";
  if (action === "start" && !otp?.factor) {
    const secret = issueFactor();
    await redis.send("SET", [
      challenge,
      await encrypt(secret, aad),
      "EX",
      "300",
    ]);
    return c.json({ secret });
  }
  if ((action === "disable") !== !!otp?.factor || action === "start")
    return c.body(null, 409);
  const factor = otp?.factor ?? (await redis.get(challenge));
  const session = await get(scope, "login-session", c.get("sid")!);
  const recover =
    otp?.factor &&
    session?.data.method === "passkey" &&
    Date.now() - +session.created < 300000 &&
    !code;
  const step = factor ? stepFor(await decrypt(factor, aad), code) : null;
  if (!recover && (step === null || step <= (otp?.step ?? -1)))
    return c.body(null, 403);
  const changed = await dbClient.withSession((tx) =>
    tx.withTransaction(async () => {
      const result = await accounts.updateOne(
        { _id: user._id, epoch: user.epoch, active: true },
        { $inc: { epoch: 1 } },
        { session: tx },
      );
      if (!result.modifiedCount) return false;
      if (action === "disable") {
        if (
          !(
            await entries.deleteOne(
              { scope, kind: "otp", key: "auth", "data.step": otp?.step },
              { session: tx },
            )
          ).deletedCount
        )
          throw Error("factor changed");
      } else
        await entries.insertOne(entry(scope, "otp", "auth", { factor, step }), {
          session: tx,
        });
      return true;
    }),
  );
  if (!changed) return c.body(null, 409);
  await redis.del(challenge);
  return signedIn(c, scope, user.epoch + 1, user._id, "factor " + action);
});
app.post("/api/setup/password", async (c) => {
  const scope = c.get("scope");
  const { current, password } = z
    .strictObject({
      current: z.string().max(200),
      password: z.string().min(14).max(200),
    })
    .parse(await c.req.json());
  const user = await active(scope);
  if (current === password || !(await Bun.password.verify(current, user.hash)))
    return c.body(null, 403);
  const result = await accounts.updateOne(
    { _id: user._id, epoch: user.epoch, active: true },
    { $set: { hash: await Bun.password.hash(password) }, $inc: { epoch: 1 } },
  );
  if (!result.modifiedCount) return c.body(null, 409);
  return signedIn(c, scope, user.epoch + 1, user._id, "password changed");
});
app.put("/api/setup", async (c) => {
  const progress = z
    .strictObject({
      step: z.number().int().min(0).max(5),
      dismissed: z.boolean(),
    })
    .parse(await c.req.json());
  await save(c.get("scope"), "setup", "progress", progress);
  return c.json(progress);
});
app.route("/api/server-settings", configuration);
app.get("/api/state", async (c) => {
  const { settings, liveSecret } = await serverSettings();
  const scope = c.get("scope");
  const installed = new Map<string, boolean>();
  const personal = [];
  for (const { key, data } of await list(scope, "skill")) {
    if (key.startsWith("custom-")) {
      const skill = resolveSkill(key, data);
      if (skill) personal.push({ ...skill, enabled: data.enabled });
    } else installed.set(key, data.enabled);
  }
  const probes = new Map(
    (await list(scope, "discovery")).map((r) => [r.key, r.data]),
  );
  const profiles = (await list(scope, "profile")).map(({ key, data }) => ({
    key,
    ...data,
    secret: undefined,
    sotoon: !!settings.sotoonUrl && settings.sotoonUrl === data.url,
    discovery:
      probes.get(key)?.revision === data.revision ? probes.get(key) : undefined,
  }));
  if (demo)
    for (const k of ["demo", "lab"])
      profiles.push({ ...(await storedProfile(scope, k)), secret: undefined });
  const rules = new Map(
    (
      await entries
        .find({ scope: scope.split("/")[0], kind: "app-access" })
        .toArray()
    ).map((x) => [x.key, x.data]),
  );
  const apps = profiles
    .filter((x) => x.adapter === "mcp" && !rules.get(x.key)?.removed)
    .map((p) => ({ ...p, disabled: !!rules.get(p.key)?.disabled }));
  const subscription =
    !secure && scope.endsWith("/owner") && c.get("role") === "admin"
      ? {
          online: online(scope),
          host: localStatus(scope),
          enabled: !!(await get(scope, "subscription", planKey))?.data.enabled,
        }
      : undefined;
  if (subscription?.online && subscription.enabled)
    profiles.push({ ...localProfile(scope), secret: undefined });
  const rows = async (kind: string) =>
    (await list(scope, kind)).map(({ key, data, created }) => ({
      key,
      ...data,
      created,
    }));
  const workspace = scope.split("/")[0];
  const policy = (await get(workspace, "policy", "active"))?.data ?? {
    instructions: "",
    limit: 10000,
  };
  const monthly = (
    await get(scope, "monthly", new Date().toISOString().slice(0, 7))
  )?.data;
  const { privacy } = await policyFor(scope);
  return c.json({
    policy,
    // Domain-separated, non-authenticating key for this login's tab snapshots.
    liveCacheKey: privacy ? undefined : new Bun.CryptoHasher("sha256")
      .update("relay:live:v1:" + c.get("role") + ":" + getCookie(c, "relay"))
      .digest("base64"),
    organization: (await get(workspace, "organization", "active"))?.data,
    setup: (await get(scope, "setup", "progress"))?.data,
    directLive:
      !!liveSecret && scope.endsWith("/owner") && c.get("role") === "admin",
    skills: [
      ...personal,
      ...skills.map((skill) => ({
        ...skill,
        enabled: installed.get(skill.id) ?? null,
      })),
    ],
    requests: monthly?.requests ?? 0,
    micros: monthly?.micros ?? 0,
    unpriced: monthly?.unpriced ?? 0,
    files: await rows("file"),
    notifications: await rows("notification"),
    demo,
    role: c.get("role"),
    login: scope.split("/")[1],
    apps,
    labRemoved: demo && !!rules.get("lab")?.removed,
    profiles: profiles.filter(
      (p) =>
        p.adapter !== "mcp" ||
        (!rules.get(p.key)?.removed &&
          !rules.get(p.key)?.disabled &&
          p.devices.length > 0),
    ),
    subscription,
    ...(c.get("role") === "admin"
      ? {
          mcpUrls: settings.mcpUrls,
          launches: settings.launches,
          providerUrls: settings.providerUrls,
        }
      : {}),
    chats: await rows("chat"),
    folders: await rows("folder"),
    instructions:
      (await get(scope, "instructions", "current"))?.data.text ?? guidance,
    operations: c.get("role") === "viewer" ? [] : await rows("operation"),
    approvals: await rows("approval"),
    reviews: c.get("role") === "viewer" ? [] : await inbox(scope),
    usage: await rows("usage"),
  });
});
app.get("/api/devices/:id/live", async (c) => {
  const scope = c.get("scope"),
    key = id.parse(c.req.param("id")),
    p = await connection(scope, key);
  const signal = AbortSignal.any([
    c.req.raw.signal,
    AbortSignal.timeout(60000),
  ]);
  return streamSSE(c, async (s) => {
    const session = await openSession(p, signal);
    try {
      let dirty = true;
      const subscribed = await session
        .watch(() => {
          dirty = true;
        })
        .catch(() => false);
      for (let i = 0; i < 18 && !s.aborted && !signal.aborted; i++) {
        if (dirty || i % 5 === 0) {
          dirty = false;
          await active(scope);
          if ((await connection(scope, key)).revision !== p.revision) return;
          const devices = await session.live();
          if ((await connection(scope, key)).revision !== p.revision) return;
          await s.writeSSE({
            data: JSON.stringify({ devices, subscribed, at: new Date() }),
          });
        }
        await s.sleep(3000);
      }
    } finally {
      await session.close();
    }
  });
});
app.post("/api/memory", async (c) =>
  c.json(await deviceMemory(c.get("scope"), await c.req.json())),
);
app.post("/api/incidents", async (c) =>
  c.json(await incidents(c.get("scope"), await c.req.json())),
);
app.post("/api/operations", async (c) =>
  c.json({ key: await proposeOperation(c.get("scope"), await c.req.json()) }),
);
app.post("/api/operations/:id", async (c) =>
  c.json({
    status: await applyOperation(
      c.get("scope"),
      id.parse(c.req.param("id")),
      await c.req.json(),
    ),
  }),
);
app.get("/api/devices/:id/mentions", async (c) => {
  const profile = await connection(c.get("scope"), id.parse(c.req.param("id")));
  if (profile.adapter !== "mcp") return c.body(null, 400);
  const session = await connectForRead(profile, AbortSignal.timeout(60000));
  try {
    return c.json({
      revision: profile.revision,
      devices: session.devices,
      tools: await session.availableReads(),
    });
  } finally {
    await session.close();
  }
});
app.get("/api/devices/:id/readings", async (c) => {
  const scope = c.get("scope");
  const key = id.parse(c.req.param("id"));
  const p = await connection(scope, key);
  const recent = await entries
    .aggregate([
      {
        $match: {
          scope,
          kind: "observation",
          "data.mcp": key,
          "data.revision": p.revision,
          "data.device": { $in: p.devices },
        },
      },
      { $sort: { created: -1 } },
      {
        $group: {
          _id: { tool: "$data.tool", device: "$data.device" },
          reading: { $first: "$data" },
        },
      },
      { $limit: 256 },
      { $replaceRoot: { newRoot: "$reading" } },
      { $unset: ["revision", "mcp"] },
    ])
    .toArray();
  return c.json(recent);
});
app.post("/api/devices/:id/check", async (c) => {
  const scope = c.get("scope");
  const request = z
    .strictObject({
      operation: read.shape.operation,
      devices: z.array(read.shape.device).min(1).max(8),
    })
    .parse(await c.req.json());
  const p = await connection(scope, id.parse(c.req.param("id")));
  if (request.devices.some((d) => !p.devices.includes(d)))
    return c.body(null, 403);
  const result = [];
  const signal = AbortSignal.timeout(85000);
  for (const device of new Set(request.devices)) {
    try {
      const m = await connect(p, signal);
      try {
        const observation = await m.observe(request.operation, device);
        await entries.insertOne(
          entry(scope, "observation", observation.ref, {
            ...observation,
            mcp: c.req.param("id"),
            revision: p.revision,
          }),
        );
        result.push(observation);
      } finally {
        await m.close();
      }
    } catch {
      result.push({ device, tool: request.operation, error: true });
    }
  }
  return c.json(result);
});
// Fetch the public catalog only on demand. Search terms stay in the browser.
app.get("/api/acp-registry", async (c) => {
  if (c.get("role") !== "admin") return c.body(null, 403);
  const r = await fetch(
    "https://cdn.agentclientprotocol.com/registry/v1/latest/registry.json",
    { redirect: "error", signal: AbortSignal.timeout(8000) },
  );
  if (!r.ok || !r.body) return c.body(null, 502);
  const reader = r.body.getReader(),
    chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 4_000_000) throw Error("size");
      chunks.push(value);
    }
  } finally {
    await reader.cancel();
  }
  const data = z
    .object({
      agents: z.array(
        z.object({
          id: z.string(),
          name: z.string(),
          version: z.string().optional(),
          repository: z.string().optional(),
          description: z.string().optional(),
        }),
      ),
    })
    .parse(JSON.parse(Buffer.concat(chunks).toString()));
  return c.json(data.agents);
});
const profileInput = profile.extend({
  key: z.uuid().optional(),
  keepKey: z.boolean().optional(),
  keepHeaders: z.array(z.string()).max(12).optional(),
});
async function readProfile(scope: string, raw: unknown) {
  const { key = uid(), keepKey, keepHeaders, ...p } = profileInput.parse(raw);
  if (p.launch) {
    if (
      p.adapter !== "mcp" ||
      p.url !== "stdio://relay" ||
      p.headers ||
      p.issuer ||
      p.clientId ||
      p.oauthScope
    )
      throw Error("launch");
  } else endpoint(p.url, p.adapter);
  if (p.runtime && p.adapter !== "openai" && p.adapter !== "responses") throw Error("runtime");
  if (p.adapter === "mcp" && (p.models || p.providerId)) throw Error("profile");
  if (keepKey || keepHeaders?.length) {
    const old = await storedProfile(scope, key);
    if (
      old.url !== p.url ||
      old.adapter !== p.adapter ||
      JSON.stringify(p.launch) !== JSON.stringify(old.launch)
    )
      throw Error("profile");
    if (keepKey && old.issuer !== p.issuer) throw Error("issuer");
    if (keepKey) p.secret = old.secret;
    for (const name of keepHeaders ?? []) {
      if (!Object.hasOwn(old.headers ?? {}, name)) throw Error("profile");
      (p.headers ??= {})[name] = old.headers![name]!;
    }
    profile.parse(p);
  }
  if (p.launch)
    launchOptions(
      p.launch,
      p.secret,
      (await serverSettings()).settings.launches,
    );
  if (
    p.adapter === "mcp" &&
    p.headers &&
    Object.keys(p.headers).some((k) => k !== k.toLowerCase())
  )
    throw Error("headers");
  if (
    p.adapter === "mcp" &&
    p.headers?.authorization &&
    (p.secret || p.clientId)
  )
    throw Error("auth");
  return { ...p, key };
}
app.get("/api/apps/:id/icon", async (c) => {
  const scope = c.get("scope"),
    key = id.parse(c.req.param("id"));
  const p = await storedProfile(scope, key);
  if (p.adapter !== "mcp" || c.req.query("v") !== p.revision)
    return c.body(null, 404);
  const access = await appAccess(scope, key);
  if (access?.removed) return c.body(null, 404);
  const icon = access?.disabled
    ? JSON.parse((await redis.get(iconKey(scope, p))) ?? "null")
    : await appIcon(redis, scope, p).catch(() => null);
  if (!icon) return c.body(null, 204);
  c.header("Cache-Control", "private, max-age=3600");
  c.header("Content-Type", icon.type);
  return c.body(new Uint8Array(Buffer.from(icon.data, "base64")));
});
app.post("/api/apps/test", async (c) => {
  if (c.get("role") !== "admin") return c.body(null, 403);
  const scope = c.get("scope");
  const p = previewProfile(await readProfile(scope, await c.req.json()));
  const { icons, ...info } = await inspectApp(p);
  if (icons?.length) await cacheIcon(redis, scope, p, icons).catch(() => {});

  return c.json(info);
});
app.post("/api/apps/:id/test", async (c) => {
  const scope = c.get("scope");
  const p = await connection(scope, id.parse(c.req.param("id")));
  const { icons, ...info } = await inspectApp(p);
  await cacheIcon(redis, scope, p, icons).catch(() => {});
  return c.json(info);
});
app.get("/api/apps/:id/access", async (c) => {
  if (c.get("role") !== "admin") return c.body(null, 403);
  const scope = c.get("scope"),
    key = id.parse(c.req.param("id")),
    workspace = scope.split("/")[0];
  const p = await storedProfile(scope, key);
  if (p.adapter !== "mcp") return c.body(null, 400);
  const rules = await appAccess(scope, key);
  const versions = await list(scope, "version");
  const agents = (await list(scope, "agent")).flatMap((x) => {
    const current = versions.find((v) => v.key === x.data.current);
    return current && !x.data.archived
      ? [{ key: x.key, name: current.data.name }]
      : [];
  });
  const members = await accounts
    .find(
      { workspace, role: { $ne: "admin" }, active: true },
      { projection: { login: 1, role: 1 } },
    )
    .toArray();
  const grants = await entries
    .find(
      { scope: { $regex: "^" + workspace + "/" }, kind: "profile", key },
      { projection: { scope: 1, "data.devices": 1 } },
    )
    .toArray();
  return c.json({
    agents,
    allowed: rules?.agents ?? null,
    members: members.map((x) => ({
      login: x.login,
      role: x.role,
      devices:
        grants.find((g) => g.scope === workspace + "/" + x.login)?.data
          .devices ?? null,
    })),
  });
});
app.patch("/api/apps/:id", async (c) => {
  if (c.get("role") !== "admin") return c.body(null, 403);
  const scope = c.get("scope"),
    key = id.parse(c.req.param("id")),
    workspace = scope.split("/")[0];
  const p = await storedProfile(scope, key);
  if (p.adapter !== "mcp") throw Error("profile");
  const input = z
    .union([
      z.strictObject({ disabled: z.boolean() }),
      z.strictObject({ agents: z.array(id).max(150).nullable() }),
      z.strictObject({ restore: z.literal(true) }),
    ])
    .parse(await c.req.json());
  if ("restore" in input) {
    if (!demo || key !== "lab") throw Error("profile");
    await entries.deleteOne({ scope: workspace, kind: "app-access", key });
    await entries.deleteOne({ scope, kind: "live-feed", key });
  } else {
    await entries.updateOne(
      { scope: workspace, kind: "app-access", key },
      {
        $set:
          "agents" in input
            ? { "data.agents": input.agents }
            : { "data.disabled": input.disabled },
        $setOnInsert: { created: new Date() },
      },
      { upsert: true },
    );
  }
  return c.json({ ok: true });
});
app.post("/api/provider-models", async (c) => {
  if (c.get("role") !== "admin") return c.body(null, 403);
  const p = await readProfile(c.get("scope"), await c.req.json());
  if (p.adapter === "mcp") return c.body(null, 400);
  return c.json({ models: await discover({ ...p, revision: uid() }) });
});
app.post("/api/profiles", async (c) => {
  if (c.get("role") !== "admin") return c.body(null, 403);
  const scope = c.get("scope");
  const { key, headers, ...p } = await readProfile(scope, await c.req.json());
  const prev = await get(scope, "profile", key);
  if (prev && prev.data.adapter !== p.adapter) throw Error("adapter");

  if (
    (p.clientId || p.issuer || p.oauthScope) &&
    !(p.adapter === "mcp" && p.issuer && p.clientId && p.oauthScope && p.secret)
  )
    return c.body(null, 400);
  if (
    p.adapter !== "mcp" &&
    (!p.model.trim() ||
      (p.models?.length && !p.models.some((m) => m.id === p.model)))
  )
    return c.body(null, 400);
  const names = Object.keys(headers ?? {}),
    revision = uid();
  if (prev)
    await entries.deleteMany({
      scope: { $ne: scope, $regex: "^" + scope.split("/")[0] + "/" },
      kind: "profile",
      key,
    });
  await save(scope, "profile", key, {
    ...p,
    headerNames: names,
    secret: await encrypt(
      names.length ? JSON.stringify({ secret: p.secret, headers }) : p.secret,
      scope + key,
    ),
    revision,
  });
  if (p.adapter === "mcp") {
    if (prev)
      await redis
        .del(iconKey(scope, { key, revision: prev.data.revision }))
        .catch(() => {});
    const preview = await redis
      .get(iconKey(scope, previewProfile({ ...p, key, headers })))
      .catch(() => null);
    if (preview && preview !== "null")
      await redis
        .set(iconKey(scope, { key, revision }), preview, "EX", 86400)
        .catch(() => {});
  }
  return c.json({ key });
});
app.post("/api/profiles/:id/test", async (c) => {
  const p = await connection(c.get("scope"), id.parse(c.req.param("id"))),
    at = Date.now();
  if (p.adapter === "mcp") {
    const m = await connectForRead(p, AbortSignal.timeout(45000));
    await m.close();
    return c.json({
      devices: m.devices,
      version: m.version,
      ms: Date.now() - at,
    });
  }
  const models =
    p.key === planKey
      ? p.models?.length
        ? p.models.map((m) => m.id)
        : [p.model]
      : await discover(p);
  const result = {
    models,
    ms: Date.now() - at,
    testedAt: new Date(),
    listed: models.includes(p.model),
  };
  await save(c.get("scope"), "discovery", p.key, {
    ...result,
    revision: p.revision,
  });
  return c.json(result);
});
app.delete("/api/profiles/:id", async (c) => {
  if (c.get("role") !== "admin") return c.body(null, 403);
  const scope = c.get("scope"),
    key = id.parse(c.req.param("id")),
    workspace = scope.split("/")[0];
  if (demo && key === "lab") {
    await save(workspace, "app-access", key, { removed: true });
    await redis.del(iconKey(scope, await storedProfile(scope, key)));
  } else {
    const doc = await get(scope, "profile", key);
    if (!doc) return c.body(null, 404);
    await entries.deleteMany({
      scope: { $regex: "^" + workspace + "/" },
      kind: "profile",
      key,
    });
    await entries.deleteOne({ scope: workspace, kind: "app-access", key });
    await entries.deleteOne({ scope, kind: "live-feed", key });
    await redis.del(iconKey(scope, { key, revision: doc.data.revision }));
  }
  return c.json({ ok: true });
});
app.post("/api/skill-file", async (c) => {
  const { path } = z
    .strictObject({
      path: z
        .string()
        .max(400)
        .regex(
          /^https:\/\/raw\.githubusercontent\.com\/[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+\/(?:[a-zA-Z0-9_.-]+\/)*SKILL\.md$/,
        ),
    })
    .parse(await c.req.json());
  if (path.includes("/../")) return c.body(null, 400);
  const response = await fetch(path, {
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok || !response.body) return c.body(null, 400);
  let n = 0;
  const chunks: Uint8Array[] = [];
  for await (const part of response.body) {
    n += part.length;
    if (n > 16000) return c.body(null, 413);
    chunks.push(part);
  }
  return c.json({ text: Buffer.concat(chunks).toString("utf8") });
});
app.get("/api/skills/:id/versions", async (c) =>
  c.json(
    (await get(c.get("scope"), "skill", id.parse(c.req.param("id"))))?.data
      .history ?? [],
  ),
);
app.post("/api/skills", async (c) => {
  const scope = c.get("scope");
  const definition = customSkill.parse(await c.req.json());
  // Keep the entire personal library and the built-in installation flags in the state query.
  if (
    (await entries.countDocuments({ scope, kind: "skill", key: /^custom-/ })) >=
    150 - skills.length
  )
    return c.json({ error: "limit" }, 409);
  const key = "custom-" + uid();
  await entries.insertOne(
    entry(scope, "skill", key, { definition, version: 1, enabled: true }),
  );
  return c.json({ key }, 201);
});
app.put("/api/skills/:id", async (c) => {
  const scope = c.get("scope"),
    key = c.req.param("id");
  if (!key.startsWith("custom-")) return c.body(null, 404);
  const { version, definition } = z
    .strictObject({
      version: z.number().int().positive(),
      definition: customSkill,
    })
    .parse(await c.req.json());
  const prior = (await get(scope, "skill", key))?.data;
  if (!prior || prior.version !== version) return c.body(null, 409);
  const history = [...(prior.history ?? []), prior.definition].slice(-5);
  const result = await entries.updateOne(
    { scope, kind: "skill", key, "data.version": version },
    {
      $set: { "data.definition": definition, "data.history": history },
      $inc: { "data.version": 1 },
    },
  );
  if (!result.matchedCount) return c.body(null, 409);
  return c.json({ ok: true });
});
app.post("/api/skills/:id", async (c) => {
  const scope = c.get("scope"),
    key = c.req.param("id");
  const personal = key.startsWith("custom-");
  if (!personal && !skills.some((s) => s.id === key)) return c.body(null, 404);
  const { enabled } = z
    .strictObject({ enabled: z.boolean().nullable() })
    .parse(await c.req.json());
  if (enabled === null) await entries.deleteOne({ scope, kind: "skill", key });
  else if (personal) {
    const changed = await entries.updateOne(
      { scope, kind: "skill", key },
      { $set: { "data.enabled": enabled } },
    );
    if (!changed.matchedCount) return c.body(null, 404);
  } else await save(scope, "skill", key, { enabled });
  return c.json({ ok: true });
});
app.post("/api/instructions", async (c) => {
  const scope = c.get("scope"),
    text =
      z.strictObject({ text: z.string().max(4000) }).parse(await c.req.json())
        .text || guidance;
  await entries.insertOne(entry(scope, "instruction-version", uid(), { text }));
  await save(scope, "instructions", "current", { text });
  return c.json({ ok: true });
});
app.post("/api/folders", async (c) => {
  const key = uid();
  await save(c.get("scope"), "folder", key, {
    name: z.strictObject({ name: label }).parse(await c.req.json()).name,
  });
  return c.json({ key });
});
app.delete("/api/folders/:id", async (c) => {
  const scope = c.get("scope"),
    key = id.parse(c.req.param("id"));
  await entries.deleteOne({ scope, kind: "folder", key });
  await entries.updateMany(
    { scope, kind: "chat", "data.folder": key },
    { $set: { "data.folder": "" } },
  );
  return c.json({ ok: true });
});
const cursor = z
  .string()
  .regex(/^[0-9a-f]{24}$/)
  .optional();
app.get("/api/usage", usage);
app.get("/api/history", async (c) => {
  const scope = c.get("scope");
  const { kind, before, q, from, to, agent } = z
    .strictObject({
      ...range,
      kind: z.enum(["chat", "usage"]),
      agent: usageAgent,
      before: cursor,
      q: z.string().max(120).default(""),
    })
    .parse(c.req.query());
  const pattern = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const search = { $regex: pattern, $options: "i" };
  const filter = {
    scope,
    kind,
    ...(kind === "usage" ? agentFilter(agent) : {}),
    ...dates(from, to),
    ...(before ? { _id: { $lt: new ObjectId(before) } } : {}),
  };
  const rows = await entries
    .find(
      q && kind === "chat"
        ? {
            ...filter,
            $or: [
              { "data.title": search },
              {
                key: {
                  $in: await turns.distinct(
                    "chat",
                    { scope, $or: [{ input: search }, { output: search }] },
                    { maxTimeMS: 3000 },
                  ),
                },
              },
            ],
          }
        : filter,
    )
    .sort({ _id: -1 })
    .limit(151)
    .maxTimeMS(3000)
    .toArray();
  const page = rows.slice(0, 150);
  const previews = new Map<string, string>();
  if (kind === "chat") {
    const heads = page.flatMap(({ data }) =>
      typeof data.head === "string" ? [data.head] : [],
    );
    if (heads.length) {
      for await (const turn of turns.find(
        { scope, key: { $in: heads } },
        {
          projection: {
            key: 1,
            chat: 1,
            input: { $substrCP: ["$input", 0, 100] },
          },
          maxTimeMS: 3000,
        },
      ))
        previews.set(turn.chat + ":" + turn.key, turn.input);
    }
  }
  return c.json({
    items: page.map(({ key, data, created }) => ({
      key,
      ...data,
      created,
      preview: previews.get(key + ":" + data.head),
    })),
    next: rows.length > 150 ? rows[149]._id.toHexString() : null,
  });
});
app.post("/api/chats", async (c) => {
  const key = uid();
  const { title } = z
    .strictObject({ title: label.optional() })
    .parse(await c.req.json());
  await save(c.get("scope"), "chat", key, {
    title: title ? clean(title) : "",
    titleMode: title ? "manual" : "auto",
    updated: Date.now(),
  });
  return c.json({ key });
});
app.post("/api/chats/:id/title", async (c) => {
  const scope = c.get("scope"),
    chat = id.parse(c.req.param("id"));
  const row = await turns.findOne(
    { scope, chat, status: "done", "config.agent": { $in: ["", null] } },
    { sort: { created: -1 } },
  );
  if (!row || !(await requestTitle(scope, chat, row.key, true)))
    return c.body(null, 409);
  return c.json({ ok: true });
});
app.patch("/api/chats/:id", async (c) => {
  const scope = c.get("scope"),
    key = id.parse(c.req.param("id"));
  const fields = z
    .strictObject({
      title: label.transform(clean),
      pinned: z.boolean(),
      archived: z.boolean(),
      folder: id.or(z.literal("")),
      instructions: z.string().max(3000),
    })
    .partial()
    .parse(await c.req.json());
  if (fields.folder && !(await get(scope, "folder", fields.folder)))
    return c.body(null, 404);
  const r = await entries.updateOne(
    { scope, kind: "chat", key },
    {
      $set: Object.fromEntries(
        Object.entries(
          fields.title
            ? { ...fields, titleMode: "manual", titleTicket: null }
            : fields,
        ).map(([k, v]) => ["data." + k, v]),
      ),
    },
  );
  return c.json({ ok: !!r.matchedCount });
});
app.delete("/api/chats/:id", async (c) => {
  const scope = c.get("scope"),
    chat = id.parse(c.req.param("id"));
  if (await turns.findOne({ scope, chat, status: "running" }))
    return c.body(null, 409);
  await entries.deleteOne({ scope, kind: "chat", key: chat });
  for await (const run of turns.find({ scope, chat })) {
    await cancel(scope, run.key);
    await events.deleteMany({ scope, run: run.key });
  }
  await turns.deleteMany({ scope, chat });
  return c.json({ ok: true });
});
app.get("/api/chats/:id", async (c) => {
  const scope = c.get("scope"),
    chat = id.parse(c.req.param("id"));
  if (!(await get(scope, "chat", chat))) return c.body(null, 404);
  const before = cursor.parse(c.req.query("before"));
  const rows = await turns
    .find(
      {
        scope,
        chat,
        ...(before ? { _id: { $lt: new ObjectId(before) } } : {}),
      },
      {
        projection: {
          scope: 0,
          "config.workspacePrompt": 0,
          "config.vpn": 0,
          "config.heartbeat": 0,
          "config.instructions": 0,
          "config.override": 0,
        },
      },
    )
    .sort({ _id: -1 })
    .limit(150)
    .toArray();
  const evidence = await events
    .find(
      {
        scope,
        run: { $in: rows.map((r) => r.key) },
        "data.type": {
          $in: [
            "phase",
            "call",
            "approval",
            "evidence",
            "comparison",
            "usage",
            "unavailable",
          ],
        },
      },
      { projection: { run: 1, data: 1, created: 1 } },
    )
    .sort({ seq: 1 })
    .toArray();
  return c.json(
    rows.reverse().map(({ _id, ...r }) => ({
      ...r,
      suggestion: r.config.suggestion,
      ...(r.config.interrupted ? { interrupted: true, suggestedQueries: r.config.suggestedQueries } : {}),
      ...presentReply(r.output),
      cursor: _id.toHexString(),
      evidence: evidence
        .filter((e) => e.run === r.key && e.data.type === "evidence")
        .map((e) => e.data),
      timeline: evidence
        .filter((e) => e.run === r.key && e.data.type !== "evidence")
        .map((e) => ({ at: e.created, ...e.data })),
    })),
  );
});
app.post("/api/chats/:id/runs", async (c) =>
  c.json({
    key: await start(
      c.get("scope"),
      id.parse(c.req.param("id")),
      turn.parse(await c.req.json()),
    ),
  }),
);
// The model, run replay and exports only receive aggregate evidence.
app.post("/api/runs/:id/openvpn/:ref", async (c) => {
  const scope = c.get("scope"),
    run = id.parse(c.req.param("id")),
    ref = z.uuid().parse(c.req.param("ref"));
  const body = z
    .union([
      z.strictObject({ action: z.enum(["snapshot", "load"]) }),
      z.strictObject({
        action: z.literal("sessions"),
        index: z.number().int().nonnegative(),
        day: z.iso.date().optional(),
        offset: z.number().int().min(0).max(10000000),
      }),
    ])
    .parse(await c.req.json());
  const turn = await turns.findOne({ scope, key: run });
  const event = await events.findOne({
    scope,
    run,
    "data.type": "evidence",
    "data.tool": "analyze_ovpn_usage",
    "data.ref": ref,
  });
  if (!turn || !event || !(await get(scope, "chat", turn.chat)))
    return c.body(null, 404);
  const { device, metric } = event.data;
  if (
    turn.config.agent ||
    turn.config.voice ||
    (await policyFor(scope)).privacy
  )
    return c.body(null, 403);
  const key = event.data.mcp ?? turn.config.mcp;
  const revision =
    turn.config.mentions?.find((g: Mention) => g.mcp === key)?.revision ??
    turn.config.mcpRevision;
  const profile = await connection(scope, key);
  if (profile.revision !== revision || !profile.devices.includes(device))
    return c.body(null, 403);
  const aad = JSON.stringify([scope, run, ref]);
  const sealed = turn.config.vpn?.[ref];
  const stored: VpnSnapshot | undefined = sealed
    ? JSON.parse(await decrypt(sealed, aad))
    : undefined;
  if (body.action !== "sessions" && stored) return c.json(stored);
  if (body.action === "snapshot") return c.body(null, 404);
  const account =
    body.action === "sessions" ? stored?.users[body.index] : undefined;
  const day = body.action === "sessions" ? body.day : undefined;
  if (
    body.action === "sessions" &&
    (!account || (day && !account.daily.some((d) => d.day === day)))
  )
    return c.body(null, 400);
  const m = await connectForRead(
    profile,
    AbortSignal.any([c.req.raw.signal, AbortSignal.timeout(85000)]),
  );
  try {
    const end =
      stored && stored.asOf.slice(0, 10) === metric.to
        ? stored.asOf
        : metric.to;
    const data = await m.vpnDetails(
      device,
      day ?? metric.from,
      day && day !== metric.to ? day : end,
      body.action === "sessions" && account
        ? { user: account.user, offset: body.offset, day }
        : undefined,
    );
    if (
      (await connection(scope, key)).revision !== revision ||
      (await policyFor(scope)).privacy
    )
      return c.body(null, 403);
    if (body.action === "load") {
      const vpn = await encrypt(JSON.stringify(data), aad);
      const saved = await turns.updateOne(
        { _id: turn._id, scope, ["config.vpn." + ref]: { $exists: false } },
        { $set: { ["config.vpn." + ref]: vpn } },
      );
      if (!saved.modifiedCount) return c.body(null, 409);
    }
    return c.json(data);
  } finally {
    await m.close();
  }
});
app.post("/api/runs/:id/cancel", async (c) => {
  await cancel(c.get("scope"), id.parse(c.req.param("id")));
  return c.json({ ok: true });
});
app.get("/api/runs/:id/events", async (c) => {
  const scope = c.get("scope"),
    run = id.parse(c.req.param("id"));
  if (!(await turns.findOne({ scope, key: run }))) return c.body(null, 404);
  return streamSSE(c, async (s) => {
    let seq = Number(c.req.header("Last-Event-ID") ?? 0);
    for (let n = 0; n < 600 && !s.aborted; n++) {
      if (n % 12 === 0) {
        const row = await turns.findOne({ scope, key: run });
        if (!row) return;
        if (
          row.status !== "running" &&
          !(await events.findOne({ scope, run, "data.type": "end" }))
        ) {
          await s.writeSSE({
            data: JSON.stringify({ type: "end", status: row.status }),
          });
          return;
        }
      }
      if (n % 20 === 0) await active(scope);
      for (const e of await events
        .find({ scope, run, seq: { $gt: seq } })
        .sort({ seq: 1 })
        .limit(100)
        .toArray()) {
        seq = e.seq;
        await s.writeSSE({ id: String(seq), data: JSON.stringify(e.data) });
        if (e.data.type === "end") return;
      }
      await s.sleep(95);
    }
  });
});
app.post("/api/approvals/:id/reconcile", async (c) => {
  const scope = c.get("scope"),
    key = id.parse(c.req.param("id"));
  const row = await entries.findOne({
    scope,
    kind: "approval",
    key,
    "data.status": "unknown",
  });
  if (!row) return c.body(null, 404);
  const m = await connect(
    await connection(scope, row.data.mcp),
    AbortSignal.timeout(15000),
  );
  try {
    const observation = await m.observe("get_system_identity", row.data.device);
    await entries.insertOne(entry(scope, "audit", uid(), { key, observation }));
    await entries.updateOne(
      { _id: row._id, scope },
      { $set: { "data.observation": observation } },
    );
    return c.json(observation);
  } finally {
    await m.close();
  }
});
app.post("/api/approvals/:id/confirmation", async (c) => {
  const { approve, challenge } = z
    .strictObject({ approve: z.boolean(), challenge: z.uuid() })
    .parse(await c.req.json());
  await answer(c.get("scope"), id.parse(c.req.param("id")), challenge, approve);
  return c.json({ ok: true });
});
app.post("/api/approvals/:id/review", async (c) => {
  const { approve, request } = z
    .strictObject({ approve: z.boolean(), request: id })
    .parse(await c.req.json());
  await secondReview(
    c.get("scope"),
    id.parse(c.req.param("id")),
    request,
    approve,
  );
  return c.json({ ok: true });
});
app.post("/api/approvals/:id/resume", async (c) => {
  z.strictObject({}).parse(await c.req.json());
  return c.json({
    status: await decide(
      c.get("scope"),
      id.parse(c.req.param("id")),
      true,
      true,
    ),
  });
});
app.post("/api/approvals/:id/decision", async (c) => {
  const { approve } = z
    .strictObject({ approve: z.boolean() })
    .parse(await c.req.json());
  return c.json({
    status: await decide(c.get("scope"), id.parse(c.req.param("id")), approve),
  });
});
app.post("/api/files", async (c) =>
  c.json(
    await upload(
      c.get("scope"),
      decodeURIComponent(c.req.header("x-name") ?? ""),
      new Uint8Array(await c.req.arrayBuffer()),
    ),
  ),
);
app.get("/api/files/:id", async (c) => {
  const { file, image } = await blob(c.get("scope"), c.req.param("id"));
  return new Response(file, {
    headers: {
      "content-type": image ? "image/jpeg" : "text/plain; charset=utf-8",
      "Content-Disposition": image ? "inline" : "attachment",
      "Cache-Control": "private, no-store",
    },
  });
});
app.delete("/api/files/:id", async (c) => {
  await remove(c.get("scope"), c.req.param("id"));
  return c.json({ ok: true });
});
app.post("/api/notifications/:id", async (c) => {
  await entries.updateOne(
    {
      scope: c.get("scope"),
      kind: "notification",
      key: id.parse(c.req.param("id")),
    },
    { $set: { "data.seen": true } },
  );
  return c.json({ ok: true });
});
app.route("/api/ops", ops);
app.route("/api/organizations", organizations);
app.route("/api/metrics", metrics);
app.route("/api/governance", governance);
app.route("/api/intelligence", intelligence);
app.route("/api/pulse", pulse);
app.route("/api/log-reports", logReports);
recoverLogReports();
app.route("/api/subscriptions", subscriptions);
app.route("/api/studio", studio);
app.route("/api/reports", reports);
app.route("/api/integrations", integrations);
app.route("/api/admin", admin);
app.all("/api/*", (c) => c.body(null, 404));
app.use("/*", serveStatic({ root: "./apps/web/dist" }));
app.get("*", async (c) =>
  c.html(await Bun.file("apps/web/dist/index.html").text()),
);
const server = Bun.serve({
  port: 4391,
  hostname: process.env.BIND ?? "127.0.0.1",
  fetch: app.fetch,
  websocket,
  idleTimeout: 100,
});
const cleanup = () =>
  sweepFiles().catch(() => console.warn("File retention check failed"));
void cleanup();
setInterval(cleanup, 3600000).unref();
console.log("Relay ready on port", server.port);
process.on("SIGTERM", async () => {
  await server.stop();
  await prisma.close();
  redis.close();
  process.exit();
});
