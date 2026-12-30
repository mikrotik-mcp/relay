import { expect, test } from "bun:test";
import { mirrorsCharts } from "../../apps/web/src/chart-table";
import type { Reading } from "../../packages/core/telemetry";

const resource: Reading = {
  tool: "get_system_resources",
  device: "a",
  ref: "one",
  at: "",
  value: "CPU 33% · uptime 2w4d10m8s",
  metric: { kind: "memory", used: 3, total: 4 },
};

test("fold only exact, unambiguous rows with visible chart evidence", () => {
  const headers = ["روتر", "CPU", "Uptime", "RAM"];
  const rows = [["a", "۳۳٪", "18d00:10:08", "75.0%"]];
  const shown = [resource];
  expect(mirrorsCharts(headers, rows, shown)).toBe(true);
  expect(mirrorsCharts(headers, rows, [])).toBe(false);
  expect(mirrorsCharts(headers, rows, [resource, resource])).toBe(false);
  for (const change of [
    ["b", "33%", "2w4d10m8s", "75%"],
    ["a", "33%", "2w4d10m9s", "75%"],
    ["a", "33%", "2w4d10m8s", "76%"],
    ["a", "33%", "2w4d10m8s", "75% used"],
  ])
    expect(mirrorsCharts(headers, [...rows, change], shown)).toBe(false);
});

test("keep totals and distinguish the address family and session protocol", () => {
  const routes: Reading = {
    ...resource,
    tool: "list_routes",
    metric: { kind: "routes", active: 3, total: 4, disabled: 1 },
  };
  const ppp: Reading = {
    ...resource,
    tool: "get_ppp_active",
    metric: { kind: "sessions", count: 0 },
  };
  const shown = [routes, ppp];
  const headers = ["Router", "IPv4 فعال", "PPP"];
  const rows = [["a", "۳", "0"]];
  expect(mirrorsCharts(headers, rows, shown)).toBe(true);
  expect(mirrorsCharts(headers, [...rows, ["Total", "3", "0"]], shown)).toBe(
    false,
  );
  expect(mirrorsCharts(["Device", "Active IPv6", "PPP"], rows, shown)).toBe(
    false,
  );
  expect(mirrorsCharts(["Device", "Active IPv4", "IPsec"], rows, shown)).toBe(
    false,
  );
});
