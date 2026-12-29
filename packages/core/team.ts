import type { Sample, Measure } from "./history";
import { frameTime } from "./history";
export const permissions = {
  capacity: ["cpu", "memory", "uptime", "portsUp"],
  routing: ["routes4", "routes6", "rx", "tx", "portsUp"],
  vpn: ["ppp", "ipsec", "recent", "peers", "disabled", "unknown"],
} satisfies Record<string, Measure[]>;
export function scopedFacts(
  rows: { frames: Sample[] }[],
  role: keyof typeof permissions,
) {
  return rows.flatMap(({ frames }, i) =>
    frames
      .slice(-6)
      .reverse()
      .map((f, j) => ({
        source: "S" + (i * 6 + j + 1),
        value: JSON.stringify({
          router: i + 1,
          at: frameTime(f),
          values: Object.fromEntries(
            permissions[role].map((k) => [k, f.values[k]]),
          ),
        }),
      })),
  );
}
