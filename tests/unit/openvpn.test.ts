import { expect, test } from "bun:test";
import {
  openVpnUsage,
  vpnSnapshot,
  vpnSessions,
} from "../../packages/core/openvpn";
import { describeMetric } from "../../packages/core/telemetry";
import { vpnReport as report } from "../openvpn-fixture";

test("OpenVPN extracts only accounting figures and orders start dates", () => {
  const metric = openVpnUsage(report, report.device);
  expect(metric.daily.map((d) => d.day)).toEqual(["2026-03-07", "2026-03-08"]);
  expect(metric.total.connections).toBe(3);
  expect(JSON.stringify(metric)).not.toContain("private-user");
  expect(describeMetric(metric)).toContain(
    "download 2097152 B, upload 1048576 B, total 3145728 B",
  );
  expect(describeMetric(metric)).not.toContain("private-user");
});
test("OpenVPN rejects wrong scopes, malformed and inconsistent totals", () => {
  expect(() => openVpnUsage(report, "other")).toThrow("scope");
  for (const bad of [
    { summary: null },
    { summary: { ...report.summary, totalBytes: 0 } },
    { dailyTotals: [report.dailyTotals[0], report.dailyTotals[0]] },
    { summary: { ...report.summary, activeConnections: -1 } },
  ])
    expect(() => openVpnUsage({ ...report, ...bad }, report.device)).toThrow();
});
test("live only accounting and missing daily data stay explicit", () => {
  const metric = openVpnUsage(
    {
      ...report,
      dailyTotals: undefined,
      dataSources: { primaryAccountingSource: "live-only" },
    },
    report.device,
  );
  expect(metric.daily).toEqual([]);
  expect(describeMetric(metric)).toContain("live-only");
});

test("Private OpenVPN breakdown keeps full totals but excludes client identifiers", () => {
  const { users, recent } = vpnSnapshot(report, report.device);
  expect(users.map((u) => u.user)).toEqual(["private-user", "second"]);
  expect(users[0].daily.map((d) => d.day)).toEqual([
    "2026-03-07",
    "2026-03-08",
  ]);
  expect(users[0].total.connections).toBe(2);
  expect(users[1].total.totalBytes).toBe(0);
  expect(recent).toHaveLength(1);
  expect(JSON.stringify({ users, recent })).not.toContain("private-address");
  expect(() =>
    vpnSnapshot({ ...report, users: [report.users[1]] }, report.device),
  ).toThrow();
  expect(() =>
    vpnSnapshot(
      { ...report, users: [...report.users, report.users[0]] },
      report.device,
    ),
  ).toThrow();
  expect(() =>
    vpnSnapshot(
      { ...report, users: [{ ...report.users[0], totalBytes: 0 }] },
      report.device,
    ),
  ).toThrow();
});

test("OpenVPN pages must match the requested account, router, offset and start day", () => {
  const page = vpnSessions(
    report,
    report.device,
    "private-user",
    0,
    "2026-03-08",
  );
  expect(page.items[0].active).toBe(true);
  expect(JSON.stringify(page)).not.toContain("private-address");
  expect(() => vpnSessions(report, report.device, "second", 0)).toThrow();
  expect(() => vpnSessions(report, "another", "private-user", 0)).toThrow();
  expect(() =>
    vpnSessions(report, report.device, "private-user", 50),
  ).toThrow();
  expect(() =>
    vpnSessions(report, report.device, "private-user", 0, "2026-03-07"),
  ).toThrow();
});
