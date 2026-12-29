import { test, expect } from "@playwright/test";
test("playback follows the cursor, compares to a pinned frame and stays read-only", async ({
  page,
}) => {
  await page.goto("/network");
  const password = page.locator("input[type=password]");
  await password.fill(process.env.OWNER_PASSWORD!);
  await password.press("Enter");
  const panel = page.locator(".nt");
  await expect(panel.getByLabel("Router")).toHaveText("lab-edge");
  const end = Date.now() - 10000;
  await page.route("**/frames?*", (r) =>
    r.fulfill({
      json: {
        frames: [0, 1, 2].map((n) => ({
          id: String(n),
          at: end + n * 1000,
          values: { cpu: n * 10 },
          errors: [],
          times: {},
        })),
      },
    }),
  );
  const writes: string[] = [];
  page.on("request", (r) => {
    if (r.method() !== "GET") writes.push(r.method());
  });
  const click = (name: string) =>
    panel.getByRole("button", { name, exact: true }).click();
  await click("Replay");
  const cursor = panel.getByLabel("Recorded frame");
  await expect(cursor).toHaveValue("2");
  const axis = panel.getByRole("button", { name: "By time" });
  await axis.click();
  await click("Previous");
  await expect(axis).toHaveAttribute("aria-pressed", "true");
  await expect(panel.locator(".nt-trace h2")).toHaveText("10%");
  await click("Pin baseline");
  await click("Next");
  await expect(panel.locator("tr[data-current=true]").last()).toContainText(
    "+10 pp",
  );
  await click("Play");
  await expect(cursor).toHaveValue("0");
  await click("Pause");
  await expect(panel.locator(".nt-map")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() => panel.evaluate((e) => e.scrollWidth - e.clientWidth))
    .toBeLessThanOrEqual(1);
  expect(writes).toEqual([]);
});
