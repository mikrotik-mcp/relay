import ipaddr from "ipaddr.js";
import { z } from "zod";
import type { Sample } from "./history";
const subnet = z.cidrv4();
const name = z.string().min(1).max(64);
const scenario = z.strictObject({
  source: z.ipv4(),
  destination: z.ipv4(),
  routes: z
    .array(
      z.strictObject({
        network: subnet,
        via: name,
        distance: z.int().min(1).max(255),
      }),
    )
    .min(1)
    .max(128),
  rules: z
    .array(
      z.strictObject({
        from: subnet,
        to: subnet,
        via: name.optional(),
        action: z.enum(["allow", "drop"]),
      }),
    )
    .max(128),
  default: z.enum(["allow", "drop"]),
});
function matches(address: string, cidr: string) {
  return ipaddr.IPv4.parse(address).match(ipaddr.IPv4.parseCIDR(cidr));
}
export function simulate(s: Sample, down: string, input: unknown) {
  const model = scenario.parse(input);
  const ports = s.ports ?? [];
  const known = (via: string) => ports.some((p) => p.name === via);
  if (
    !known(down) ||
    model.routes.some((r) => !known(r.via)) ||
    model.rules.some((r) => r.via && !known(r.via))
  )
    throw Error("Unknown port");
  const candidates = model.routes
    .filter((r) => matches(model.destination, r.network))
    .sort(
      (a, b) =>
        ipaddr.IPv4.parseCIDR(b.network)[1] -
          ipaddr.IPv4.parseCIDR(a.network)[1] || a.distance - b.distance,
    );
  function resolve(failed?: string) {
    const route = candidates.find(
      (r) =>
        r.via !== failed &&
        ports.some((p) => p.name === r.via && p.running && !p.disabled),
    );
    if (!route) return { action: "unreachable" } as const;
    const index = model.rules.findIndex(
      (r) =>
        (!r.via || r.via === route.via) &&
        matches(model.source, r.from) &&
        matches(model.destination, r.to),
    );
    return {
      route,
      rule: index + 1,
      action: model.rules[index]?.action ?? model.default,
    };
  }
  return {
    before: resolve(),
    after: resolve(down),
    flow: s.flows?.find((f) => f.name === down),
  };
}
