import { test, expect } from "@playwright/test";

test("sample and time axes keep gaps, weighted values and original CSV readings", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const end = Date.now(),
    minute = 60_000;
  const points = [
    { at: end - 500 * minute, count: 1, mean: 0, min: 0, max: 0 },
    { at: end - 490 * minute, count: 2, mean: 40, min: 30, max: 50 },
    { at: end - 10 * minute, count: 1, mean: 80, min: 80, max: 80 },
  ];
  await page.route("**/series?*", (r) =>
    r.fulfill({
      json: {
        start: end - 1440 * minute,
        end,
        points,
        count: 5,
        failed: 1,
        ports: [],
        latest: { at: end, errors: ["get_system_resources"], id: "missing" },
      },
    }),
  );
  await page.goto("/network");
  const password = page.locator("input[type=password]").first();
  await password.fill(process.env.OWNER_PASSWORD!);
  await password.press("Enter");
  const trace = page.locator(".nt-trace"),
    graph = trace.locator(".nt-graph");
  await expect(trace.locator("h2")).toHaveText("80%");
  await expect(trace.getByText(/Metric missing/)).toBeVisible();
  await expect(trace.locator(".nt-detail bdi")).toHaveText([
    "0%",
    "40%",
    "80%",
  ]);
  await expect(graph.locator(".nt-signal path[fill=none]")).toHaveCount(2);
  await expect(graph.locator(".nt-break")).toHaveCount(1);
  await expect(graph.locator(".nt-signal")).toHaveCSS("animation-name", "none");
  const slider = trace.getByRole("slider");
  await slider.press("ArrowLeft");
  await expect(trace.locator("h2")).toHaveText("40%");
  await expect(trace.getByText(/Selected bin/)).toContainText("30% – 50%");
  const positions = () =>
    graph
      .locator(".nt-signal circle")
      .evaluateAll((nodes) => nodes.map((el) => Number(el.getAttribute("cx"))));
  const [a, b, c] = await positions();
  expect(b - a).toBeCloseTo(c - b);
  await trace.getByRole("button", { name: "By time" }).click();
  const [x, y, z] = await positions();
  expect((z - y) / (y - x)).toBeCloseTo(48);
  await trace.getByRole("button", { name: "Full range" }).click();
  expect((await positions())[0]).toBeGreaterThan(x);
  await graph.hover({ position: { x: 1, y: 30 } });
  await expect(trace.locator("h2")).toHaveText("0%");
  await expect(slider).toHaveValue("0");
  await slider.press("End");
  await expect(trace.locator("h2")).toHaveText("80%");
  const [csv] = await Promise.all([
    page.waitForEvent("download"),
    trace.getByRole("button", { name: "CSV" }).click(),
  ]);
  expect(csv.suggestedFilename()).toBe("cpu.csv");
  const stream = await csv.createReadStream();
  let contents = "";
  for await (const chunk of stream) contents += chunk;
  expect(contents.trim().split("\n")).toHaveLength(4);
  expect(contents).toContain(
    new Date(points[1].at).toISOString() + ",2,30,40,50",
  );
});

test("inspect history without starting a schedule", async ({ page }) => {
  await page.goto("/network");
  const password = page.locator("input[type=password]");
  await password.fill(process.env.OWNER_PASSWORD!);
  await password.press("Enter");
  const panel = page.locator(".nt");
  await expect(panel.getByLabel("Router")).toHaveText("lab-edge");
  await panel.getByRole("button", { name: "Sample now" }).click();
  await expect(panel.locator("h2")).toHaveText("17%");
  await panel.getByText("7d", { exact: true }).click();
  await expect(page).toHaveURL(/period=7d/);
  await page.reload();
  await expect(panel.getByRole("slider")).toBeVisible();
  await page.setViewportSize({ width: 800, height: 360 });
  await panel.getByLabel("Metric", { exact: true }).click();
  const options = page.locator(".picker-scroll [data-slot=scroll-area-viewport]");
  await expect(options).toBeVisible();
  await page.keyboard.press("End");
  await expect(page.getByRole("option").last()).toBeFocused();
  await expect(page.getByRole("option").last()).toBeInViewport();
  await page.getByRole("option", { name: "Memory", exact: true }).click();
  await expect(panel.locator("h2")).toHaveText("75%");
  await expect(panel.locator("summary")).toContainText("Off");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() => panel.evaluate((e) => e.scrollWidth - e.clientWidth))
    .toBeLessThanOrEqual(1);
});
