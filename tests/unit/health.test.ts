import { test, expect } from "bun:test";
import {
  health,
  forecast,
  outlier,
  checkRule,
  type Rule,
} from "../../packages/core/health";
import type { Sample } from "../../packages/core/history";
const rows: Sample[] = Array.from({ length: 10 }, (_, i) => ({
  id: String(i),
  at: i * 600000,
  source: "manual",
  times: {},
  errors: [],
  values: { memory: 40 + i, cpu: i === 9 ? 99 : 10, portsUp: 4 },
}));
test("health distinguishes evidence gaps and outliers from capacity projections", () => {
  expect(health([]).score).toBeNull();
  expect(health(rows).score).toBe(70);
  expect(outlier(rows, "cpu")?.unusual).toBe(true);
  expect(outlier(rows.slice(0, 7), "cpu")).toBeUndefined();
  expect(forecast(rows.slice(0, 4), "memory")).toBeUndefined();
  expect(forecast(rows, "memory")?.forecast).toBeCloseTo(55);
  expect(forecast(rows, "cpu")?.forecast).toBeNull();
});
test("unknown conditions are neither incidents nor evidence of recovery", () => {
  const rule: Rule = {
    conditions: [
      { field: "cpu", op: "above", value: 80 },
      { field: "ppp", op: "below", value: 1 },
    ],
    device: "edge",
    enabled: true,
    repeat: 1,
    match: "all",
  };
  expect(checkRule(rows, rule)).toBeUndefined();
  expect(checkRule(rows, { ...rule, match: "any" })).toBe(true);
  expect(checkRule(rows.slice(0, 5), rule)).toBe(false);
});
