import { test, expect } from "bun:test";
import { TOTP } from "otpauth";
import { issueFactor, stepFor } from "../../apps/api/factors";
test("OTP validation bounds the time step and rejects malformed codes", () => {
  const secret = issueFactor(),
    timestamp = Date.now(),
    token = new TOTP({ secret }).generate({ timestamp });
  expect(stepFor(secret, token, timestamp)).toBe(Math.floor(timestamp / 30000));
  expect(stepFor(secret, "123", timestamp)).toBeNull();
});
