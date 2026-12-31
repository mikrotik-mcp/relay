import { expect, test } from "@playwright/test";

test("client filters and queue reads distinguish identical IPs on different routers", async ({
  page,
}) => {
  const reads: string[] = [];
  await page.route("**/api/pulse/*", (route) =>
    route.fulfill({ json: { enabled: true } }),
  );
  await page.route("**/api/pulse/*/client?*", (route) => {
    const params = new URL(route.request().url()).searchParams;
    reads.push(params.get("device")!);
    return route.fulfill({
      json: {
        source: reads.length === 1 ? "queue" : "none",
        rxBitsPerSec: 0,
        txBitsPerSec: 5000,
      },
    });
  });
  await page.addInitScript(() => {
    class Feed {
      onmessage?: (e: MessageEvent) => void;
      constructor(url: string) {
        const frames = new URL(url, location.href).searchParams
          .getAll("device")
          .map((device, i) => ({
            device,
            channel: "clients",
            at: Date.now(),
            clients: [
              {
                host: i ? "Backup" : "long".repeat(60),
                ip: "192.0.2.1",
                status: i ? "stale" : "bound",
              },
            ],
          }));
        queueMicrotask(() =>
          this.onmessage?.(
            new MessageEvent("message", { data: JSON.stringify(frames) }),
          ),
        );
      }
      close() {}
    }
    Object.defineProperty(window, "EventSource", { value: Feed });
  });
  await page.goto("/live");
  const password = page.locator("input[type=password]");
  await password.fill(process.env.OWNER_PASSWORD!);
  await password.press("Enter");
  await page.getByRole("button", { name: "Clients", exact: true }).click();
  const rows = page.locator(".lc-item>button");
  await expect(rows).toHaveCount(2);
  const names = await page.locator(".lc-router").allTextContents();
  expect(reads).toEqual([]);
  await rows.first().press("Enter");
  await expect(page.locator(".lc-queue")).toContainText("0 bit/s");
  await expect(rows.last()).toHaveAttribute("aria-expanded", "false");
  await rows.last().click();
  await expect(page.locator(".lc-queue").last()).toContainText(
    "No existing queue rate",
  );
  expect(reads.slice(0, 2)).toEqual(names);
  await page.setViewportSize({ width: 390, height: 844 });
  const side = page.locator(".lc-side");
  expect(
    await side.evaluate(
      (el) =>
        el.getBoundingClientRect().bottom <=
        el.nextElementSibling!.getBoundingClientRect().top,
    ),
  ).toBe(true);
  expect(
    await rows.evaluateAll((items) =>
      items.every(
        (row) =>
          row.scrollWidth <= row.clientWidth + 1 &&
          row.scrollHeight <= row.clientHeight + 1,
      ),
    ),
  ).toBe(true);
  await page.locator(".lc-key").getByRole("button", { name: /stale/ }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("Backup");
  await page.getByRole("searchbox").fill("missing");
  await expect(page.getByText("No matching clients")).toBeVisible();
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await page.locator(".lc-sources button").first().click();
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText(names[0]);
});
