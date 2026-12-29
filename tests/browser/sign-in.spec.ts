import { test, expect } from "@playwright/test";

test("sign-in follows the system until a manual theme is selected", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.goto("/chat");
  const mode = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const html = page.locator("html");
  await expect(mode("System")).toHaveAttribute("aria-pressed", "true");
  await expect(html).toHaveClass(/dark/);
  await page.emulateMedia({ colorScheme: "light" });
  await expect(html).toHaveClass(/light/);
  await mode("Dark").click();
  await page.reload();
  await expect(mode("Dark")).toHaveAttribute("aria-pressed", "true");
  await expect(html).toHaveClass(/dark/);
  await mode("System").click();
  await expect(html).toHaveClass(/light/);
  await expect(page.locator(".broadcast").first()).toHaveCSS(
    "animation-name",
    "none",
  );
});

test("mobile Persian sign-in preserves the form across theme switches and supports keyboard retry", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 720 });
  await page.goto("/chat");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("فارسی").click();
  await expect(page.locator("main")).toHaveAttribute("dir", "rtl");
  await expect(button("ورود با کلید عبور")).toBeInViewport({ ratio: 1 });
  const password = page.locator('input[autocomplete="current-password"]');
  await password.fill("demo-entry");
  await button("تیره").click();
  await button("نمایش گذرواژه").click();
  await expect(password).toHaveValue("demo-entry");
  await button("پنهان کردن گذرواژه").click();
  await expect(password).toHaveAttribute("type", "password");
  await password.press("Enter");
  await expect(page.getByRole("alert")).toBeVisible();
  expect(
    await page.locator("main").evaluate((e) => e.scrollWidth <= e.clientWidth),
  ).toBe(true);
  await password.fill(process.env.OWNER_PASSWORD!);
  await password.press("Enter");
  await expect(page.locator("textarea")).toBeVisible();
});
