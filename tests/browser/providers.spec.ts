import { test, expect } from "@playwright/test";
test.beforeEach(async ({ page }) => {
  await page.goto("/settings/connections");
  const password = page.locator("input[type=password]");
  await password.fill(process.env.OWNER_PASSWORD!);
  await password.press("Enter");
  await expect(page).toHaveURL(/settings\/providers$/);
  await expect(page.locator(".providers")).toBeVisible();
});
test.afterEach(async ({ page }) => {
  // Let in-flight account refreshes finish reading their intercepted responses.
  await page.unrouteAll({ behavior: "wait" });
});
test("provider hover reaches both edges in either direction", async ({
  page,
}) => {
  for (const [width, dir] of [
    [1166, "ltr"],
    [360, "rtl"],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page
      .locator("html")
      .evaluate((el, d) => el.setAttribute("dir", d), dir);
    const rows = page.locator(".provider-row");
    for (const row of [rows.first(), rows.nth(1), rows.last()]) {
      await row.hover();
      const bounds = await row.evaluate((el) => {
        const rect = el.getBoundingClientRect();
        const group = el.parentElement!.getBoundingClientRect();
        return [rect.left - group.left, group.right - rect.right];
      });
      expect(bounds).toEqual([1, 1]);
      await expect(row).toHaveCSS("background-color", "rgba(20, 20, 20, 0.05)");
      await expect(row).toHaveCSS("transition-duration", "0s");
      await expect(row).toHaveCSS("border-radius", "8px");
    }
  }
});

test("provider catalog, custom endpoints and MCP settings are separate", async ({
  page,
}) => {
  await expect(page.locator(".providers")).not.toContainText("Lab MCP");
  const filter = page.getByRole("searchbox", { name: "Search providers" });
  await filter.fill("Gemini");
  await expect(page.locator(".provider-row")).toHaveCount(1);
  await page.getByLabel("Open Gemini").click();
  await expect(page.locator(".provider-hero")).toContainText("Gemini");
  await page.goBack();
  await filter.fill("Relay Demo");
  await page.getByLabel("Open Custom provider").click();
  await page.getByLabel("Add custom provider").click();
  await page
    .getByRole("button", { name: /OpenAI-compatible endpoint/ })
    .click();
  const form = page.locator(".provider-dialog");
  const effort = form.getByRole("combobox", { name: /Effort/ });
  await effort.click();
  await page.getByRole("option", { name: "High", exact: true }).click();
  await expect(effort).toHaveText("High");
  await effort.click();
  await page.getByRole("option", { name: "Default" }).click();
  await expect(effort).toHaveText("Default");
  await form.getByRole("combobox", { name: /Runs on/ }).click();
  await page.getByRole("option", { name: "Anthropic" }).click();
  await expect(effort).toBeDisabled();
  await form.getByText("Add model").click();
  await expect(form.getByPlaceholder("model-id")).toHaveCount(2);
  await form.getByPlaceholder("model-id").first().fill("first");
  await form.getByPlaceholder("model-id").last().fill("second");
  await form.getByText("Advanced", { exact: true }).click();
  const tools = form.getByRole("checkbox", { name: "Tool support" });
  await expect(tools).toBeChecked();
  await tools.uncheck();
  await expect(
    tools.evaluate((input: HTMLInputElement) =>
      new FormData(input.form!).has("tools"),
    ),
  ).resolves.toBe(false);
  await tools.check();
  const primary = form.getByRole("combobox", { name: /Primary model/ });
  await primary.click();
  await page.getByRole("option", { name: "second" }).click();
  await expect(primary).toHaveText("second");
  await form.getByLabel("Remove model 2").click();
  await expect(primary).toHaveText("first");
  await form.getByText("Add header").click();
  await form.getByLabel("Header 2 name").fill("X-Project");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await form
      .locator(".provider-scroll")
      .evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
  await page.keyboard.press("Escape");
  await expect(page.locator(".pref-list [aria-current]")).toBeInViewport();
  await page.locator(".pref-list").getByText("MCP servers").click();
  await expect(page.getByText("Lab MCP", { exact: true })).toBeVisible();
  await expect(page.locator(".profile-form")).toHaveCount(0);
  await page.getByRole("button", { name: "Add custom" }).click();
  await expect(page.locator(".profile-form")).toContainText(
    "Command to launch",
  );
  await expect(page.locator(".profile-form")).not.toContainText("Model ID");
  await expect(page.locator(".providers")).toHaveCount(0);
});
test("hide and restore provider models, then use a persistent default in a new chat", async ({
  page,
}) => {
  await page.route("**/api/state", async (r) => {
    const response = await r.fetch(),
      json = await response.json();
    json.profiles.find((p: { key: string }) => p.key === "demo").models = [
      { id: "extra-test", name: "Additional model", images: false },
    ];
    await r.fulfill({ response, json });
  });
  await page.reload();
  await page.getByLabel("Open Custom provider").click();
  await page.getByLabel("Show extra-test").click();
  await page.goto("/settings/providers");
  const model = page.getByRole("button", { name: "Default model" });
  await model.click();
  await expect(
    page.getByRole("option", { name: "Additional model" }),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.getByLabel("Open Custom provider").click();
  await page.getByLabel("Show extra-test").click();
  await page.goto("/settings/providers");
  await model.click();
  await page.getByRole("option", { name: "Additional model" }).click();
  await page.goto("/chat");
  await expect(page.locator(".model-trigger")).toContainText(
    "Additional model",
  );
  await page.getByLabel("Add to prompt").click();
  await page
    .getByRole("menuitem", { name: "Mention devices or tools" })
    .click();
  await expect(page.locator(".mention-row").first()).toBeVisible();
});

test("ChatGPT Plan shows real window semantics and refreshes the rail and usage together", async ({
  page,
}) => {
  const name = "network.operator",
    email = name + "@example.org";
  const weekly = {
    usedPercent: 48,
    windowDurationMins: 10080,
    resetsAt: Math.floor(Date.now() / 1000) + 6 * 86400 + 8 * 3600,
  };
  let windows = [weekly];
  await page.route("**/api/state", async (route) => {
    const response = await route.fetch();
    const state = await response.json();
    await route.fulfill({
      response,
      json: { ...state, subscription: { online: true, enabled: true } },
    });
  });
  await page.route("**/api/subscription/account", (route) =>
    route.fulfill({ json: { email, planType: "pro", windows } }),
  );
  await page.reload();
  const ring = page.getByRole("button", { name: "ChatGPT usage" });
  await ring.hover();
  const pop = page.locator(".plan-pop");
  await expect(pop).toContainText(name);
  await expect(pop).not.toContainText(email);
  await expect(pop).toContainText("52%Weekly left");
  await expect(pop).toContainText("Resets in 6d");
  await expect(pop.getByRole("progressbar")).toHaveAttribute("value", "52");
  await expect(ring.locator("circle+circle")).toHaveAttribute(
    "stroke-dasharray",
    "52 100",
  );
  await pop.getByLabel("Show account").click();
  await expect(pop).toContainText(email);
  await pop.getByLabel("Hide account").click();
  await expect(pop).not.toContainText(email);
  windows = [
    { ...weekly, usedPercent: 100, windowDurationMins: 300 },
    { ...weekly, usedPercent: 0 },
  ];
  await pop.getByLabel("Refresh usage").click();
  await expect(
    pop.getByRole("progressbar", { name: "5-hour" }),
  ).toHaveAttribute("value", "0");
  await expect(
    pop.getByRole("progressbar", { name: "Weekly" }),
  ).toHaveAttribute("value", "100");
  await pop.getByLabel("Open usage").click();
  await expect(page).toHaveURL(/\/usage$/);
  await expect(page.locator(".usage .plan-window")).toHaveCount(2);
  await page.getByText("فارسی", { exact: true }).click();
  await page.setViewportSize({ width: 320, height: 700 });
  await page.getByRole("button", { name: "منو", exact: true }).click();
  await page.getByRole("button", { name: "مصرف ChatGPT" }).click();
  await expect(pop).toBeInViewport({ ratio: 1 });
  await expect(pop).toContainText("هفتگی");
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByText("EN", { exact: true }).click();
  windows = [];
  await page.goto("/settings/providers/chatgpt");
  await expect(page.locator(".plan-card")).toContainText("Usage unavailable");
  await expect(page.locator(".plan-card progress")).toHaveCount(0);
  await expect(page.locator(".providers")).not.toContainText("codex.invalid");
});

test("ChatGPT Plan lists account models and remembers only supported settings per model", async ({
  page,
}) => {
  const basic = {
    id: "test-basic",
    name: "Test Basic",
    images: false,
    plan: {
      efforts: ["low", "medium"],
      defaultEffort: "medium",
      speeds: ["standard", "fast"],
    },
  };
  const models = [
    basic,
    {
      ...basic,
      id: "test-plus",
      name: "Test Plus",
      plan: {
        efforts: ["low", "high", "xhigh"],
        defaultEffort: "low",
        speeds: ["standard", "fast", "ultrafast"],
      },
    },
  ];
  await page.route("**/api/state", async (route) => {
    const response = await route.fetch(),
      state = await response.json();
    state.subscription = { online: true, enabled: true };
    state.profiles = state.profiles.filter(
      (p: { key: string }) => p.key !== "local-codex",
    );
    state.profiles.push({
      ...state.profiles.find((p: { key: string }) => p.key === "demo"),
      key: "local-codex",
      name: "ChatGPT Plan",
      model: basic.id,
      models,
      discovery: undefined,
    });
    await route.fulfill({ response, json: state });
  });
  await page.route("**/api/subscription/account", (route) =>
    route.fulfill({ json: { email: "lab@example.org", windows: [], models } }),
  );
  await page.goto("/chat");
  const trigger = page.getByRole("button", {
      name: "Select model",
      exact: true,
    }),
    picker = page.locator(".model-picker");
  await trigger.click();
  await picker.getByRole("button", { name: "ChatGPT", exact: true }).click();
  await expect(picker.locator("[cmdk-item]")).toHaveCount(2);
  await picker.getByText("Test Plus").click();
  const effort = picker.getByLabel("Reasoning effort"),
    speed = picker.getByLabel("Speed");
  await effort.click();
  await page.getByRole("option", { name: "Extra high" }).click();
  await speed.click();
  await page.locator(".picker-option").filter({ hasText: "Ultrafast" }).click();
  await picker.getByText("Test Basic").click();
  await expect(effort).toContainText("Medium");
  await expect(speed).toContainText("Standard");
  await speed.click();
  await expect(page.locator(".picker-option")).toHaveCount(2);
  await page.keyboard.press("Escape");
  await page.reload();
  await trigger.click();
  await picker
    .getByRole("combobox", { name: "Search models" })
    .fill("test plus");
  await picker.getByText("Test Plus").click();
  await expect(effort).toContainText("Extra high");
  await expect(speed).toContainText("Ultrafast");
  await page.keyboard.press("Escape");
  await page.route("**/api/chats/*/runs", (route) =>
    route.fulfill({ status: 409 }),
  );
  const posted = page.waitForRequest(
    (r) => r.method() === "POST" && r.url().endsWith("/runs"),
  );
  await page.locator(".draft-area textarea").fill("Test settings");
  await page.locator(".draft-area textarea").press("Enter");
  expect((await posted).postDataJSON()).toMatchObject({
    provider: "local-codex",
    model: "test-plus",
    plan: { effort: "xhigh", speed: "ultrafast" },
  });
});

test("suggest discovered accounts, programs and custom endpoints without an environment list", async ({
  page,
}) => {
  const host = {
    codex: "ready",
    name: "sample",
    plan: "plus",
    models: 4,
    programs: ["gemini", "lmstudio", "goose"],
    lmStudioPort: 42539,
  };
  const url = "http://127.0.0.1:42539/v1";
  let scans = 0,
    connections = 0;
  await page.route("**/api/state", async (route) => {
    const state = await (await route.fetch()).json();
    await route.fulfill({
      json: {
        ...state,
        subscription: { online: true, enabled: false, host },
        providerUrls: [],
      },
    });
  });
  await page.route("**/api/subscription/detect", async (route) => {
    scans++;
    await route.fulfill({ json: { online: true, host } });
  });
  await page.route("**/api/subscription", async (route) => {
    connections++;
    await route.fulfill({ json: { ok: true } });
  });
  const extra = "http://extra-models:8123/custom/v1";
  const checked = new Set<string>();
  await page.route("**/api/provider-models", async (route) => {
    const target = route.request().postDataJSON().url;
    checked.add(target);
    if (target !== url && target !== extra)
      return route.fulfill({ status: 400 });
    await route.fulfill({ json: { models: ["sample-local-model"] } });
  });
  await page.reload();
  const suggestions = page.locator(".local-suggestions");
  await expect(suggestions).toContainText("sample · plus · 4 models");
  await expect(suggestions).toContainText("Gemini CLI");
  await expect(suggestions).toContainText("Goose");
  await expect(suggestions.getByText("LM Studio", { exact: true })).toHaveCount(
    1,
  );
  await suggestions.getByRole("button", { name: /LM Studio/ }).click();
  await expect(page.locator(".provider-dialog")).toContainText(
    "sample-local-model",
  );
  const editor = page.locator(".provider-dialog");
  await expect(
    editor.getByRole("combobox", { name: "Model server" }),
  ).toContainText("LM Studio");
  await expect(editor.getByRole("combobox", { name: /Runs on/ })).toHaveText(
    "OpenAI Responses",
  );
  await editor.locator("input[name=url]").fill(extra);
  await expect(
    editor.getByRole("combobox", { name: "Model server" }),
  ).toContainText("LM Studio");
  await page.keyboard.press("Escape");
  await page.getByLabel("Address 1", { exact: true }).fill(extra);
  await suggestions.getByRole("button", { name: "Scan again" }).click();
  await expect.poll(() => checked.has(extra)).toBe(true);
  await suggestions.getByRole("button", { name: /ChatGPT Plan/ }).click();
  await expect(page.locator(".detected-account")).toContainText("sample");
  await expect(
    page.getByRole("button", { name: "Connect ChatGPT" }),
  ).toBeVisible();
  expect(connections).toBe(0);
  await page.goBack();
  await page
    .getByRole("switch", { name: "Look for local models and agents" })
    .click();
  await expect(suggestions).toHaveCount(0);
  const before = scans;
  await page.reload();
  await expect(
    page.getByRole("switch", { name: "Look for local models and agents" }),
  ).not.toBeChecked();
  expect(scans).toBe(before);
  expect(scans).toBeGreaterThan(0);
});
