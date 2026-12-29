import { test, expect } from "bun:test";
import { query } from "../../packages/core/telegram-ask";
test("AI activation requires a private command", () => {
  expect(query("hello")).toBeUndefined();
  expect(query("/skill ../../")).toBeUndefined();
  expect(query("/ask وضعیت؟")?.language).toBe("Persian");
  expect(query("/incident")?.question).toContain("incidents");
  expect(query("/skill vpn-1 check")?.skill).toBe("vpn-1");
});
