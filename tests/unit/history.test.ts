import { test, expect } from "bun:test";
import { measure, trend, type Sample } from "../../packages/core/history";

function sample(at: number, cpu?: number): Sample {
  return {
    at,
    id: String(at),
    source: "manual",
    values: { cpu },
    errors: [],
    times: {},
  };
}
test("history preserves zero, ignores missing and retains spikes in buckets", () => {
  expect(
    trend(
      [sample(0, 0), sample(1), sample(3, 98), sample(10, 18), sample(11, 54)],
      "cpu",
      0,
      10,
      2,
    ),
  ).toEqual([
    { at: 3, count: 2, min: 0, max: 98, mean: 49 },
    { at: 10, count: 1, min: 18, max: 18, mean: 18 },
  ]);
});
test("sample normalizes RouterOS uptime and omits partial traffic totals", () => {
  const s = sample(1);
  const r = {
    device: "lab-edge",
    tool: "get_system_resources",
    at: "",
    ref: "",
    value: "CPU 0% · uptime 2w1d19:30:55",
  };
  expect(
    measure(s, { ...r, metric: { kind: "memory", total: 100, used: 10 } }),
  ).toBe(true);
  expect(s.values).toEqual({
    cpu: 0,
    memory: 10,
    uptime: 15 * 86400 + 19 * 3600 + 30 * 60 + 55,
  });
  measure(s, {
    ...r,
    tool: "monitor_interface_traffic",
    metric: {
      kind: "traffic",
      omitted: 1,
      rows: [{ name: "eth1", rx: 0, tx: 32 }],
    },
  });
  expect(trend([s], "rx", 0, 2)).toEqual([]);
  expect(trend([s], "rx", 0, 2, 2, "eth1")[0].mean).toBe(0);
  expect(trend([s], "tx", 0, 2, 2, "missing")).toEqual([]);
});
