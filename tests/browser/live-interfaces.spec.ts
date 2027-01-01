import { expect, test } from "@playwright/test";

test("live interface filters and chart selection stay local to each router", async ({
  page,
}) => {
  await page.route("**/api/pulse/*", (route) =>
    route.fulfill({ json: { enabled: true } }),
  );
  await page.addInitScript(() => {
    class Feed extends EventTarget {
      onmessage?: (event: MessageEvent) => void;
      constructor(url: string) {
        super();
        const frames = new URL(url, location.href).searchParams
          .getAll("device")
          .map((device) => ({
            device,
            at: Date.now(),
            channel: "interfaces",
            ports: [
              ...Array.from({ length: 32 }, (_, i) => ({
                name: "test-interface-" + i,
                running: true,
                disabled: false,
                rxRate: 1,
                txRate: 1,
              })),
              {
                name: "uplink",
                running: true,
                disabled: false,
                rxRate: 1200000,
                txRate: 300000,
              },
              {
                name: "backup",
                running: false,
                disabled: false,
                rxRate: 0,
                txRate: 0,
              },
              {
                name: "spare",
                running: false,
                disabled: true,
                rxRate: null,
                txRate: null,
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
  await page.getByRole("button", { name: "Interfaces", exact: true }).click();
  const meters = page.locator(".pl-traffic");
  const first = meters.first();
  await expect(first.locator(".pl-link")).toHaveCount(35);
  expect(
    await first
      .locator(".pl-link")
      .evaluateAll((rows) =>
        rows.every((row) => row.scrollHeight <= row.clientHeight + 1),
      ),
  ).toBe(true);
  await first.getByRole("button", { name: "Inactive 2" }).click();
  await expect(first.locator(".pl-link")).toHaveCount(2);
  await expect(first.locator(".pl-link").first()).toContainText("0 bit/s");
  await first.getByRole("searchbox").fill("SPA");
  const row = first.locator(".pl-link");
  await expect(row).toContainText("Disabled");
  await expect(row).toContainText("—");
  await row.click();
  await expect(first.getByRole("combobox")).toHaveText("spare");
  await expect(meters.nth(1).getByRole("combobox")).toHaveText("uplink");
  await page
    .locator(".pl-center")
    .getByRole("button", { name: "Pause", exact: true })
    .click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Resume", exact: true }),
  ).toBeVisible();
  await expect(first.getByRole("searchbox")).toHaveValue("SPA");
  await expect(first.getByRole("combobox")).toHaveText("spare");
  await expect(meters.nth(1).getByRole("combobox")).toHaveText("uplink");
});
