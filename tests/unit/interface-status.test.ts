import { expect, test } from "bun:test";
import { TrafficUnavailable } from "../../packages/core/telemetry";
import {
  confirmedInventory,
  inspectLinks,
} from "../../packages/core/interface-status";

test("Canvas can confirm inventory around one timeout but never retries a denial", async () => {
  const full = "*1 R name=one type=ether";
  for (const failAt of [1, 2]) {
    let calls = 0;
    const raw = await confirmedInventory(async () => {
      if (++calls === failAt) throw new TrafficUnavailable();
      return full;
    });
    expect(raw).toBe(full);
    expect(calls).toBe(3);
  }
  let denied = 0;
  await expect(
    confirmedInventory(async () => {
      denied++;
      throw Error("denied");
    }),
  ).rejects.toThrow("denied");
  expect(denied).toBe(1);
});

test("a valid-looking partial inventory cannot silently drop ports", async () => {
  const first = "*1 R name=one type=ether";
  const full = first + "\n*2 R name=two type=ether";
  const changed = full.replace("*2 R", "*2 X");
  for (const reads of [
    [first, full, changed],
    [full, first, changed],
    [full, changed],
  ]) {
    expect(await confirmedInventory(async () => reads.shift()!)).toBe(changed);
  }
  const unstable = [first, full, full.replace("two", "third")];
  await expect(
    confirmedInventory(async () => unstable.shift()!),
  ).rejects.toThrow("unstable inventory");
});

test("Canvas reports measured zero, not a missing reading, and keeps tunnel account names private", async () => {
  const targets: string[][] = [];
  const checks: string[] = [];
  const report = await inspectLinks(
    [
      "*9 X name=off type=ether",
      "*A S name=jack type=ether",
      "*B name=bridge-port type=veth",
      "*C DR name=<ovpn-secret> type=ovpn-in",
      "*D name=other type=wg",
    ].join("\n"),
    {
      traffic: async (ports) => {
        targets.push(ports);
        return "name: off jack bridge-port <ovpn-secret> other\nrx-bits-per-second: 0bps 0bps 0bps 2kbps 0bps\ntx-bits-per-second: 0bps 0bps 0bps 1Mbps 0bps";
      },
      containers: async () =>
        "0 S name=proxy:stable tag=app interface=bridge-port envlists=private",
      ethernet: async (name) => {
        checks.push(name);
        return "name: jack\nstatus: no-link\r\n";
      },
    },
    new AbortController().signal,
  );
  expect(targets).toEqual([["off", "jack", "bridge-port", "*C", "other"]]);
  expect(checks).toEqual(["jack"]);
  expect(report.rows.map((p) => p.reason)).toEqual([
    "disabled",
    "no-link",
    "stopped",
    "running",
    "down",
  ]);
  expect(report.rows[2]).toMatchObject({
    rx: 0,
    tx: 0,
    container: "proxy:stable",
  });
  expect(report.rows[3]).toMatchObject({
    name: "ovpn-in #C",
    rx: 2000,
    tx: 1000000,
  });
  expect(JSON.stringify(report)).not.toMatch(/secret|private/);
});

test("missing or mismatched diagnostics do not imply zero, stopped or unplugged", async () => {
  const report = await inspectLinks(
    Array.from(
      { length: 11 },
      (_, i) => i + " name=p" + i + " type=" + (i === 0 ? "ether" : "veth"),
    ).join("\n"),
    {
      traffic: async (ports) =>
        ports.length === 1
          ? "name: p10\nrx-bits-per-second: 0bps\ntx-bits-per-second: 0bps"
          : "name: wrong",
      ethernet: async () => "name: another\nstatus: no-link",
      containers: async () =>
        "0 R name=app tag=stable interface=p1\n1 S name=other interface=p11",
    },
    new AbortController().signal,
  );
  expect(report.rows.every((p) => p.reason === "down")).toBe(true);
  expect(report.rows[0].rx).toBeUndefined();
  expect(report.rows[10].tx).toBe(0);
});
