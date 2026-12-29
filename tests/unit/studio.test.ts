import { test, expect } from "bun:test";
import { tree, claims } from "../../apps/web/src/studio-model";
import { dashboardWidgets } from "../../packages/core/dashboard";
import { hour, hourlyTrend, type Sample } from "../../packages/core/history";
import type { Row } from "../../apps/web/src/ui";
test("dashboard bindings validate all operations and targets before reading", () => {
  const widget = {
    device: "*",
    operation: "get_system_resources",
    field: "cpu",
    kind: "stat",
    port: "",
    title: "CPU",
    hours: 24,
  };
  const plan = (extra: object) =>
    dashboardWidgets(
      { widgets: [{ ...widget, ...extra }] },
      ["one", "two"],
      (d) => (d === "masked" ? "two" : d),
    );
  expect(plan({}).map((w) => w.device)).toEqual(["one", "two"]);
  expect(plan({ device: "masked" })[0].device).toBe("two");
  for (const bad of [
    { field: "rx" },
    { operation: "set_system_identity" },
    { device: "other" },
    { port: "ether1" },
    { hours: 721 },
    { kind: "script" },
    { html: "<img>" },
  ])
    expect(() => plan(bad)).toThrow();
});
test("UTC hourly means and branch depth", () => {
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
