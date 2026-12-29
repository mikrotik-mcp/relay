import { test, expect } from "bun:test";
import {
  chartIntent,
  chartTargets,
  tree,
  claims,
} from "../../apps/web/src/studio-model";
import { hour, hourlyTrend, type Sample } from "../../packages/core/history";
import type { Row } from "../../apps/web/src/ui";
test("chart requests preserve metrics, interface, aliases and time windows", () => {
  expect(chartIntent("مصرف رم روی Netherlands v3 در ۲۴ ساعت اخیر")).toEqual({
    field: "memory",
    hours: 24,
    kind: "chart",
  });
  expect(chartIntent("آپلود و دانلود ether2 در ٦ ساعت گذشته")).toEqual({
    field: "tx",
    more: ["rx"],
    port: "ether2",
    hours: 6,
    kind: "chart",
  });
  expect(chartIntent("recent CPU and memory 12-hour trend")).toEqual({
    field: "cpu",
    more: ["memory"],
    hours: 12,
    kind: "chart",
  });
  expect(chartIntent("traffic heatmap over 3 days")).toEqual({
    field: "rx",
    hours: 72,
    kind: "heatmap",
  });
  expect(chartIntent("unknown metric").field).toBeUndefined();
  expect(chartIntent("CPU for 30 minutes").hours).toBe(0);
  const server = { key: "local", devices: ["edge", "edge-v2", "East Office"] };
  const targets = (q: string) =>
    chartTargets(q, [server], server).map((x) => x.device);
  expect(targets("CPU on EDGE-v2 and East Office.").sort()).toEqual([
    "East Office",
    "edge-v2",
  ]);
  expect(targets("CPU on edge.example")).toEqual([]);
  expect(targets("حافظهٔ همهٔ روترها")).toEqual(server.devices);
  const other = { key: "other", devices: ["edge"] };
  expect(chartTargets("CPU @edge", [other, server], server)).toEqual([
    { server, device: "edge" },
  ]);
});
test("Persian chart intent, UTC hourly means and branch depth", () => {
  expect(chartIntent("نقشه حرارتی ترافیک هفته")).toEqual({
    kind: "heatmap",
    hours: 168,
    field: "rx",
  });
  const rows: Sample[] = [0, 5, hour * 2].map((at, i) => ({
    at,
    id: String(i),
    values: { rx: i * 4 },
    times: {},
    source: "manual",
    errors: [],
  }));
  expect(
    hourlyTrend(rows, "rx", 0, hour * 3).map((p) => [p.at, p.mean]),
  ).toEqual([
    [0, 2],
    [hour * 2, 8],
  ]);
  const positions = tree([
    { key: "a", parent: "" },
    { key: "b", parent: "a" },
    { key: "c", parent: "a" },
  ]);
  expect(positions[1].y).toBe(positions[2].y);
  expect(positions[1].x).not.toBe(positions[2].x);
});
test("shared numeric claims require a corresponding device when more than one device reported", () => {
  const r = {
    output: "CPU A ۹۱%\nCPU B 27%",
    evidence: [
      { value: "CPU 91%", device: "A" },
      { value: "CPU 91%", device: "B" },
    ],
  } as Row;
  expect(claims(r)).toEqual(["CPU A ۹۱%", undefined]);
});
