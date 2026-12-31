import { test, expect, type BrowserContext } from "@playwright/test";
import { frameTime, type Sample } from "../../packages/core/history";
async function lab(page: import("@playwright/test").Page) {
  const select = page
    .locator(".ops")
    .getByRole("combobox", { name: "MCP", exact: true });
  await select.click();
  await page.getByRole("option", { name: "Lab MCP", exact: true }).click();
}
// Reuse one sign-in per worker so fast runs stay within the production login limit.
let cookies: Awaited<ReturnType<BrowserContext["cookies"]>>;
test.beforeAll(async ({ request }) => {
  if (process.env.RELAY_REPLAY)
    expect((await (await request.get("/health")).json()).demo).toBe(true);
  const login = await request.post("/api/login", {
    headers: { Origin: process.env.ORIGIN!, "X-Relay": "1" },
    data: { login: "owner", password: process.env.OWNER_PASSWORD },
  });
  expect(login.status()).toBe(200);
  if (process.env.RELAY_REPLAY) {
    const state = await (await request.get("/api/state")).json();
    expect(state.profiles).toContainEqual(
      expect.objectContaining({ key: "capture", revision: "readonly" }),
    );
  }
  cookies = (await request.storageState()).cookies;
});
test.beforeEach(async ({ page }) => {
  await page.context().addCookies(cookies);
});
test("setup remembers a step and discovers only granted routers", async ({
  page,
}) => {
  await page.goto("/operations/setup");
  const desk = page.locator(".ops");
  await desk.getByRole("button", { name: "Discover routers & tools" }).click();
  await expect(desk.locator("h3").first()).toHaveText(
    "Discover routers & tools",
  );
  await page.reload();
  await lab(page);
  await desk.getByRole("button", { name: "Discover", exact: true }).click();
  await expect(desk.locator("output")).toContainText("lab-edge");
  await expect(desk.locator("output")).toContainText("get_system_resources");
  await desk.getByText("Set up later").click();
  await expect(page).toHaveURL(/\/chat$/);
});
test("system summary excludes connection details", async ({ page }) => {
  await page.goto("/operations/system");
  await expect(page.locator(".op-kpis strong")).toHaveCount(4);
  const data = await (await page.request.get("/api/ops/health")).json();
  expect(data.mongo && data.web && data.redis).toBe(true);
  expect(data.rss).toBeGreaterThan(0);
  expect(JSON.stringify(data)).not.toMatch(
    /localhost|password|token|secret|lab-edge/i,
  );
});
test("explorer runs a scoped read", async ({ page }) => {
  await page.goto("/operations/explorer");
  const desk = page.locator(".ops");
  await lab(page);
  await desk.getByText("get_system_resources", { exact: true }).click();
  await expect(
    desk.locator(".metric[data-tool=get_system_resources]"),
  ).toBeVisible();
  await desk.getByRole("button", { name: "Routing", exact: true }).click();
  await expect(desk.getByText("list_ipv6_routes")).toBeVisible();
});
test("explorer flags missing measurements and replay never promises a live refresh", async ({
  page,
}) => {
  await page.route("**/api/ops/frames", async (route) => {
    const { devices } = route.request().postDataJSON();
    await route.fulfill({
      json: devices.map((device: string) => ({
        device,
        older: false,
        frames: [
          {
            id: "partial",
            at: Date.now() - 10000,
            source: "manual",
            values: { cpu: 0, interfaces: 3 },
            ports: [],
            times: {},
            errors: ["get_ppp_active"],
            omitted: 2,
          },
        ],
      })),
    });
  });
  await page.goto("/operations/explorer");
  const status = page.locator(".op-partial");
  await expect(status).toContainText("get_ppp_active");
  await expect(status).toContainText("Details available for 0 of 3 interfaces");
  await expect(status).toContainText("2 active interfaces");
  await expect(page.locator(".op-kpis strong").first()).toHaveText("0 %");
  await page.goto("/operations/timeline");
  await expect(page.locator(".nt-map")).toContainText("Historical snapshot");
  await expect(page.locator(".nt-map")).not.toContainText("refresh every 30 s");
});
test("explorer matches recorded interfaces for each router", async ({
  page,
}) => {
  const profile = (
    await (await page.request.get("/api/state")).json()
  ).profiles.find(
    (p: { key: string; revision: string }) =>
      p.key === "capture" && p.revision === "readonly",
  );
  test.skip(!profile, "requires replay data");
  await page.goto("/operations/explorer");
  const desk = page.locator(".ops");
  await desk.getByRole("combobox", { name: "MCP", exact: true }).click();
  await page.getByRole("option", { name: profile.name }).click();
  const rows = await (
    await page.request.post("/api/ops/frames", {
      headers: { "X-Relay": "1", Origin: process.env.ORIGIN! },
      data: {
        key: profile.key,
        revision: profile.revision,
        devices: profile.devices,
        hours: 24,
      },
    })
  ).json();
  expect(rows).toHaveLength(3);
  for (const row of rows) {
    await desk.getByRole("combobox", { name: "Routers" }).click();
    await page.getByRole("option", { name: row.device, exact: true }).click();
    await expect(desk.locator("h3").first()).toHaveText(row.device);
    await desk.getByRole("button", { name: "Interfaces", exact: true }).click();
    const latest: Sample = row.frames.at(-1);
    const ports = latest.ports ?? [];
    expect(ports.length).toBeGreaterThan(0);
    const total = latest.values.interfaces;
    expect(total).toBeGreaterThanOrEqual(ports.length);
    const coverage = desk.getByText(
      `Details available for ${ports.length} of ${total} interfaces.`,
    );
    if (ports.length === total) await expect(coverage).toHaveCount(0);
    else await expect(coverage).toBeVisible();
    await expect(desk.locator(".op-facts dt bdi")).toHaveText(
      ports.map((port) => port.name),
    );
  }
});
test("topology presents the granted fleet and a selectable router", async ({
  page,
}) => {
  await page.goto("/operations/topology");
  const desk = page.locator(".ops");
  await expect(desk.locator(".nt-devices button").first()).toBeVisible();
  const names = await desk.locator(".nt-devices button bdi").allTextContents();
  const nodes = desk
    .locator("details[open] .nt-diagram")
    .first()
    .locator(".react-flow__node");
  await expect(nodes).toHaveCount(names.length);
  await nodes.last().click();
  await expect(desk.locator(".op-controls button").last()).toContainText(
    names.at(-1)!,
  );
});
test("local probe import keeps failed checks and zeroes separate", async ({
  page,
}) => {
  await page.goto("/operations/quality");
  await lab(page);
  const desk = page.locator(".ops");
  // The import deduplicates probes with the same label and timestamp.
  const now = Date.now();
  await desk.locator("input[type=file]").setInputFiles({
    name: "local.ndjson",
    mimeType: "application/x-ndjson",
    buffer: Buffer.from(
      [0, null]
        .map((ms, i) =>
          JSON.stringify({
            kind: "icmp",
            label: "loop",
            ms,
            at: now - i - 10000,
          }),
        )
        .join("\n"),
    ),
  });
  await expect(desk.getByText(/Loss 50.00%/)).toBeVisible();
});
test("incident evidence to local demo provider", async ({ page }) => {
  test.skip(!process.env.RELAY_REPLAY, "isolated replay only");
  await page.goto("/operations/incident");
  const desk = page.locator(".ops");
  await expect(desk.locator(".op-kpis strong")).toHaveText(["S1", "S9", "S17"]);
  await expect(
    desk.getByText("Relay Demo", { exact: true }).first(),
  ).toBeVisible();
  await desk.getByRole("button", { name: "Send evidence to model" }).click();
  await expect(desk.locator(".answer")).toBeVisible({ timeout: 15000 });
});
test("canvas applies a template, publishes a stripped layout and undoes it", async ({
  page,
}) => {
  test.skip(!process.env.RELAY_REPLAY, "disposable database only");
  await page.goto("/board");
  const studio = page.locator(".st");
  await studio.getByText("Templates and saved layouts").click();
  await studio.getByRole("button", { name: "Resources", exact: true }).click();
  await studio.getByRole("button", { name: "Replace canvas" }).click();
  await studio.getByRole("button", { name: /Share layout/ }).click();
  await expect(
    studio.locator("code").filter({ hasText: "#layout=" }),
  ).toBeVisible();
  await studio.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(
    studio.getByRole("button", { name: "Redo", exact: true }),
  ).toBeEnabled();
});
test("revoking another session blocks its next authenticated request", async ({
  page,
  browser,
}) => {
  const next = await browser.newContext();
  const result = await next.request.post("/api/login", {
    headers: { Origin: process.env.ORIGIN!, "X-Relay": "1" },
    data: { login: "owner", password: process.env.OWNER_PASSWORD },
  });
  expect(result.ok()).toBeTruthy();
  const current = (
    await (await next.request.get("/api/sessions")).json()
  ).sessions.find((s: { current: boolean }) => s.current);
  expect(
    (
      await page.request.delete("/api/sessions/" + current.key, {
        headers: { Origin: process.env.ORIGIN!, "X-Relay": "1" },
      })
    ).ok(),
  ).toBeTruthy();
  expect((await next.request.get("/api/state")).status()).toBe(401);
  await next.close();
});
test("sign out ends only this session until all devices are confirmed", async ({
  page,
  browser,
}) => {
  expect((await (await page.request.get("/health")).json()).demo).toBe(true);
  const headers = { Origin: process.env.ORIGIN!, "X-Relay": "1" };
  const data = {
    login: "sessions-" + crypto.randomUUID(),
    password: crypto.randomUUID(),
  };
  const member = await page.request.post("/api/admin/members", {
    headers,
    data: { ...data, role: "viewer" },
  });
  expect(member.ok()).toBe(true);
  const first = await browser.newContext(),
    second = await browser.newContext();
  const login = async (ctx: BrowserContext) => {
    const r = await ctx.request.post("/api/login", { headers, data });
    expect(r.status()).toBe(200);
  };
  const status = async (ctx: BrowserContext) =>
    (await ctx.request.get("/api/state")).status();
  try {
    await login(first);
    await login(second);
    const tab = await first.newPage();
    const button = (name: string) =>
      tab.getByRole("button", { name, exact: true });
    const original = await first.cookies();
    await tab.goto("/operations/security");
    await button("Sign out").click();
    await expect(tab.getByLabel("Username", { exact: true })).toBeVisible();
    expect((await first.cookies()).some((c) => c.name === "relay")).toBe(false);
    await first.addCookies(original);
    expect(await status(first)).toBe(401);
    expect(await status(second)).toBe(200);

    await login(first);
    const fresh = await first.cookies();
    await tab.goto("/operations/security");
    await button("Sign out of all devices").click();
    await button("Cancel").click();
    expect(await status(first)).toBe(200);
    expect(await status(second)).toBe(200);
    await button("Sign out of all devices").click();
    await button("Confirm sign out").click();
    await expect(tab.getByLabel("Username", { exact: true })).toBeVisible();
    await first.addCookies(fresh);
    expect(await status(first)).toBe(401);
    expect(await status(second)).toBe(401);
    expect(await status(page.context())).toBe(200);
  } finally {
    await first.close();
    await second.close();
    await page.request.post("/api/admin/members/" + data.login, {
      headers,
      data: { action: "access", active: false },
    });
  }
});
test("disposable second factor enrollment and replay check", async ({
  page,
}) => {
  test.skip(!process.env.RELAY_REPLAY, "disposable database only");
  const { TOTP } = await import("otpauth");
  const ctx = page.context();
  const login = "otp-" + crypto.randomUUID(),
    password = crypto.randomUUID();
  const post = (path: string, data: object) =>
    ctx.request.post("/api/" + path, {
      headers: { Origin: process.env.ORIGIN!, "X-Relay": "1" },
      data: { password, ...data },
    });
  expect((await post("admin/members", { login, role: "viewer" })).ok()).toBe(
    true,
  );
  await ctx.clearCookies();
  expect((await post("login", { login })).ok()).toBeTruthy();
  const start = await post("factor", { action: "start", code: "" });
  expect(start.status()).toBe(200);
  const { secret } = await start.json();
  const otp = new TOTP({ secret });
  expect(
    (
      await post("factor", {
        action: "enable",
        code: otp.generate({ timestamp: Date.now() - 30000 }),
      })
    ).status(),
  ).toBe(200);
  await ctx.clearCookies();
  expect(
    (await (await post("login", { login })).json()).needsCode,
  ).toBeTruthy();
  const code = otp.generate();
  expect((await post("login", { login, code })).ok()).toBeTruthy();
  expect((await post("login", { login, code })).status()).toBe(401);
});
test("mobile keeps only anonymous samples when offline", async ({ page }) => {
  test.skip(!process.env.RELAY_REPLAY, "recorded samples required");
  const frames = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/ops/frames") &&
      response.request().postDataJSON().key === "capture",
  );
  await page.goto("/operations/mobile");
  const fleet: { device: string; frames: Sample[] }[] = await (
    await frames
  ).json();
  expect(fleet).toHaveLength(3);
  await page.getByRole("button", { name: "Save offline" }).click();
  await expect(page.getByText("Saved on this device")).toBeVisible();
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("relay.mobile")!),
  );
  expect(saved).toEqual({
    fa: false,
    rows: fleet.map(({ frames }, i) => {
      const sample = frames.at(-1)!;
      return {
        n: i + 1,
        at: frameTime(sample),
        cpu: sample.values.cpu,
        memory: sample.values.memory,
      };
    }),
  });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.context().setOffline(true);
  try {
    await page.goto("/network");
    await expect(page.locator("article")).toHaveCount(fleet.length);
    for (const { device } of fleet)
      await expect(page.locator("body")).not.toContainText(device);
    await page.getByRole("button", { name: "Erase copy" }).click();
    await expect(page.locator("article")).toHaveCount(0);
    expect(
      await page.evaluate(() => localStorage.getItem("relay.mobile")),
    ).toBeNull();
  } finally {
    await page.context().setOffline(false);
  }
});
test("organization admin sees only its branded workspace", async ({
  page,
  browser,
}) => {
  test.skip(!process.env.RELAY_REPLAY, "disposable database only");
  await page.goto("/operations/organizations");
  const form = page.locator(".ops form"),
    admin = "qa" + Date.now(),
    password = admin + "-scoped-QA";
  await form.getByLabel("Organization name").fill("QA workspace");
  await form.getByLabel("Organization domain").fill(admin + ".example.org");
  await form.getByLabel("Administrator login").fill(admin);
  await form.getByLabel(/Initial password/).fill(password);
  await form.getByRole("button", { name: "Create organization" }).click();
  await expect(
    page.locator(".ops h3").filter({ hasText: "QA workspace" }),
  ).toBeVisible();
  const tenant = await browser.newContext();
  try {
    const auth = await tenant.request.post("/api/login", {
      headers: { origin: process.env.ORIGIN!, "x-relay": "1" },
      data: { login: admin, password },
    });
    expect(auth.ok()).toBeTruthy();
    const state = await (await tenant.request.get("/api/state")).json();
    expect(state.organization.name).toBe("QA workspace");
    expect(
      state.profiles.some((p: { key: string }) => p.key === "capture"),
    ).toBe(false);
    expect((await tenant.request.get("/api/organizations")).status()).toBe(403);
  } finally {
    await tenant.close();
  }
});
test("recorded fleet operations pages render without script errors", async ({
  page,
}) => {
  test.skip(!process.env.RELAY_REPLAY, "recorded data only");
  test.setTimeout(80000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const tab of [
    "system",
    "logs",
    "inbox",
    "security",
    "memory",
    "inspector",
    "brief",
    "timeline",
    "team",
    "learning",
    "twin",
  ]) {
    await page.goto("/operations/" + tab);
    await expect(page.locator(".ops nav [aria-current=page]")).toHaveCount(1);
    if (tab === "twin")
      await expect(page.getByLabel("Scenario JSON")).toBeVisible();
  }
  expect(errors).toEqual([]);
});
test("the tool directory remembers pins and view, and supports keyboard search", async ({
  page,
}) => {
  await page.goto("/operations");
  const home = page.locator(".op-home");
  const tools = home.locator("[data-tool]");
  await home
    .getByRole("button", { name: "Pin Device explorer", exact: true })
    .click();
  await home.getByRole("button", { name: "List view" }).click();
  await page.reload();
  await expect(home.locator(".op-directory")).toHaveAttribute(
    "data-view",
    "list",
  );
  await home.getByRole("button", { name: /^Pinned/ }).click();
  await expect(tools).toHaveCount(1);
  await expect(tools).toHaveAttribute("data-tool", "explorer");
  await home.getByRole("button", { name: "Unpin Device explorer" }).click();
  await home.getByRole("button", { name: "Show all tools" }).click();
  const input = home.getByRole("textbox");
  await input.blur();
  await page.keyboard.press("/");
  await expect(input).toBeFocused();
  await expect(input).toHaveCSS("outline-style", "none");
  await input.fill("no-results-here");
  await expect(tools).toHaveCount(0);
  await input.press("Escape");
  await expect(tools).toHaveCount(25);
  await input.fill("digital twin");
  await input.press("Enter");
  await expect(page).toHaveURL(/\/operations\/twin$/);
  await expect(page.locator(".ops nav [aria-current=page]")).toHaveText(
    "Digital twin",
  );
});

test("operations stay within the mobile viewport in Persian", async ({
  page,
}) => {
  test.setTimeout(60000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/operations");
  await page.getByRole("button", { name: "فارسی", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.setViewportSize({ width: 375, height: 812 });
  const home = page.locator(".op-home");
  await home.getByRole("textbox").fill("شبكه");
  await expect(home.locator('[data-tool="explorer"]')).toBeVisible();
  await home.getByRole("textbox").clear();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const id of [
    "explorer",
    "topology",
    "quality",
    "timeline",
    "twin",
    "incident",
    "logs",
    "inspector",
    "team",
    "memory",
    "learning",
    "brief",
    "inbox",
    "mobile",
    "setup",
    "system",
    "security",
    "vault",
    "organizations",
  ]) {
    await home.locator(`[data-tool="${id}"]`).click();
    const desk = page.locator(".op-detail");
    await expect(desk).toHaveAttribute("data-op", id);
    await expect(desk.locator("nav [aria-current=page]")).toHaveCount(1);
    await expect(desk.locator(".op-content")).toBeVisible();
    expect(
      await desk.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      id,
    ).toBe(true);
    await desk
      .getByRole("button", { name: "همهٔ ابزارها", exact: true })
      .click();
  }
  expect(errors).toEqual([]);
});

test("all tools are reachable from overview and network history", async ({
  page,
}) => {
  const links = page.locator(".op-directory [data-tool]");
  for (const path of ["/dashboard", "/network"]) {
    await page.goto(path);
    await page.getByRole("button", { name: "All tools", exact: true }).click();
    await expect(links).toHaveCount(25);
    expect(
      await links.evaluateAll(
        (items) =>
          new Set(items.map((item) => item.getAttribute("data-tool"))).size,
      ),
    ).toBe(25);
  }
  for (const [id, label] of [
    ["telegram", "Telegram Bot"],
    ["api", "Relay API"],
  ]) {
    await page.locator('[data-tool="' + id + '"]').click();
    await expect(
      page.getByRole("combobox", { name: "Integration", exact: true }),
    ).toContainText(label);
    await page.goBack();
  }
  await page.locator('[data-tool="workflows"]').click();
  await expect(page.locator("details.wf")).toHaveJSProperty("open", true);
  await page.goBack();
  await page.locator('[data-tool="vault"]').click();
  await expect(page.getByText("scripts/vault.sh status")).toBeVisible();
  await page.getByRole("button", { name: "All tools", exact: true }).click();
  await page.getByRole("button", { name: "فارسی", exact: true }).click();
  await expect(page.locator('[data-tool="explorer"]')).toContainText(
    "مرور دستگاه‌ها",
  );
  await page.goto("/network");
  await page.getByRole("button", { name: "همهٔ ابزارها", exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(links).toHaveCount(25);
  expect(
    await page
      .locator(".op-directory")
      .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  ).toBe(true);
});
