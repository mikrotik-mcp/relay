import { expect, test } from "bun:test";
import { passkeyProvider } from "../../apps/api/passkey-provider";
import directory from "../../apps/api/passkey-providers.json" with { type: "json" };

test("passkey providers have locally bundled icons and distinct dark variants when available", () => {
  for (const [id, name] of [
    ["EA9B8D66-4D01-1D21-3CE4-B6B48CB575D4", "Google Password Manager"],
    ["fbfc3007-154e-4ecc-8c0b-6e020557d7bd", "Apple Passwords"],
    ["08987058-cadc-4b81-b6e1-30de50dcbe96", "Windows Hello"],
    ["bada5566-a7aa-401f-bd96-45619a55120d", "1Password"],
  ]) {
    const provider = passkeyProvider(id);
    expect(provider?.name).toBe(name);
    expect(provider?.icon).toStartWith("data:image/");
    if (name === "1Password")
      expect(provider?.iconDark).toStartWith("data:image/");
  }
  for (const src of directory.icons)
    expect(src).toMatch(/^data:image\/(png|svg\+xml);base64,/);
});

test("do not infer a provider for legacy, anonymous or unlisted passkeys", () => {
  for (const id of [
    undefined,
    "00000000-0000-0000-0000-000000000000",
    "7111becd-e9f1-46c1-90c7-f3e95a026163",
    "constructor",
  ])
    expect(passkeyProvider(id)).toBeUndefined();
});
