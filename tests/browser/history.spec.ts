import { test, expect } from "@playwright/test";
test("inspect history without starting a schedule", async ({ page }) => {
  await page.goto("/network");
  const password = page.locator("input[type=password]");
  await password.fill(process.env.OWNER_PASSWORD!);
  await password.press("Enter");
  const panel = page.locator(".nt");
  await expect(panel.getByLabel("Router")).toHaveText("lab-edge");
  await panel.getByRole("button", { name: "Sample now" }).click();
  await expect(panel.locator("h2")).toHaveText("17%");
  await panel.getByText("7d", { exact: true }).click();
  await expect(panel.getByRole("slider")).toBeVisible();
  await panel.getByLabel("Metric", { exact: true }).click();
  await page.getByRole("option", { name: "Memory", exact: true }).click();
  await expect(panel.locator("h2")).toHaveText("75%");
  await expect(panel.locator("summary")).toContainText("Off");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() => panel.evaluate((e) => e.scrollWidth - e.clientWidth))
    .toBeLessThanOrEqual(1);
});
