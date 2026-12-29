import { browserSupportsWebAuthn } from "@simplewebauthn/browser";

export const canUsePasskeys =
  window.isSecureContext &&
  browserSupportsWebAuthn() &&
  !/^[\d.]+$|:/.test(location.hostname);

// Keep the opaque picker hint scoped to this origin, including its port.
const storageKey = "relay:passkey-picker";
export function rememberPicker({ passkeyHint }: { passkeyHint?: string }) {
  try {
    if (passkeyHint && canUsePasskeys)
      localStorage.setItem(storageKey, passkeyHint);
  } catch {
    // Login and logout must still complete when storage is disabled.
  }
}

export function readPicker() {
  try {
    return localStorage.getItem(storageKey);
  } catch {
    return null;
  }
}
