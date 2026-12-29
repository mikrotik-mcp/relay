import { z } from "zod";
import type { Sample } from "./history";
export const probe = z.strictObject({
  label: z.string().regex(/^[a-zA-Z0-9_-]{1,48}$/),
  kind: z.enum(["dns", "http", "tcp", "icmp"]),
  at: z.number().int().positive().max(8640000000000000),
  ms: z.number().min(0).max(60000).nullable(),
});
export type Probe = z.infer<typeof probe>;
type Point = { at: number; ms: number | null };
export function series(frames: Sample[], probes: Probe[]) {
  const groups = new Map<string, Point[]>();
  function add(k: string, p: Point) {
    const g = groups.get(k) ?? [];
    g.push(p);
    groups.set(k, g);
  }
  for (const s of frames)
    for (const p of s.ports ?? [])
      if (p.rtt != null) add("RTT / " + p.name, { at: s.at, ms: p.rtt });
  for (const p of probes) add(p.kind + " / " + p.label, p);
  return groups;
}
export function quality(points: Point[]) {
  const ordered = points.toSorted((a, b) => a.at - b.at);
  const ok = ordered.flatMap((p) => (p.ms === null ? [] : [p.ms]));
  const deltas = ordered.slice(1).flatMap(({ ms }, i) => {
    const prev = ordered[i].ms;
    return ms === null || prev === null ? [] : [Math.abs(ms - prev)];
  });
  const availability = ordered.length
    ? (100 * ok.length) / ordered.length
    : undefined;
  const flips = ordered
    .slice(1)
    .filter((p, i) => (p.ms === null) !== (ordered[i].ms === null)).length;
  const p95 = ok.toSorted((a, b) => a - b)[Math.ceil(ok.length * 0.95) - 1];
  const n = Math.floor(ordered.length / 2);
  const median = (p: Point[]) => {
    const values = p
      .flatMap((r) => (r.ms === null ? [] : [r.ms]))
      .sort((a, b) => a - b);
    return values.length >= 4
      ? values[Math.floor(values.length / 2)]
      : undefined;
  };
  const left = median(ordered.slice(0, n)),
    right = median(ordered.slice(n));
  const estimate =
    left != null && right != null ? Math.max(0, 2 * right - left) : undefined;
  return {
    availability,
    flips,
    p95,
    estimate,
    jitter: deltas.length
      ? deltas.reduce((a, b) => a + b) / deltas.length
      : undefined,
  };
}
