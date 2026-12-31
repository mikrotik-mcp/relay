import { z } from "zod";

// Only fields explicitly supported by Relay may cross the MCP resource boundary.
export const topics = [
  "timeline",
  "incidents",
  "devices",
  "device",
  "interfaces",
  "health",
  "loss",
  "wifi",
  "vpn",
  "traffic",
  "logs",
  "alerts",
  "drift",
  "attacks",
  "audits",
  "tools",
  "tool",
  "module",
  "changes",
  "failures",
  "rollouts",
  "transactions",
  "safe-mode",
  "status",
] as const;
export type Topic = (typeof topics)[number];
export const templates = {
  device: "device",
  interfaces: "device",
  tool: "tool",
  module: "slug",
} as const;
const token = z.string().regex(/^[\w.-]{1,128}$/);
const device = z.string().max(128);
const count = z.int().nonnegative();
const number = z.number().nonnegative().nullish();
const seq = z.int().positive();
const label = z.string().max(128);
const event = z.object({
  sequence: seq,
  at: count.max(8640000000000000),
  device: device.optional(),
  kind: z.enum([
    "tool",
    "safe-mode",
    "health",
    "config",
    "loss",
    "logs",
    "wifi",
    "vpn",
    "traffic",
    "reachability",
    "drift",
    "attack",
    "audit",
    "alert",
    "transaction",
    "rollout",
    "link",
  ]),
  tool: token.optional(),
  module: token.optional(),
  risk: token.optional(),
  ok: z.boolean().optional(),
  durationMs: number,
  state: token.optional(),
  total: number,
  warnings: number,
  errors: number,
  critical: number,
  radios: number,
  clients: number,
  sessions: number,
  hosts: number,
  rxBps: number,
  txBps: number,
  flagged: z.boolean().optional(),
  severity: token.optional(),
  ruleId: label.optional(),
  phase: label.optional(),
  id: label.optional(),
  action: label.optional(),
  name: label.optional(),
});
const incident = z.object({
  device: device.optional(),
  signal: token,
  name: label.optional(),
  openedBy: seq,
  closedBy: seq.optional(),
  durationMs: number,
  precedingChange: z
    .object({ sequence: seq, tool: token, elapsedMs: count })
    .optional(),
});
export const recording = z.object({
  timestamp: z.iso.datetime({ offset: true }),
  revision: count,
  dropped: count,
  events: z.array(event).max(40),
  incidents: z.array(incident).max(40).optional(),
});
export type Recording = z.infer<typeof recording>;
export type LiveEvent = Recording["events"][number];
const health = z.object({
  device,
  reachable: z.boolean().nullish(),
  checkedAt: number,
  latencyMs: number,
  cpuLoad: number,
  memUsedPct: number,
  hddUsedPct: number,
  uptime: label.nullish(),
});
const port = z.object({
  name: label,
  type: label.nullish(),
  running: z.boolean(),
  disabled: z.boolean(),
  rxBps: number,
  txBps: number,
  rxDrops: number,
  txDrops: number,
  rxErrors: number,
  txErrors: number,
  linkDowns: number,
});
const snapshot = recording.extend({
  subscribed: z.literal(true),
  device: device.optional(),
  state: z.enum(["waiting", "ready", "unavailable"]).optional(),
  sampledAt: number,
  interfaces: z.array(port).max(2048).optional(),
  health: health.optional(),
  safeMode: z.boolean().optional(),
  readOnly: z.boolean().optional(),
  memoryEnabled: z.boolean().optional(),
  alertsEnabled: z.boolean().optional(),
  sessions: z
    .array(z.object({ device, active: z.boolean() }))
    .max(512)
    .optional(),
  devices: z
    .array(
      z.union([
        health.extend({
          primaryJitterMs: number,
          addresses: z
            .array(z.object({ sent: count, lost: count, pct: number }))
            .max(64)
            .optional(),
        }),
        z
          .object({
            name: device,
            transport: z.string().max(48).optional(),
            isDefault: z.boolean().optional(),
            interfaces: z.string().optional(),
          })
          .transform((r) => ({
            device: r.name,
            transport: r.transport,
            isDefault: r.isDefault,
            canSample: !!r.interfaces,
          })),
      ]),
    )
    .max(512)
    .optional(),
});
export type ResourceFrame = z.infer<typeof snapshot>;
export type Catalog = {
  topics: Topic[];
  devices: string[];
  version?: string;
  session: string;
  checks: boolean;
};
export const proxySnapshot = z.object({
  routerUptimeSeconds: count,
  rules: z
    .array(
      z.object({
        id: z.string().regex(/^\*[\da-f]+$/i),
        bytes: z.string().regex(/^\d{1,32}$/),
        matched: z.boolean(),
        invalid: z.boolean(),
        disabled: z.boolean(),
        passthrough: z.boolean(),
        protocol: z.string().max(24),
      }),
    )
    .max(1024),
});
export type ProxySnapshot = z.infer<typeof proxySnapshot>;

export function projectResource(
  input: unknown,
  devices: string[],
  global: boolean,
  target?: string,
) {
  const frame = snapshot.parse(input);
  const visible = (d?: string) =>
    d === undefined ? global : devices.includes(d) && (!target || target === d);
  if (target && frame.device !== target) throw Error("device");
  if (frame.device && !visible(frame.device)) throw Error("scope");
  if (frame.health && !visible(frame.health.device)) throw Error("scope");
  if (!target) {
    delete frame.interfaces;
    delete frame.safeMode;
  }
  frame.devices = frame.devices?.filter((r) => visible(r.device));
  frame.sessions = frame.sessions?.filter((r) => visible(r.device));
  frame.events = frame.events.filter((e) => visible(e.device));
  const portName = (s: string) => (/^[\w.-][\w. -]{0,62}$/.test(s) ? s : "—");
  for (const port of frame.interfaces ?? []) port.name = portName(port.name);
  for (const e of frame.events) if (e.name) e.name = portName(e.name);
  const byId = new Map(frame.events.map((e) => [e.sequence, e]));
  frame.incidents = frame.incidents?.filter(
    (i) =>
      visible(i.device) &&
      byId.has(i.openedBy) &&
      byId.get(i.openedBy)?.device === i.device,
  );
  for (const i of frame.incidents ?? []) {
    if (i.signal === "link" && i.name) i.name = portName(i.name);
    if (
      i.closedBy &&
      (!byId.has(i.closedBy) || byId.get(i.closedBy)?.device !== i.device)
    ) {
      delete i.closedBy;
      delete i.durationMs;
    }
    if (i.precedingChange) {
      const prior = byId.get(i.precedingChange.sequence);
      if (
        !prior ||
        prior.device !== i.device ||
        prior.tool !== i.precedingChange.tool ||
        !prior.ok ||
        prior.risk === "READ"
      )
        delete i.precedingChange;
    }
  }
  return frame;
}
