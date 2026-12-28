import { test, expect } from "@playwright/test";

test("Apps tests, disables, removes and restores Lab MCP across reloads", async ({
  page,
}) => {
  await page.goto("/chat");
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Apps").first().click();
  await page.locator(".app-list input").fill("lab-west");
  await page.locator(".app-tile").filter({ hasText: "Lab MCP" }).click();
  const state = async () => await (await page.request.get("/api/state")).json();
  expect((await state()).demo).toBe(true);
  const headers = { origin: new URL(page.url()).origin, "X-Relay": "1" };
  try {
    const agents = page.getByRole("combobox", { name: "Choose agents" });
    await expect(agents).toHaveText("All agents");
    await agents.press("Enter");
    await expect(
      page.getByRole("option", { name: "All agents" }),
    ).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("ArrowDown");
    await expect(
      page.getByRole("option", { name: "Selected agents" }),
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(agents).toHaveText("Selected agents");
    await expect(page.locator(".app-checks")).toBeVisible();
    await agents.click();
    await page.getByRole("option", { name: "All agents" }).click();
    await expect(agents).toHaveText("All agents");
    await button("Test connection").click();
    await expect(page.locator(".app-result")).toContainText("tools");
    await page.getByRole("switch", { name: "Enable Lab MCP" }).click();
    await expect(button("Test connection")).toBeDisabled();
    const blocked = await page.request.post("/api/profiles/lab/test", {
      headers,
      data: {},
    });
    expect(blocked.ok()).toBe(false);
    await button("Remove").click();
    await button("Cancel").click();
    await button("Remove").click();
    await button("Confirm removal").click();
    await expect(button("Restore Lab MCP")).toBeVisible();
    await page.reload();
    await expect(
      page.locator(".app-grid bdi").filter({ hasText: "Lab MCP" }),
    ).toHaveCount(0);
    expect(
      (await state()).profiles.some((p: { key: string }) => p.key === "lab"),
    ).toBe(false);
    await button("Restore Lab MCP").click();
    await expect(
      page.locator(".app-tile").filter({ hasText: "Lab MCP" }),
    ).toBeVisible();
  } finally {
    await page.request.patch("/api/apps/lab", {
      headers,
      data: { restore: true },
    });
  }
  await button("Add custom").click();
  await expect(button("STDIO")).toHaveAttribute("aria-pressed", "true");
  await button("Add argument").click();
  await expect(page.locator("[name=args]")).toHaveCount(2);
  await button("Streamable HTTP").click();
  await expect(page.locator("[name=url]")).toBeVisible();
  await button("Add header").click();
  await expect(page.locator("[name=headersValue]")).toHaveCount(2);
  await button("Cancel").click();
  await expect(page).toHaveURL(/\/apps$/);
});

test("app permissions and approved launches use shared menus on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const command = "/opt/" + "workspace-".repeat(8) + "mcp";
  await page.route("**/api/state", async (route) => {
    const response = await route.fetch();
    if (!response.ok()) return route.fulfill({ response });
    const state = await response.json();
    state.launches = [{ command, args: ["--stdio"] }];
    state.apps.push({ ...state.apps[0], key: "sample", name: "Sample" });
    await route.fulfill({ response, json: state });
  });
  let devices: string[] | null = null;
  await page.route("**/api/apps/sample/access", (route) =>
    route.fulfill({
      json: {
        agents: [],
        allowed: null,
        members: [{ login: "reader", role: "viewer", devices }],
      },
    }),
  );
  await page.route("**/api/apps/sample/icon?*", (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.route("**/api/admin/members/reader", (route) => {
    const data = route.request().postDataJSON();
    expect(data.profile).toBe("sample");
    devices = data.action === "grant" ? data.devices : null;
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto("/apps/sample");
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  const role = page.getByRole("combobox", { name: "Access for reader" });
  await role.click();
  await page.getByRole("option", { name: "Can use" }).click();
  await expect(role).toHaveText("Can use");
  await role.click();
  await page.getByRole("option", { name: "No access" }).click();
  await expect(role).toHaveText("No access");

  await page.goto("/apps/new");
  const launches = page.getByRole("combobox", { name: /Approved launches/ });
  await expect(launches).toHaveJSProperty("tagName", "BUTTON");
  await launches.click();
  const option = page.getByRole("option", { name: command + " --stdio" });
  await expect(option).toBeInViewport({ ratio: 1 });
  await option.click();
  await expect(page.locator("[name=command]")).toHaveValue(command);
  await expect(page.locator("[name=args]")).toHaveValue("--stdio");
  // Radix adds a clipped form control to relay change events to the form.
  await expect(
    page.locator('select:not([aria-hidden="true"][tabindex="-1"])'),
  ).toHaveCount(0);
});
