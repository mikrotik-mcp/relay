import { test, expect } from "@playwright/test";
import { reads } from "../../packages/core/catalog";
import type { Metric } from "../../packages/core/telemetry";

test("chat read cards follow per-tool settings without repeating a run", async ({
  page,
}) => {
  await page.goto("/chat");
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  await page.locator("textarea").fill("CPU and uptime for lab-edge");
  await page.locator("textarea").press("Enter");
  await expect(page.locator(".answer")).toContainText("17%");
  const resources = page.locator(
    ".evidence-charts [data-tool=get_system_resources]",
  );
  await expect(resources.getByRole("img", { name: "CPU 17%" })).toBeVisible();
  await expect(resources.locator(".elapsed time")).toHaveText("04:12:07");
  await expect(resources.getByRole("img", { name: "RAM 75.0%" })).toBeVisible();
  const url = page.url();
  const id = new URL(url).pathname.split("/").at(-1);
  const runs: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().endsWith("/runs")) runs.push(r.url());
  });

  // Exercise replay with one stored observation for every approved operation.
  const totals = { total: 4, active: 2, disabled: 1 };
  const link = { rows: [{ name: "ether1", rx: 1000, tx: 1200 }], omitted: 0 };
  const saved: Record<(typeof reads)[number], string | Metric | null> = {
    get_system_resources: null,
    get_system_identity: "office-router",
    get_device_capabilities:
      "RouterOS: 7.19.2 (stable)\nBoard: hAP ax3 · arm64\n  fetch: BLOCKED",
    safe_mode_status: "Safe mode is NOT active.",
    get_system_health: {
      kind: "sensors",
      readings: [{ name: "cpu", value: 37, unit: "C" }],
    },
    list_interfaces: { kind: "interfaces", ...totals },
    list_routes: { kind: "routes", ...totals },
    list_ipv6_routes: { kind: "routes", ...totals },
    list_dhcp_leases: { kind: "leases", ...totals },
    list_wireguard_peers: {
      kind: "wireguard",
      total: 2,
      recent: 1,
      unknown: 1,
      disabled: 0,
    },
    get_ppp_active: { kind: "sessions", count: 0 },
    get_ipsec_active_peers: { kind: "sessions", count: 1 },
    monitor_interface_traffic: { kind: "traffic", ...link },
    get_interface_stats: { kind: "counters", ...link },
    list_config_snapshots: { kind: "snapshots", count: 2 },
    config_check_drift: { kind: "missing", reason: "baseline" },
    diff_config_snapshots: {
      kind: "diff",
      added: 1,
      removed: 2,
      unchanged: 23,
    },
  };
  await page.route("**/api/chats/" + id, async (route) => {
    const response = await route.fetch();
    const [row] = await response.json();
    const first = row.evidence[0];
    const evidence = reads.map((tool) => {
      const result = saved[tool];
      return result === null
        ? first
        : {
            tool,
            ref: tool,
            device: first.device,
            at: first.at,
            value: typeof result === "string" ? result : "",
            metric: typeof result === "string" ? undefined : result,
          };
    });
    await route.fulfill({ response, json: [{ ...row, evidence }] });
  });
  await page.reload();
  const cards = page.locator(".evidence-charts .metric");
  await expect(cards).toHaveCount(reads.length);
  await expect(cards.locator(".read-ring")).toHaveCount(5);
  expect(
    await cards
      .locator(".read-ring")
      .evaluateAll((rings) => rings.every((r) => r.clientHeight >= 90)),
  ).toBe(true);
  await expect(cards.locator(".sensor-list")).toContainText("37 °C");
  await expect(cards.locator(".read-count[data-empty=true]")).toContainText(
    "No active sessions",
  );
  await expect(cards.locator(".diff-count")).toContainText("+1−2");
  expect(
    await cards.evaluateAll((els) =>
      els.map((el) => el.getAttribute("data-tool")),
    ),
  ).toEqual([...reads]);
  await expect(page.locator(".mode-status")).toHaveText("Inactive");
  await expect(page.locator(".router-name")).toHaveText("office-router");
  await expect(page.locator(".router-fields")).toContainText("BLOCKED");
  await expect(page.locator(".metric.missing")).toContainText(
    "No golden baseline",
  );
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Chat visualizations" }).click();
  const options = page.locator(".chart-option");
  await expect(options).toHaveCount(reads.length);
  const toggle = page.getByRole("switch", { name: /get_system_resources/ });
  await options.first().locator("code").click();
  await expect(toggle).not.toBeChecked();
  await page.reload();
  await expect(toggle).not.toBeChecked();
  await page.goto(url);
  await expect(cards).toHaveCount(reads.length - 1);
  await expect(resources).toHaveCount(0);
  await expect(page.locator(".answer")).toContainText("17%");
  await expect(page.locator(".trace")).toContainText("1 tool call");
  await page.goto("/settings/visualizations");
  await toggle.press("Space");
  await expect(toggle).toBeChecked();
  await page.setViewportSize({ width: 360, height: 800 });
  await page.evaluate(() => (localStorage.lang = "fa"));
  await page.goto(url);
  await expect(cards).toHaveCount(reads.length);
  await expect(resources).toContainText("مدت روشن‌بودن");
  await expect(resources.locator('.ram-body bdi[dir="ltr"]')).toHaveText([
    "768 MiB",
    "256 MiB",
    "1 GiB",
  ]);
  await expect(page.locator(".mode-status")).toHaveText("غیرفعال");
  expect(
    await cards.evaluateAll((els) =>
      els
        .filter((el) => el.scrollWidth > el.clientWidth + 1)
        .map((el) => el.getAttribute("data-tool")),
    ),
  ).toEqual([]);
  expect(runs).toEqual([]);
});
