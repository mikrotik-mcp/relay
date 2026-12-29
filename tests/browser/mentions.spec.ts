import { test, expect } from "@playwright/test";

test("MCP logos stay compact on a direct chat load before visiting Apps", async ({
  page,
}) => {
  const devices = ["edge"];
  await page.route("**/api/state", async (route) => {
    const response = await route.fetch();
    if (!response.ok()) return route.fulfill({ response });
    const state = await response.json();
    state.profiles.push({
      adapter: "mcp",
      key: "sample",
      revision: "v1",
      name: "Sample MCP",
      devices,
    });
    await route.fulfill({ response, json: state });
  });
  await page.route("**/api/devices/sample/mentions", (route) =>
    route.fulfill({ json: { revision: "v1", devices, tools: [] } }),
  );
  await page.route("**/api/apps/sample/icon?*", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="128"><rect width="256" height="128"/></svg>',
    }),
  );
  await page.goto("/chat");
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  await page.locator(".mention-trigger").click();
  for (const selector of [".mention-row", ".mention-source"]) {
    const logo = page.locator(selector + " img.app-logo");
    await expect(logo).toHaveJSProperty("naturalWidth", 256);
    await expect(logo).toHaveCSS("width", "16px");
    await expect(logo).toHaveCSS("height", "16px");
    await expect(logo).toHaveCSS("object-fit", "contain");
    if (selector === ".mention-row") await logo.click();
  }
});

test("RTL mention selection, filtering, draft recovery, chart attribution and editing", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/chat");
  await page.getByText("فارسی").click();
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  const input = page.locator(".draft-area textarea");
  await input.fill("آزمون a@b.test ");
  await expect(page.locator(".mention-picker")).toHaveCount(0);
  await page.locator(".mention-trigger").click();
  await page.getByRole("button", { name: "مرور Lab MCP" }).click();
  await expect(page.locator(".mention-row")).toHaveCount(2);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await input.pressSequentially("@lab-edge");
  await input.press("Enter");
  await input.pressSequentially("@cpu");
  await input.press("Enter");
  const chips = page.locator(".composer .mention-chip");
  await expect(chips).toHaveCount(3);
  await page.reload();
  await expect(chips).toHaveCount(3);
  await expect(input).toHaveValue("آزمون a@b.test ");
  await input.press("Enter");
  await expect(page.locator(".answer")).toContainText("17%");
  await expect(page.locator(".answer")).toContainText("24%");
  await expect(page.locator(".trace")).toContainText("۲ فراخوانی ابزار");
  await expect(page.locator(".metric.memory .mention-reading")).toHaveCount(2);
  await expect(chips).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".question .mention-chip")).toHaveCount(3);
  const details = page.locator(".trace button").first();
  await expect(details).toHaveAttribute("aria-expanded", "false");
  await details.click();
  await expect(page.locator(".ui-tclc")).toHaveCount(2);
  await page.locator(".ui-tclc__head").first().click();
  await expect(page.locator(".ui-tclc").first()).toContainText("24%");
  await page.getByRole("button", { name: "ویرایش و انشعاب" }).click();
  await expect(chips).toHaveCount(3);
  await page.getByRole("button", { name: "حذف اتصال Lab MCP" }).click();
  await expect(chips).toHaveCount(0);
  await input.fill("@");
  await page
    .locator(".mention-row [role=option]")
    .filter({ hasText: "همهٔ روترها" })
    .click();
  await expect(chips).toHaveCount(2);
  expect(errors).toEqual([]);
});

test("large tool selections open in place and can only be edited in drafts", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/chat");
  await page.getByText("فارسی").click();
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  const input = page.locator(".draft-area textarea");
  const tools = [
    "get_system_resources",
    "get_system_identity",
    "get_device_capabilities",
    "safe_mode_status",
  ];
  await input.fill("CPU lab-edge ");
  for (const tool of tools) {
    await input.pressSequentially("@" + tool);
    await page
      .locator(".mention-row [role=option]")
      .filter({ hasText: tool })
      .click();
  }
  const draft = page.locator(".composer .tool-stack");
  const list = page.locator(".tool-stack-panel");
  await expect(draft).toHaveText("۴ ابزار");
  await expect(page.locator(".composer .mention-chip.tools")).toHaveCount(0);
  await draft.press("Enter");
  await expect(list.locator("code")).toHaveText(tools);
  await expect(list).toBeInViewport({ ratio: 0.99 });
  await page.keyboard.press("Escape");
  await expect(draft).toBeFocused();
  await input.press("Enter");
  const sent = page.locator(".question .tool-stack");
  await expect(sent).toHaveText("۴ ابزار");
  await page.reload();
  await sent.click();
  await expect(list.locator("code")).toHaveText(tools);
  await expect(list.getByRole("button")).toHaveCount(1);
  await list.getByRole("button", { name: "بستن" }).click();
  await page.getByRole("button", { name: "ویرایش و انشعاب" }).click();
  await draft.click();
  await list.getByRole("button", { name: /حذف get_system_identity/ }).click();
  await expect(draft).toHaveText("۳ ابزار");
  await list.getByRole("button", { name: /حذف safe_mode_status/ }).click();
  await expect(list).toHaveCount(0);
  await expect(page.locator(".composer .mention-chip.tools bdi")).toHaveText([
    tools[0],
    tools[2],
  ]);
  await expect(input).toHaveValue("CPU lab-edge");
});

test("AffectUI dates and MCP alias chips work in dark mode without saving changes", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/chat");
  await page.getByText("فارسی").click();
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  await page.locator(".mention-trigger").waitFor();
  await page.evaluate(() => (localStorage.theme = "dark"));
  await page.goto("/usage");
  await page.getByLabel("بازه مصرف").click();
  await page.getByRole("option", { name: "دلخواه" }).click();
  await page.locator(".ui-dpkc__trigger").first().click();
  await page
    .locator(".ui-dpkc__day[aria-current=date]:visible")
    .first()
    .click();
  await page.getByText("پاک کردن تاریخ‌ها").click();
  await page.goto("/settings/mcp");
  await page.getByRole("button", { name: /Streamable HTTP/ }).click();
  await page.locator(".ui-tagc__input").fill("lab-edge,lab-west,");
  await expect(page.locator("input[name=devices]")).toHaveCount(2);
  await page.goto("/chat");
  await page.locator(".mention-trigger").click();
  await page.locator(".mention-row").first().waitFor();
  await page.locator(".mention-picker .ui-segc__opt").last().click();
  const options = page.locator(".mention-row");
  await expect(options.filter({ hasText: "get_system_resources" })).toHaveCount(
    1,
  );
  await expect(options.filter({ hasText: "set_system_identity" })).toHaveCount(
    0,
  );
  await expect(options.filter({ hasText: "invoke_tool" })).toHaveCount(0);
  await expect(options.filter({ hasText: "safe_mode_status" })).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(page.locator(".mention-picker")).toHaveCount(0);
});
