import { test, expect } from "@playwright/test";

test("Persian Cult prompts, shadcn scrolling and persisted titles respect manual edits", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/chat");
  await page.getByText("فارسی").click();
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  const input = page.locator(".draft-area textarea");
  await input.fill("آزمایش شبکه\n".repeat(48));
  const draft = page.locator(".draft-area [data-radix-scroll-area-viewport]");
  await expect
    .poll(() => draft.evaluate((e) => e.scrollTop))
    .toBeGreaterThan(0);
  await input.fill("delay-test-title");
  await page.locator(".library-trigger").click();
  const library = page.locator(".prompt-library");
  const viewport = library.locator("[data-radix-scroll-area-viewport]");
  await viewport.hover();
  await page.mouse.wheel(0, 200);
  await expect
    .poll(() => viewport.evaluate((e) => e.scrollTop))
    .toBeGreaterThan(0);
  await expect(
    library.locator('[data-slot="scroll-area-thumb"]'),
  ).toBeVisible();
  await library.locator("input").fill("CPU");
  await library.getByText("حافظه و پردازنده", { exact: true }).click();
  await expect(input).toHaveValue(/^delay-test-title\n.*get_system_resources/);
  await expect(input).toBeFocused();
  await input.press("Enter");
  await page.waitForURL(/chat\/[a-f0-9-]+/);
  const key = page.url().split("/").pop();
  const title = page.locator(".location span");
  await expect(title).toHaveText("بررسی وضعیت شبکه", { timeout: 12000 });
  await page.reload();
  await expect(title).toHaveText("بررسی وضعیت شبکه");
  const path = "/api/chats/" + key;
  const headers = { origin: new URL(page.url()).origin, "X-Relay": "1" };
  expect(
    (await page.request.post(path + "/title", { headers, data: {} })).ok(),
  ).toBe(true);
  expect(
    (
      await page.request.patch(path, { headers, data: { title: "عنوان دستی" } })
    ).ok(),
  ).toBe(true);
  const state = async () =>
    (await (await page.request.get("/api/state")).json()).chats.find(
      (c: { key: string }) => c.key === key,
    );
  await expect.poll(async () => (await state()).titleMode).toBe("manual");
  await page.waitForTimeout(1000);
  await page.reload();
  await expect(title).toHaveText("عنوان دستی");
  expect(
    (await page.request.post(path + "/title", { headers, data: {} })).ok(),
  ).toBe(true);
  await expect.poll(async () => (await state()).titleMode).toBe("generated");
  await page.goto("/devices");
  const read = page
    .locator("button.compact")
    .filter({ hasText: "get_system_resources" });
  await read.click();
  const choices = page.locator(
    '[role="listbox"][aria-hidden="false"] .choice-area',
  );
  const menu = choices.locator("[data-radix-scroll-area-viewport]");
  await expect
    .poll(() => menu.evaluate((e) => e.scrollHeight - e.clientHeight))
    .toBeGreaterThan(0);
  await choices.getByRole("option", { name: "safe_mode_status" }).click();
  await expect(
    page.locator("button.compact").filter({ hasText: "safe_mode_status" }),
  ).toBeVisible();
});
