import { test, expect } from "bun:test";
import { past } from "../../packages/core/timeline";
import type { Sample } from "../../packages/core/history";
test("no future tool results leak across replay boundary", () => {
  const f = { at: 1, finished: 2, times: { list_routes: 4 } } as Sample;
  expect(past([f], 3)).toEqual([]);
  expect(past([f], 4)).toHaveLength(1);
});
