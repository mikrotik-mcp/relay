import { brief, daily } from "./brief";
import { suppressed } from "./inbox";
import { serverSettings } from "./server-settings";
import * as webpush from "web-push";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { entries, entry, get, uid } from "../db";
import { encrypt, decrypt, pinned } from "./security";
import { active } from "./runner";
import { allowed, history } from "./collector";
import { hour, units } from "./history";
import { alias, id, label } from "./contracts";
import { enqueue } from "./workflow";

const channel = z.strictObject({
  name: label,
  kind: z.enum([
    "prometheus",
    "api",
    "telegram",
    "incoming",
    "outgoing",
    "slack",
    "discord",
    "email",
    "kuma",
    "ha",
    "netbox",
    "push",
  ]),
  mcp: id,
  revision: id,
  devices: z.array(alias).min(1).max(8),
  target: z.string().max(512).default(""),
  token: z.string().max(1024).default(""),
  user: z.string().max(24).default(""),
  flow: id.optional(),
  subscription: z
    .object({
      endpoint: z.url().max(3000),
      keys: z.strictObject({
        auth: z.string().max(80),
        p256dh: z.string().max(160),
      }),
    })
    .optional(),
});
type Spec = z.infer<typeof channel>;
type Context = { scope: string; key: string; s: Spec; secret: string };

async function approved(raw: string) {
  const u = new URL(raw);
  if (
    !(await serverSettings()).settings.destinations.includes(raw) ||
    u.username ||
    u.password ||
    u.search ||
    u.hash ||
    (u.protocol !== "https:" &&
      !(
        process.env.NODE_ENV === "test" &&
        u.protocol === "http:" &&
        u.hostname === "127.0.0.1"
      ))
  )
    throw Error("endpoint");
  return u;
}
function validPush(raw: string) {
  const u = new URL(raw);
  if (
    u.protocol !== "https:" ||
    u.port ||
    u.username ||
    u.password ||
    !/^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/.test(
      u.hostname,
    )
  )
    throw Error("push");
}
export async function vapid(scope: string) {
  const subject = (await serverSettings()).settings.pushSubject;
  if (!subject) throw Error("Web Push contact required");
  const key = "webpush",
    kind = "vapid";
  let row = await get(scope, kind, key);
  if (!row) {
    const pair = webpush.generateVAPIDKeys();
    await entries.updateOne(
      { scope, kind, key },
      {
        $setOnInsert: entry(scope, kind, key, {
          publicKey: pair.publicKey,
          privateKey: await encrypt(pair.privateKey, scope + "/vapid"),
        }),
      },
      { upsert: true },
    );
    row = await get(scope, kind, key);
  }
  return {
    subject,
    publicKey: String(row!.data.publicKey),
    privateKey: await decrypt(row!.data.privateKey, scope + "/vapid"),
  };
}
export async function createChannel(scope: string, raw: unknown) {
  const s = channel.parse(raw);
  if ((await active(scope)).role !== "admin") throw Error("role");
  await allowed(scope, s.mcp, s.revision, s.devices);
  if (new Set(s.devices).size !== s.devices.length) throw Error("devices");
  if (
    ["outgoing", "slack", "discord", "email", "ha", "netbox", "kuma"].includes(
      s.kind,
    )
  )
    await approved(s.target);
  if (
    s.kind === "telegram" &&
    (!/^\d{1,20}$/.test(s.user) || !/^\d+:[\w-]{25,}$/.test(s.token))
  )
    throw Error("bot");
  if (s.kind === "kuma" && !/^[\w-]+$/.test(s.token)) throw Error("push token");
  if (["netbox", "ha"].includes(s.kind) && !s.token) throw Error("token");
  if (s.kind === "push") {
    if (!s.subscription) throw Error("push");
    validPush(s.subscription.endpoint);
    await vapid(scope);
  }
  if (s.kind === "incoming") {
    const flow = s.flow && (await get(scope, "workflow", s.flow));
    if (
      !flow ||
      flow.data.spec.trigger !== "webhook" ||
      !flow.data.spec.enabled ||
      flow.data.spec.mcp !== s.mcp ||
      flow.data.spec.revision !== s.revision ||
      !s.devices.includes(flow.data.spec.device)
    )
      throw Error("workflow");
  }
  const key = uid(),
    secret = uid() + uid();
  await entries.insertOne(
    entry(scope, "integration", key, {
      name: s.name,
      kind: s.kind,
      mcp: s.mcp,
      revision: s.revision,
      devices: s.devices,
      enabled: true,
      cursor: Date.now(),
      sealed: await encrypt(
        JSON.stringify({ s, secret }),
        scope + "/integration/" + key,
      ),
    }),
  );
  return {
    key,
    secret: ["api", "prometheus", "incoming", "telegram"].includes(s.kind)
      ? secret
      : undefined,
  };
}
export async function resolveChannel(
  key: string,
  scope?: string,
): Promise<Context> {
  const row = await entries.findOne({
    kind: "integration",
    key,
    "data.enabled": true,
    ...(scope ? { scope } : {}),
  });
  if (!row || (await active(row.scope)).role !== "admin") throw Error("denied");
  const data = JSON.parse(
    await decrypt(row.data.sealed, row.scope + "/integration/" + key),
  );
  const s = channel.parse(data.s);
  await allowed(row.scope, s.mcp, s.revision, s.devices);
  return { scope: row.scope, key, s, secret: data.secret };
}
export function authentic(raw: string, expected: string) {
  const a = Buffer.from(raw),
    b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
export function telegramIdentity(raw: string, token: string, user: string) {
  const data = new URLSearchParams(raw),
    hash = data.get("hash") ?? "";
  if (new Set(data.keys()).size !== data.size) return false;
  data.delete("hash");
  data.sort();
  const values = Array.from(data, ([k, v]) => k + "=" + v).join("\n");
  const key = createHmac("sha256", "WebAppData").update(token).digest();
  const age = Date.now() / 1000 - Number(data.get("auth_date"));
  if (
    !(age >= -30 && age <= 300) ||
    !authentic(hash, createHmac("sha256", key).update(values).digest("hex"))
  )
    return false;
  return String(JSON.parse(data.get("user") ?? "{}").id) === user;
}
export async function snapshot({ scope, s }: Context) {
  const now = Date.now();
  return Promise.all(
    s.devices.map(async (device) => {
      const sample = (
        await history(scope, s.mcp, s.revision, device, now - hour, now, false)
      ).at(-1);
      return {
        device,
        at: sample?.at ?? null,
        values: sample?.values ?? {},
        errors: sample?.errors.length ?? null,
      };
    }),
  );
}
type Snapshot = Awaited<ReturnType<typeof snapshot>>;
export function exposition(rows: Snapshot) {
  const lines: string[] = [];
  for (const metric of [
    "sample_timestamp_seconds",
    "missing_reads",
    ...Object.keys(units),
  ]) {
    const data = rows.flatMap((r) => {
      const value =
        metric === "sample_timestamp_seconds"
          ? r.at && r.at / 1000
          : metric === "missing_reads"
            ? r.errors
            : r.values[metric as keyof typeof units];
      return value != null && Number.isFinite(value)
        ? [
            "relay_" +
              metric +
              "{device=" +
              JSON.stringify(r.device) +
              "} " +
              value,
          ]
        : [];
    });
    if (data.length) lines.push("# TYPE relay_" + metric + " gauge", ...data);
  }
  return lines.join("\n") + "\n";
}
async function request(base: string, path: string, body?: object, token = "") {
  const res = await pinned(base)(base.replace(/\/$/, "") + path, {
    method: body ? "POST" : "GET",
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: token } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    await res.body?.cancel();
    throw Error("delivery");
  }
  return res;
}
export async function registerBot(ctx: Context) {
  const origin = new URL(process.env.ORIGIN!);
  if (ctx.s.kind !== "telegram" || origin.protocol !== "https:")
    throw Error("origin");
  const r = await request(
    "https://api.telegram.org",
    "/bot" + ctx.s.token + "/setWebhook",
    {
      url: origin.origin + "/bridge/" + ctx.key + "/telegram",
      secret_token: ctx.secret,
      allowed_updates: ["message"],
    },
  );
  if (!(await r.json()).ok) throw Error("registration");
}
export async function telegram(ctx: Context, command: string) {
  const { s, key } = ctx;
  const rows = await snapshot(ctx);
  const reports = rows.map(
    ({ device, values: v, at }) =>
      device +
      " · " +
      (at ? new Date(at).toISOString() : "no sample") +
      "\nCPU " +
      (v.cpu ?? "—") +
      "% · RAM " +
      (v.memory?.toFixed(1) ?? "—") +
      "% · PPP " +
      (v.ppp ?? "—"),
  );
  const text = command.startsWith("/status")
    ? reports.join("\n\n")
    : command === "/devices"
      ? s.devices.join("\n")
      : command.startsWith("/")
        ? "/status · /devices · /start"
        : command;
  const url = process.env.ORIGIN;
  const keyboard = url?.startsWith("https://")
    ? {
        inline_keyboard: [
          [{ text: "Relay", web_app: { url: url + "/mini.html?id=" + key } }],
        ],
      }
    : undefined;
  const r = await request(
    "https://api.telegram.org",
    "/bot" + s.token + "/sendMessage",
    { chat_id: s.user, text, reply_markup: keyboard },
  );
  if (!(await r.json()).ok) throw Error("telegram");
}
export async function inbound(ctx: Context, eventId: string) {
  const { scope, key, s } = ctx;
  const flow = s.flow && (await get(scope, "workflow", s.flow));
  if (
    !flow ||
    flow.data.spec.mcp !== s.mcp ||
    flow.data.spec.revision !== s.revision ||
    !s.devices.includes(flow.data.spec.device)
  )
    throw Error("workflow");
  const claim = await entries.updateOne(
    { scope, kind: "incoming", key: key + "/" + eventId },
    { $setOnInsert: { created: new Date(), data: {} } },
    { upsert: true },
  );
  if (!claim.upsertedCount) return false;
  if (!(await enqueue(scope, flow.key, flow.data.version, "webhook")))
    throw Error("dispatch");
  return true;
}
export async function deliver(
  ctx: Context,
  event?: { key: string; device: string; state: string; at: number },
  report?: string,
) {
  const { s, scope } = ctx;
  const text =
    report ??
    (event
      ? event.device +
        " · " +
        event.state +
        " · " +
        new Date(event.at).toISOString()
      : "Relay · " + s.name);
  if (s.kind === "telegram") {
    await telegram(ctx, event || report ? text : "/status");
    return;
  }
  if (s.kind === "push") {
    validPush(s.subscription!.endpoint);
    await webpush.sendNotification(
      s.subscription!,
      JSON.stringify({ title: "Relay", body: text }),
      { vapidDetails: await vapid(scope), TTL: 300, timeout: 8000 },
    );
    return;
  }
  const root = (await approved(s.target)).href;
  const auth = s.token ? "Bearer " + s.token : "";
  if (["slack", "discord", "email"].includes(s.kind)) {
    const body =
      s.kind === "discord"
        ? { content: text, allowed_mentions: { parse: [] } }
        : s.kind === "slack"
          ? { text, unfurl_links: false }
          : { subject: "Relay notification", text };
    const r = await request(s.target, "", body, auth);
    await r.body?.cancel();
    return;
  }
  if (s.kind === "netbox") {
    const matches = [];
    for (const device of s.devices) {
      const r = await request(
        root,
        "/api/dcim/devices/?limit=1&name=" + encodeURIComponent(device),
        undefined,
        s.token.startsWith("nbt_") ? auth : "Token " + s.token,
      );
      const item = (await r.json()).results.find(
        (d: { name: string }) => d.name === device,
      );
      matches.push({
        device,
        matched: !!item,
        site: String(item?.site?.name ?? "").slice(0, 100),
        status: String(item?.status?.value ?? "").slice(0, 50),
      });
    }
    return matches;
  }
  if (s.kind === "outgoing") {
    const r = await request(
      s.target,
      "",
      {
        event: event ?? (report ? { state: "brief", text } : { state: "test" }),
        name: s.name,
      },
      auth,
    );
    await r.body?.cancel();
    return;
  }
  const rows = await snapshot(ctx);
  if (s.kind === "kuma") {
    const healthy = rows.every(
      (r) => r.at && Date.now() - r.at < 3600000 && r.errors === 0,
    );
    const r = await request(
      root,
      "/api/push/" +
        s.token +
        "?status=" +
        (healthy ? "up" : "down") +
        "&msg=Relay",
    );
    if (!(await r.json()).ok) throw Error("kuma");
  } else if (s.kind === "ha") {
    for (const row of rows) {
      const entity =
        "sensor.relay_" +
        ctx.key.slice(0, 8) +
        "_" +
        s.devices.indexOf(row.device);
      const r = await request(
        root,
        "/api/states/" + entity,
        {
          state: String(row.values.cpu ?? "unavailable"),
          attributes: {
            friendly_name: row.device + " CPU",
            unit_of_measurement: "%",
            ...row.values,
            sampled_at: row.at,
          },
        },
        auth,
      );
      await r.body?.cancel();
    }
  } else throw Error("type");
}
export async function deliverTick(now = Date.now()) {
  const due = entries
    .find({
      kind: "integration",
      "data.enabled": true,
      "data.brief.due": { $lte: now },
    })
    .limit(4);
  for await (const row of due) {
    const job = row.data.brief,
      next = daily(now, job.hour);
    if (
      !(
        await entries.updateOne(
          { _id: row._id, "data.enabled": true, "data.brief.due": job.due },
          { $set: { "data.brief.due": next } },
        )
      ).modifiedCount
    )
      continue;
    let status = "failed";
    try {
      const ctx = await resolveChannel(row.key, row.scope),
        s = ctx.s;
      const rows = await Promise.all(
        s.devices.map(async (device) => ({
          device,
          frames: await history(
            row.scope,
            s.mcp,
            s.revision,
            device,
            now - 24 * hour,
            now,
            false,
          ),
        })),
      );
      if (
        await entries.findOne({
          _id: row._id,
          "data.enabled": true,
          "data.brief.due": next,
        })
      ) {
        await deliver(ctx, undefined, brief(rows, job.fa));
        status = "sent";
      }
    } catch {
      status = "failed";
    }
    await entries.updateOne(
      { _id: row._id, "data.brief.due": next },
      { $set: { "data.brief.status": status } },
    );
  }

  const jobs = entries
    .find({
      kind: "integration",
      "data.enabled": true,
      "data.kind": {
        $in: [
          "telegram",
          "push",
          "outgoing",
          "slack",
          "discord",
          "email",
          "ha",
          "kuma",
        ],
      },
      $or: [{ "data.due": { $exists: false } }, { "data.due": { $lte: now } }],
    })
    .sort({ "data.due": 1 })
    .limit(32);
  for await (const row of jobs) {
    const where = {
      _id: row._id,
      "data.enabled": true,
      "data.due": row.data.due ?? null,
    };
    const periodic = ["kuma", "ha"].includes(row.data.kind);
    const lease = now + 120000;
    if (
      !(await entries.updateOne(where, { $set: { "data.due": lease } }))
        .modifiedCount
    )
      continue;
    const update: Record<string, unknown> = {
      "data.due": now + (periodic ? 60000 : 15000),
    };
    try {
      const e = periodic
        ? null
        : await entries.findOne(
            {
              scope: row.scope,
              kind: "metric-alert",
              $or: [
                { "data.at": { $gt: row.data.cursor } },
                {
                  "data.at": row.data.cursor,
                  key: { $gt: row.data.event ?? "" },
                },
              ],
              "data.mcp": row.data.mcp,
              "data.revision": row.data.revision,
              "data.device": { $in: row.data.devices },
            },
            { sort: { "data.at": 1, key: 1 } },
          );
      if (periodic || e) {
        const quiet =
          e &&
          (
            await get(
              row.scope,
              "quiet",
              row.data.mcp + ":" + row.data.revision,
            )
          )?.data;
        const skip =
          !!e &&
          suppressed(
            quiet as { start: number; end: number } | undefined,
            e.data.at,
          );
        if (!skip) {
          const ctx = await resolveChannel(row.key, row.scope);
          await deliver(
            ctx,
            e
              ? {
                  key: e.key,
                  device: e.data.device,
                  at: e.data.at,
                  state: e.data.state,
                }
              : undefined,
          );
        }
        Object.assign(update, {
          "data.last": now,
          "data.status": skip ? "muted" : "sent",
          "data.failures": 0,
        });
        if (e) {
          update["data.cursor"] = e.data.at;
          update["data.event"] = e.key;
        }
      }
    } catch {
      const failures = (row.data.failures ?? 0) + 1;
      Object.assign(update, {
        "data.status": "failed",
        "data.failures": failures,
        "data.due":
          now + Math.min(3600, 2 ** Math.min(failures, 8) * 15) * 1000,
      });
    }
    await entries.updateOne(
      { _id: row._id, "data.due": lease },
      { $set: update },
    );
  }
}
