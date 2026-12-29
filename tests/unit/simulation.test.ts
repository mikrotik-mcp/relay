import { test, expect } from "bun:test";
import { simulate } from "../../packages/core/simulation";
import type { Sample } from "../../packages/core/history";
const sample: Sample = {
  source: "manual",
  at: 0,
  id: "test",
  times: {},
  errors: [],
  values: {},
  ports: ["a", "b", "c"].map((name) => ({
    name,
    type: "port",
    running: name !== "c",
    disabled: false,
  })),
};
const any = "0.0.0.0/0",
  scenario = {
    source: "192.0.2.2",
    destination: "198.51.100.1",
    routes: [
      { network: any, via: "a", distance: 1 },
      { network: "198.51.100.0/24", via: "b", distance: 10 },
      { network: "198.51.100.0/24", via: "c", distance: 2 },
    ],
    rules: [
      { from: any, to: any, via: "a", action: "drop" },
      { from: any, to: any, action: "allow" },
    ],
    default: "drop",
  };
test("longest prefix, operational links and first matching rule", () => {
  const r = simulate(sample, "b", scenario);
  expect(r.before).toMatchObject({
    action: "allow",
    rule: 2,
    route: { via: "b" },
  });
  expect(r.after).toMatchObject({
    action: "drop",
    rule: 1,
    route: { via: "a" },
  });
  expect(
    simulate(sample, "a", { ...scenario, routes: scenario.routes.slice(0, 1) })
      .after.action,
  ).toBe("unreachable");
});
test("rejects phantom interfaces and invalid destinations", () => {
  expect(() => simulate(sample, "bad", scenario)).toThrow();
  expect(() =>
    simulate(sample, "a", { ...scenario, destination: "bad" }),
  ).toThrow();
});
