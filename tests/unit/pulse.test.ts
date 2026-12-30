import { test, expect } from "bun:test";
import { decodeEvents, interfaces, share } from "../../packages/core/pulse";
test("feed discards identifiers, rejects cross-router samples and preserves cold counters", () => {
  const data = {
    device: "lab",
    ts: 1,
    interfaces: [
      {
        name: "WAN",
        disabled: false,
        running: true,
        rxRate: null,
        txRate: 0,
        rxErrors: 0,
        txErrors: 0,
        rxDrops: 0,
        txDrops: 0,
        mac: "private",
      },
    ],
  };
  const f = interfaces(data, "lab");
  expect(f.ports?.[0].rxRate).toBeNull();
  expect(JSON.stringify(f)).not.toContain("private");
  expect(() => interfaces(data, "other")).toThrow();
});
test("SSE decodes split UTF-8 and heartbeats", async () => {
  const bytes = new TextEncoder().encode(
    ": ping\n\nevent: interfaces\r\ndata: شبکه\r\n\r\n",
  );
  const stream = new ReadableStream({
    start(c) {
      for (const b of bytes) c.enqueue(Uint8Array.of(b));
      c.close();
    },
  });
  expect(await Array.fromAsync(decodeEvents(stream))).toEqual([
    { event: "interfaces", data: "شبکه" },
  ]);
});
test("shared stream stops when the last listener leaves", async () => {
  const hub = share<number>(async (send, signal) => {
    send(1);
    await new Promise((r) => signal.addEventListener("abort", r));
  });
  const a = hub.listen(() => {}),
    task = hub.run();
  const values: number[] = [];
  const b = hub.listen((x) => {
    if (x) values.push(x);
  });
  a();
  expect(hub.signal.aborted).toBe(false);
  b();
  await task;
  expect(values).toEqual([1]);
  expect(hub.signal.aborted).toBe(true);
});
import { ratePoint, stats } from "../../packages/core/pulse";
test("no fabricated cold rate or double counting across tunnel and parent", () => {
  const row = {
    name: "wan",
    running: true,
    disabled: false,
    rxRate: 0,
    txRate: 2,
    rxDrops: 0,
    txDrops: 0,
    rxErrors: 0,
    txErrors: 0,
  };
  const f = {
    device: "lab",
    at: 1,
    channel: "interfaces" as const,
    ports: [row, { ...row, name: "tunnel", rxRate: null }],
  };
  expect(ratePoint(f, "tunnel")).toBeUndefined();
  expect(stats([ratePoint(f, "wan")!, { at: 2, rx: 4, tx: 6 }])).toEqual({
    peak: 10,
    mean: 6,
  });
});
import { activity } from "../../packages/core/pulse";
test("never forward unscoped activity, inputs or outputs", () => {
  const f = {
    tool: "read",
    ts: 1,
    durationMs: 3,
    isError: false,
    input: { device: "allowed", token: "test" },
    output: "private",
  };
  expect(
    activity({ ...f, device: "allowed", input: undefined }, "allowed")?.tool,
  ).toBe("read");
  expect(activity({ ...f, device: "other" }, "allowed")).toBeUndefined();
  expect(
    activity({ ...f, commands: [{ device: "other" }] }, "allowed"),
  ).toBeUndefined();
  expect(activity(f, "other")).toBeUndefined();
  expect(activity({ ...f, input: {} }, "allowed")).toBeUndefined();
  expect(activity(f, "allowed")).toEqual({
    tool: "read",
    at: 1,
    ms: 3,
    failed: false,
  });
});
import { liveChannel } from "../../packages/core/pulse";
test("Canvas only follows supported measurements", () => {
  expect(liveChannel("recent")).toBe("vpn");
  expect(liveChannel("memory")).toBe("overview");
  expect(liveChannel("rx")).toBe("interfaces");
  expect(liveChannel("snapshot")).toBeUndefined();
});
import { measurement } from "../../packages/core/pulse";
test("empty, missing or incomplete port data never appears as zero", () => {
  const f = {
    device: "d",
    channel: "interfaces" as const,
    at: 1,
    ports: [
      {
        name: "a",
        running: true,
        disabled: false,
        rxRate: 0,
        txRate: null,
        rxDrops: null,
        txDrops: null,
        rxErrors: null,
        txErrors: null,
      },
    ],
  };
  expect(measurement(f, "rx", "b")).toBeUndefined();
  expect(measurement(f, "rx", "a")).toBe(0);
  expect(measurement(f, "tx")).toBeUndefined();
});
import { usageDelta } from "../../packages/core/pulse";
test("OpenVPN deltas require the same accounting window and increasing counters", () => {
  const a = {
    kind: "openvpn" as const,
    source: "live-only" as const,
    from: null,
    to: "2025-01-01",
    daily: [],
    total: {
      downloadBytes: 100,
      uploadBytes: 300,
      totalBytes: 400,
      connections: 1,
      activeConnections: 1,
      uniqueUsers: 1,
      totalDurationSeconds: 123,
    },
  };
  const b = {
    ...a,
    total: { ...a.total, downloadBytes: 150, totalBytes: 450 },
  };
  expect(usageDelta(b, a)?.down).toBe(50);
  expect(usageDelta(a, b)).toBeUndefined();
  expect(usageDelta(b, { ...a, to: "2025-01-02" })).toBeUndefined();
});
import { logTail } from "../../packages/core/pulse";
test("log tail reconciles retries, respects privacy projection and stays bounded", () => {
  const rows = Array.from({ length: 145 }, (_, timestamp) => ({
    id: String(timestamp),
    timestamp,
    topics: ["warning"],
    message: "link down private",
  }));
  const first = logTail([], { type: "snapshot", rows }, () => ""),
    next = logTail(first, { type: "append", rows: rows.slice(-3) }, () => "");
  expect(next.length).toBe(120);
  expect(next.at(-1)?.topic).toBe("link down");
  expect(JSON.stringify(next)).not.toContain("private");
  expect(logTail(first, { type: "snapshot", rows: [] }, () => "")).toEqual([]);
});
import { breach } from "../../packages/core/pulse";
test("AI watch needs two distinct valid observations of the same router", () => {
  const a = {
    device: "d",
    at: 1,
    channel: "overview" as const,
    values: { cpu: 94 },
  };
  const b = { ...a, at: 2 },
    rule = { field: "cpu" as const, limit: 90, below: false };
  expect(breach(a, b, rule)).toBe(true);
  expect(breach(a, a, rule)).toBe(false);
  expect(breach({ ...a, fault: true }, b, rule)).toBe(false);
  expect(breach({ ...a, device: "other" }, b, rule)).toBe(false);
  expect(breach(a, b, { ...rule, below: true })).toBe(false);
});
import { archiveSample, replayPoints } from "../../packages/core/pulse";
test("replay includes only numeric observations in time order; gaps are not zeros", () => {
  const f = {
    device: "lab",
    at: 42,
    channel: "overview" as const,
    values: { cpu: 0 },
    clients: [{ ip: "private", host: "secret", status: "" }],
  };
  expect(archiveSample({ ...f, channel: "clients" })).toBeUndefined();
  expect(archiveSample({ ...f, channel: "logs" })).toBeUndefined();
  const samples = [
    archiveSample(f)!,
    archiveSample({ ...f, at: 1, values: { cpu: 12 } })!,
    archiveSample({ ...f, at: 2, fault: true })!,
  ];
  expect(JSON.stringify(samples)).not.toContain("private");
  expect(replayPoints(samples, "cpu").map((p) => p.mean)).toEqual([12, 0]);
});
