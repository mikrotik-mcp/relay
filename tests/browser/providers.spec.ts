import { test, expect } from "@playwright/test";
test.beforeEach(async ({ page }) => {
  await page.goto("/settings/connections");
  const password = page.locator("input[type=password]");
  await password.fill(process.env.OWNER_PASSWORD!);
  await password.press("Enter");
  await expect(page).toHaveURL(/settings\/providers$/);
  await expect(page.locator(".providers")).toBeVisible();
});
test("provider catalog, custom endpoints and MCP settings are separate", async ({
  page,
}) => {
  await expect(page.locator(".providers")).not.toContainText("Lab MCP");
  const filter = page.getByRole("searchbox", { name: "Search providers" });
  await filter.fill("Gemini");
  await expect(page.locator(".provider-row")).toHaveCount(1);
  await page.getByLabel("Open Gemini").click();
  await expect(page.locator(".provider-hero")).toContainText("Gemini");
  await page.goBack();
  await filter.fill("Relay Demo");
  await page.getByLabel("Open Custom provider").click();
  await page.getByLabel("Add custom provider").click();
  await page
    .getByRole("button", { name: /OpenAI-compatible endpoint/ })
    .click();
  const form = page.locator(".provider-dialog");
  await form.getByText("Add model").click();
  await expect(form.getByPlaceholder("model-id")).toHaveCount(2);
  await form.getByLabel("Remove model 2").click();
  await form.getByText("Add header").click();
  await form.getByLabel("Header 2 name").fill("X-Project");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await form
      .locator(".provider-scroll")
      .evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
  await page.keyboard.press("Escape");
  await expect(page.locator(".pref-list [aria-current]")).toBeInViewport();
  await page.locator(".pref-list").getByText("MCP servers").click();
  await expect(page.getByText("Lab MCP", { exact: true })).toBeVisible();
  await expect(page.locator(".profile-form")).not.toContainText("Model ID");
  await expect(page.locator(".providers")).toHaveCount(0);
});
test("hide and restore provider models, then use a persistent default in a new chat", async ({
  page,
}) => {
  await page.route("**/api/state", async (r) => {
    const response = await r.fetch(),
      json = await response.json();
    json.profiles.find((p: { key: string }) => p.key === "demo").models = [
      { id: "extra-test", name: "Additional model", images: false },
    ];
    await r.fulfill({ response, json });
  });
  await page.reload();
  await page.getByLabel("Open Custom provider").click();
  await page.getByLabel("Show extra-test").click();
  await page.goto("/settings/providers");
  const model = page.getByRole("button", { name: "Default model" });
  await model.click();
  await expect(
    page.getByRole("option", { name: "Additional model" }),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.getByLabel("Open Custom provider").click();
  await page.getByLabel("Show extra-test").click();
  await page.goto("/settings/providers");
  await model.click();
  await page.getByRole("option", { name: "Additional model" }).click();
  await page.goto("/chat");
  await expect(page.locator(".model-trigger")).toContainText(
    "Additional model",
  );
  await page.getByLabel("Add to prompt").click();
  await page
    .getByRole("menuitem", { name: "Mention devices or tools" })
    .click();
  await expect(page.locator(".mention-row").first()).toBeVisible();
});
