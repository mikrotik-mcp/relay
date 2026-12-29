import { z } from "zod";
import { sampleTools, units, type Measure, type SampleTool } from "./history";
import { reads } from "./catalog";

export const snapshotTools = [
  "get_system_identity",
  "get_system_health",
  "get_device_capabilities",
  "get_interface_stats",
  "list_dhcp_leases",
  "safe_mode_status",
  "list_config_snapshots",
  "config_check_drift",
  "diff_config_snapshots",
] as const satisfies readonly (typeof reads)[number][];
export function isSnapshot(
  operation: string,
): operation is (typeof snapshotTools)[number] {
  return snapshotTools.some((name) => name === operation);
}

export const sources = {
  cpu: "get_system_resources",
  memory: "get_system_resources",
  uptime: "get_system_resources",
  interfaces: "list_interfaces",
  portsUp: "list_interfaces",
  rx: "monitor_interface_traffic",
  tx: "monitor_interface_traffic",
  peers: "list_wireguard_peers",
  recent: "list_wireguard_peers",
  disabled: "list_wireguard_peers",
  unknown: "list_wireguard_peers",
  ppp: "get_ppp_active",
  ipsec: "get_ipsec_active_peers",
  routes4: "list_routes",
  routes6: "list_ipv6_routes",
} as const satisfies Record<Measure, SampleTool>;

export const visuals = ["chart", "heatmap", "stat", "bars", "table"] as const;
// Keep the provider grammar small. Neon rejects bounded arrays of constrained objects.
export const dashboardTool = z.strictObject({
  widgets: z.array(
    z.strictObject({
      device: z.string(),
      operation: z.string(),
      field: z.string(),
      kind: z.string(),
      title: z.string(),
      hours: z.number(),
      port: z.string(),
    }),
  ),
});
export const dashboardSpec = z.strictObject({
  widgets: z
    .array(
      z.strictObject({
        device: z
          .string()
          .describe("Exact device alias, or * for all authorized routers"),
        operation: z.enum([...sampleTools, ...snapshotTools]),
        field: z
          .enum(Object.keys(units) as [Measure, ...Measure[]])
          .or(z.literal("snapshot")),
        kind: z.enum([...visuals, "snapshot"]),
        title: z.string().trim().min(1).max(100),
        hours: z.number().int().min(1).max(720),
        port: z
          .string()
          .max(63)
          .describe("Exact interface for rx/tx or empty string"),
      }),
    )
    .max(48),
});

export function dashboardWidgets(
  raw: unknown,
  devices: string[],
  resolve: (s: string) => string,
) {
  const { widgets } = dashboardSpec.parse(raw);
  const result = widgets.flatMap((w) => {
    if (
      (w.field === "snapshot"
        ? !isSnapshot(w.operation) || w.kind !== "snapshot"
        : w.kind === "snapshot" || sources[w.field] !== w.operation) ||
      (w.port && !["rx", "tx"].includes(w.field))
    )
      throw Error("invalid binding");
    const targets = w.device === "*" ? devices : [resolve(w.device)];
    return targets.map((device) => {
      if (!devices.includes(device)) throw Error("scope");
      return { ...w, device };
    });
  });
  if (result.length > 48 || new Set(result.map((w) => w.device)).size > 8)
    throw Error("limit");
  return result;
}

export type DashboardEvent =
  | { type: "model"; model: string; attempt: string }
  | {
      type: "call";
      device: string;
      operation: (typeof reads)[number];
      state: "reading" | "done" | "failed";
      ms?: number;
      ref?: string;
    }
  | {
      type: "done";
      widgets: (z.infer<typeof dashboardSpec>["widgets"][number] & {
        ref?: string;
      })[];
    }
  | { type: "error"; code: "provider" | "invalid" | "unavailable" | "empty" };
