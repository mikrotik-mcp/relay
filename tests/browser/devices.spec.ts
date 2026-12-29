import { test, expect } from "@playwright/test";

test("the device map stays idle until requested, pages routers and isolates failed checks", async ({
  page,
}) => {
  const devices = Array.from({ length: 9 }, (_, i) => "fixture-router-" + i);
  const calls: string[][] = [];
  await page.route("**/api/state", async (route) => {
    const response = await route.fetch();
    if (!response.ok()) return route.fulfill({ response });
    const json = await response.json();
    json.profiles.find(
      (p: { adapter: string }) => p.adapter === "mcp",
    ).devices = devices;
    return route.fulfill({ response, json });
  });
  await page.route("**/api/devices/*/check", (route) => {
    const targets: string[] = route.request().postDataJSON().devices;
    calls.push(targets);
    if (calls.length === 2) return route.fulfill({ status: 503 });
    return route.fulfill({
      json: targets.map((device, i) => ({
        device,
        tool: "get_system_identity",
        ...(i === 1
          ? { error: true }
          : {
              ref: "source-" + i,
              value: "Identity " + i,
              at: new Date().toISOString(),
            }),
      })),
    });
  });
  await page.goto("/devices");
  const password = page.locator("input[type=password]");
  await password.fill(process.env.OWNER_PASSWORD!);
  await password.press("Enter");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await expect(page.locator(".dv-node")).toHaveCount(8);
  expect(calls).toEqual([]);
  await page.locator(".dv-bar .compact").click();
  await page
    .getByRole("option", { name: "get_system_identity", exact: true })
    .click();
  await button("Compare 8 routers").click();
  await expect(page.locator(".dv-results article")).toHaveCount(8);
  await expect(page.locator(".dv-unavailable")).toContainText(devices[1]);
  expect(calls).toEqual([devices.slice(0, 8)]);
  await button("Next routers").click();
  await expect(page.locator(".dv-results")).toHaveCount(0);
  await button(devices[8]).click();
  await expect(page.getByRole("alert")).toContainText("Check failed");
  await button(devices[8]).click();
  await expect(page.locator(".dv-results article")).toHaveCount(1);
  expect(calls.at(-1)).toEqual([devices[8]]);
  await button("Previous routers").click();
  await button("فارسی").click();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 360, height: 800 });
  await expect(button(devices[0])).toHaveCSS("animation-name", "none");
  expect(
    await page
      .locator(".dv")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
});
