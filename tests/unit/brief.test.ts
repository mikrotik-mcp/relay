import { test, expect } from "bun:test";
import { brief, daily } from "../../packages/core/brief";
test("morning slot rolls over once and missing samples stay unknown", () => {
  expect(daily(0, 0)).toBe(86400000);
  expect(daily(0, 6)).toBe(21600000);
  expect(brief([{ device: "x", frames: [] }])).toContain("No samples");
});
