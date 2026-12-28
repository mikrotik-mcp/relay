import { hour, type Measure, type Sample } from "./history";

export type Condition = {
  field: Measure;
  op: "above" | "below" | "missing" | "unusual" | "drop";
  value: number;
};
export type Rule = {
  watcher?: { provider: string; priceRevision: string; lang: string };
  device: string;
  conditions: Condition[];
  match: "all" | "any";
  repeat: number;
  enabled: boolean;
};
export type RuleState = Rule & {
  key: string;
  active?: boolean;
  hits?: number;
  since?: number;
  last?: number;
};
export type AlertEvent = {
  diagnosis?: {
    text: string;
    model: string;
    evidence: { source: string; at: number; values: Sample["values"] }[];
  };
  analysis?: string;
  key: string;
  device: string;
  rule: string;
  at: number;
  state: "open" | "recovered";
  conditions: Condition[];
  values: Sample["values"];
  seen: boolean;
  sample: string;
};
function median(arr: number[]) {
  const a = arr.toSorted((a, b) => a - b);
  return (a[Math.floor((a.length - 1) / 2)] + a[Math.floor(a.length / 2)]) / 2;
}
export function outlier(rows: Sample[], field: Measure) {
  const value = rows.at(-1)?.values[field];
  const previous = rows.slice(-61, -1).flatMap((r) => r.values[field] ?? []);
  if (value === undefined || previous.length < 8) return;
  const typical = median(previous);
  const mad = median(previous.map((n) => Math.abs(n - typical)));
  const threshold = Math.max(
    4.5 * mad,
    Math.abs(typical) * 0.15,
    field === "cpu" || field === "memory" ? 5 : 1,
  );
  return {
    field,
    typical,
    value,
    threshold,
    unusual: Math.abs(value - typical) > threshold,
  };
}
export function checkRule(rows: Sample[], rule: Rule) {
  const states = rule.conditions.map(({ op, field, value }) => {
    const n = rows.at(-1)?.values[field];
    if (op === "missing") return n === undefined;
    if (n === undefined) return;
    if (op === "unusual") return outlier(rows, field)?.unusual;
    if (op === "drop") {
      const prev = rows.at(-2)?.values[field];
      return prev === undefined ? undefined : prev - n > value;
    }
    return op === "above" ? n > value : n < value;
  });
  const all = rule.match === "all";
  return states.includes(!all)
    ? !all
    : states.includes(undefined)
      ? undefined
      : all;
}

export function forecast(rows: Sample[], field: "memory" | "cpu") {
  const points = rows
    .slice(-96)
    .flatMap((s) =>
      s.values[field] === undefined ? [] : [{ t: s.at, n: s.values[field] }],
    );
  const start = points[0]?.t,
    end = points.at(-1)?.t;
  if (
    points.length < 6 ||
    !end ||
    end - start < hour / 2 ||
    end !== rows.at(-1)?.at
  )
    return;
  const mean = points.reduce((s, p) => s + p.n, 0) / points.length;
  const time = points.reduce((s, p) => s + p.t - start, 0) / points.length;
  let xy = 0,
    xx = 0,
    yy = 0;
  for (const p of points) {
    const x = (p.t - start - time) / hour,
      y = p.n - mean;
    xy += x * y;
    xx += x * x;
    yy += y * y;
  }
  const slope = xy / xx,
    fit = yy ? (xy * xy) / (xx * yy) : 1;
  const horizon = Math.min(1, (end - start) / hour);
  const predicted = mean + slope * ((end - start - time) / hour + horizon);
  return {
    field,
    slope,
    fit,
    minutes: Math.round(horizon * 60),
    forecast: fit < 0.6 ? null : Math.min(100, Math.max(0, predicted)),
    count: points.length,
  };
}

export function health(rows: Sample[]) {
  const latest = rows.at(-1),
    v = latest?.values ?? {};
  const findings: {
    reason:
      | "cpu"
      | "memory"
      | "restart"
      | "ports"
      | "routes"
      | "coverage"
      | "anomaly";
    points: number;
    field?: Measure;
  }[] = [];
  const prev = rows.at(-2)?.values;
  if (v.cpu !== undefined && v.cpu >= 80)
    findings.push({
      reason: "cpu",
      points: v.cpu >= 95 ? 30 : 15,
      field: "cpu",
    });
  if (v.memory !== undefined && v.memory >= 85)
    findings.push({
      reason: "memory",
      points: v.memory >= 95 ? 25 : 10,
      field: "memory",
    });
  if (
    v.uptime !== undefined &&
    prev?.uptime !== undefined &&
    v.uptime < prev.uptime
  )
    findings.push({ reason: "restart", points: 15, field: "uptime" });
  if (
    v.portsUp !== undefined &&
    prev?.portsUp !== undefined &&
    v.portsUp < prev.portsUp
  )
    findings.push({ reason: "ports", points: 15, field: "portsUp" });
  if (v.routes4 === 0 && prev?.routes4)
    findings.push({ reason: "routes", points: 20, field: "routes4" });
  if (latest?.errors.length) findings.push({ reason: "coverage", points: 0 });
  const anomalies = (
    [
      "cpu",
      "memory",
      "rx",
      "tx",
      "recent",
      "routes4",
      "routes6",
      "ppp",
      "ipsec",
    ] as const
  ).flatMap((key) => {
    const d = outlier(rows, key);
    return d?.unusual ? [d] : [];
  });
  for (const d of anomalies)
    findings.push({ reason: "anomaly", field: d.field, points: 0 });
  const score =
    v.cpu === undefined || v.memory === undefined || v.portsUp === undefined
      ? null
      : Math.max(0, 100 - findings.reduce((n, f) => n + f.points, 0));
  return {
    score,
    findings,
    anomalies,
    forecasts: [forecast(rows, "memory"), forecast(rows, "cpu")].flatMap((f) =>
      f ? [f] : [],
    ),
    samples: rows.length,
    latest,
    previous: rows.at(-2),
  };
}
export type Health = ReturnType<typeof health>;
