import { test, expect } from "bun:test";
import { networkNote } from "../../packages/core/notes";
test("only dependency notes include a selected peer", () => {
  expect(networkNote("fix", "  restored  ", "other")).toEqual({
    content: "[fix] restored",
    kind: "lesson",
  });
  expect(networkNote("dependency", "DNS", "gateway").content).toBe(
    "[depends on gateway] DNS",
  );
});
