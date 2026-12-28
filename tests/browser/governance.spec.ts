import { test, expect } from "@playwright/test";
test("compare local versions and preview identity impact", async ({ page }) => {
  await page.goto("/approvals");
  const pwd = page.locator("input[type=password]").first();
  await pwd.fill(process.env.OWNER_PASSWORD!);
  await pwd.press("Enter");
  await page.getByText("Change center", { exact: true }).click();
  const pane = page
    .locator("details")
    .filter({ has: page.getByText("Change center", { exact: true }) })
    .last();
  await pane.getByRole("button", { name: "Capture version" }).click();
  await expect(pane.getByText("Recorded fields")).toBeVisible();
  await pane.locator("input:visible").last().fill("demo-edge");
  await pane.getByRole("button", { name: "Preview impact" }).click();
  await expect(pane.getByRole("status")).toContainText("No change was sent");
  await pane.getByRole("button", { name: "Audit trail" }).click();
  await expect(
    pane.getByText("preview", { exact: true }).first(),
  ).toBeVisible();
});
