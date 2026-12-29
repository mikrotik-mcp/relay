import { test, expect } from "@playwright/test";
test("branch explorer, evidence inspector, widget editing and board navigation", async ({
  page,
}) => {
  const errors: string[] = [];
  test.setTimeout(90000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1430, height: 910 });
  await page.goto("/chat");
  const password = page.locator("input[type=password]");
  await password.fill(process.env.OWNER_PASSWORD!);
  await password.press("Enter");
  const composer = page.locator(".conversation textarea");
  await composer.fill("CPU and uptime for lab-edge");
  await composer.press("Enter");
  await expect(page.locator(".answer")).toContainText("17%");
  await expect(page.locator(".matched-sources details").first()).toBeVisible();
  await page.getByRole("button", { name: "Open studio" }).click();
  const pane = page.locator(".st");
  await expect(pane).toContainText("Model context");
  await expect(pane).toContainText("get_system_resources");
  await expect(pane).toContainText("In ");
  await pane.getByText("Branches", { exact: true }).click();
  await expect(pane.locator(".react-flow__node")).toHaveCount(1);
  await pane.getByText("Create", { exact: true }).click();
  await pane.getByLabel("Describe a chart").fill("Weekly traffic heatmap");
  await pane.getByRole("button", { name: "Generate", exact: true }).click();
  await expect(pane.locator(".st-heat")).toBeVisible();
  const title = "Lab " + Date.now();
  await pane.getByLabel("Widget title").fill(title);
  await pane.getByRole("button", { name: "Save to canvas" }).click();
  const card = pane.locator(".st-widget").filter({ hasText: title });
  await expect(card).toBeVisible();
  await pane.getByRole("button", { name: "Expand studio" }).click();
  await card.getByRole("button", { name: "Edit widget" }).click();
  await pane.getByLabel("Widget title").fill(title + " saved");
  await pane.getByRole("button", { name: "Save to canvas" }).click();
  await expect(card).toContainText("saved");
  await pane.getByRole("button", { name: "NOC", exact: true }).click();
  await pane.getByRole("button", { name: "Exit NOC" }).click();
  await expect
    .poll(() => page.evaluate(() => !document.fullscreenElement))
    .toBe(true);
  const pip = card.getByRole("button", { name: "Picture in picture" });
  await pip.hover();
  const popup = page.context().waitForEvent("page", { timeout: 12000 });
  await pip.click();
  const monitor = await popup;
  await expect(monitor.locator(".st-monitor")).toContainText(title);
  await monitor.close();
  await page.bringToFront();
  await pane.getByRole("button", { name: "Fit View", exact: true }).click();
  await card.locator(".st-handle b").click();
  const grip = card.locator(".react-flow__resize-control.handle.bottom.right");
  await expect(grip).toBeVisible();
  await grip.hover();
  const before = await card.boundingBox();
  const box = await grip.boundingBox();
  await page.mouse.down();
  await page.mouse.move(box!.x - 35, box!.y - 35, { steps: 10 });
  await page.mouse.up();
  await expect
    .poll(async () => (await card.boundingBox())!.width)
    .toBeLessThan(before!.width - 10);
  await pane.getByRole("button", { name: "Save layout" }).click();
  await expect(pane.getByRole("alert")).toHaveCount(0);
  await page.getByRole("button", { name: "Commands", exact: true }).click();
  await page.getByRole("option", { name: "Canvas" }).click();
  await expect(page).toHaveURL(/\/board$/);
  await expect(card).toContainText("saved");
  await card.getByRole("button", { name: "Remove widget" }).click();
  await expect(card).toHaveCount(0);
  expect(errors).toEqual([]);
});
