import { test, expect } from "@playwright/test";
test("review health and manage an alert without a router mutation", async ({
  page,
}) => {
  await page.goto("/network");
  const password = page.locator("input[type=password]");
  await password.fill(process.env.OWNER_PASSWORD!);
  await password.press("Enter");
  const panel = page.locator(".nt");
  await expect(panel.getByLabel("Router")).toHaveText("lab-edge");
  await panel.getByRole("button", { name: "Sample now" }).click();
  await expect(panel.getByRole("button", { name: "Sample now" })).toBeEnabled();
  await panel.getByRole("button", { name: "Health & alerts" }).click();
  await expect(panel.locator(".nt-signals meter").first()).toHaveAttribute(
    "value",
    "100",
  );
  await panel.getByRole("button", { name: "Create rule" }).click();
  await panel
    .getByRole("button", { name: "Pause", exact: true })
    .last()
    .click();
  await expect(
    panel.getByRole("button", { name: "Resume", exact: true }).last(),
  ).toBeEnabled();
  await panel
    .getByRole("button", { name: "Remove", exact: true })
    .last()
    .click();
  await panel.getByRole("button", { name: "Analyze causes" }).click();
  await expect(panel.locator(".answer")).not.toBeEmpty();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() => panel.evaluate((e) => e.scrollWidth - e.clientWidth))
    .toBeLessThanOrEqual(1);
});
