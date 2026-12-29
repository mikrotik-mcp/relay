import { test, expect } from "bun:test";
import { evidence, references } from "../../packages/core/incident";
import type { Sample } from "../../packages/core/history";
test("missing router does not shift source mapping or expose port names", () => {
  const items = evidence([
    { frames: [] },
    {
      frames: [
        {
          id: "x",
          source: "manual",
          at: 4,
          values: { cpu: 0 },
          errors: [],
          times: {},
          ports: [
            { name: "private", type: "ether", running: true, disabled: false },
          ],
        } as Sample,
      ],
    },
  ]);
  expect(items[0].source).toBe("S9");
  expect(JSON.stringify(items)).not.toContain("private");
  expect(references("S9 S10", ["S9"]).valid).toBeFalse();
  expect(references("S9", ["S9"]).valid).toBeTrue();
});
