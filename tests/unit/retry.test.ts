import { test, expect } from "bun:test";
import { retrySlots } from "../../packages/core/retry";
test("retry only terminal failures and never a review or successful report", () => {
  const rows = [
    { key: "b", status: "failed" },
    { key: "a", status: "done" },
  ];
  expect(retrySlots(["a", "b"], rows, 1, 0)).toEqual([1]);
  expect(retrySlots(["a", "b"], rows, 1, 1)).toEqual([]);
  rows[1].status = "review";
  expect(retrySlots(["a", "b"], rows, 1, 0)).toEqual([]);
});
