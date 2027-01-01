import {
  inventoryRows,
  trafficGroup,
  TrafficUnavailable,
  type Port,
  type Flow,
} from "./telemetry";

type Reason = "disabled" | "running" | "no-link" | "stopped" | "down";
export type LinkRow = Port &
  Partial<Flow> & { reason: Reason; container?: string };
export type LinkReport = { at: number; total: number; rows: LinkRow[] };

// A truncated SSH reply can end on a valid row. Confirm membership, but use
// the newest flags so link transitions don't invalidate a stable inventory.
export async function confirmedInventory(read: () => Promise<string>) {
  const seen = new Set<string>();
  for (let attempt = 0; attempt < 3; attempt++) {
    let raw: string;
    try {
      raw = await read();
    } catch (error) {
      // Spend the spare read only if two matching samples are still possible.
      if (
        error instanceof TrafficUnavailable &&
        (attempt === 0 || (attempt === 1 && seen.size))
      )
        continue;
      throw error;
    }
    const { ports, flags } = inventoryRows(raw);
    const names = ports.map((p) => p.name).sort();
    const signature = JSON.stringify([flags.length, names]);
    if (seen.has(signature)) return raw;
    seen.add(signature);
  }
  throw Error("unstable inventory");
}

function stoppedContainers(text: string) {
  const links = new Map<string, string>();
  for (const line of text.split(/\r?\n/)) {
    if (!/^\s*(?:\d+|\*[\da-f]+)\s+S\s+/i.test(line)) continue;
    const match = line.match(
      /\bname=([\w./:@-]{1,100})\s+(?:tag=\S*\s+)?interface=([\w.-]{1,63})(?:\s|$)/,
    );
    if (match) links.set(match[2], match[1]);
  }
  return links;
}

export async function inspectLinks(
  raw: string,
  read: {
    traffic: (ports: string[]) => Promise<string>;
    containers: () => Promise<string>;
    ethernet: (name: string) => Promise<string>;
  },
  signal: AbortSignal,
): Promise<LinkReport> {
  const { ports, flags, sessions } = inventoryRows(raw);
  const at = Date.now();
  const rows: LinkRow[] = ports.map((p) => ({
    ...p,
    reason: p.disabled ? "disabled" : p.running ? "running" : "down",
  }));
  // Isolate failed groups (e.g. a VPN disconnected during sampling).
  for (let i = 0; i < rows.length; i += 10) {
    signal.throwIfAborted();
    const group = rows.slice(i, i + 10);
    const rates = await trafficGroup(
      group.map((p) => p.name),
      sessions,
      read.traffic,
    ).catch(() => []);
    rates.forEach((v, j) => Object.assign(group[j], v));
  }
  const down = rows.filter((p) => p.reason === "down");
  if (down.some((p) => p.type === "veth")) {
    const stopped = stoppedContainers(await read.containers().catch(() => ""));
    for (const p of down) {
      const name = stopped.get(p.name);
      if (p.type === "veth" && name) {
        p.reason = "stopped";
        p.container = name;
      }
    }
  }
  for (const p of down) {
    if (p.type !== "ether") continue;
    signal.throwIfAborted();
    const output = await read.ethernet(p.name).catch(() => "");
    if (
      output.match(/^\s*name:\s*(.+)$/m)?.[1].trim() === p.name &&
      /^\s*status:\s*no-link\s*$/m.test(output)
    )
      p.reason = "no-link";
  }
  signal.throwIfAborted();
  return { at, total: flags.length, rows };
}
