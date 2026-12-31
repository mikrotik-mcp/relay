import { test, expect } from "@playwright/test";

test("MCP timeline playback stays local and reveals an incident close only when reached", async ({
  page,
}) => {
  await page.route("**/api/subscriptions/**", (r) =>
    r.fulfill({
      contentType: "text/event-stream",
      body: 'event: ended\ndata: {"unsupported":true}\n\n',
    }),
  );
  await page.goto("/live");
  const password = page.locator("input[type=password]");
  await password.fill(process.env.OWNER_PASSWORD!);
  await password.press("Enter");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("MCP subscriptions").click();
  const panel = page.getByRole("region", { name: "MCP subscriptions" });
  await expect(panel.getByText("Subscriptions unavailable")).toBeVisible();
  const data = {
    timestamp: "2026-01-01T10:00:00Z",
    revision: 3,
    dropped: 0,
    events: [
      { kind: "tool", tool: "reviewed_change", risk: "WRITE", ok: true },
      { kind: "reachability", state: "offline" },
      { kind: "reachability", state: "online" },
    ].map((e, i) => ({
      ...e,
      sequence: i + 1,
      device: "lab-edge",
      at: i * 1000,
    })),
    incidents: [
      {
        device: "lab-edge",
        signal: "reachability",
        openedBy: 2,
        closedBy: 3,
        durationMs: 1000,
        precedingChange: {
          sequence: 1,
          elapsedMs: 1000,
          tool: "reviewed_change",
        },
      },
    ],
  };
  const open = (body: unknown) =>
    panel
      .locator("input[type=file]")
      .setInputFiles({
        name: "timeline.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(body)),
      });
  await open({});
  await expect(panel.getByRole("alert")).toBeVisible();
  await open(data);
  await expect(panel.getByText("Local recording")).toBeVisible();
  await expect(
    panel.getByText("Cause unconfirmed", { exact: false }),
  ).toBeVisible();
  await button("Previous event").click();
  await expect(panel.getByText("No close observed")).toBeVisible();
  await panel.getByRole("button", { name: /Earlier change/ }).click();
  await expect(panel.getByText("No close observed")).toHaveCount(0);
  await panel.getByRole("button", { name: "Replay", exact: true }).click();
  await expect(panel.getByRole("slider")).toHaveValue("2");
  const download = page.waitForEvent("download");
  await button("Save timeline").click();
  expect((await download).suggestedFilename()).toBe("timeline.json");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await panel.evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
});
