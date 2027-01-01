import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/pulse/*", (r) =>
    r.fulfill({ json: { enabled: true } }),
  );
  await page.addInitScript(() => {
    class Feed {
      onmessage?: (event: MessageEvent) => void;
      active = false;
      constructor(url: string) {
        const params = new URL(url, location.href).searchParams;
        if (!params.getAll("channel").includes("logs")) return;
        this.active = true;
        const root = document.documentElement.dataset;
        root.opened = String(Number(root.opened ?? 0) + 1);
        const frames = params.getAll("device").map((device, i) => ({
          channel: "logs",
          device,
          at: 4000,
          logs: [
            { key: "a", at: null, topic: "other", level: "debug", summary: "" },
            {
              key: "b",
              at: 1000 + 1000 * i,
              topic: "dhcp",
              level: i ? "warning" : "info",
              summary: "private lease " + "x".repeat(255),
            },
          ],
        }));
        const send = () =>
          this.onmessage?.(
            new MessageEvent("message", { data: JSON.stringify(frames) }),
          );
        queueMicrotask(send);
        window.addEventListener(
          "test-fault",
          () => {
            const { device, channel } = frames[0];
            this.onmessage?.(
              new MessageEvent("message", {
                data: JSON.stringify([
                  { device, channel, at: 5000, fault: true },
                  frames[1],
                ]),
              }),
            );
          },
          { once: true },
        );
        window.addEventListener(
          "test-log",
          (event) => {
            const count = event instanceof CustomEvent ? event.detail : 1;
            for (let i = 0; i < count; i++)
              frames[0].logs.push({
                key: "c" + i,
                at: 3000 + i,
                topic: "routing",
                level: "error",
                summary: "new event",
              });
            send();
          },
          { once: true },
        );
      }
      close() {
        if (!this.active) return;
        this.active = false;
        const root = document.documentElement.dataset;
        root.closed = String(Number(root.closed ?? 0) + 1);
      }
    }
    Object.defineProperty(window, "EventSource", { value: Feed });
  });
  await page.goto("/live");
  const password = page.locator("input[type=password]");
  await password.fill(process.env.OWNER_PASSWORD!);
  await password.press("Enter");
  await page.getByRole("button", { name: "Logs", exact: true }).click();
});

test("a router fault keeps the last logs marked stale until recovery", async ({
  page,
}) => {
  const events = page.locator(".log-feed button");
  const tracks = page.locator(".log-tracks");
  await expect(events).toHaveCount(4);
  await page.evaluate(() => window.dispatchEvent(new Event("test-fault")));
  await expect(tracks).toContainText("Last update");
  await expect(events).toHaveCount(4);
  await page.evaluate(() => window.dispatchEvent(new Event("test-log")));
  await expect(events).toHaveCount(5);
  await expect(tracks).not.toContainText("Last update");
});

test("manual pause survives reload while leaving a running view only suspends it", async ({
  page,
}) => {
  const action = (name: string) =>
    page.locator(".pl-center").getByRole("button", { name, exact: true });
  const events = page.locator(".log-feed button");
  const root = page.locator("html");
  const visibility = (hidden: boolean) =>
    page.evaluate((hidden) => {
      Object.defineProperty(document, "hidden", {
        configurable: true,
        value: hidden,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
  await expect(events).toHaveCount(4);
  await action("Pause").click();
  await expect(root).toHaveAttribute("data-closed", "1");
  await page.reload();
  await expect(action("Resume")).toBeVisible();
  await expect(events).toHaveCount(4);
  await visibility(true);
  await visibility(false);
  await action("Overview").click();
  await action("Logs").click();
  await expect(events).toHaveCount(4);
  await expect(root).not.toHaveAttribute("data-opened");
  expect(
    await page.evaluate(() => JSON.stringify([localStorage, sessionStorage])),
  ).not.toContain("private lease");
  await action("Resume").click();
  await expect(root).toHaveAttribute("data-opened", "1");
  await visibility(true);
  await expect(root).toHaveAttribute("data-closed", "1");
  await expect(events).toHaveCount(4);
  await visibility(false);
  await expect(root).toHaveAttribute("data-opened", "2");
  await action("Overview").click();
  await expect(root).toHaveAttribute("data-closed", "2");
  await action("Logs").click();
  await expect(root).toHaveAttribute("data-opened", "3");
  await page.reload();
  await expect(action("Pause")).toBeVisible();
  await expect(root).toHaveAttribute("data-opened", "1");
});

test("log timeline is scoped, freezes on inspection and drafts counts only", async ({
  page,
}) => {
  const events = page.locator(".log-feed button");
  await expect(events).toHaveCount(4);
  await expect(events.first()).toContainText("warning");
  await expect(events.last()).toContainText("Message unavailable");
  await events.first().press("Enter");
  await expect(page.locator(".log-strip [data-cursor]")).toHaveCount(2);
  await page.evaluate(() => window.dispatchEvent(new Event("test-log")));
  await expect(page.locator(".log-hold")).toHaveText("Follow");
  await expect(events).toHaveCount(4);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await events.first().evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  ).toBe(true);
  await page.locator(".log-hold").click();
  await expect(page.locator(".log-strip [data-cursor]")).toHaveCount(0);
  await expect(events.first()).toContainText("new event");
  await page.getByRole("combobox", { name: "Severity" }).click();
  await page.getByRole("option", { name: "warning" }).click();
  await expect(events).toHaveCount(1);
  await page
    .locator(".log-tools")
    .getByRole("button", { name: "Clear" })
    .click();
  await page.locator(".log-tracks button").first().click();
  await expect(events).toHaveCount(3);
  await page.getByRole("searchbox").fill("absent");
  await expect(page.getByText("No matching events")).toBeVisible();
  await page.getByRole("searchbox").fill("lease");
  await expect(events).toHaveCount(1);
  await page.getByRole("button", { name: "Draft analysis" }).click();
  const composer = page.locator(".conversation textarea");
  await expect(composer).toHaveValue(/info · dhcp × 1/);
  await expect(composer).not.toHaveValue(/private|lease|warning|routing/);
});

test("Shift-click selects and clears visible ranges across routers in either direction", async ({
  page,
}) => {
  const boxes = page.locator(".log-feed .ui-chkc__control");
  const selected = page.locator(".log-feed input:checked");
  const shift = { modifiers: ["Shift" as const] };
  await expect(boxes).toHaveCount(4);
  await page.evaluate(() => window.dispatchEvent(new Event("test-log")));
  await expect(boxes).toHaveCount(5);
  await boxes.first().click();
  await boxes.nth(2).click(shift);
  await expect(selected).toHaveCount(3);
  await expect(page.locator(".log-hold")).toHaveText("Follow");
  await boxes.nth(2).click();
  await boxes.first().click(shift);
  await expect(selected).toHaveCount(0);
  await boxes.nth(2).click();
  await page.locator(".log-tracks button").first().click();
  await boxes.first().click(shift);
  await page.locator(".log-tracks button").first().click();
  await expect(selected).toHaveCount(2);
  await expect(boxes.nth(1).locator("input")).not.toBeChecked();
});

test("an oversized Shift range leaves the selection intact", async ({
  page,
}) => {
  const boxes = page.locator(".log-feed .ui-chkc__control");
  await expect(boxes).toHaveCount(4);
  await page.evaluate(() =>
    window.dispatchEvent(new CustomEvent("test-log", { detail: 49 })),
  );
  await expect(boxes).toHaveCount(53);
  await boxes.first().click();
  await boxes.nth(48).click({ modifiers: ["Shift"] });
  await expect(page.locator(".logbook [role=alert]")).toContainText("48");
  await expect(page.locator(".log-feed input:checked")).toHaveCount(1);
  await boxes.nth(47).click({ modifiers: ["Shift"] });
  await expect(page.locator(".log-feed input:checked")).toHaveCount(48);
  await expect(page.locator(".logbook [role=alert]")).toHaveCount(0);
});

test("analysis keeps selected logs across filters and watches only the chosen routers", async ({
  page,
}) => {
  const requests: Record<string, unknown>[] = [];
  await page.route("**/api/log-reports/*", async (route) => {
    if (route.request().method() === "POST") {
      requests.push(route.request().postDataJSON());
      await route.fulfill({ status: 202, json: { key: "test" } });
      return;
    }
    await route.fulfill({
      json: [
        {
          key: "test",
          devices: ["lab-edge", "lab-west"],
          counts: [1, 1],
          gaps: [],
          model: "relay-lab",
          start: 100,
          end: 100,
          minutes: 0,
          status: "done",
          text: "**Correlated events**",
        },
      ],
    });
  });
  const events = page.getByRole("checkbox", { name: /Select log/ });
  await expect(events).toHaveCount(4);
  await expect(events.last()).toBeDisabled();
  await events.first().check({ force: true });
  await page.locator(".log-tracks button").first().click();
  await events.first().check({ force: true });
  await page.getByRole("button", { name: "AI analysis", exact: true }).click();
  await expect(page.locator(".la-selection p")).toHaveCount(2);
  await page.getByRole("button", { name: "Deselect event 2" }).click();
  await expect(events.first()).not.toBeChecked();
  await events.first().check({ force: true });
  await page.getByLabel("Analysis focus").fill("Why?");
  await page.getByRole("button", { name: "Analyze selection" }).click();
  await expect(page.locator(".la-result strong")).toHaveText(
    "Correlated events",
  );
  await page.getByRole("button", { name: "Full report" }).click();
  await expect(page.locator(".la-result")).toHaveAttribute("data-full", "true");
  expect(requests[0]).toMatchObject({
    model: "relay-lab",
    question: "Why?",
    minutes: 0,
    devices: ["lab-west", "lab-edge"],
    selected: [
      { device: "lab-west", level: "warning" },
      { device: "lab-edge", level: "info" },
    ],
  });
  await page.getByRole("button", { name: "Start watch" }).click();
  await expect.poll(() => requests.length).toBe(2);
  expect(requests[1]).toMatchObject({
    minutes: 60,
    devices: ["lab-edge"],
    selected: [],
  });
});

test("an active watch shows progress and incomplete coverage separately on mobile", async ({
  page,
}) => {
  const now = Date.now();
  await page.route("**/api/log-reports/*", (route) =>
    route.fulfill({
      json: [
        {
          key: "watch",
          devices: ["lab-edge", "lab-west"],
          counts: [42, 0],
          gaps: ["lab-west"],
          model: "relay-lab",
          start: now - 1_800_000,
          end: now + 1_800_000,
          minutes: 60,
          status: "collecting",
        },
      ],
    }),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.getByRole("button", { name: "AI analysis", exact: true }).click();
  await expect(
    page.getByRole("progressbar", { name: "Watch progress" }),
  ).toHaveAttribute("aria-valuenow", "50");
  await expect(page.locator(".la-watch .la-gap")).toContainText("lab-west");
  await expect(page.locator(".la-clock")).toContainText("42");
  await expect(page.getByRole("button", { name: "Start watch" })).toHaveCount(
    0,
  );
  expect(
    await page
      .locator(".la")
      .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  ).toBe(true);
});
