import { expect, test } from "bun:test";
import { schemaSummary, catalogDiff } from "../../packages/core/inspect";
test("catalog summary excludes defaults, examples and descriptions", () => {
  expect(
    schemaSummary({
      properties: { token: { type: "string", default: "secret" } },
      required: ["token"],
    }),
  ).toEqual([["token", "string", true]]);
  expect(catalogDiff({ a: "x", b: "z" }, { a: "y", c: "z" })).toEqual({
    added: ["c"],
    removed: ["b"],
    changed: ["a"],
  });
});
