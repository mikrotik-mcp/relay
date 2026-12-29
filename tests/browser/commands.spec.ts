import { expect, test } from "@playwright/test";

test("search, filter and reopen commands without losing keyboard focus or router selection", async ({
  page,
}) => {
  await page.goto("/chat");
  const password = page.locator("input[type=password]");
  await password.fill(process.env.OWNER_PASSWORD!);
  await password.press("Enter");
  const trigger = page.getByRole("button", { name: "Commands", exact: true });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Commands" });
  const input = dialog.getByRole("combobox");
  const scope = (name: string) =>
    dialog.getByRole("button", { name, exact: true });
  const selected = dialog.getByRole("option", { selected: true });
  await expect(input).toBeFocused();
  await expect(input).toHaveCSS("outline-style", "none");
  await scope("Pages").click();
  await expect(selected).toHaveText("Chat");
  await input.press("ArrowDown");
  await expect(selected).toHaveText("Overview");
  await input.fill("Canvas");
  await scope("Routers").click();
  await expect(dialog.getByText("No matches")).toBeVisible();
  await scope("Pages").click();
  await expect(input).toHaveValue("Canvas");
  await expect(selected).toHaveText("Canvas");
  await scope("Clear search").click();
  await expect(input).toBeFocused();
  await input.press("Escape");
  await expect(trigger).toBeFocused();

  const router = page.getByLabel("Router", { exact: true });
  for (const device of ["lab-west", "lab-edge"]) {
    await page.keyboard.press("ControlOrMeta+Shift+p");
    await input.fill(device);
    await expect(selected).toContainText(device);
    await input.press("Enter");
    await expect(page).toHaveURL(/\/network$/);
    await expect(router).toHaveText(device);
  }

  await page.getByRole("button", { name: "فارسی", exact: true }).click();
  await page.setViewportSize({ width: 360, height: 720 });
  await page.keyboard.press("ControlOrMeta+Shift+p");
  const mobile = page.getByRole("dialog", { name: "فرمان‌ها" });
  await mobile.getByRole("combobox").fill("تاریخچه");
  await expect(mobile.getByRole("option", { selected: true })).toContainText(
    "تاریخچه",
  );
  expect(
    await mobile.evaluate(
      (el) =>
        el.scrollWidth <= el.clientWidth &&
        el.getBoundingClientRect().right <= innerWidth,
    ),
  ).toBe(true);
});
