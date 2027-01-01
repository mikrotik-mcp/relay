import { expect, test } from "bun:test";
import {
  guardLogProgress,
  verifyWatchInventory,
} from "../../apps/api/log-progress";

test("the final inventory read gets a fresh deadline after a timeout", async () => {
  let attempts = 0;
  const devices = await verifyWatchInventory(
    20,
    1,
    async (signal) => {
      if (++attempts === 1) {
        await Bun.sleep(40);
        signal.throwIfAborted();
      }
      return ["east"];
    },
    () => false,
  );
  expect(attempts).toBe(2);
  expect(devices).toEqual(["east"]);
});

test("inventory verification fails closed on denial or repeated timeouts", async () => {
  for (const temporary of [false, true]) {
    let attempts = 0;
    const read = async () => {
      attempts++;
      throw Error("unavailable");
    };
    await expect(
      verifyWatchInventory(100, 1, read, () => temporary),
    ).rejects.toThrow("unavailable");
    expect(attempts).toBe(temporary ? 3 : 1);
  }
});

const row = { id: "*1", timestamp: 100, topics: ["info"], message: "up" };
const initial = { type: "snapshot", rows: [row] };

test("quiet streams stay open until history proves a missing event, then replay before retry", async () => {
  const next = { ...row, timestamp: 200 };
  const received: unknown[] = [];
  const retry = Promise.withResolvers<void>();
  let checks = 0;
  const guard = guardLogProgress(
    10,
    async () => ({ rows: ++checks === 1 ? [row] : [row, next] }),
    (packet) => received.push(packet),
    retry.resolve,
  );
  try {
    guard.accept(initial);
    await retry.promise;
    expect(checks).toBe(2);
    expect(received).toEqual([
      initial,
      { type: "snapshot", rows: [row, next] },
    ]);
  } finally {
    guard.stop();
  }
});

test("live progress supersedes an in-flight history read and closing cancels the next check", async () => {
  const pending = Promise.withResolvers<AbortSignal>();
  const result = Promise.withResolvers<unknown>();
  const received: unknown[] = [];
  let retries = 0;
  const guard = guardLogProgress(
    50,
    (signal) => {
      pending.resolve(signal);
      return result.promise;
    },
    (packet) => received.push(packet),
    () => retries++,
  );
  guard.accept(initial);
  const signal = await pending.promise;
  const live = { type: "append", rows: [{ ...row, id: "*2" }] };
  guard.accept(live);
  expect(signal.aborted).toBe(true);
  guard.stop();
  result.resolve(initial);
  await Bun.sleep(70);
  expect(received).toEqual([initial, live]);
  expect(retries).toBe(0);
});
