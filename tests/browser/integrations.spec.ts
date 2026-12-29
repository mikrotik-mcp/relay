import { test, expect } from "@playwright/test";

test("router cards support partial selection, keyboard and RTL on mobile", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/settings/integrations");
  const password = page.locator("input[type=password]").first();
  await password.fill(process.env.OWNER_PASSWORD!);
  await password.press("Enter");
  const group = page.getByRole("group", { name: "Routers" });
  const all = group.getByRole("checkbox", { name: "Select all" });
  const edge = group.getByRole("checkbox", { name: "lab-edge" });
  await group.getByText("lab-edge", { exact: true }).click();
  await expect(edge).toBeChecked();
  await expect(all).toHaveJSProperty("indeterminate", true);
  await expect(group).toContainText("1 / 2");
  await all.press("Space");
  await expect(group.getByRole("checkbox", { checked: true })).toHaveCount(3);
  await expect(all).toHaveJSProperty("indeterminate", false);
  await page.keyboard.press("Tab");
  await expect(edge).toBeFocused();
  await expect(group.locator(".router-grid .ui-chkc__box").first()).toHaveCSS(
    "outline-style",
    "solid",
  );
  await all.press("Space");
  await expect(group.getByRole("checkbox", { checked: true })).toHaveCount(0);
  await page.getByRole("button", { name: "فارسی", exact: true }).click();
  await page.setViewportSize({ width: 360, height: 800 });
  const rtl = page.getByRole("group", { name: "روترها" });
  await rtl.getByText("lab-west", { exact: true }).click();
  await expect(
    rtl.getByRole("checkbox", { name: "انتخاب همه" }),
  ).toHaveJSProperty("indeterminate", true);
  expect(
    await rtl.evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
});

test("a ninth router becomes available after clearing one selection", async ({
  page,
}) => {
  await page.route("**/api/state", async (route) => {
    const response = await route.fetch();
    if (!response.ok()) return route.fulfill({ response });
    const json = await response.json();
    json.profiles.find(
      (p: { adapter: string }) => p.adapter === "mcp",
    ).devices = Array.from({ length: 9 }, (_, i) => "fixture-router-" + i);
    await route.fulfill({ response, json });
  });
  await page.goto("/settings/integrations");
  const password = page.locator("input[type=password]").first();
  await password.fill(process.env.OWNER_PASSWORD!);
  await password.press("Enter");
  const group = page.getByRole("group", { name: "Routers" });
  const routers = group.getByRole("checkbox");
  await expect(routers).toHaveCount(9);
  for (let i = 0; i < 8; i++) await routers.nth(i).check();
  await expect(routers.last()).toBeDisabled();
  await routers.first().uncheck();
  await expect(routers.last()).toBeEnabled();
});

test("create, pause and remove an isolated export", async ({ page }) => {
  await page.goto("/settings/integrations");
  const pwd = page.locator("input[type=password]").first();
  await pwd.fill(process.env.OWNER_PASSWORD!);
  await pwd.press("Enter");
  const body = page.locator(".pref-content");
  await body
    .locator("input:not([type=checkbox]):visible")
    .first()
    .fill("Export-" + Date.now());
  await body.getByLabel("lab-edge").check();
  await body.getByRole("button", { name: "Connect integration" }).click();
  const secret = body.locator("code").filter({ hasText: /^[a-f0-9-]{72}$/ });
  await expect(secret).toBeVisible();
  const download = page.waitForEvent("download");
  await body.getByRole("button", { name: "Grafana JSON" }).click();
  expect((await download).suggestedFilename()).toBe("relay-grafana.json");
  await body.getByRole("button", { name: "Hide", exact: true }).click();
  await expect(secret).toHaveCount(0);
  await body
    .getByRole("button", { name: "Pause", exact: true })
    .first()
    .click();
  await expect(
    body.getByRole("button", { name: "Resume", exact: true }).first(),
  ).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await body
    .getByRole("button", { name: "Remove", exact: true })
    .first()
    .click();
  await expect(
    body.getByRole("button", { name: "Resume", exact: true }),
  ).toHaveCount(0);
});
test("Mini App reads signed launch data without sending the portal cookie", async ({
  page,
}) => {
  let auth = "";
  await page.route("**/bridge/example/mini", async (r) => {
    auth = (await r.request().allHeaders()).cookie ?? "";
    await r.fulfill({
      json: [{ device: "demo-router", at: Date.now(), values: { cpu: 21 } }],
    });
  });
  await page.goto("/mini.html?id=example#tgWebAppData=demo");
  await expect(page.getByRole("meter")).toHaveAttribute("value", "21");
  expect(auth).toBe("");
  expect(page.url()).not.toContain("WebAppData");
});
