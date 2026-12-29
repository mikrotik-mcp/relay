import { test, expect } from "@playwright/test";

test("Usage shows provider stacks, handles missing rates and keeps the filters usable on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1338, height: 1194 });
  await page.addInitScript(() => {
    localStorage.theme = "dark";
  });
  const day = new Date().toISOString().slice(0, 10);
  const stats = {
    n: 2,
    cost: 1200000,
    priced: 2,
    input: 1000,
    output: 100,
    measured: 2,
    generated: 2,
    cached: 500,
    cacheReports: 2,
    cacheInput: 1000,
    writes: 0,
    writeReports: 1,
    audioMs: 0,
    completed: 2,
  };
  const unpriced = { ...stats, cost: 0, priced: 0 };
  await page.route("**/api/usage?group=dashboard**", (route) =>
    route.fulfill({
      json: {
        sessions: 2,
        user: 3,
        assistant: 2,
        agents: [["v1", "Router checks"]],
        daily: [
          { ...stats, _id: { day, provider: "demo" } },
          { ...unpriced, _id: { day, provider: "local-codex" } },
        ],
        skill: [{ ...stats, _id: "vitals" }],
        model: [{ ...stats, _id: "relay-lab" }],
        agent: [{ ...stats, _id: "v1" }],
      },
    }),
  );
  await page.goto("/chat");
  const password = page.locator("input[type=password]");
  await password.fill(process.env.OWNER_PASSWORD!);
  await password.press("Enter");
  await expect(page.locator("textarea")).toBeVisible();
  await page.goto("/usage");
  await expect(page.locator(".u-overview strong")).toHaveText("$1.20*");
  await expect(page.locator(".u-totals")).toContainText("50.0%");
  const plan = page.locator(".u-overview li").filter({ hasText: "ChatGPT" });
  await expect(plan).not.toContainText("0.0% of known cost");
  await page.getByLabel("Usage metric").click();
  await page.getByRole("option", { name: "Tokens", exact: true }).click();
  await expect(page.locator(".u-overview strong")).toHaveText("1.2K");
  await expect(plan).toContainText("2 requests");
  const bar = page.locator(".usage-plot button").last();
  await bar.focus();
  await expect(page.locator(".u-tip")).toContainText("ChatGPT");
  await bar.press("Escape");
  await expect(page.locator(".u-tip")).toHaveCount(0);
  await page.getByLabel("Usage period").click();
  await page.getByRole("option", { name: "90 days" }).click();
  await expect(
    page.getByRole("heading", { name: "Weekly tokens" }),
  ).toBeVisible();
  await page.getByLabel("Usage period").click();
  await page.getByRole("option", { name: "1 year" }).click();
  await expect(
    page.getByRole("heading", { name: "Monthly tokens" }),
  ).toBeVisible();
  await page.getByRole("tab", { name: "Skill", exact: true }).click();
  await expect(page.locator(".usage table").first()).toContainText(
    "Router vitals",
  );
  await page.getByRole("button", { name: "Your plans" }).click();
  await expect(page.locator(".u-quota")).toHaveCount(0);
  await page.setViewportSize({ width: 360, height: 800 });
  for (const selector of ["header", ".usage", ".u-heading"]) {
    expect(
      await page
        .locator(selector)
        .first()
        .evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
  }
  await page.getByLabel("Usage agents").click();
  await page.getByRole("option", { name: "Router checks" }).click();
  await expect(page.getByRole("link", { name: "CSV" })).toHaveAttribute(
    "href",
    /agent=v1/,
  );
});
