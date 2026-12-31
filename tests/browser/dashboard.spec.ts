import { test, expect } from "@playwright/test";

test("overview uses one router, retains real zeroes and restores the sample without another read", async ({
  page,
}) => {
  const reads: string[] = [];
  await page.goto("/dashboard");
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  await expect(page.locator(".selectors button").first()).toHaveText(
    "lab-edge",
  );
  await page.route("**/api/devices/**/check", async (route) => {
    const { operation, devices } = route.request().postDataJSON();
    if (
      !route.request().url().endsWith("/lab/check") ||
      devices.join() !== "lab-edge"
    )
      return route.abort();
    reads.push(operation);
    return route.continue();
  });
  const refresh = page.locator(".refresh");
  await refresh.click();
  await expect(refresh).toBeEnabled({ timeout: 10000 });
  expect(reads.length).toBe(9);
  expect(new Set(reads).size).toBe(9);
  await expect(page.locator(".memory svg text")).toHaveText("75.0%");
  await expect(page.locator(".wireguard .headline-num")).toHaveText("1 / 2");
  await expect(page.locator(".routes.metric .headline-num")).toHaveText([
    "1 / 2",
    "1 / 1",
  ]);
  await expect(page.locator(".sessions .headline-num")).toHaveText(["0", "0"]);
  const ports = page.locator(".flowplot .bars button");
  await ports.first().focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".sample")).toContainText("ether2");
  await expect(page.locator(".sample")).toContainText("0 bit/s");
  await page.getByText("Counters", { exact: true }).click();
  await expect(page.locator(".sample")).toContainText("1000 B");
  await expect(page).toHaveURL(/tab=counters/);
  await page.reload();
  await expect(page.locator(".sample")).toContainText("1000 B");
  await page.getByRole("button", { name: "Rates", exact: true }).click();
  await expect(page).toHaveURL(/tab=rates/);
  await expect(page.locator(".sample")).toContainText("3.2 Mbit/s");
  expect(reads.length).toBe(9);
  const edgeRefs = await page
    .locator(".desk .metric")
    .evaluateAll((els) => els.map((e) => e.getAttribute("data-ref")));
  await page.locator(".selectors button").last().click();
  await expect(page.locator(".selectors button").last()).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  for (const ref of edgeRefs)
    await expect(page.locator('[data-ref="' + ref + '"]')).toHaveCount(0);
  await expect(page.locator(".sample")).toHaveCount(0);
  await page.setViewportSize({ width: 320, height: 740 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator(".selectors button").first().click();
  await expect(page.locator(".memory svg text")).toHaveText("75.0%");
  expect(
    await page
      .locator(".dashboard-page")
      .evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThan(2);
});
