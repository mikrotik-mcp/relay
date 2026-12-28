import { test, expect } from "bun:test";
import { parseDuration, readableDurations } from "../../apps/web/src/duration";

test("RouterOS durations preserve the entire elapsed time, including weeks and fractional seconds", () => {
  for (const [raw, days, time] of [
    ["2w1d19h30m55s", 15, "19:30:55"],
    ["3w6d1h13m41s", 27, "01:13:41"],
    ["3w4d2h10m20s", 25, "02:10:20"],
    ["3d04:12:07", 3, "04:12:07"],
    ["2w1d19:30:55", 15, "19:30:55"],
    ["47h59m60s", 2, "00:00:00"],
    ["1h5s", 0, "01:00:05"],
    ["1m2.375s", 0, "00:01:02.375"],
    ["1s25ms", 0, "00:00:01.025"],
    ["3w", 21, "00:00:00"],
    ["0s", 0, "00:00:00"],
  ] as const) {
    expect(parseDuration(raw, true)).toMatchObject({ days, time });
  }
  expect(parseDuration("1d12h")?.progress).toBe(0.5);
});
test("clock readings, measurements, identifiers, out-of-order units and malformed durations stay unchanged", () => {
  const input =
    "12:30:02 · 1m cable, R2w4h, wan-2d3h, 1.2.3.4, 2h3d, 2h2h, 2d10:61:01, 1d2h.rsc, /3w2d, 10.1d2h";
  expect(readableDurations(input, false)).toBe(input);
  expect(readableDurations("uptime 12:30:02", false)).toContain(
    "\u206612:30:02\u2069",
  );
  expect(readableDurations("uptime 2w1d19h30m55s", true)).toContain("15 روز");
  expect(readableDurations("uptime: 1d", false)).toContain("1 day");
  expect(readableDurations("3d04:12:07 and 1h2m", false)).toContain(
    "3 days · \u206604:12:07\u2069 and \u206601:02:00\u2069",
  );
});
