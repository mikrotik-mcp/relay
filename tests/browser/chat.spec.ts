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
  await page.addInitScript(() =>
    localStorage.setItem(
      "relay:owner:speech",
      JSON.stringify({ engine: "demo", mode: "chat", lang: "en" }),
    ),
  );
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
test("voice allows short frame bursts and rejects sustained flooding", async ({
  page,
}) => {
  await page.goto("/chat");
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  await page.locator(".kit-open").waitFor();
  const result = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const ws = new WebSocket(
          location.origin.replace(/^http/, "ws") + "/api/voice/en",
        );
        let partial = false;
        ws.onmessage = (event) => {
          const data = JSON.parse(event.data);
          if (data.ready)
            for (let i = 0; i < 5; i++) ws.send(new Int16Array(3200));
          if (data.partial) {
            partial = true;
            for (let i = 0; i < 24; i++) ws.send(new Int16Array(3200));
          }
        };
        ws.onclose = (e) => resolve({ partial, code: e.code });
      }),
  );
  expect(result).toEqual({ partial: true, code: 1008 });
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
  // Hold the first stream before text arrives, then reconnect on refresh.
  await page.route("**/api/runs/*/events", (route) =>
    route.fulfill({
      contentType: "text/event-stream",
      body: 'data: {"type":"phase","phase":"reasoning-start"}\n\ndata: {"type":"text","output":"  "}\n\n',
    }),
  );
  await page.goto("/chat");
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  await page.locator("textarea").fill("CPU lab-edge");
  await page.locator("textarea").press("Enter");
  await page.waitForURL(/chat\/[a-f0-9-]+/);
  const thinking = page.locator(".live-thinking");
  await expect(thinking.locator("button").first()).toContainText(
    "Analyzing the request",
  );
  await expect(page.locator(".answer")).toHaveCount(0);
  await thinking.locator("button").first().click();
  await expect(thinking.locator("button").first()).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  await page.unroute("**/api/runs/*/events");
  await page.reload();
  await expect(page.locator(".answer")).toContainText("17%");
  await expect(thinking).toHaveCount(0);
  await expect(page.locator(".thread > article").last()).toHaveCSS(
    "margin-bottom",
    "0px",
  );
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
  await page.getByRole("button", { name: "Monitor Safe Mode" }).click();
  await expect(page.getByText(/Periodic checks/)).toBeVisible();
  await page.getByRole("button", { name: "Stop monitoring" }).click();
  await page.getByRole("button", { name: "Usage", exact: true }).click();
  await expect(page.getByText(/Requests this month/)).toBeVisible();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Workspace", exact: true }).click();
  await expect(page.getByText("Workspace policy")).toBeVisible();
  await page.getByRole("button", { name: /Agents & schedules/ }).click();
  await page.getByLabel("Agent name").fill("Test report");
  await page.getByLabel("Report instructions").fill("CPU lab-edge");
  await page.getByRole("button", { name: "Publish agent" }).click();
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  await expect(page.getByRole("button", { name: "Activate" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("a denied microphone leaves text chat usable", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException("Denied", "NotAllowedError");
    };
  });
  await page.goto("/chat");
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  page.on("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Voice", exact: true }).click();
  await expect(
    page.getByText("Microphone unavailable. Use text."),
  ).toBeVisible();
  await expect(page.locator("textarea")).toBeEditable();
});
test("exclusive change preview, reload, preparation and rollback", async ({
  page,
}) => {
  await page.goto("/chat");
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  await page.getByRole("button", { name: "Devices", exact: true }).click();
  await page.getByRole("button", { name: "Changes", exact: true }).click();
  await page
    .getByRole("button", { name: "lab-edge", exact: true })
    .first()
    .click();
  await page.getByLabel("lab-edge · New identity").fill("edge-temporary");
  const reason = "QA-" + Date.now();
  await page.getByLabel("Audit reason").fill(reason);
  await page.getByRole("button", { name: "Review plan" }).click();
  await expect(page.getByText("review · " + reason)).toBeVisible();
  await page.reload();
  await page
    .getByRole("button", { name: "Approve temporary changes" })
    .first()
    .click();
  await expect(page.getByText("prepared · " + reason)).toBeVisible();
  await page
    .getByRole("button", { name: "Roll back", exact: true })
    .first()
    .click();
  await expect(page.getByText("rolled_back · " + reason)).toBeVisible();
});
test("spoken yes and a duplicate final transcript cannot approve a mutation", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "relay:owner:speech",
      JSON.stringify({ engine: "demo", mode: "chat", lang: "en" }),
    ),
  );
  let speak: ((msg: object) => void) | undefined;
  await page.routeWebSocket("**/api/voice/en", (socket) => {
    speak = (msg) => socket.send(JSON.stringify(msg));
    speak({ ready: true, session: crypto.randomUUID() });
  });
  await page.addInitScript(() => {
    let stopped = 0;
    Object.defineProperty(window, "speechSynthesis", {
      value: {
        speaking: false,
        getVoices: () => [],
        cancel: () => {
          document.documentElement.dataset.stops = String(++stopped);
        },
      },
    });
  });
  await page.goto("/chat");
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  page.on("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Read only" }).click();
  await page.getByRole("button", { name: "Voice", exact: true }).click();
  await expect(page.getByText("Listening…")).toBeVisible();
  const message = {
    text: "rename lab-edge to voice-review",
    utterance: crypto.randomUUID(),
  };
  speak!(message);
  speak!(message);
  await expect(page.locator(".plan")).toContainText("proposed");
  const before = Number(await page.locator("html").getAttribute("data-stops"));
  speak!({ partial: "y" });
  await expect
    .poll(async () =>
      Number(await page.locator("html").getAttribute("data-stops")),
    )
    .toBeGreaterThan(before);
  speak!({ text: "yes", utterance: crypto.randomUUID() });
  await expect(
    page.getByRole("button", { name: "Inspect run", exact: true }),
  ).toHaveCount(2);
  await expect(page.locator(".answer")).toContainText("Hello! How can I help?");
  await expect(page.locator(".plan")).toContainText("proposed");
  await page.getByRole("button", { name: "End voice" }).click();
});

test("network context follows the selected router and exits change mode", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1400, height: 840 });
  await page.goto("/chat");
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  const toggle = page.getByRole("button", { name: "Network context" });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  const context = page.getByRole("region", { name: "Network context" });
  await expect(
    context.getByRole("button", { name: "lab-edge" }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.locator("textarea").fill("CPU lab-edge");
  await page.locator("textarea").press("Enter");
  const cpu = context.getByRole("img", { name: "CPU 17%" });
  await expect(cpu.locator(".gauge")).toBeVisible();
  await expect(context.locator(".resource-memory")).toContainText("75.0%");
  await context.getByRole("button", { name: "Maximize panel" }).click();
  await expect(page.locator("textarea")).toBeHidden();
  await context.getByRole("button", { name: "Restore panel" }).click();
  await expect(page.locator("textarea")).toBeVisible();
  await page.getByRole("button", { name: "Read only" }).click();
  await context.getByRole("button", { name: "lab-west" }).click();
  await expect(page.getByRole("button", { name: "Read only" })).toBeVisible();
  await expect(cpu).toHaveCount(0);
  await context.getByRole("button", { name: "lab-edge" }).click();
  await expect(cpu).toBeVisible();
  await context.getByRole("button", { name: "Close context" }).click();
  await expect(
    page.getByRole("button", { name: "Network context" }),
  ).toBeFocused();

  await page.setViewportSize({ width: 959, height: 1314 });
  await toggle.click();
  const panel = page.getByRole("dialog", { name: "Network context" });
  await expect(panel).toHaveCSS(
    "background-color",
    await page
      .locator("main")
      .evaluate((el) => getComputedStyle(el).backgroundColor),
  );
  await panel.getByRole("button", { name: /Duration/ }).click();
  await expect(panel.locator(".elapsed-detail")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel.locator(".elapsed-detail")).toBeHidden();
  await expect(panel).toBeVisible();
  await page.mouse.click(100, 100);
  await expect(toggle).toBeFocused();
});

test("mobile RTL drawers retain drafts and respect reduced motion", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/chat");
  await page.getByText("فارسی").click();
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  const message = page.locator("textarea");
  await message.fill("پیش‌نویس");
  await expect(page.locator(".welcome h1")).toHaveCSS("animation-name", "none");
  const toggle = page.getByRole("button", { name: "شبکهٔ گفت‌وگو" });
  await toggle.click();
  const panel = page.getByRole("dialog");
  await expect(panel).toBeVisible();
  expect(
    await panel.evaluate(
      (el) =>
        el.scrollWidth <= el.clientWidth &&
        el.getBoundingClientRect().left < 10,
    ),
  ).toBe(true);
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
  await toggle.click();
  await panel.getByRole("button", { name: "lab-west" }).click();
  await expect(panel).toHaveCount(0);
  await expect(message).toHaveValue("پیش‌نویس");
  await page.getByRole("button", { name: "منو", exact: true }).click();
  await page.getByRole("button", { name: "تم", exact: true }).click();
  await expect(page.locator("html")).toHaveClass("dark");
  await page.keyboard.press("Escape");
  await expect(page.locator("aside")).toHaveCount(0);
  await expect(message).toHaveValue("پیش‌نویس");
  expect(
    await page
      .locator(".shell, header, .conversation, .composer")
      .evaluateAll((els) =>
        els.every((el) => el.scrollWidth <= el.clientWidth + 1),
      ),
  ).toBe(true);
});

test("model search finds a late catalog entry and preserves the draft", async ({
  page,
}) => {
  await page.route("**/api/state", async (route) => {
    const response = await route.fetch();
    if (!response.ok()) return route.fulfill({ response });
    const data = await response.json();
    const demo = data.profiles.find((p: { key: string }) => p.key === "demo");
    demo.discovery = {
      listed: true,
      testedAt: new Date(),
      models: [
        ...Array.from({ length: 468 }, (_, i) => "fixture/sample-" + i),
        "google/gemini-4-neon",
      ],
    };
    data.profiles.push({
      ...demo,
      key: "team",
      name: "Team",
      brand: "claude",
      model: "sonnet",
      discovery: undefined,
    });
    await route.fulfill({ response, json: data });
  });
  await page.goto("/chat");
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  await page.locator("textarea").fill("draft");
  const trigger = page.getByRole("button", { name: "Select model" });
  await trigger.click();
  const panel = page.getByRole("dialog", { name: "Select model" });
  const search = panel.locator("input");
  await expect(search).toBeFocused();
  await panel.getByRole("button", { name: "Claude" }).click();
  await expect(page.getByRole("option")).toHaveCount(1);
  await expect(search).toBeFocused();
  await search.press("Enter");
  await expect(trigger).toContainText("sonnet");
  await trigger.click();
  await search.fill("gemini neon");
  await expect(page.getByRole("option")).toHaveCount(1);
  await search.fill("google/gemini-4-neon");
  await expect(page.getByRole("option")).toHaveCount(1);
  await search.press("Enter");
  await expect(page.locator(".model-trigger")).toContainText("gemini-4-neon");
  await trigger.click();
  await expect(panel.locator("[data-current=true]")).toBeInViewport();
  await search.fill("missing-model");
  await expect(panel).toContainText("No models match");
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(page.locator("textarea")).toHaveValue("draft");
});

test("mobile RTL model picker opens above the composer and links to provider settings", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 698 });
  await page.goto("/chat");
  await page.getByText("فارسی").click();
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  const trigger = page.getByRole("button", { name: "انتخاب مدل" });
  await trigger.click();
  const panel = page.getByRole("dialog", { name: "انتخاب مدل" });
  await expect(panel).toBeInViewport({ ratio: 1 });
  await expect(panel).toHaveAttribute("data-side", "top");
  await expect(panel).toHaveAttribute("dir", "rtl");
  await panel.getByLabel("افزودن ارائه‌دهنده").click();
  await expect(page).toHaveURL(/settings\/providers$/);
  await expect(panel).toHaveCount(0);
});

test("kit field dialogs, bidirectional composition and tool history work in Persian", async ({
  page,
}) => {
  await page.goto("/chat");
  await page.getByText("فارسی").click();
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  await page.getByRole("button", { name: "پوشه", exact: true }).click();
  await expect(page.locator(".field-dialog .relay-field input")).toBeFocused();
  await page.keyboard.press("Escape");
  const input = page.locator("textarea");
  await input.fill("CPU lab-edge");
  await expect(input).toHaveCSS("direction", "ltr");
  await input.fill("مصرف CPU روتر lab-edge چقدره؟");
  await expect(input).toHaveCSS("direction", "rtl");
  await input.press("Enter");
  await expect(page.locator(".answer")).toContainText("17%");
  await page.reload();
  const details = page.locator(".trace button").first();
  await expect(details).toHaveAttribute("aria-expanded", "false");
  await details.click();
  const tool = page.locator(".trace .result");
  await expect(tool).toHaveAttribute("data-state", "success");
  await tool.locator("button").first().click();
  await expect(tool.locator("pre")).toContainText("CPU 17%");
  await expect(tool.locator("pre")).toHaveCSS("direction", "ltr");
  expect(
    await page.evaluate(() =>
      Array.from(document.fonts).some(
        (f) => f.family === "Estedad" && f.status === "loaded",
      ),
    ),
  ).toBe(true);
});

test("streamed proposal can be rejected without a write", async ({ page }) => {
  await page.goto("/chat");
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  await page.getByRole("button", { name: "Read only" }).click();
  await page.locator("textarea").fill("rename lab-edge to rejected-preview");
  await page.locator("textarea").press("Enter");
  const card = page.locator(".plan.approval");
  await expect(card).toHaveAttribute("data-state", "pending");
  await expect(card.locator(".identity-diff bdi").last()).toHaveText(
    "rejected-preview",
  );
  await expect(card.getByText("Always allow")).toHaveCount(0);
  await card.getByRole("button", { name: "Reject", exact: true }).click();
  await expect(card).toHaveAttribute("data-state", "denied");
  await page.reload();
  await expect(card).toHaveAttribute("data-state", "denied");
});

test("conversation previews, the navigation rail and the history toggle keep the active chat", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1125, height: 820 });
  await page.goto("/chat");
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  const input = "CPU lab-edge " + Date.now();
  await page.locator("textarea").fill(input);
  await page.locator("textarea").press("Enter");
  await expect(page.locator(".answer")).toContainText("17%");
  const active = page.locator('aside [role="treeitem"][aria-selected="true"]');
  await expect(active.locator(".preview")).toHaveText(input);
  await expect(active.locator(".peer")).toHaveAttribute(
    "src",
    (await page.locator("header .peer").getAttribute("src")) as string,
  );
  await expect(active.locator(".peer")).toHaveJSProperty("naturalWidth", 192);
  await expect(active.locator("mochi-bot")).toHaveAttribute(
    "render-style",
    "plush",
  );
  await expect(page.locator("mochi-bot")).toHaveCount(1);
  await page.getByRole("button", { name: "Hide sidebar" }).click();
  await expect(page.locator("aside")).toHaveCount(0);
  const rail = page.getByRole("navigation", { name: "Workspace" });
  await rail.getByRole("button", { name: "Settings" }).click();
  await expect(page.locator(".settings")).toBeVisible();
  await rail.getByRole("button", { name: "Chat", exact: true }).click();
  await expect(page.locator(".question")).toContainText(input);
  await page.keyboard.press("ControlOrMeta+k");
  await expect(page.locator("aside input")).toBeFocused();
  await active.hover();
  await active.getByRole("button").click();
  await page
    .locator(".conversation-actions")
    .getByRole("button", { name: "Manage chat" })
    .click();
  await expect(page.locator(".manage-chat")).toBeVisible();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(active.locator(".preview")).toHaveText(input);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect(active.locator(".peer")).toBeVisible();
  await expect(page.locator("mochi-bot")).toHaveCount(0);
});
