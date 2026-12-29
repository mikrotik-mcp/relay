import type { Sample } from "./history";
import type { Port } from "./telemetry";

export type ReadingPair = { device: string; port: string };
export type Link = { a: ReadingPair; b: ReadingPair; at: number };
export function same(a: ReadingPair, b: ReadingPair) {
  return a.device === b.device && a.port === b.port;
}
export function otherEnd(links: Link[], port: ReadingPair) {
  const link = links.find((l) => same(l.a, port) || same(l.b, port));
  return link && (same(link.a, port) ? link.b : link.a);
}

export function portStats(samples: Sample[], port: Port) {
  const rates = samples.flatMap(
    (s) => s.flows?.filter((r) => r.name === port.name) ?? [],
  );
  const states = samples.flatMap(
    (s) =>
      s.ports?.filter((p) => p.name === port.name && p.type === port.type) ??
      [],
  );
  const rtts = states
    .flatMap((s) => (s.rtt === undefined ? [] : [s.rtt]))
    .sort((a, b) => a - b);
  const mean = (key: "rx" | "tx") =>
    rates.length
      ? rates.reduce((sum, r) => sum + r[key], 0) / rates.length
      : undefined;
  const latest = samples.at(-1)?.flows?.find((f) => f.name === port.name);
  return {
    ...port,
    tunnel:
      /^(?:wg|wireguard|gre6?|gre-tunnel|ipip6?|eoip6?|vxlan|veth-tunnel|l2tp|ovpn|pptp|sstp|pppoe|ipsec|vpls)(?:-|$)/i.test(
        port.type,
      ),
    rx: latest?.rx,
    tx: latest?.tx,
    meanRx: mean("rx"),
    meanTx: mean("tx"),
    rates: rates.length,
    p95: rtts.length ? rtts[Math.ceil(rtts.length * 0.95) - 1] : undefined,
    states: states.length,
    up: states.filter((p) => p.running).length,
    transitions: samples.slice(1).filter((s, i) => {
      const get = (r: Sample) =>
        r.ports?.find((p) => p.name === port.name && p.type === port.type);
      const a = get(samples[i]),
        b = get(s);
      return a && b && a.running !== b.running;
    }).length,
  };
}
export function describeDevice(device: string, samples: Sample[]) {
  const attempt = samples.at(-1);
  const latest = samples.findLast((s) => !!s.ports || !!s.flows);
  const ports =
    latest?.ports ??
    latest?.flows?.map((f) => ({
      name: f.name,
      type: "unknown",
      running: true,
      disabled: false,
    })) ??
    [];
  return {
    device,
    at: latest?.at,
    errors: attempt?.errors,
    failedAt: attempt !== latest ? attempt?.at : undefined,
    values: latest?.values,
    ports: ports.map((p) => portStats(samples, p)),
    count: samples.length,
  };
}
export type TwinDevice = ReturnType<typeof describeDevice>;
export type Twin = { at: number; devices: TwinDevice[]; links: Link[] };

// A candidate is only a visual hint. Never use these pairs to simulate reachability.
export function candidates({ devices, links }: Twin) {
  const groups = new Map<string, ReadingPair[]>();
  for (const d of devices)
    for (const p of d.ports) {
      if (
        !p.tunnel ||
        /^(wireguard|gre|wg|eoip|ipip|sstp|l2tp)[-_]?\d*$/i.test(p.name)
      )
        continue;
      const key = JSON.stringify([p.type, p.name]);
      const pair = { device: d.device, port: p.name };
      const g = groups.get(key) ?? [];
      g.push(pair);
      groups.set(key, g);
    }
  return Array.from(groups.values()).flatMap((g) =>
    g.length === 2 &&
    g[0].device !== g[1].device &&
    !g.some((p) => otherEnd(links, p))
      ? [{ a: g[0], b: g[1] }]
      : [],
  );
}
