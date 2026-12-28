import type { Reading, Flow, Port } from "./telemetry";
import { parseDuration } from "./duration";

export const sampleTools = [
  "get_system_resources",
  "list_interfaces",
  "monitor_interface_traffic",
  "list_wireguard_peers",
  "get_ppp_active",
  "get_ipsec_active_peers",
  "list_routes",
  "list_ipv6_routes",
] as const;
export type SampleTool = (typeof sampleTools)[number];
export const units = {
  cpu: "%",
  memory: "%",
  uptime: "s",
  rx: "bit/s",
  tx: "bit/s",
  interfaces: "",
  portsUp: "",
  peers: "",
  recent: "",
  unknown: "",
  disabled: "",
  ppp: "",
  ipsec: "",
  routes4: "",
  routes6: "",
} as const;
export type Measure = keyof typeof units;
export type Sample = {
  at: number;
  finished?: number;
  id: string;
  source: "manual" | "watch";
  values: Partial<Record<Measure, number>>;
  flows?: Flow[];
  ports?: Port[];
  omitted?: number;
  errors: SampleTool[];
  times: Partial<Record<SampleTool, number>>;
};
export function frameTime(s: Sample) {
  return Math.max(s.at, s.finished ?? 0, ...Object.values(s.times));
}
export const hour = 3600000;
export const retention = 30 * 24 * hour;

// Store typed measurements only. No raw device responses, credentials or client identities.
export function measure(sample: Sample, r: Reading) {
  const v = sample.values,
    m = r.metric;
  if (r.tool === "get_system_resources") {
    const match = /^CPU (\d+)% · uptime ([\w:.-]+)/.exec(r.value);
    if (!match || Number(match[1]) > 100) return false;
    v.cpu = Number(match[1]);
    const d = parseDuration(match[2], true);
    if (d)
      v.uptime = d.days * 86400 + d.hours * 3600 + d.minutes * 60 + d.seconds;
    if (m?.kind === "memory" && m.total > 0)
      v.memory = (100 * m.used) / m.total;
    return true;
  }
  switch (m?.kind) {
    case "traffic":
      sample.flows = m.rows;
      sample.omitted = m.omitted;
      // Summed interface rates may include both a tunnel and its transport.
      if (m.rows.length && !m.omitted) {
        v.rx = m.rows.reduce((a, b) => a + b.rx, 0);
        v.tx = m.rows.reduce((a, b) => a + b.tx, 0);
      }
      break;
    case "interfaces":
      v.interfaces = m.total;
      v.portsUp = m.active;
      break;
    case "wireguard":
      v.peers = m.total;
      v.recent = m.recent;
      v.unknown = m.unknown;
      v.disabled = m.disabled;
      break;
    case "sessions":
      v[r.tool === "get_ppp_active" ? "ppp" : "ipsec"] = m.count;
      break;
    case "routes":
      v[r.tool === "list_routes" ? "routes4" : "routes6"] = m.active;
      break;
    default:
      return false;
  }
  return true;
}

export type Point = {
  at: number;
  count: number;
  min: number;
  max: number;
  mean: number;
};
export function hourlyTrend(
  samples: Sample[],
  field: Measure,
  start: number,
  end: number,
  port = "",
) {
  const hours = new Map<number, Point>();
  for (const p of trend(samples, field, start, end, samples.length + 1, port)) {
    const at = Math.floor(p.at / hour) * hour;
    const prev = hours.get(at);
    if (!prev) hours.set(at, { ...p, at });
    else {
      prev.min = Math.min(prev.min, p.min);
      prev.max = Math.max(prev.max, p.max);
      prev.mean += (p.mean - prev.mean) / ++prev.count;
    }
  }
  return [...hours.values()];
}
// Keep extrema as well as the mean, so short spikes survive aggregation.
export function trend(
  samples: Sample[],
  field: Measure,
  start: number,
  end: number,
  bins = 240,
  port = "",
) {
  const buckets = new Map<number, Point>();
  const span = Math.max(1, Math.ceil((end - start) / bins));
  for (const sample of samples) {
    if (sample.at < start || sample.at > end) continue;
    const value =
      port && (field === "rx" || field === "tx")
        ? sample.flows?.find((f) => f.name === port)?.[field]
        : sample.values[field];
    if (value === undefined || !Number.isFinite(value)) continue;
    const index =
      samples.length <= bins
        ? sample.at
        : Math.min(bins - 1, Math.floor((sample.at - start) / span));
    const b = buckets.get(index);
    if (!b)
      buckets.set(index, {
        at: sample.at,
        count: 1,
        min: value,
        max: value,
        mean: value,
      });
    else {
      b.at = Math.max(b.at, sample.at);
      b.min = Math.min(b.min, value);
      b.max = Math.max(b.max, value);
      b.mean += (value - b.mean) / ++b.count;
    }
  }
  return [...buckets.values()].sort((a, b) => a.at - b.at);
}
