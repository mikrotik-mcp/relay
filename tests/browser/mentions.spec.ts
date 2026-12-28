import { test, expect } from "@playwright/test";

test("RTL mention selection, filtering, draft recovery, chart attribution and editing", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/chat");
  await page.getByText("فارسی").click();
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  const input = page.locator(".draft-area textarea");
  await input.fill("آزمون a@b.test ");
  await expect(page.locator(".mention-picker")).toHaveCount(0);
  await page.locator(".mention-trigger").click();
  await page.getByRole("button", { name: "مرور Lab MCP" }).click();
  await expect(page.locator(".mention-row")).toHaveCount(2);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await input.pressSequentially("@lab-edge");
  await input.press("Enter");
  await input.pressSequentially("@cpu");
  await input.press("Enter");
  const chips = page.locator(".composer .mention-chip");
  await expect(chips).toHaveCount(3);
  await page.reload();
  await expect(chips).toHaveCount(3);
  await expect(input).toHaveValue("آزمون a@b.test ");
  await input.press("Enter");
  await expect(page.locator(".answer")).toContainText("17%");
  await expect(page.locator(".answer")).toContainText("24%");
  await expect(page.locator(".trace")).toContainText("۲ فراخوانی ابزار");
  await expect(page.locator(".metric.memory .mention-reading")).toHaveCount(2);
  await expect(chips).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".question .mention-chip")).toHaveCount(3);
  const details = page.locator(".trace button").first();
  await expect(details).toHaveAttribute("aria-expanded", "false");
  await details.click();
  await expect(page.locator(".ui-tclc")).toHaveCount(2);
  await page.locator(".ui-tclc__head").first().click();
  await expect(page.locator(".ui-tclc").first()).toContainText("24%");
  await page.getByRole("button", { name: "ویرایش و انشعاب" }).click();
  await expect(chips).toHaveCount(3);
  await page.getByRole("button", { name: "حذف اتصال Lab MCP" }).click();
  await expect(chips).toHaveCount(0);
  await input.fill("@");
  await page
    .locator(".mention-row [role=option]")
    .filter({ hasText: "همهٔ روترها" })
    .click();
  await expect(chips).toHaveCount(2);
  expect(errors).toEqual([]);
});

test("AffectUI dates and MCP alias chips work in dark mode without saving changes", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/chat");
  await page.getByText("فارسی").click();
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  await page.locator(".mention-trigger").waitFor();
  await page.evaluate(() => (localStorage.theme = "dark"));
  await page.goto("/usage");
  await page.locator(".ui-dpkc__trigger").first().click();
  await page
    .locator(".ui-dpkc__day[aria-current=date]:visible")
    .first()
    .click();
  await page.getByText("پاک کردن تاریخ‌ها").click();
  await page.goto("/settings/connections");
  await page.locator(".profile-form .compact").click();
  await page
    .locator(".profile-form [role=option]")
    .filter({ hasText: /^mcp$/ })
    .click();
  await page.locator(".ui-tagc__input").fill("lab-edge,lab-west,");
  await expect(page.locator("input[name=devices]")).toHaveCount(2);
  await page.goto("/chat");
  await page.locator(".mention-trigger").click();
  await page.locator(".mention-row").first().waitFor();
  await page.locator(".mention-picker .ui-segc__opt").last().click();
  const options = page.locator(".mention-row");
  await expect(options.filter({ hasText: "get_system_resources" })).toHaveCount(
    1,
  );
  await expect(options.filter({ hasText: "set_system_identity" })).toHaveCount(
    0,
  );
  await expect(options.filter({ hasText: "invoke_tool" })).toHaveCount(0);
  await expect(options.filter({ hasText: "safe_mode_status" })).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(page.locator(".mention-picker")).toHaveCount(0);
});
