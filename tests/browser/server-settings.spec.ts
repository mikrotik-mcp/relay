import { test, expect } from "@playwright/test";

test("owner can edit server settings and confirm launch permissions", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  // Keep browser tests isolated from concurrent workers and other suites.
  let view: Record<string, unknown> | undefined;
  await page.route("**/api/server-settings", async (route) => {
    if (route.request().method() === "PUT") {
      const { settings, liveKey, password } = route.request().postDataJSON();
      if (settings.launches.length && !password && !view)
        return route.fulfill({ status: 403 });
      view = { settings, revision: crypto.randomUUID(), hasLiveKey: !!liveKey };
    }
    if (view) return route.fulfill({ json: view });
    return route.continue();
  });
  await page.goto("/settings/server");
  const password = page.locator("input[type=password]").first();
  await password.fill(process.env.OWNER_PASSWORD!);
  await password.press("Enter");
  const form = page.locator("form.cfg");
  await expect(form).toBeVisible();
  const field = (name: string) => form.locator('[name="' + name + '"]');
  const click = (name: string) =>
    form.getByRole("button", { name, exact: true }).click();
  await expect(form.locator(".cfg-actions")).toHaveCSS("flex-direction", "row");
  await click("Add issuer");
  await click("Map device");
  await click("Approve a program");
  const values = {
    providerUrls: "https://models.example.org/v1",
    mcpUrls: "https://router.example.org/mcp",
    sotoonUrl: "https://models.example.org/v1",
    destinations: "https://hooks.example.org/api",
    pushSubject: "mailto:admin@example.org",
    voskFa: "wss://voice.example.org/fa",
    voskEn: "ws://127.0.0.1:8123",
    retentionDays: "0",
    resource: "https://router.example.org/mcp",
    issuer: "https://auth.example.org",
    server: "https://router.example.org/mcp",
    alias: "edge",
    physical: "asset-42",
    command: "/opt/fixture/mcp",
    args: "--stdio\none argument",
    cwd: "/opt/fixture",
    variables: "TEST",
    passthrough: "LANG",
  };
  for (const [name, value] of Object.entries(values))
    await field(name).fill(value);
  await field("liveKey").fill("fixture-secret");
  await click("Save settings");
  await field("password").fill(process.env.OWNER_PASSWORD!);
  await click("Save settings");
  await expect(form.getByRole("status")).toHaveText("Saved");
  await page.reload();
  for (const [name, value] of Object.entries(values))
    await expect(field(name)).toHaveValue(value);
  await expect(field("liveKey")).toHaveValue("");
  await form.getByText("Remove saved key").click();
  await click("Save settings");
  await expect(form.getByRole("status")).toHaveText("Saved");
  await expect(form.getByText("Remove saved key")).toHaveCount(0);
  await page.setViewportSize({ width: 375, height: 800 });
  await form.evaluate((el) => el.setAttribute("dir", "rtl"));
  expect(
    await form.evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
});
