import type { Tile } from "../../apps/api/studio";
type Provider = { key: string; revision: string; devices: string[] };

export const templates = {
  resources: ["cpu", "memory"],
  traffic: ["rx", "tx"],
  vpn: ["recent", "ppp", "ipsec"],
} as const;
export type Blueprint = Pick<
  Tile,
  "field" | "x" | "y" | "w" | "h" | "kind" | "hours"
> & { slot: number };
export function blueprint(tiles: Tile[]): Blueprint[] {
  const slots = new Map<string, number>();
  return tiles.flatMap(
    ({ field, kind, hours, x, y, w, h, mcp, revision, device, port }) => {
      if (
        !field ||
        !hours ||
        !mcp ||
        !device ||
        port ||
        !["chart", "stat", "table", "bars", "heatmap"].includes(kind)
      )
        return [];
      const key = JSON.stringify([mcp, revision, device]);
      if (!slots.has(key)) slots.set(key, slots.size);
      return [{ field, kind, hours, x, y, w, h, slot: slots.get(key)! }];
    },
  );
}
export function bindBoard(
  spec: Blueprint[] | keyof typeof templates,
  servers: Pick<Provider, "key" | "revision" | "devices">[],
): Tile[] {
  const targets = servers.flatMap(({ key: mcp, revision, devices }) =>
    devices.map((device) => ({ device, mcp, revision })),
  );
  const plan: Blueprint[] =
    typeof spec === "string"
      ? targets.flatMap((_, slot) =>
          templates[spec].map((field, i) => ({
            slot,
            field,
            kind: "chart" as const,
            hours: 24,
            x: i * 530,
            y: slot * 510,
            w: 510,
            h: 490,
          })),
        )
      : spec;
  if (!plan.length || plan.length > 48 || plan.some((t) => !targets[t.slot]))
    return [];
  return plan.map(({ slot, ...t }) => ({
    ...t,
    ...targets[slot],
    title: String(t.field),
    id: crypto.randomUUID(),
  }));
}
