import { TOTP, Secret } from "otpauth";
export function issueFactor() {
  return new Secret({ size: 20 }).base32;
}
export function stepFor(secret: string, token: string, now = Date.now()) {
  if (!/^\d{6}$/.test(token)) return null;
  const delta = new TOTP({ secret }).validate({
    token,
    timestamp: now,
    window: 1,
  });
  return delta === null ? null : Math.floor(now / 30000) + delta;
}
