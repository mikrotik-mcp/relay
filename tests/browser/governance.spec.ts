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
  let release!: () => void;
  const pending = new Promise<void>((ready) => {
    release = ready;
  });
  await page.route("**/api/governance/config", async (route) => {
    await pending;
    await route.continue();
  });
  await pane.getByRole("button", { name: "Capture version" }).click();
  const identity = pane.getByRole("textbox", { name: "Proposed identity" });
  await identity.fill("demo-edge");
  release();
  await expect(
    pane.getByRole("button", { name: "Capture version" }),
  ).toBeEnabled();
  await expect(pane.getByText("Recorded fields")).toBeVisible();
  await expect(identity).toHaveValue("demo-edge");
  await pane.getByRole("button", { name: "Preview impact" }).click();
  await expect(pane.getByRole("status")).toContainText("No change was sent");
  await pane.getByRole("button", { name: "Audit trail" }).click();
  await expect(
    pane.getByText("preview", { exact: true }).first(),
  ).toBeVisible();
});
