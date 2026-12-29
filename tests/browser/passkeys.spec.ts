import { expect, test } from "@playwright/test";

test("discoverable passkeys support conditional and explicit login, replay protection and removal", async ({
  page,
  context,
  baseURL,
  request,
}) => {
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable", { enableUI: false });
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  const headers = { origin: baseURL!, "x-relay": "1" };
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  test.setTimeout(45_000);
  expect((await (await request.get("/health")).json()).demo).toBe(true);
  const ownerPassword = process.env.OWNER_PASSWORD!;
  const password = crypto.randomUUID();
  const login = "pk" + Date.now();
  expect(
    (
      await request.post("/api/login", {
        headers,
        data: { login: "owner", password: ownerPassword },
      })
    ).ok(),
  ).toBe(true);
  expect(
    (
      await request.post("/api/admin/members", {
        headers,
        data: { login, password, role: "viewer" },
      })
    ).ok(),
  ).toBe(true);
  const access = async (active: boolean) =>
    expect(
      (
        await request.post("/api/admin/members/" + login, {
          headers,
          data: { action: "access", active },
        })
      ).ok(),
    ).toBe(true);
  const label = "Test " + Date.now();
  const url = "/settings/passkeys";
  const signIn = "Sign in with a passkey";
  await page.goto(url);
  await expect(page.locator("input[name=username]")).toHaveAttribute(
    "autocomplete",
    "username webauthn",
  );
  expect((await page.request.get("/api/passkeys")).status()).toBe(401);
  await page.locator("input[name=username]").fill(login);
  await page.locator("input[type=password]").fill(password);
  await button("Sign in").click();
  await button("Add passkey").click();
  await page.getByLabel("Passkey name").fill(label);
  await page.getByLabel("Current password").fill("incorrect");
  await button("Continue").click();
  await expect(page.getByRole("alert")).toContainText(
    "Check your current password",
  );
  await page.getByLabel("Current password").fill(password);
  await button("Continue").click();
  await expect(button("Rename " + label)).toBeVisible();
  await button("Rename " + label).click();
  await page.getByLabel("Passkey name").fill(label + " new");
  await button("Save").click();
  const remove = button("Remove " + label + " new");
  await expect(remove).toBeVisible();
  const keys = await (await page.request.get("/api/passkeys")).json();
  const key = keys.find((k: { name: string }) => k.name === label + " new");
  expect(key.aaguid).toMatch(/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/);
  const provider = page
    .locator(".pk article")
    .filter({ has: remove })
    .locator(".pk-provider");
  await provider.getByText("AAGUID", { exact: true }).click();
  await expect(provider.locator("code")).toHaveText(key.aaguid);
  await expect(provider).toContainText(
    key.provider?.name ?? "Unknown provider",
  );
  expect(key).not.toHaveProperty("publicKey");
  expect(key).not.toHaveProperty("lastUsed");
  expect(await (await request.get("/api/passkeys")).json()).not.toContainEqual(
    expect.objectContaining({ id: key.id }),
  );
  expect(
    (
      await request.patch("/api/passkeys/" + key.id, {
        headers,
        data: { name: "Other" },
      })
    ).status(),
  ).toBe(404);
  expect(
    (
      await request.delete("/api/passkeys/" + key.id, {
        headers,
        data: { password: ownerPassword },
      })
    ).status(),
  ).toBe(404);
  expect(
    (
      await page.request.delete("/api/passkeys/" + key.id, {
        headers,
        data: { password: "incorrect" },
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await page.request.post("/api/login/passkey/options", {
        headers: { ...headers, origin: "https://other.invalid" },
      })
    ).status(),
  ).toBe(403);
  await context.clearCookies();

  // Observe the actual mediation requested, leaving creation and signing to Chromium.
  await page.addInitScript(() => {
    const get = navigator.credentials.get.bind(navigator.credentials);
    navigator.credentials.get = (opts) => {
      if (opts?.mediation === "conditional")
        document.documentElement.dataset.conditional = "true";
      return get(opts);
    };
  });
  const conditional = page.waitForRequest((r) =>
    r.url().endsWith("/api/login/passkey"),
  );
  await page.goto(url);
  await expect(page.locator("html")).toHaveAttribute(
    "data-conditional",
    "true",
  );
  const data = (await conditional).postDataJSON();
  await expect(remove).toBeVisible();
  await expect(page.getByText(/Last used/).first()).toBeVisible();
  expect(
    (await page.request.post("/api/login/passkey", { headers, data })).status(),
  ).toBe(401);
  // Another app on localhost shares the RP ID even when its port is different.
  const foreign = await page.evaluate(async () => {
    const key = await navigator.credentials.create({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        rp: { name: "Other local app", id: location.hostname },
        user: {
          name: "owner",
          displayName: "Other account",
          id: crypto.getRandomValues(new Uint8Array(32)),
        },
        pubKeyCredParams: [{ alg: -7, type: "public-key" }],
        authenticatorSelection: {
          residentKey: "required",
          userVerification: "required",
        },
      },
    });
    return key!.id;
  });
  expect(foreign).not.toBe(data.response.id);
  const optionsPath = "/api/login/passkey/options";
  const picker = async (hint?: string) => {
    const response = await page.request.post(optionsPath, {
      headers,
      data: { hint },
    });
    return (await response.json()).options.allowCredentials;
  };
  expect(await picker()).toEqual([]);
  expect(await picker("invalid")).toEqual([]);
  const session = await page.request.post("/api/login", {
    headers,
    data: { login, password },
  });
  const hint = (await session.json()).passkeyHint;
  expect(await picker(hint)).toEqual([
    { type: "public-key", id: data.response.id },
  ]);
  await context.clearCookies();
  // Exercise explicit sign-in on browsers without conditional mediation.
  await page.addInitScript(() => {
    PublicKeyCredential.isConditionalMediationAvailable = async () => false;
  });
  await access(false);
  await page.goto(url);
  const allKeys = page.waitForResponse((r) => r.url().endsWith(optionsPath));
  await button("Use another account’s passkey").click();
  expect((await (await allKeys).json()).options.allowCredentials).toEqual([]);
  await expect(page.getByRole("alert")).toContainText(
    "Choose the key saved for this Relay",
  );
  await button(signIn).click();
  await expect(page.getByRole("alert")).toContainText("Passkey sign-in");
  await access(true);
  const filtered = page.waitForResponse((r) => r.url().endsWith(optionsPath));
  await button(signIn).click();
  expect((await (await filtered).json()).options.allowCredentials).toEqual([
    { type: "public-key", id: data.response.id },
  ]);
  await expect(remove).toBeVisible();
  await remove.click();
  await page.getByLabel("Current password").fill(password);
  await button("Remove").click();
  await expect(remove).toHaveCount(0);
  expect(await picker(hint)).toEqual([]);
  await context.clearCookies();
  await page.goto(url);
  await button(signIn).click();
  await expect(page.getByRole("alert")).toContainText("Passkey sign-in");
  await access(false);
  expect((await page.request.get("/api/passkeys")).status()).toBe(401);
});
