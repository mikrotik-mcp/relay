import { test, expect } from "@playwright/test";
test.beforeEach(async ({ page }) => {
  await page.goto("/operations/setup");
  const password = page.locator("input[type=password]").first();
  await password.fill(process.env.OWNER_PASSWORD!);
  await password.press("Enter");
  await expect(page.locator(".ops")).toBeVisible();
});
test("setup remembers a step and discovers only granted routers", async ({
  page,
}) => {
  const desk = page.locator(".ops");
  await desk.getByRole("button", { name: "Discover routers & tools" }).click();
  await expect(desk.locator("h3").first()).toHaveText(
    "Discover routers & tools",
  );
  await page.reload();
  await desk.getByRole("button", { name: "Discover", exact: true }).click();
  await expect(desk.locator("output")).toContainText("lab-edge");
  await expect(desk.locator("output")).toContainText("get_system_resources");
  await desk.getByText("Set up later").click();
  await expect(page).toHaveURL(/\/chat$/);
});
test("system summary excludes connection details", async ({ page }) => {
  await page.goto("/operations/system");
  await expect(page.locator(".op-kpis strong")).toHaveCount(4);
  const data = await (await page.request.get("/api/ops/health")).json();
  expect(data.mongo && data.web && data.redis).toBe(true);
  expect(data.rss).toBeGreaterThan(0);
  expect(JSON.stringify(data)).not.toMatch(
    /localhost|password|token|secret|lab-edge/i,
  );
});
