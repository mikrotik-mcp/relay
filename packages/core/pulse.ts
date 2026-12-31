import { z } from "zod";
import { classify } from "./logs";
import { units, type Measure } from "./history";
export const channels = [
  "interfaces",
  "overview",
  "clients",
  "vpn",
  "activity",
  "logs",
  "connections",
] as const;
export type Channel = (typeof channels)[number];
export const streamSettings = z.strictObject({
  enabled: z.boolean(),
  url: z.string().trim().max(512),
  token: z
    .string()
    .regex(/^[!-~]{0,2048}$/)
    .optional(),
  keep: z.boolean().optional(),
  days: z.number().int().min(0).max(30),
  retry: z.number().int().min(1).max(60),
});
export type StreamSettings = z.infer<typeof streamSettings>;
export const defaults: StreamSettings = {
  enabled: false,
  url: "",
  days: 0,
  retry: 3,
};
export const port = z.object({
  name: z.string().min(1).max(256),
  running: z.boolean(),
  disabled: z.boolean(),
  rxRate: z.number().nonnegative().nullable(),
  txRate: z.number().nonnegative().nullable(),
  rxErrors: z.number().nullable(),
  txErrors: z.number().nullable(),
  rxDrops: z.number().nullable(),
  txDrops: z.number().nullable(),
});
export type Port = z.infer<typeof port>;
export type Frame = {
  device: string;
  at: number;
  channel: Channel;
  ports?: Port[];
  values?: Partial<
    Record<import("./history").Measure | "ipv4" | "ipv6", number>
  >;
  clients?: { ip: string; host: string; status: string }[];
  logs?: LogEvent[];
  events?: { at: number; tool: string; failed: boolean; ms: number }[];
  recordError?: boolean;
  fault?: boolean;
};
export function interfaces(input: unknown, device: string): Frame {
  const data = z
    .object({
      device: z.literal(device),
      ts: z.number().int().positive(),
      interfaces: z.array(port).max(2048),
      error: z.never().optional(),
    })
    .parse(input);
  return { device, at: data.ts, channel: "interfaces", ports: data.interfaces };
}
// SSE fields can cross TCP and UTF-8 boundaries. Never expose a raw frame.
export async function* decodeEvents(body: ReadableStream<Uint8Array>) {
  let buffer = "";
  const decoder = new TextDecoder();
  for await (const bytes of body) {
    const part = decoder.decode(bytes, { stream: true });
    buffer += part;
    if (buffer.length > 4_000_000) throw Error("frame size");
    const blocks = buffer.split(/\r?\n\r?\n/);
    buffer = blocks.pop()!;
    for (const block of blocks) {
      const lines = block.split(/\r?\n/),
        data = lines
          .filter((x) => x.startsWith("data:"))
          .map((x) => x.slice(5).trimStart())
          .join("\n");
      if (data)
        yield {
          event: lines
            .find((x) => x.startsWith("event:"))
            ?.slice(6)
            .trim(),
          data,
        };
    }
  }
}
export function share<T>(
  start: (publish: (value: T) => void, signal: AbortSignal) => Promise<void>,
) {
  const abort = new AbortController(),
    watchers = new Set<(value: T | null) => void>();
  let last: T | undefined;
  return {
    listen(fn: (value: T | null) => void) {
      watchers.add(fn);
      if (last !== undefined) fn(last);
      return () => {
        watchers.delete(fn);
        if (!watchers.size) abort.abort();
      };
    },
    signal: abort.signal,
    async run() {
      try {
        await start((value) => {
          last = value;
          for (const fn of watchers) fn(value);
        }, abort.signal);
      } finally {
        abort.abort();
        for (const fn of watchers) fn(null);
        watchers.clear();
      }
    },
  };
}
export type RatePoint = { at: number; rx: number; tx: number };
export function ratePoint(f: Frame, port: string): RatePoint | undefined {
  const p = f.ports?.find((p) => p.name === port);
  return p && p.rxRate !== null && p.txRate !== null
    ? { at: f.at, rx: p.rxRate, tx: p.txRate }
    : undefined;
}
export function stats(points: RatePoint[]) {
  if (!points.length) return;
  const total = points.map((p) => p.rx + p.tx);
  return {
    peak: Math.max(...total),
    mean: total.reduce((a, b) => a + b) / points.length,
  };
}
export function activity(raw: unknown, device: string) {
  const event = z
    .object({
      ts: z.number(),
      tool: z.string().regex(/^[\w.-]{1,120}$/),
      durationMs: z.number().nonnegative(),
      isError: z.boolean(),
      device: z.string().optional(),
      commands: z.array(z.object({ device: z.string() })).optional(),
      input: z
        .object({
          device: z.string().optional(),
          arguments: z.object({ device: z.string().optional() }).optional(),
        })
        .optional(),
    })
    .safeParse(raw);
  if (!event.success) return;
  const { ts, tool, durationMs, isError, input } = event.data;
  // With body capture off, MCP still publishes the resolved device.
  const targets = [
    event.data.device,
    input?.device,
    input?.arguments?.device,
    ...(event.data.commands ?? []).map((c) => c.device),
  ].filter(Boolean);
  if (targets.length && targets.every((d) => d === device))
    return { at: ts, tool, failed: isError, ms: durationMs };
}
export function liveChannel(field?: string): Channel | undefined {
  if (["rx", "tx", "interfaces", "portsUp"].includes(field ?? ""))
    return "interfaces";
  if (["cpu", "memory", "uptime"].includes(field ?? "")) return "overview";
  if (
    ["recent", "unknown", "disabled", "peers", "ppp", "ipsec"].includes(
      field ?? "",
    )
  )
    return "vpn";
}
export function measurement(
  frame: Frame | undefined,
  field: import("./history").Measure,
  port?: string,
) {
  if (!frame || frame.fault || frame.channel !== liveChannel(field)) return;
  if (!frame.ports) return frame.values?.[field];
  const ports = frame.ports;
  if (field === "interfaces") return ports.length;
  if (field === "portsUp")
    return ports.filter((p) => p.running && !p.disabled).length;
  const entries = port ? ports.filter((p) => p.name === port) : ports;
  const rates = entries.map((p) => (field === "rx" ? p.rxRate : p.txRate));
  if (rates.length && rates.every((n) => n !== null))
    return rates.reduce((a, b) => a + b, 0);
}
type Usage = ReturnType<typeof import("./openvpn").openVpnUsage>;
export function usageDelta(now: Usage, prev?: Usage) {
  if (
    !prev ||
    now.source !== prev.source ||
    now.from !== prev.from ||
    now.to !== prev.to
  )
    return;
  const down = now.total.downloadBytes - prev.total.downloadBytes,
    up = now.total.uploadBytes - prev.total.uploadBytes;
  if (down < 0 || up < 0) return;
  return {
    down,
    up,
    active: now.total.activeConnections - prev.total.activeConnections,
  };
}
export const logPacket = z.object({
  type: z.enum(["append", "snapshot"]),
  rows: z
    .array(
      z.object({
        id: z.string().max(80),
        timestamp: z.number().nullable(),
        topics: z.array(z.string().max(64)).max(32),
        message: z.string().max(65536),
      }),
    )
    .max(10000),
});
export type LogEvent = {
  key: string;
  at: number | null;
  topic: string;
  level: string;
  summary: string;
};
export function logEntry(row: z.infer<typeof logPacket>["rows"][number], sanitize: (message: string) => string): LogEvent {
  const { level, topic } = classify(row.topics.join(" ") + " " + row.message);
  return {
    key: JSON.stringify([row.id, row.timestamp]),
    at: row.timestamp,
    topic,
    level,
    summary: sanitize(row.message).slice(0, 320),
  };
}
export function logTail(
  previous: LogEvent[],
  payload: unknown,
  sanitize: (message: string) => string,
) {
  const { rows, type } = logPacket.parse(payload);
  const tail = new Map(
    (type === "snapshot" ? [] : previous).map((e) => [e.key, e]),
  );
  for (const row of rows.slice(-120)) {
    const event = logEntry(row, sanitize);
    tail.set(event.key, event);
  }
  return [...tail.values()]
    .sort((a, b) => (a.at ?? 0) - (b.at ?? 0))
    .slice(-120);
}
export type Rule = {
  field: "cpu" | "memory" | "rx" | "tx";
  limit: number;
  below: boolean;
};
export function breach(prev: Frame | undefined, next: Frame, rule: Rule) {
  if (!prev || prev.device !== next.device || prev.at >= next.at) return false;
  return [prev, next].every((f) => {
    const n = measurement(f, rule.field);
    return n !== undefined && (rule.below ? n < rule.limit : n > rule.limit);
  });
}
export type Clip = {
  at: number;
  values: Partial<Record<Measure, number>>;
  fault?: boolean;
};
export function archiveSample(frame: Frame): Clip | undefined {
  if (!["interfaces", "overview", "vpn"].includes(frame.channel)) return;
  const values: Clip["values"] = {};
  for (const field of Object.keys(units) as Measure[]) {
    const n = measurement(frame, field);
    if (n !== undefined && Number.isFinite(n)) values[field] = n;
  }
  return { at: frame.at, values, ...(frame.fault ? { fault: true } : {}) };
}
export function replayPoints(samples: Clip[], field: Measure) {
  return samples
    .flatMap(({ at, values }) => {
      const mean = values[field];
      return mean === undefined
        ? []
        : [{ at, min: mean, max: mean, mean, count: 1 }];
    })
    .sort((a, b) => a.at - b.at);
}
