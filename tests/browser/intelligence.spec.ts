import { test, expect } from "@playwright/test";
test.beforeEach(async ({ page }) => {
  await page.goto("/settings/intelligence");
  const pwd = page.locator("input[type=password]").first();
  await pwd.fill(process.env.OWNER_PASSWORD!);
  await pwd.press("Enter");
});

test("routing drafts survive tab changes and reset without saving", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1338, height: 920 });
  const routing = page.getByRole("tab", { name: "Model routing" });
  const ttl = page.getByRole("combobox", { name: "Cache lifetime" });
  const notes = page.getByRole("switch", { name: "Knowledge excerpts" });
  await expect(page.locator(".ai-option").first()).toBeVisible();
  expect(
    await page
      .locator(".ai-option")
      .first()
      .evaluate((el) => el.clientHeight),
  ).toBeLessThan(160);
  await ttl.press("Enter");
  await page
    .getByRole("option", { name: "15 min", exact: true })
    .press("Enter");
  await expect(ttl).toBeFocused();
  await notes.click();
  await routing.press("ArrowRight");
  await expect(
    page.getByRole("tab", { name: "Knowledge base" }),
  ).toHaveAttribute("aria-selected", "true");
  await routing.click();
  await expect(ttl).toHaveText("15 min");
  await expect(notes).toBeChecked();
  await page.route(
    "**/api/intelligence",
    (route) => route.fulfill({ status: 400, json: { error: "invalid" } }),
    { times: 1 },
  );
  await page.getByRole("button", { name: "Save routing" }).click();
  await expect(page.getByRole("status")).toContainText("Check access");
  await expect(ttl).toHaveText("15 min");
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(ttl).toHaveText("Off");
  await expect(notes).not.toBeChecked();
});

test("benchmark history separates zero scores and failed calls", async ({
  page,
}) => {
  await page.locator(".ai-routes").waitFor();
  await page.route("**/api/intelligence", async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    json.benchmarks = [
      {
        key: "sample",
        device: "lab-edge",
        at: Date.now(),
        rows: [
          {
            provider: "demo",
            model: "first",
            ms: 125,
            ok: true,
            score: 0,
            tokens: 13,
            micros: null,
          },
          { provider: "demo", model: "second", ms: 243, ok: false },
        ],
      },
    ];
    await route.fulfill({ response, json });
  });
  await page.reload();
  await page.getByRole("tab", { name: "Model benchmark" }).click();
  const rows = page.locator(".ai-result");
  await expect(rows.first()).toContainText("0/4");
  await expect(rows.last()).toContainText("Failed");
  await expect(rows.last()).not.toContainText("0/4");
});

test("review, index, search and remove a private document", async ({
  page,
}) => {
  const body = page.locator(".pref-content");
  await body.getByRole("button", { name: "Save routing" }).click();
  await expect(body.getByRole("status")).toContainText("Saved");
  await body.getByRole("tab", { name: "Knowledge base" }).click();
  await body
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "fixture.md",
      mimeType: "text/markdown",
      buffer: Buffer.from("WireGuard tunnel peer interface"),
    });
  await body.getByRole("button", { name: "Index document" }).click();
  await expect(
    body.getByText("fixture.md", { exact: true }).first(),
  ).toBeVisible();
  await body
    .getByRole("textbox", { name: "Search knowledge" })
    .fill("تونل وایرگارد");
  await body.getByRole("button", { name: "Find excerpts" }).click();
  await expect(body.locator("article").first()).toContainText(
    "WireGuard tunnel",
  );
  page.once("dialog", (d) => d.accept());
  await body
    .getByRole("button", { name: "Delete", exact: true })
    .first()
    .click();
  await expect(body.locator("article")).toHaveCount(0);
});

test("mobile benchmark supports selecting and removing models without running them", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const panel = page.locator(".ai-settings");
  const run = panel.getByRole("button", { name: "Run benchmark" });
  await panel.getByRole("tab", { name: "Model benchmark" }).click();
  await expect(run).toBeDisabled();
  await panel.getByRole("combobox", { name: "Add model" }).click();
  await page.getByRole("option").first().click();
  await expect(run).toBeEnabled();
  await panel.getByRole("button", { name: /^Remove / }).click();
  await expect(run).toBeDisabled();
  for (const tab of await panel.getByRole("tab").all()) {
    await tab.click();
    expect(
      await panel.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
  }
});
