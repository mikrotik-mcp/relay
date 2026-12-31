import { test, expect } from "bun:test";
import {
  capture,
  collect,
  evidenceFor,
  logInstructions,
  type LogReport,
} from "../../packages/core/log-report";

const row = (id: string, timestamp: number | null, message = "link down") => ({
  id,
  timestamp,
  message,
  topics: ["warning"],
});
const sanitize = (s: string) => s.replace("private", "[redacted]");
const base: LogReport = {
  key: "job",
  model: "model",
  devices: ["east", "west"],
  start: 100,
  end: 500,
  minutes: 1,
  status: "analyzing",
  counts: [],
  gaps: ["west"],
};

test("a future watch drops stale snapshots and duplicates, handles missing timestamps, and excludes the upper bound", () => {
  const data = capture("east");
  const add = (type: string, rows: ReturnType<typeof row>[]) =>
    collect(data, { type, rows }, 100, 500, 450, sanitize);
  add("snapshot", [
    row("old", 99),
    row("unknown", null),
    row("a", 100, "private link down"),
  ]);
  add("append", [
    row("a", 100),
    row("b", 100),
    row("c", null),
    row("late", 500),
  ]);
  add("snapshot", [row("a", 100), row("b", 100), row("c", null)]);
  expect(data.total).toBe(3);
  expect(data.groups[0].example).toBe("[redacted] link down");
  expect(data.groups[0].last).toBe(450);
  expect(() => add("invalid", [])).toThrow();
});
test("counts include bursts beyond the display tail and preserve evidence for a quiet router", () => {
  const sources = base.devices.map(capture);
  const rows = Array.from({ length: 300 }, (_, i) => row(String(i), 100 + i));
  collect(sources[0], { type: "append", rows }, 100, 500, 420, sanitize);
  collect(
    sources[1],
    { type: "append", rows: [row("0", 100, "private link up")] },
    100,
    500,
    420,
    sanitize,
  );
  const text = evidenceFor(base, sources, [], "why?");
  const { sources: stats, gaps, examples } = JSON.parse(text);
  expect(stats.map((s: { total: number }) => s.total)).toEqual([300, 1]);
  expect(gaps).toEqual(["west"]);
  expect(examples[1].device).toBe("west");
  expect(text).not.toContain("private");
});
test("manual reports use only the selected evidence in chronological order", () => {
  const selected = base.devices.map((device, i) => ({
    device,
    at: 400 - i,
    topic: "vpn",
    level: "info",
    summary: "event",
  }));
  const evidence = JSON.parse(evidenceFor(base, [], selected, "correlate"));
  expect(evidence.selected).toEqual([...selected].reverse());
  expect(evidence.sources).toBeUndefined();
  expect(logInstructions("fa")).toContain("Persian");
  expect(logInstructions("en")).toContain("untrusted");
});
