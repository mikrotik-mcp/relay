import { policyFor } from "../../packages/core/governance";
import { guardLogProgress } from "./log-progress";
import type { VpnSnapshot } from "../../packages/core/openvpn";
import { setTimeout as delay } from "node:timers/promises";
import { hour, measure, type Sample } from "../../packages/core/history";
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { z } from "zod";
import { entries, get, save, uid } from "../../packages/db";
import { id, alias, type Profile } from "../../packages/core/contracts";
import {
  resolvePinnedHost,
  clean,
  connection,
  pinned,
  endpoint,
  encrypt,
  decrypt,
} from "../../packages/core/security";
import { active } from "../../packages/core/runner";
import { connectForRead } from "../../packages/core/mcp";
import {
  archiveSample,
  type Clip,
  logTail,
  type LogEvent,
  channels,
  decodeEvents,
  defaults,
  activity,
  interfaces,
  share,
  streamSettings,
  type Channel,
  type Frame,
  type StreamSettings,
} from "../../packages/core/pulse";

export const pulse = new Hono<{
  Variables: { scope: string; role: string; sid: string };
}>();
type Config = StreamSettings & { version: string; revision: string };
async function config(scope: string, p: Profile) {
  const data = (await get(scope, "live-feed", p.key))?.data;
  if (p.adapter !== "mcp") throw Error("profile");
  return data?.revision === p.revision ? (data as Config) : undefined;
}
export async function load(scope: string, key: string) {
  const p = await connection(scope, id.parse(key)),
    cfg = await config(scope, p);
  if (!cfg?.enabled) throw Error("disabled");
  return { p, cfg };
}
function address(cfg: StreamSettings, path: string) {
  endpoint(cfg.url, "dashboard");
  return cfg.url.replace(/\/+$/, "") + path;
}
function request(cfg: StreamSettings, path: string, signal: AbortSignal) {
  const url = address(cfg, path);
  return pinned(
    url,
    "mcp",
    cfg.token ? { Authorization: "Bearer " + cfg.token } : {},
  )(url, { signal });
}
export async function clear(cfg: Config, scope: string, p: Profile) {
  return {
    ...cfg,
    token: cfg.token ? await decrypt(cfg.token, scope + "/live/" + p.key) : "",
  };
}
export async function allowed(p: Profile, signal: AbortSignal) {
  const session = await connectForRead(p, signal);
  try {
    return session.devices;
  } finally {
    await session.close();
  }
}
pulse.get("/:key", async (c) => {
  const scope = c.get("scope"),
    p = await connection(scope, id.parse(c.req.param("key"))),
    cfg = await config(scope, p);
  const { token, ...form } = cfg ?? defaults;
  return c.json(
    c.get("role") === "admin"
      ? { ...form, keep: !!token }
      : { enabled: form.enabled, retry: form.retry },
  );
});
pulse.post("/:key/:action", async (c) => {
  if (c.get("role") !== "admin") return c.body(null, 403);
  const scope = c.get("scope"),
    p = await connection(scope, id.parse(c.req.param("key"))),
    prev = await config(scope, p);
  const { keep, token, ...settings } = streamSettings.parse(await c.req.json());
  if (settings.url || settings.enabled) endpoint(settings.url, "dashboard");
  const secret = token
    ? await encrypt(token, scope + "/live/" + p.key)
    : keep && prev?.url === settings.url
      ? prev.token
      : "";
  const cfg = {
    ...settings,
    token: secret,
    revision: p.revision,
    version: uid(),
  };
  const action = c.req.param("action");
  if (action === "save") {
    if (cfg.days) await ensureExpiry();
    await save(scope, "live-feed", p.key, cfg);
    if (prev?.days && cfg.days < prev.days) {
      const filter = { scope, kind: "pulse-hour", "data.mcp": p.key };
      if (!cfg.days) await entries.deleteMany(filter);
      else
        await entries.updateMany(filter, [
          {
            $set: {
              "data.liveExpires": {
                $min: [
                  "$data.liveExpires",
                  { $add: ["$created", (24 * cfg.days + 1) * hour] },
                ],
              },
            },
          },
        ]);
    }
    return c.json({ keep: !!secret });
  }
  if (action !== "test") return c.body(null, 404);
  const signal = AbortSignal.timeout(p.timeoutMs),
    verified = await clear(cfg, scope, p);
  const res = await request(verified, "/api/devices", signal);
  if (!res.ok) throw Error("dashboard");
  const rows = z
    .object({
      devices: z.array(
        z.object({ name: z.string(), disabled: z.boolean().optional() }),
      ),
    })
    .parse(await res.json());
  const access = await allowed(p, signal);
  const devices = access.filter((d) =>
    rows.devices.some((r) => r.name === d && !r.disabled),
  );
  if (!devices.length) throw Error("scope");
  const probe = interfaceFeed(verified, devices[0], signal);
  const frame = await probe.next();
  await probe.return(undefined);
  if (!frame.value) throw Error("no feed");
  return c.json({
    devices,
    interfaces: frame.value.ports?.length,
    channels: ["interfaces"],
  });
});
async function* interfaceFeed(
  cfg: StreamSettings,
  device: string,
  signal: AbortSignal,
) {
  const stop = new AbortController();
  try {
    const res = await request(
      cfg,
      "/api/interfaces/stream?device=" + encodeURIComponent(device),
      AbortSignal.any([signal, stop.signal]),
    );
    if (
      !res.ok ||
      !res.body ||
      !res.headers.get("content-type")?.startsWith("text/event-stream")
    )
      throw Error("stream");
    for await (const event of decodeEvents(res.body)) {
      if (event.event === "interfaces")
        yield interfaces(JSON.parse(event.data), device);
    }
  } finally {
    stop.abort();
  }
}
async function pump(
  cfg: Config,
  p: Profile,
  channel: Channel,
  device: string,
  send: (f: Frame) => void,
  signal: AbortSignal,
) {
  if (channel === "logs") {
    let logs: LogEvent[] = [];
    return followLogs(cfg, p, device, (packet) => {
      logs = logTail(logs, packet, clean);
      send({ at: Date.now(), device, channel: "logs", logs });
    }, signal);
  }
  if (channel === "activity") {
    const res = await request(cfg, "/api/sse", signal);
    if (!res.ok || !res.body) throw Error("events");
    const events: NonNullable<Frame["events"]> = [];
    for await (const e of decodeEvents(res.body)) {
      if (e.event === "hello")
        send({ channel, device, at: Date.now(), events: [] });
      if (e.event !== "tool") continue;
      const raw = JSON.parse(e.data);
      if (typeof raw.input === "string") {
        try {
          raw.input = JSON.parse(raw.input);
        } catch {
          delete raw.input;
        }
      }
      const match = activity(raw, device);
      if (match) {
        events.unshift(match);
        events.length = Math.min(60, events.length);
        send({ device, channel, at: Date.now(), events: [...events] });
      }
    }
    return;
  }
  if (channel !== "interfaces") {
    while (!signal.aborted) {
      const timed = AbortSignal.any([signal, AbortSignal.timeout(p.timeoutMs)]);
      if (channel === "clients") {
        const res = await request(
          cfg,
          "/api/clients?device=" + encodeURIComponent(device),
          timed,
        );
        if (!res.ok) throw Error("clients");
        const clients = z
          .array(
            z.object({
              ip: z.string().max(64),
              host: z.string().max(256),
              status: z.string().max(80),
            }),
          )
          .max(5000)
          .parse((await res.json()).devices);
        send({ channel, device, at: Date.now(), clients });
      } else {
        const session = await connectForRead(p, timed);
        try {
          const sample: Sample = {
            id: uid(),
            source: "manual",
            at: Date.now(),
            errors: [],
            times: {},
            values: {},
          };
          const values: NonNullable<Frame["values"]> = sample.values;
          if (channel === "connections") {
            for (const name of ["ipv4", "ipv6"] as const) {
              const n = await session
                .connectionCount(device, name === "ipv6")
                .catch(() => undefined);
              if (n !== undefined) values[name] = n;
            }
          } else {
            const tools =
              channel === "overview"
                ? ["get_system_resources"]
                : [
                    "list_wireguard_peers",
                    "get_ppp_active",
                    "get_ipsec_active_peers",
                  ];
            for (const name of tools) {
              const reading = await session
                .observe(name, device)
                .catch(() => null);
              if (reading) measure(sample, reading);
            }
          }
          if (!Object.keys(values).length) throw Error("no readings");
          send({ device, channel, at: Date.now(), values });
        } finally {
          await session.close();
        }
      }
      await delay(10000, undefined, { signal });
    }
    return;
  }

  if (channel === "interfaces") {
    const stop = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => stop.abort(), p.timeoutMs);
    };
    reset();
    try {
      for await (const frame of interfaceFeed(
        cfg,
        device,
        AbortSignal.any([stop.signal, signal]),
      )) {
        reset();
        send(frame);
      }
    } finally {
      clearTimeout(timer);
    }
  }
}
const hubs = new Map<string, ReturnType<typeof share<Frame>>>();
function listen(
  key: string,
  start: Parameters<typeof share<Frame>>[0],
  fn: (frame: Frame | null) => void,
) {
  let hub = hubs.get(key);
  if (hub && !hub.signal.aborted) return hub.listen(fn);
  hub = share(start);
  hubs.set(key, hub);
  const stop = hub.listen(fn);
  void hub
    .run()
    .catch(() => {})
    .finally(() => {
      if (hubs.get(key) === hub) hubs.delete(key);
    });
  return stop;
}
pulse.get("/:key/feed", async (c) => {
  const scope = c.get("scope"),
    { p, cfg } = await load(scope, c.req.param("key"));
  if (c.req.query("revision") && c.req.query("revision") !== p.revision)
    return c.body(null, 403);
  const devices = z.array(alias).min(1).max(16).parse(c.req.queries("device"));
  const selected = z
    .array(z.enum(channels))
    .min(1)
    .max(channels.length)
    .parse(c.req.queries("channel"));
  const access = await allowed(
    p,
    AbortSignal.any([c.req.raw.signal, AbortSignal.timeout(p.timeoutMs)]),
  );
  if (devices.some((d) => !access.includes(d))) return c.body(null, 403);
  const resolved = await clear(cfg, scope, p);
  const privateLogs =
    selected.includes("logs") &&
    (c.get("role") !== "admin" || (await policyFor(scope)).privacy);
  return streamSSE(c, async (s) => {
    const stops: (() => void)[] = [],
      pending = new Map<string, Frame>();
    const start = Date.now();
    const stop = () => {
      for (const off of stops.splice(0)) off();
    };
    s.onAbort(stop);
    try {
      for (const device of new Set(devices))
        for (const channel of new Set(selected)) {
          const key = JSON.stringify([
            scope,
            p.key,
            cfg.version,
            device,
            channel,
          ]);
          let off: () => void, timer: ReturnType<typeof setTimeout> | undefined;
          const attach = () =>
            listen(
              key,
              (send, signal) =>
                recordWhileViewing(
                  scope,
                  resolved,
                  p,
                  channel,
                  device,
                  send,
                  signal,
                ),
              (frame) => {
                if (privateLogs && frame?.logs)
                  frame = {
                    ...frame,
                    logs: frame.logs.map(({ key, level, topic, at }) => ({
                      key,
                      level,
                      topic,
                      at,
                      summary: "",
                    })),
                  };
                pending.set(
                  key,
                  frame ?? { device, channel, at: Date.now(), fault: true },
                );
                if (frame === null && stops.length) {
                  timer = setTimeout(() => {
                    if (!s.aborted && stops.length) off = attach();
                  }, cfg.retry * 1000);
                }
              },
            );
          off = attach();
          stops.push(() => {
            clearTimeout(timer);
            off();
          });
        }
      let checked = 0,
        ping = 0;
      while (!s.aborted && Date.now() - start < 300000) {
        if (Date.now() - checked >= 3000) {
          const user = await active(scope),
            login = await get(scope, "login-session", c.get("sid"));
          if (
            user.role !== c.get("role") ||
            (selected.includes("logs") &&
              !privateLogs &&
              (await policyFor(scope)).privacy) ||
            (await load(scope, p.key)).cfg.version !== cfg.version ||
            !login ||
            login.data.revoked ||
            login.data.epoch !== user.epoch ||
            login.data.expires <= Date.now()
          )
            break;
          checked = Date.now();
        }
        if (pending.size || Date.now() - ping > 12000) {
          const frames = Array.from(pending.values());
          pending.clear();
          await s.writeSSE({
            data: JSON.stringify(frames),
            retry: cfg.retry * 1000,
          });
          ping = Date.now();
        }
        await s.sleep(300);
      }
    } finally {
      stop();
    }
  });
});

pulse.get("/:key/client", async (c) => {
  const scope = c.get("scope"),
    { p, cfg } = await load(scope, c.req.param("key"));
  const device = alias.parse(c.req.query("device")),
    ip = z.ipv4().parse(c.req.query("ip"));
  const signal = AbortSignal.any([
    c.req.raw.signal,
    AbortSignal.timeout(p.timeoutMs),
  ]);
  if (!(await allowed(p, signal)).includes(device)) return c.body(null, 403);
  // Only inspect existing queues. Bulk sampling can reset accounting counters.
  const r = await request(
    await clear(cfg, scope, p),
    "/api/clients/traffic?" + new URLSearchParams({ device, ip }),
    signal,
  );
  if (!r.ok || (await load(scope, p.key)).cfg.version !== cfg.version)
    throw Error("access");
  return c.json(
    z
      .object({
        ip: z.literal(ip),
        source: z.enum(["none", "queue"]),
        rxBitsPerSec: z.number(),
        txBitsPerSec: z.number(),
      })
      .parse(await r.json()),
  );
});

// Private on-demand reads stay outside the shared stream and replay.
pulse.post("/:key/private/openvpn", async (c) => {
  const scope = c.get("scope"),
    { p, cfg } = await load(scope, c.req.param("key"));
  const { device, revision } = z
    .strictObject({ device: alias, revision: id })
    .parse(await c.req.json());
  if (revision !== p.revision || !p.devices.includes(device))
    return c.body(null, 403);
  const privateDetails =
    !(await policyFor(scope)).privacy && c.get("role") !== "viewer";
  const session = await connectForRead(
    p,
    AbortSignal.any([c.req.raw.signal, AbortSignal.timeout(85000)]),
  );
  try {
    if (!session.devices.includes(device)) return c.body(null, 403);
    let snapshot: VpnSnapshot | undefined;
    const { metric } = await session.observe(
      "analyze_ovpn_usage",
      device,
      false,
      privateDetails
        ? (s) => {
            snapshot = s;
          }
        : undefined,
    );
    if (
      metric?.kind !== "openvpn" ||
      (await load(scope, p.key)).cfg.version !== cfg.version
    )
      return c.body(null, 409);
    c.header("Cache-Control", "private, no-store");
    return c.json({
      report: metric,
      snapshot: (await policyFor(scope)).privacy ? undefined : snapshot,
      at: Date.now(),
    });
  } finally {
    await session.close();
  }
});

export async function followLogs(
  cfg: Config,
  p: Profile,
  device: string,
  receive: (packet: unknown) => void,
  signal: AbortSignal,
) {
  const url = new URL(address(cfg, "/api/logs/live"));
  url.searchParams.set("device", device);
  const host = url.host,
    serverName = url.hostname;
  url.hostname = await resolvePinnedHost(url, "mcp");
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  signal.throwIfAborted();
  await new Promise<void>((resolve, reject) => {
    const Client = WebSocket as unknown as {
      new (url: string, options: Bun.WebSocketOptions): WebSocket;
    };
    const socket = new Client(url.href, {
      headers: {
        Host: host,
        ...(cfg.token ? { Authorization: "Bearer " + cfg.token } : {}),
      },
      tls: { serverName, rejectUnauthorized: true },
    });
    const guard = guardLogProgress(
      p.timeoutMs,
      async (signal) => {
        const res = await request(
          cfg,
          "/api/logs?" + new URLSearchParams({ device }),
          signal,
        );
        if (!res.ok) throw Error("logs");
        return res.json();
      },
      receive,
      () => finish(true),
    );
    const abort = () => finish(false);
    function finish(failed: boolean) {
      guard.stop();
      signal.removeEventListener("abort", abort);
      socket.onmessage = null;
      socket.onerror = null;
      socket.onclose = null;
      socket.close();
      if (failed) reject(Error("logs"));
      else resolve();
    }
    signal.addEventListener("abort", abort, { once: true });
    socket.onmessage = (e) => {
      try {
        if (typeof e.data !== "string" || e.data.length > 8_000_000)
          throw Error();
        guard.accept(JSON.parse(e.data));
      } catch {
        finish(true);
      }
    };
    socket.onerror = socket.onclose = () => finish(true);
  });
}
let expiry: Promise<string> | undefined;
function ensureExpiry() {
  return (expiry ??= entries
    .createIndex(
      { "data.liveExpires": 1 },
      {
        expireAfterSeconds: 0,
        partialFilterExpression: { kind: "pulse-hour" },
      },
    )
    .catch((e) => {
      expiry = undefined;
      throw e;
    }));
}
// One writer per shared source, even with multiple browser subscribers.
async function recordWhileViewing(
  scope: string,
  cfg: Config,
  p: Profile,
  channel: Channel,
  device: string,
  send: (f: Frame) => void,
  signal: AbortSignal,
) {
  let last = -1,
    busy = false;
  const record = (f: Frame) => {
    send(f);
    if (!cfg.days || busy || signal.aborted) return;
    const slot = Math.floor(f.at / 10000);
    if (last === slot || Math.abs(Date.now() - f.at) > hour) return;
    const clip = archiveSample(f);
    if (!clip) return;
    last = slot;
    busy = true;
    void (async () => {
      await ensureExpiry();
      if ((await load(scope, p.key)).cfg.version !== cfg.version) return;
      const bucket = Math.floor(f.at / hour);
      const key = JSON.stringify([p.key, p.revision, device, bucket]);
      await entries.updateOne(
        { scope, kind: "pulse-hour", key },
        {
          $setOnInsert: {
            created: new Date(bucket * hour),
            "data.device": device,
            "data.mcp": p.key,
            "data.revision": p.revision,
            "data.liveExpires": new Date((bucket + 1 + cfg.days * 24) * hour),
          },
          $set: { ["data.samples." + channel + "_" + slot]: clip },
        },
        { upsert: true },
      );
    })()
      .catch(() => {
        if (!signal.aborted) send({ ...f, recordError: true });
      })
      .finally(() => {
        busy = false;
      });
  };
  try {
    await pump(cfg, p, channel, device, record, signal);
  } catch (e) {
    if (!signal.aborted)
      record({ at: Date.now(), device, channel, fault: true });
    throw e;
  }
}
pulse.get("/:key/history", async (c) => {
  const scope = c.get("scope"),
    { p, cfg } = await load(scope, c.req.param("key"));
  const targets = z.array(alias).min(1).max(16).parse(c.req.queries("device"));
  if (
    c.req.query("revision") !== p.revision ||
    targets.some((d) => !p.devices.includes(d))
  )
    return c.body(null, 403);
  c.header("Cache-Control", "private, no-store");
  if (!cfg.days) return c.json({ days: 0 });
  const until = z.coerce
    .number()
    .int()
    .positive()
    .max(Date.now() + 60000)
    .parse(c.req.query("end") ?? Date.now());
  const start = Math.max(until - hour, Date.now() - cfg.days * 24 * hour);
  const allow = await allowed(
    p,
    AbortSignal.any([c.req.raw.signal, AbortSignal.timeout(p.timeoutMs)]),
  );
  if (targets.some((d) => !allow.includes(d))) return c.body(null, 403);
  const data: Record<string, Clip[]> = Object.create(null);
  for (const device of targets) data[device] = [];
  const keys = targets.flatMap((d) =>
    [start, until].map((at) =>
      JSON.stringify([p.key, p.revision, d, Math.floor(at / hour)]),
    ),
  );
  const cursor = entries.find({
    scope,
    kind: "pulse-hour",
    key: { $in: keys },
    "data.liveExpires": { $gt: new Date() },
  });
  for await (const row of cursor) {
    const slots = row.data.samples as Record<string, Clip>;
    data[row.data.device]?.push(
      ...Object.values(slots).filter((s) => s.at >= start && s.at <= until),
    );
  }
  if ((await load(scope, p.key)).cfg.version !== cfg.version)
    return c.body(null, 403);
  return c.json({ days: cfg.days, start, until, data });
});
