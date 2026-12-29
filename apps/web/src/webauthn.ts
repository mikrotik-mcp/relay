import { browserSupportsWebAuthn } from "@simplewebauthn/browser";

export const canUsePasskeys =
  window.isSecureContext &&
  browserSupportsWebAuthn() &&
  !/^[\d.]+$|:/.test(location.hostname);
