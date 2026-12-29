import { expect, test } from "bun:test";
import { groups, suppressed } from "../../packages/core/inbox";
import type { AlertEvent } from "../../packages/core/health";
test("recoveries override older opens, acknowledgement prevents escalation", () => {
  const e = {
    at: 1,
    device: "r",
    rule: "a",
    state: "open",
    seen: false,
  } as AlertEvent;
  expect(groups([e], 900001)[0].urgent).toBeTrue();
  expect(
    groups([e, { ...e, seen: true, at: 2 }], 900002)[0].urgent,
  ).toBeFalse();
  expect(
    groups([e, { ...e, state: "recovered", at: 2 }], 900002)[0].urgent,
  ).toBeFalse();
  expect(suppressed({ start: 1, end: 3 }, 3)).toBeFalse();
  expect(suppressed({ start: 1, end: 3 }, 1)).toBeTrue();
});
