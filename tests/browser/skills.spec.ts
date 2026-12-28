import { test, expect } from "@playwright/test";

test("install, disable, use and uninstall a skill without losing the chat attribution", async ({
  page,
}) => {
  await page.goto("/skills");
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  const card = page.locator('[data-skill="vitals"]');
  await expect(page.locator("[data-skill]")).toHaveCount(24);
  await card.getByText("Install", { exact: true }).click();
  await card.getByText("Disable").click();
  await page.reload();
  await card.getByText("Enable").click();
  await card.getByText("Use in chat").click();
  await expect(page.locator(".skill-choice")).toContainText("Router vitals");
  await page.locator("textarea").fill("Check this router");
  await page.locator("textarea").press("Enter");
  await expect(page.locator(".skill-used")).toContainText(
    "Skill used · Router vitals · v1",
  );
  await expect(page.locator(".answer")).toContainText("17");
  const chat = page.url();
  await page.goto("/skills");
  await card.getByText("Uninstall").click();
  await expect(card.getByText("Install", { exact: true })).toBeVisible();
  await page.goto(chat);
  await expect(page.locator(".skill-used")).toContainText("Router vitals");
  await expect(page.locator(".skill-choice")).toHaveCount(0);
});
