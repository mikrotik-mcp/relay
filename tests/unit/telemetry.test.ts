import { test, expect } from "bun:test";
import {
  memory,
  parseMetric,
  interfaces,
  rates,
  readTraffic,
  TrafficUnavailable,
  describeMetric,
} from "../../packages/core/telemetry";
test("traffic retries one interrupted group and keeps only verified interface rates", async () => {
  const inventory = Array.from(
    { length: 11 },
    (_, i) => `${i} R name=ether${i} type=ether`,
  ).join("\n");
  const signal = new AbortController().signal;
  const calls: number[] = [];
  const result = await readTraffic(
    inventory,
    async (ports) => {
      calls.push(ports.length);
      if (ports.length > 1) throw new TrafficUnavailable();
      return "name: ether10\nrx-bits-per-second: 0bps\ntx-bits-per-second: 1kbps";
    },
    signal,
  );
  expect(calls).toEqual([10, 10, 1]);
  expect(result).toEqual({
    kind: "traffic",
    omitted: 10,
    rows: [{ name: "ether10", rx: 0, tx: 1000 }],
  });
  let attempts = 0;
  await expect(
    readTraffic(
      inventory,
      async () => {
        attempts++;
        throw Error("denied");
      },
      signal,
    ),
  ).rejects.toThrow("denied");
  expect(attempts).toBe(1);
  await expect(
    readTraffic(
      inventory,
      async () => {
        throw new TrafficUnavailable();
      },
      signal,
    ),
  ).rejects.toThrow(TrafficUnavailable);
  await expect(
    readTraffic(inventory, async () => "bad data", signal),
  ).rejects.toThrow("interfaces");
});
test("RAM uses consistent bytes, guards invalid denominators and missing sensors", () => {
  expect(memory("free-memory: 512.0MiB\ntotal-memory: 1GiB")).toEqual({
    kind: "memory",
    total: 1073741824,
    used: 536870912,
  });
  expect(memory("", { "total-memory": 4096, "free-memory": 0 })).toMatchObject({
    used: 4096,
  });
  expect(memory("cpu-load: 0%")).toBeUndefined();
  expect(() => memory("total-memory: 0B\nfree-memory: 1B")).toThrow();
  expect(parseMetric("get_system_health", "state: disabled")).toEqual({
    kind: "missing",
    reason: "sensors",
  });
});
test("match every rate to its port, reject partial and reordered samples and ignore FastPath", () => {
  const { names, flags } = interfaces(
    "0 X name=off type=ether\n1 RS name=ether1 type=ether\n2 D R name=<vpn-user> type=ppp\n3 R name=LAN WiFi type=wlan",
  );
  expect(names).toEqual(["ether1", "LAN WiFi"]);
  expect(flags.length).toBe(4);
  const text =
    "name: ether1   LAN WiFi\r\nrx-bits-per-second: 1.5Mbps 0bps\nfp-rx-bits-per-second: 2bps 2bps\ntx-bits-per-second: 1.1kbps 4bps";
  expect(rates(text, names)).toEqual([
    { name: "ether1", rx: 1500000, tx: 1100 },
    { name: "LAN WiFi", rx: 0, tx: 4 },
  ]);
  expect(() => rates(text, [...names].reverse())).toThrow();
  expect(() => rates(text.replace(" 0bps", ""), names)).toThrow();
  expect(
    parseMetric(
      "get_interface_stats",
      "0 R name=ether1 link-downs=1 rx-byte=1 002 tx-byte=0 fp-rx-byte=12",
    ),
  ).toMatchObject({ rows: [{ name: "ether1", rx: 1002, tx: 0 }] });
});
test("count unnumbered dynamic routes and distinguish enabled from active", () => {
  expect(
    parseMetric(
      "list_routes",
      "0 Xs dst-address=0.0.0.0/0\n  DAc dst-address=192.0.2.0/24\n1 Is dst-address=10.0.0.0/8",
    ),
  ).toEqual({ kind: "routes", active: 1, disabled: 1, total: 3 });
  expect(
    parseMetric(
      "list_ipv6_routes",
      ";;; example\n0  As ::/0\n DAc+ ::1/128\n 1  Is 2001:db8::/32",
    ),
  ).toEqual({ kind: "routes", active: 2, disabled: 0, total: 3 });
  expect(() => parseMetric("list_routes", "unavailable")).toThrow();
});
test("separate recent, old, absent and disabled peers and omit private text", () => {
  const rows = ["00:03:00", "00:03:01", "unavailable", "00:00:01"]
    .map(
      (a, i) =>
        ".id=*" +
        i +
        "\ndisabled=" +
        (i === 3) +
        "\nname=sensitive\nlast-handshake=" +
        a,
    )
    .join("\n");
  expect(parseMetric("list_wireguard_peers", rows)).toEqual({
    kind: "wireguard",
    total: 4,
    recent: 1,
    disabled: 1,
    unknown: 1,
  });
  expect(
    parseMetric("get_ppp_active", "No active PPP sessions found."),
  ).toEqual({ kind: "sessions", count: 0 });
  expect(parseMetric("list_dhcp_leases", "No matching leases.")).toMatchObject({
    total: 0,
  });
  expect(
    describeMetric(
      parseMetric("config_check_drift", "No golden baseline set")!,
    ),
  ).toContain("baseline");
  expect(
    describeMetric(
      parseMetric(
        "diff_config_snapshots",
        "+100 added, -2 removed, 4 unchanged\nsensitive data",
      )!,
    ),
  ).toBe("+100 added, -2 removed, 4 unchanged");
});
