import { test, expect } from "@playwright/test";
for (const fa of [false, true])
  test(fa ? "Persian mobile" : "English desktop", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") console.warn(m.text().slice(0, 170));
    });
    await page.setViewportSize(
      fa ? { width: 390, height: 844 } : { width: 1400, height: 900 },
    );
    await page.goto("/chat");
    if (fa) await page.getByText("فارسی").click();
    await page
      .locator("input[type=password]")
      .fill(process.env.OWNER_PASSWORD!);
    await page.locator("input[type=password]").press("Enter");
    await page.waitForTimeout(650);
    await page.screenshot({ path: "test-results/home-" + fa + ".png" });
    await expect(page.locator("textarea")).toBeVisible();
    await page
      .locator("textarea")
      .fill(
        fa ? "مصرف CPU روتر lab-edge چقدره؟" : "CPU and uptime for lab-edge",
      );
    await page.locator("textarea").press("Enter");
    await expect(page.locator(".answer")).toContainText("17%");
    await page.reload();
    await expect(page.locator(".answer")).toContainText("17%");
    await page.waitForTimeout(500);
    await page.screenshot({ path: "test-results/answer-" + fa + ".png" });
    expect(await page.evaluate(() => document.documentElement.dir)).toBe(
      fa ? "rtl" : "ltr",
    );
    expect(errors).toEqual([]);
  });
test.use({
  permissions: ["microphone"],
  launchOptions: {
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
    ],
  },
});
test("microphone fixture submits one final utterance", async ({ page }) => {
  await page.goto("/chat");
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  page.on("dialog", (d) => d.accept());
  page.on("pageerror", (e) => console.warn(e.message.slice(0, 100)));
  await page.getByRole("button", { name: "Voice", exact: true }).click();
  await expect(page.locator(".answer")).toContainText("17%", {
    timeout: 10000,
  });
  await page.getByRole("button", { name: "End voice" }).click();
  expect(await page.locator(".answer").count()).toBe(1);
});
test("a change needs a separate visual decision", async ({ page }) => {
  await page.goto("/chat");
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  await page.getByRole("button", { name: "Read only" }).click();
  const name = "branch-" + Date.now();
  await page.locator("textarea").fill("rename lab-edge to " + name);
  await page.locator("textarea").press("Enter");
  await expect(page.locator(".plan")).toContainText("proposed");
  await page.reload();
  await page.getByRole("button", { name: "Approve change" }).click();
  await expect(page.locator(".plan")).toContainText("verified");
  await page.keyboard.press("ControlOrMeta+k");
  await expect(page.locator("aside input").first()).toBeFocused();
});
test("refresh while streaming reuses the turn", async ({ page }) => {
  await page.goto("/chat");
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  await page.locator("textarea").fill("CPU lab-edge");
  await page.locator("textarea").press("Enter");
  await page.waitForURL(/chat\/[a-f0-9-]+/);
  await page.reload();
  await expect(page.locator(".answer")).toContainText("17%");
  expect(await page.locator(".answer").count()).toBe(1);
});
test("device comparison, usage, settings and agents are reachable", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/chat");
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  await page.getByRole("button", { name: "Devices", exact: true }).click();
  await page
    .getByRole("button", { name: "Compare first eight devices" })
    .click();
  await expect(page.getByText(/CPU 24%/)).toBeVisible();
  await page.getByRole("button", { name: "Usage", exact: true }).click();
  await expect(page.getByText(/Requests this month/)).toBeVisible();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(page.getByText("Workspace policy")).toBeVisible();
  await page.getByRole("button", { name: /Agents & schedules/ }).click();
  await page.getByLabel("Agent name").fill("Test report");
  await page.getByLabel("Report instructions").fill("CPU lab-edge");
  await page.getByRole("button", { name: "Publish agent" }).click();
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  await expect(page.getByRole("button", { name: "Activate" })).toBeVisible();
  expect(errors).toEqual([]);
});
