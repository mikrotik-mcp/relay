import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/chat");
  const password = page.locator("input[type=password]");
  await password.fill(process.env.OWNER_PASSWORD!);
  await password.press("Enter");
  await expect(page.locator("textarea")).toBeVisible();
});

test("settings preserve the chat draft and apply saved preferences to a new turn", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  const separator = page.locator(".sidebar-resize");
  const width = Number(await separator.getAttribute("aria-valuenow"));
  await separator.press("ArrowRight");
  await expect
    .poll(async () => Number(await separator.getAttribute("aria-valuenow")))
    .toBeGreaterThan(width);
  const input = page.locator("textarea");
  await input.fill("CPU and uptime for lab-edge");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(page.locator(".pref-menu h1")).toHaveText("Your settings");
  await page.getByLabel("Send shortcut", { exact: true }).click();
  await page
    .getByRole("option", { name: "Ctrl / ⌘ + Enter", exact: true })
    .click();
  await page.getByRole("switch", { name: "Show agent steps" }).click();
  const search = page.getByLabel("Search settings");
  await search.fill("theme");
  await search.press("Enter");
  await expect(page).toHaveURL(/settings\/appearance$/);
  await page.getByRole("combobox", { name: "Theme" }).click();
  await page.getByRole("option", { name: "Dark", exact: true }).click();
  await page.getByRole("button", { name: "Purple" }).click();
  await page.getByLabel("Chat text size").click();
  await page.getByRole("option", { name: "Large", exact: true }).click();
  await page.getByLabel("Close settings").click();
  await expect(input).toHaveValue("CPU and uptime for lab-edge");
  await input.press("Enter");
  await expect(input).toHaveValue(/\n/);
  await input.press("Control+Enter");
  await expect(page.locator(".answer")).toContainText("17%");
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(page.locator(".question")).toHaveCSS("font-size", "18px");
  await expect(page.locator(".question")).toHaveCSS(
    "background-color",
    "rgb(195, 154, 234)",
  );
  await expect(page.locator(".trace button").first()).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await page.goto("/usage");
  await expect(page.locator(".usage-overview")).toBeVisible();
  await page.getByLabel("Usage metric").click();
  await page.getByRole("option", { name: "Requests", exact: true }).click();
  const total = await page.locator(".u-overview strong").innerText();
  await page.getByRole("button", { name: "View daily data" }).click();
  const counts = await page
    .locator(".u-daily tbody td:nth-child(3)")
    .allTextContents();
  const count = counts.reduce((sum, n) => sum + Number(n), 0);
  expect(count).toBeGreaterThan(0);
  expect(total).toBe(
    new Intl.NumberFormat("en-US", {
      notation: "compact",
      maximumFractionDigits: 2,
    }).format(count),
  );
});

test("Persian settings search opens the keyboard page on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/settings/appearance");
  await page.getByLabel("Language", { exact: true }).click();
  await page.getByRole("option", { name: "فارسی", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  const search = page.getByLabel("جست‌وجو در تنظیمات");
  await search.fill("صفحه‌کلید");
  await search.press("Enter");
  await expect(page).toHaveURL(/settings\/keyboard$/);
  await page.reload();
  await expect(page.getByText("میان‌برهای ثابت")).toBeVisible();
  expect(
    await page
      .locator(".pref-content")
      .evaluate((e) => e.scrollWidth - e.clientWidth),
  ).toBeLessThanOrEqual(1);
});
