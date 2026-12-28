import { test, expect } from "bun:test";
import { interfaces } from "../../packages/core/telemetry";
import { describeDevice, otherEnd } from "../../packages/core/twin";
import type { Sample } from "../../packages/core/history";

test("port inventory omits credentials, peer addresses and invalid rows", () => {
  const { ports } = interfaces(
    "0 R name=violet type=wireguard private-key=secret last-rtt=2.3ms\n1 X name=gre type=gre-tunnel remote-address=example\n2 R name=<dynamic user> type=ppp",
  );
  expect(ports).toEqual([
    {
      name: "violet",
      type: "wireguard",
      running: true,
      disabled: false,
      rtt: 2.3,
    },
    { name: "gre", type: "gre-tunnel", running: false, disabled: true },
  ]);
});
test("name alone is not a tunnel or link and missing observations are not outages", () => {
  const samples: Sample[] = [true, false, undefined, true].map(
    (running, i) => ({
      at: i,
      id: String(i),
      source: "manual",
      errors: [],
      times: {},
      values: {},
      ports:
        running === undefined
          ? undefined
          : [{ name: "wg-home", type: "ether", running, disabled: false }],
    }),
  );
  expect(describeDevice("A", samples).ports[0]).toMatchObject({
    tunnel: false,
    up: 2,
    states: 3,
    transitions: 1,
  });
  const a = { device: "A", port: "wg-home" },
    b = { ...a, device: "B" };
  expect(otherEnd([], a)).toBeUndefined();
  expect(otherEnd([{ a, b, at: 0 }], b)).toEqual(a);
  const gap = describeDevice("A", [
    ...samples,
    { ...samples[0], at: 5, ports: undefined, errors: ["list_interfaces"] },
  ]);
  expect(gap).toMatchObject({
    at: 3,
    failedAt: 5,
    ports: [{ name: "wg-home", states: 3 }],
  });
});
