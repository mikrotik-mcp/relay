import { test, expect } from "bun:test";
import { scopedFacts } from "../../packages/core/team";
import type { Sample } from "../../packages/core/history";
test("specialists receive only their own field set", () => {
  const samples = [
    {
      frames: [
        { values: { cpu: 0, ppp: 1, routes4: 4 }, at: 0, times: {} } as Sample,
      ],
    },
  ];
  expect(JSON.parse(scopedFacts(samples, "capacity")[0].value).values).toEqual({
    cpu: 0,
  });
  expect(JSON.parse(scopedFacts(samples, "vpn")[0].value).values).toEqual({
    ppp: 1,
  });
});
