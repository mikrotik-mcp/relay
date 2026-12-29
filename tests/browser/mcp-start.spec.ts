import { expect, test } from "@playwright/test";

test("empty overview connects by URL and recovers disabled and unassigned MCP servers", async ({
  page,
  baseURL,
}) => {
  const headers = { origin: baseURL!, "X-Relay": "1" };
  const api = page.request;
  expect((await (await api.get("/health")).json()).demo).toBe(true);
  await page.goto("/dashboard");
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  await expect(page.locator(".selectors button").first()).toBeVisible();
  const start = page.locator(".mcp-start");
  let key = "";
  try {
    expect(
      (
        await api.patch("/api/apps/lab", { headers, data: { disabled: true } })
      ).ok(),
    ).toBe(true);
    await page.route(
      "**/api/state",
      async (route) => {
        const response = await route.fetch();
        await route.fulfill({
          response,
          json: { ...(await response.json()), role: "viewer", apps: [] },
        });
      },
      { times: 1 },
    );
    await page.reload();
    await expect(start).toContainText("Ask your administrator");
    await expect(start.getByRole("button")).toHaveText(["Open Apps"]);
    await page.reload();
    await start.getByRole("button", { name: "Enable Lab MCP" }).click();
    await expect(page.locator(".selectors button").first()).toBeVisible();
    expect((await api.delete("/api/profiles/lab", { headers })).ok()).toBe(
      true,
    );
    await page.goto("/network");
    const sketch = start.locator(".ms-sketch > svg");
    await expect(sketch).toBeVisible();
    expect(
      await sketch.evaluate((el) => el.getBoundingClientRect().height),
    ).toBeGreaterThan(100);
    await start.getByRole("button", { name: /Connect by URL/ }).press("Enter");
    await expect(page).toHaveURL(/\/apps\/new\/http$/);
    await page.locator("input[name=name]").fill("Test network");
    await page
      .locator("input[name=url]")
      .fill("http://server.invalid:8123/team/mcp");
    await page.route("**/api/apps/*/icon?*", (route) =>
      route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"/>',
      }),
    );
    const saved = page.waitForResponse((r) =>
      r.url().endsWith("/api/profiles"),
    );
    await page.getByRole("button", { name: "Save", exact: true }).click();
    key = (await (await saved).json()).key;
    expect(key).toBeTruthy();
    await expect(page.locator(".app-details")).toBeVisible();
    await page.setViewportSize({ width: 360, height: 740 });
    await page.evaluate(() => {
      localStorage.lang = "fa";
    });
    await page.goto("/dashboard");
    await expect(start).toContainText("Test network");
    await expect(start.locator(".app-logo")).toHaveCSS("width", "22px");
    await expect(start).toHaveCSS("direction", "rtl");
    expect(await start.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
    await start.getByRole("button", { name: "افزودن روتر" }).click();
    await expect(page.locator("input[name=url]")).toHaveValue(
      "http://server.invalid:8123/team/mcp",
    );
  } finally {
    if (key) await api.delete("/api/profiles/" + key, { headers });
    await api.patch("/api/apps/lab", { headers, data: { restore: true } });
  }
});
