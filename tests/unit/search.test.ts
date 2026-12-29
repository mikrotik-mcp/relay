import { expect, test } from "bun:test";
import { normalized } from "../../packages/core/search";
test("search reconciles Persian and Arabic spelling and numerals", () => {
  expect(normalized("ميكروتيك-٣")).toBe(normalized("میکروتیک-۳"));
  expect(normalized("v۲")).toBe("v2");
});
