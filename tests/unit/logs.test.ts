import { test, expect } from "bun:test";
import { cluster } from "../../packages/core/logs";
test("never forward raw log payload, including unknown formats", () => {
  const lines = [
    "09:30:01 error login failure for root 192.0.2.3",
    "09:30:02 error login failure token=secret",
    "private",
  ];
  const result = cluster(lines, "");
  expect(result[0][1].count).toBe(2);
  expect(JSON.stringify(result)).not.toMatch(/secret|root|192|private/);
  expect(cluster(lines, "root")[0][1].count).toBe(1);
});
