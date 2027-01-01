// Keep raw tables, peer addresses, client identities and configuration diffs out of chat.
export type Flow = { name: string; rx: number; tx: number };
export type Metric =
  | ReturnType<typeof import("./openvpn").openVpnUsage>
  | { kind: "memory"; total: number; used: number }
  | { kind: "traffic" | "counters"; rows: Flow[]; omitted: number }
  | {
      kind: "routes" | "interfaces" | "leases";
      total: number;
      active: number;
      disabled: number;
    }
  | {
      kind: "wireguard";
      total: number;
      recent: number;
      disabled: number;
      unknown: number;
    }
  | { kind: "sessions"; count: number }
  | {
      kind: "sensors";
      readings: { name: string; value: number; unit: string }[];
    }
  | { kind: "diff"; added: number; removed: number; unchanged: number }
  | { kind: "snapshots"; count: number }
  | { kind: "missing"; reason: "baseline" | "sensors" | "snapshots" };
export type Reading = {
  tool: string;
  device: string;
  at: string;
  ref: string;
  value: string;
  metric?: Metric;
};

function number(value: string) {
  const n = Number(value.replaceAll(" ", ""));
  if (!value.trim() || !Number.isSafeInteger(n) || n < 0) throw Error("parser");
  return n;
}
export function memory(
  raw: string,
  structured?: Record<string, unknown>,
): Metric | undefined {
  const bytes = (key: string) => {
    const x =
      structured?.[key] ??
      raw.match(
        new RegExp("\\b" + key + ":\\s*([\\d.]+\\s*[KMGT]?i?B)\\b", "i"),
      )?.[1];
    if (x == null) return;
    const m = String(x).match(/^(\d+(?:\.\d+)?)\s*([KMGT]?)(i?)B?$/i);
    if (!m) throw Error("memory");
    return number(
      String(
        Math.round(
          Number(m[1]) *
            (m[3] ? 1024 : 1000) ** " KMGT".indexOf(m[2].toUpperCase()),
        ),
      ),
    );
  };
  const total = bytes("total-memory"),
    free = bytes("free-memory");
  if (total === undefined || free === undefined) return;
  if (!total || free > total) throw Error("memory");
  return { kind: "memory", total, used: total - free };
}

const validName = /^[\w.-][\w. -]{0,62}$/;
export type Port = {
  name: string;
  type: string;
  running: boolean;
  disabled: boolean;
  rtt?: number;
};
export function inventoryRows(raw: string) {
  const ports: Port[] = [];
  const sessions = new Map<string, { id: string; expected: string }>();
  const flags: string[] = [],
    names: string[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const row = line.match(
      /^\s*(\*[\da-fA-F]{1,16}|\d+)\s+([A-Z ]*?)\s*(?:comment|name)=/,
    );
    if (!row) continue;
    const [, id, state] = row;
    flags.push(state);
    const original = line.match(
      /(?:^| )name=(.+?) (?:default-name|type)=/,
    )?.[1];
    if (!original) continue;
    const type = line.match(/ type=([\w-]{1,32})(?: |$)/)?.[1] ?? "unknown";
    let name = original;
    // Dynamic tunnel names can include account names. Only the ID goes back
    // to MCP. Keep the original in memory solely to verify response order.
    if (
      id.startsWith("*") &&
      state.includes("D") &&
      /^<[^<>\r\n]{1,254}>$/.test(original)
    ) {
      name = type + " #" + id.slice(1);
      sessions.set(name, { id, expected: original });
    } else if (!validName.test(name)) continue;
    if (ports.length < 128 && !ports.some((p) => p.name === name)) {
      const ms = line.match(/ (?:last-)?rtt=(\d{1,6}(?:\.\d+)?)ms(?: |$)/)?.[1];
      ports.push({
        name,
        type,
        running: state.includes("R"),
        disabled: state.includes("X"),
        ...(ms ? { rtt: Number(ms) } : {}),
      });
    }
    if (state.includes("R") && !names.includes(name)) names.push(name);
  }
  if (!flags.length) throw Error("interfaces");
  return { flags, names, ports, sessions };
}
export function interfaces(raw: string) {
  const { flags, names, ports } = inventoryRows(raw);
  return { flags, names, ports };
}
export function rates(raw: string, names: string[]): Flow[] {
  const field = (key: string) =>
    raw.match(new RegExp("^\\s*" + key + ":\\s*(.+)$", "m"))?.[1].trim();
  if (
    !names.length ||
    field("name")?.replace(/\s+/g, " ") !== names.join(" ").replace(/\s+/g, " ")
  )
    throw Error("interfaces");
  const values = (key: string) => {
    const tokens = field(key + "-bits-per-second")?.split(/\s+/);
    if (tokens?.length !== names.length) throw Error("rates");
    return tokens.map((x) => {
      const m = x.match(/^(\d+(?:\.\d+)?)([kMGT]?)bps$/i);
      if (!m) throw Error("rate");
      return number(
        String(
          Math.round(
            Number(m[1]) * 1000 ** " KMGT".indexOf(m[2].toUpperCase()),
          ),
        ),
      );
    });
  };
  const rx = values("rx"),
    tx = values("tx");
  return names.map((name, i) => ({ name, rx: rx[i], tx: tx[i] }));
}
export class TrafficUnavailable extends Error {
  static matches(operation: unknown, text: string) {
    if (
      operation !== "list_interfaces" &&
      operation !== "monitor_interface_traffic" &&
      operation !== "analyze_ovpn_usage"
    )
      return false;
    return (
      /^(?:Error: )?SSH channel request timed out\b/i.test(text) ||
      /^(?:Error: )?Failed to connect to MikroTik device [^\r\n]*(?:timed? ?out|ECONNRESET|ETIMEDOUT|connection reset|socket hang up)/i.test(
        text,
      )
    );
  }
}

// Grouped interface samples and Canvas inventory already have their own budgets.
export async function readTrafficReport<T>(
  tool: string,
  signal: AbortSignal,
  read: () => Promise<T>,
) {
  try {
    return await read();
  } catch (error) {
    if (
      !(error instanceof TrafficUnavailable) ||
      (tool !== "list_interfaces" && tool !== "analyze_ovpn_usage")
    )
      throw error;
    signal.throwIfAborted();
    return read();
  }
}

export async function trafficGroup(
  group: string[],
  sessions: ReturnType<typeof inventoryRows>["sessions"],
  read: (targets: string[]) => Promise<string>,
) {
  const targets = group.map((name) => sessions.get(name)?.id ?? name);
  const expected = group.map((name) => sessions.get(name)?.expected ?? name);
  return rates(await read(targets), expected).map((r, i) => ({
    ...r,
    name: group[i],
  }));
}

// Each MCP read covers at most ten interfaces. A lost SSH connection
// must not discard verified groups or turn missing interface rates into zero.
export async function readTraffic(
  inventory: string,
  read: (ports: string[]) => Promise<string>,
  signal: AbortSignal,
) {
  const { flags, names, sessions } = inventoryRows(inventory);
  if (names.length > 80) throw Error("limit");
  const running = flags.filter((f) => f.includes("R")).length;
  const rows: Flow[] = [];
  let retried = false;
  for (let i = 0; i < names.length; i += 10) {
    const group = names.slice(i, i + 10);
    for (;;) {
      signal.throwIfAborted();
      try {
        rows.push(...(await trafficGroup(group, sessions, read)));
        break;
      } catch (error) {
        if (!(error instanceof TrafficUnavailable)) throw error;
        if (retried) break;
        retried = true;
      }
    }
  }
  signal.throwIfAborted();
  if (names.length && !rows.length) throw new TrafficUnavailable();
  return { kind: "traffic" as const, rows, omitted: running - rows.length };
}
function counters(raw: string): Metric {
  const rows = raw
    .replace(/;;;[^\n]*/g, "")
    .split(/(?:^|\s)name=/)
    .slice(1)
    .map((part, i) => {
      const name = part
        .split(/\s+(?:last-|link-downs=|rx-byte=)/)[0]
        .replace(/^"|"$/g, "");
      const count = (key: string) =>
        number(
          part.match(new RegExp("(?:^|\\s)" + key + "-byte=([\\d ]+)"))?.[1] ??
            "",
        );
      return {
        name: validName.test(name) ? name : "#" + (i + 1),
        rx: count("rx"),
        tx: count("tx"),
      };
    });
  if (!rows.length) throw Error("counters");
  return { kind: "counters", rows, omitted: 0 };
}
function distribution(
  kind: "interfaces" | "routes" | "leases",
  flags: string[],
): Metric {
  const active = flags.filter((f) =>
    f.includes(kind === "interfaces" ? "R" : "A"),
  ).length;
  const disabled = flags.filter((f) => f.includes("X")).length;
  if (active + disabled > flags.length) throw Error("flags");
  return { kind, total: flags.length, active, disabled };
}
export function parseMetric(name: string, raw: string): Metric | undefined {
  const lines = raw.split(/\r?\n/);
  switch (name) {
    case "get_interface_stats":
      return counters(raw);
    case "list_interfaces":
      return distribution("interfaces", interfaces(raw).flags);
    case "list_routes":
    case "list_ipv6_routes": {
      const ipv4 = name === "list_routes";
      const flags = lines.flatMap((line) => {
        const m = line.match(
          ipv4
            ? /^\s*\d*\s*([A-Za-z+ ]*?)\s*(?:comment|dst-address)=/
            : /^\s*\d*\s*([A-Za-z+ ]*?)\s+[\da-fA-F:]+\/\d+\b/,
        );
        return m && (!ipv4 || line.includes("dst-address=")) ? [m[1]] : [];
      });
      if (!flags.length && !/no (matching )?(ipv[46] )?routes/i.test(raw))
        throw Error("routes");
      return distribution("routes", flags);
    }
    case "list_dhcp_leases": {
      const rows = raw.split(/^\s*\*[\da-f]+\s+/gim).slice(1);
      if (!rows.length && !/no (matching )?leases/i.test(raw))
        throw Error("leases");
      return distribution(
        "leases",
        rows.map((r) =>
          /\bdisabled=(?:yes|true)/.test(r)
            ? "X"
            : /\bstatus=bound\b/.test(r)
              ? "A"
              : "",
        ),
      );
    }
    case "list_wireguard_peers": {
      const rows = raw.split(/^\.id=/gm).slice(1);
      if (!rows.length && !/no .*peers/i.test(raw)) throw Error("peers");
      let recent = 0,
        disabled = 0,
        unknown = 0;
      for (const row of rows) {
        if (/^disabled=(?:true|yes)/m.test(row)) {
          disabled++;
          continue;
        }
        const age = row.match(/^last-handshake=(\S+)/m)?.[1];
        if (!age || age === "unavailable" || age === "never") {
          unknown++;
          continue;
        }
        const hms = age.match(/^(\d+):(\d\d):(\d\d)$/);
        const duration = age.match(/^(?:(\d+)m)?(?:(\d+)s)?$/);
        if (
          hms
            ? +hms[1] * 3600 + +hms[2] * 60 + +hms[3] <= 180
            : duration &&
              Number(duration[1] ?? 0) * 60 + Number(duration[2] ?? 0) <= 180
        )
          recent++;
        else if (!hms && !duration && !/^\d+[wdh]/.test(age)) unknown++;
      }
      return {
        kind: "wireguard",
        total: rows.length,
        recent,
        disabled,
        unknown,
      };
    }
    case "get_ppp_active":
    case "get_ipsec_active_peers": {
      const count = lines.filter((l) => /^\s*\d+\s+/.test(l)).length;
      if (!count && !/no active (?:PPP sessions|IPsec peers)/i.test(raw))
        throw Error("sessions");
      return { kind: "sessions", count };
    }
    case "get_system_health": {
      const readings = lines.flatMap((line) => {
        const m = line.match(
          /^\s*(?:\d+\s+)?([\w-]+):?\s+(-?\d+(?:\.\d+)?)\s*(C|V|A|W|rpm|%)\s*$/i,
        );
        return m ? [{ name: m[1], value: +m[2], unit: m[3] }] : [];
      });
      return readings.length
        ? { kind: "sensors", readings }
        : { kind: "missing", reason: "sensors" };
    }
    case "list_config_snapshots": {
      const n = raw.match(/showing \d+ of (\d+)/i)?.[1];
      if (!n && !/no .*snapshots/i.test(raw)) throw Error("snapshots");
      return { kind: "snapshots", count: Number(n ?? 0) };
    }
    case "diff_config_snapshots":
    case "config_check_drift": {
      if (/no golden baseline/i.test(raw))
        return { kind: "missing", reason: "baseline" };
      if (/no .*snapshots/i.test(raw))
        return { kind: "missing", reason: "snapshots" };
      const m = raw.match(
        /\+(\d+) added,?\s+-(\d+) removed,?\s+(\d+) unchanged/i,
      );
      if (!m) throw Error("diff");
      return { kind: "diff", added: +m[1], removed: +m[2], unchanged: +m[3] };
    }
  }
}

export function describeMetric(m: Metric) {
  switch (m.kind) {
    case "openvpn": {
      const row = (s: typeof m.total) =>
        `download ${s.downloadBytes} B, upload ${s.uploadBytes} B, total ${s.totalBytes} B, ` +
        `${s.connections} sessions, ${s.activeConnections} active, ${s.uniqueUsers} unique users, combined duration ${s.totalDurationSeconds} s`;
      return [
        `OpenVPN · ${m.source} · ${m.from ?? "start"} to ${m.to} · ${row(m.total)}`,
        ...m.daily.map((d) => `started ${d.day}: ${row(d)}`),
      ].join("\n");
    }
    case "memory":
      return (
        "RAM used " +
        (m.used / 1048576).toFixed(1) +
        " / " +
        (m.total / 1048576).toFixed(1) +
        " MiB (" +
        ((100 * m.used) / m.total).toFixed(1) +
        "%)"
      );
    case "traffic":
    case "counters":
      return (
        m.rows.length +
        " interfaces, " +
        m.omitted +
        " omitted; RX / TX " +
        (m.kind === "traffic" ? "bit/s" : "bytes") +
        ": " +
        m.rows.map((r) => r.name + " " + r.rx + "/" + r.tx).join(", ")
      );
    case "wireguard":
      return (
        m.total +
        " WireGuard peers · handshake ≤180s: " +
        m.recent +
        " · older: " +
        (m.total - m.recent - m.disabled - m.unknown) +
        " · unknown: " +
        m.unknown +
        " · disabled: " +
        m.disabled
      );
    case "routes":
    case "interfaces":
    case "leases":
      return (
        m.total +
        " " +
        m.kind +
        " · " +
        (m.kind === "leases"
          ? "bound"
          : m.kind === "interfaces"
            ? "running"
            : "active") +
        ": " +
        m.active +
        " · disabled: " +
        m.disabled
      );
    case "sessions":
      return "Active sessions: " + m.count;
    case "sensors":
      return m.readings
        .map((r) => r.name + ": " + r.value + " " + r.unit)
        .join(", ");
    case "missing":
      return "Unavailable: " + m.reason;
    case "diff":
      return (
        "+" +
        m.added +
        " added, -" +
        m.removed +
        " removed, " +
        m.unchanged +
        " unchanged"
      );
    case "snapshots":
      return "Snapshots: " + m.count;
  }
}
