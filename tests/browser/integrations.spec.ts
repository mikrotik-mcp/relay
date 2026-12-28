import { test, expect } from "@playwright/test";
test("create, pause and remove an isolated export", async ({ page }) => {
  await page.goto("/settings/integrations");
  const pwd = page.locator("input[type=password]").first();
  await pwd.fill(process.env.OWNER_PASSWORD!);
  await pwd.press("Enter");
  const body = page.locator(".pref-content");
  await body
    .locator("input:not([type=checkbox]):visible")
    .first()
    .fill("Export-" + Date.now());
  await body.getByLabel("lab-edge").check();
  await body.getByRole("button", { name: "Connect integration" }).click();
  const secret = body.locator("code").filter({ hasText: /^[a-f0-9-]{72}$/ });
  await expect(secret).toBeVisible();
  const download = page.waitForEvent("download");
  await body.getByRole("button", { name: "Grafana JSON" }).click();
  expect((await download).suggestedFilename()).toBe("relay-grafana.json");
  await body.getByRole("button", { name: "Hide", exact: true }).click();
  await expect(secret).toHaveCount(0);
  await body
    .getByRole("button", { name: "Pause", exact: true })
    .first()
    .click();
  await expect(
    body.getByRole("button", { name: "Resume", exact: true }).first(),
  ).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await body
    .getByRole("button", { name: "Remove", exact: true })
    .first()
    .click();
  await expect(
    body.getByRole("button", { name: "Resume", exact: true }),
  ).toHaveCount(0);
});
test("Mini App reads signed launch data without sending the portal cookie", async ({
  page,
}) => {
  let auth = "";
  await page.route("**/bridge/example/mini", async (r) => {
    auth = (await r.request().allHeaders()).cookie ?? "";
    await r.fulfill({
      json: [{ device: "demo-router", at: Date.now(), values: { cpu: 21 } }],
    });
  });
  await page.goto("/mini.html?id=example#tgWebAppData=demo");
  await expect(page.getByRole("meter")).toHaveAttribute("value", "21");
  expect(auth).toBe("");
  expect(page.url()).not.toContain("WebAppData");
});
