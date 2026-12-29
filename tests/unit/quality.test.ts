import { expect, test } from "bun:test";
import { quality, probe, series } from "../../packages/core/quality";
test("no invented jitter across gaps or zero latency on missing replies", () => {
  expect(quality([0, 5, null, 50, null].map((ms, at) => ({ ms, at })))).toEqual(
    { estimate: undefined, jitter: 5, flips: 3, p95: 50, availability: 60 },
  );
  expect(quality([]).availability).toBeUndefined();
  expect(series([], []).size).toBe(0);
  expect(
    probe.safeParse({ kind: "dns", label: "test", ms: -1, at: 1 }).success,
  ).toBeFalse();
});
test("median projection needs two populated windows", () =>
  expect(
    quality([1, 1, 1, 1, 3, 3, 3, 3].map((ms, at) => ({ ms, at }))).estimate,
  ).toBe(5));
