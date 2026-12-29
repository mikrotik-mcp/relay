import { test, expect } from "@playwright/test";

test("Overview generates editable charts for the selected router, including mobile previews", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/dashboard");
  const password = page.locator("input[type=password]");
  await password.fill(process.env.OWNER_PASSWORD!);
  await password.press("Enter");
  await page
    .locator(".selectors button")
    .filter({ hasText: "lab-west" })
    .click();
  await page.getByRole("button", { name: "Create chart" }).click();
  const pane = page.locator(".st"),
    prompt = pane.getByLabel("Describe a chart"),
    save = pane.getByRole("button", { name: /Save to canvas/ });
  const generate = async (q: string) => {
    await prompt.fill(q);
    await prompt.press("Enter");
    await expect(prompt).toBeEnabled();
  };
  await expect(pane.getByLabel("Router", { exact: true })).toHaveText(
    "lab-west",
  );
  await generate("نمودار بی‌معنی");
  await expect(save).toBeDisabled();
  await expect(pane.locator(".st-preview")).toHaveCount(0);
  await generate("CPU 33 days");
  await expect(pane.getByRole("alert")).toContainText("invalid");
  await generate("دانلود ether1 در ۶ ساعت گذشته");
  await expect(pane.locator(".st-chart > small")).toHaveText(
    "lab-west · Receive · ether1 · 6h",
  );
  await pane.getByRole("button", { name: /Sample now/ }).click();
  await expect(pane.locator(".st-editor [role=status]")).toContainText(
    "Sample recorded",
  );
  await generate("custom layout");
  await expect(pane.locator(".st-metric h2")).toHaveCount(4);
  await expect(pane.locator(".st-data table")).toHaveCount(2);
  await expect(pane.locator(".st-bars")).toHaveCount(2);
  await generate("sensors");
  await expect(pane.locator(".st-preview")).toContainText("Snapshot");
  await expect(pane.locator(".st-preview")).toContainText("37");
  await generate("پردازنده و رم همه روترها در ۱۲ ساعت گذشته");
  await expect(pane.locator(".nt-trace")).toHaveCount(4);
  await expect(pane.locator(".st-progress [data-state=done]")).toHaveCount(2);
  await expect(save).toContainText("4");
  await page.setViewportSize({ width: 390, height: 844 });
  await pane.getByRole("button", { name: /View preview/ }).click();
  await expect(pane.locator(".st-preview").first()).toBeInViewport();
  expect(
    await pane
      .locator(".st-inside")
      .evaluate((e) => e.scrollWidth - e.clientWidth),
  ).toBeLessThanOrEqual(1);
  await page.setViewportSize({ width: 1330, height: 940 });
  const prefix = "QA-" + Date.now() + "-";
  for (let i = 0; i < 4; i++) {
    await pane.locator(".st-preview > button").nth(i).click();
    await pane.getByLabel("Widget title").fill(prefix + i);
  }
  await save.click();
  const cards = pane.locator(".st-widget").filter({ hasText: prefix });
  await expect(cards).toHaveCount(4);
  for (let n = 4; n > 0; n--) {
    await cards.first().getByRole("button", { name: "Remove widget" }).click();
    await expect(cards).toHaveCount(n - 1);
  }
  await pane.getByRole("button", { name: "Close studio" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  expect(errors).toEqual([]);
});
