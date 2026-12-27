import { test, expect } from "bun:test";
import { extract, readIdentity } from "../../packages/core/mcp";
import { clean, endpoint } from "../../packages/core/security";
import { read, rename } from "../../packages/core/contracts";
test("gateway and nested targets never enter the policy", () => {
  for (const operation of [
    "invoke_tool",
    "run_script",
    "set_system_identity",
    "../device",
  ])
    expect(read.safeParse({ operation, device: "lab-edge" }).success).toBe(
      false,
    );
  expect(
    rename.safeParse({ name: "abc", device: "lab-edge", arguments: {} })
      .success,
  ).toBe(false);
  expect(rename.safeParse({ name: "abc; x", device: "lab-edge" }).success).toBe(
    false,
  );
  expect(
    extract('Cached\nJSON schema:\n{"type":"object"}\n\nRun it').type,
  ).toBe("object");
  expect(() => extract("JSON schema:\n{}\nJSON schema:\n{}")).toThrow();
});
test("metadata, local addresses, protocol downgrade and secret output", () => {
  for (const url of [
    "http://169.254.169.254",
    "http://[::1]",
    "https://[::ffff:127.0.0.1]",
    "http://1.1.1.1",
    "https://a@1.2.3.4",
  ]) {
    process.env.MCP_URLS = url;
    expect(() => endpoint(url, "mcp")).toThrow();
  }
  expect(clean('password="test-secret" private-key=abcd')).not.toContain(
    "test-secret",
  );
});
import { next } from "../../packages/core/automation";
test("cron is timezone aware and bounded through DST", () => {
  const spec = {
    version: "v",
    kind: "cron" as const,
    when: "0 8 * * *",
    tz: "America/New_York",
  };
  for (const [date, hours] of [
    ["2026-03-07", 23],
    ["2026-10-31", 25],
  ] as const) {
    const [a, b] = next(spec, new Date(date));
    expect(+b - +a).toBe(hours * 3600000);
  }
  expect(() => next({ ...spec, tz: "no/such" })).toThrow();
});

test("a missing wall time shifts across the gap and a repeated hour fires once", () => {
  const spec = {
    kind: "cron" as const,
    version: "fixed",
    tz: "America/New_York",
  };
  const spring = next({ ...spec, when: "30 2 * * *" }, new Date("2026-03-08"));
  expect(spring[0].toISOString()).toBe("2026-03-08T07:30:00.000Z");
  const fall = next({ ...spec, when: "30 1 * * *" }, new Date("2026-11-01"));
  expect(fall.slice(0, 2).map((d) => d.toISOString())).toEqual([
    "2026-11-01T05:30:00.000Z",
    "2026-11-02T06:30:00.000Z",
  ]);
});

test("local MCP needs explicit approval and never accepts alternative paths or providers", () => {
  const before = process.env.MCP_URLS,
    providers = process.env.PROVIDER_URLS;
  const url = "http://127.0.0.1:8000/mcp";
  try {
    process.env.MCP_URLS = "";
    expect(() => endpoint(url, "mcp")).toThrow();
    process.env.MCP_URLS = [
      url,
      url + "/other",
      url.replace("8000", "8001"),
    ].join(",");
    process.env.PROVIDER_URLS = url;
    expect(endpoint(url, "mcp").href).toBe(url);
    expect(() => endpoint(url + "/other", "mcp")).toThrow();
    expect(() => endpoint(url.replace("8000", "8001"), "mcp")).toThrow();
    expect(() => endpoint(url, "openai")).toThrow();
  } finally {
    if (before == null) delete process.env.MCP_URLS;
    else process.env.MCP_URLS = before;
    if (providers == null) delete process.env.PROVIDER_URLS;
    else process.env.PROVIDER_URLS = providers;
  }
});
test("configured aliases can contain spaces while proposed identity values remain strict", () => {
  expect(
    read.safeParse({ operation: "get_system_identity", device: "Lab West 2" })
      .success,
  ).toBe(true);
  expect(
    rename.safeParse({ device: "Lab West 2", name: "router-1" }).success,
  ).toBe(true);
  expect(rename.safeParse({ device: "lab", name: "Lab West 2" }).success).toBe(
    false,
  );
  for (const device of [" lab", "lab ", "lab,other", "lab;other", "lab\nother"])
    expect(
      read.safeParse({ device, operation: "get_system_resources" }).success,
    ).toBe(false);
});

test("existing names can include apostrophes without relaxing proposed names", () => {
  const value = "West's-router";
  expect(readIdentity("RouterOS\r\n  name: " + value + "\r\n")).toBe(value);
  expect(readIdentity("", "روتر شعبه ۲")).toBe("روتر شعبه ۲");
  expect(rename.safeParse({ name: value, device: "lab-edge" }).success).toBe(
    false,
  );
  for (const invalid of ["a; b", "line\nnext", "sk-private", " "])
    expect(() => readIdentity("", invalid)).toThrow();
  expect(() => readIdentity("name:\nother: nope")).toThrow();
});
