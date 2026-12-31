import { expect, test } from "@playwright/test";

test("live tabs restore on reload and history navigation without losing other URL state", async ({
  page,
}) => {
  await page.goto("/live?tab=unknown&source=bookmark#check");
  const password = page.locator("input[type=password]").first();
  await password.fill(process.env.OWNER_PASSWORD!);
  await password.press("Enter");
  const tab = (name: string) =>
    page.locator(".pl-center nav").getByRole("button", { name, exact: true });
  await expect(tab("Overview")).toHaveAttribute("aria-pressed", "true");
  await tab("Logs").click();
  await expect(page).toHaveURL(/tab=logs/);
  expect(new URL(page.url()).searchParams.get("source")).toBe("bookmark");
  expect(new URL(page.url()).hash).toBe("#check");
  await page.reload();
  await expect(tab("Logs")).toHaveAttribute("aria-pressed", "true");
  await tab("Clients").click();
  await expect(page).toHaveURL(/tab=clients/);
  await page.goBack();
  await expect(tab("Logs")).toHaveAttribute("aria-pressed", "true");
  await page.goForward();
  await expect(tab("Clients")).toHaveAttribute("aria-pressed", "true");
});

test("nested settings link selects its tab and scrolls inside the shared viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 500 });
  await page.goto("/settings/intelligence?tab=knowledge");
  const password = page.locator("input[type=password]").first();
  await password.fill(process.env.OWNER_PASSWORD!);
  await password.press("Enter");
  await expect(
    page.getByRole("tab", { name: "Knowledge base" }),
  ).toHaveAttribute("aria-selected", "true");
  const viewport = page.locator(
    ".pref-scroll > [data-slot=scroll-area-viewport]",
  );
  await expect
    .poll(() =>
      viewport.evaluate((el) => {
        el.scrollTop = 100;
        return el.scrollTop;
      }),
    )
    .toBeGreaterThan(0);
  await page.getByRole("tab", { name: "Model routing" }).click();
  await expect(page).toHaveURL(/tab=routing/);
  await page.reload();
  await expect(
    page.getByRole("tab", { name: "Model routing" }),
  ).toHaveAttribute("aria-selected", "true");
});

test("page tabs survive reloads and stay scoped to the current page", async ({
  page,
}) => {
  await page.goto("/agents");
  const password = page.locator("input[type=password]").first();
  await password.fill(process.env.OWNER_PASSWORD!);
  await password.press("Enter");
  for (const [path, selector, name, tab] of [
    ["/agents", ".ag-tabs", /Schedules/, "schedules"],
    ["/operations", ".op-modes", /Pinned/, "pinned"],
    ["/network", ".nt nav", /Network map/, "map"],
    ["/board", ".st-tabs", /Create/, "artifact"],
  ] as const) {
    if (path !== "/agents") await page.goto(path);
    const button = page.locator(selector).getByRole("button", { name });
    await expect(button).toHaveAttribute("aria-pressed", "false");
    await button.click();
    await expect(page).toHaveURL(new RegExp(path + "\\?tab=" + tab + "$"));
    await page.reload();
    await expect(button).toHaveAttribute("aria-pressed", "true");
  }
});

test("chat restores the selected run and report format and drops them on close", async ({
  page,
}) => {
  await page.goto("/chat");
  const password = page.locator("input[type=password]").first();
  await password.fill(process.env.OWNER_PASSWORD!);
  await password.press("Enter");
  const input = page.locator(".conversation textarea");
  await input.fill("CPU and uptime for lab-edge");
  await input.press("Enter");
  await expect(page.locator(".answer")).toContainText("17%", {
    timeout: 30000,
  });
  await page.locator(".inspect-run").click();
  const run = page.locator(".run-workspace");
  await run.locator("[data-view=report]").click();
  await run.getByText("print.html", { exact: true }).first().click();
  await expect(page).toHaveURL(/reportFile=print.html/);
  const params = new URL(page.url()).searchParams;
  expect(params.get("run")).toBeTruthy();
  expect(params.get("runTab")).toBe("report");
  await page.reload();
  await expect(run.locator("[data-view=report]")).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(run.locator("iframe")).toHaveAttribute("sandbox", "");
  await run.getByLabel("Close workspace").click();
  await expect(run).toHaveCount(0);
  expect(new URL(page.url()).search).toBe("");
});
