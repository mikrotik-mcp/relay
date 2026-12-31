import { test, expect } from "@playwright/test";

test("report drafts survive navigation and schedule previews expire on edit", async ({
  page,
}) => {
  const request = page.request;
  const headers = { Origin: process.env.ORIGIN!, "X-Relay": "1" };
  const login = await request.post("/api/login", {
    headers,
    data: { login: "owner", password: process.env.OWNER_PASSWORD },
  });
  expect(login.ok()).toBe(true);
  try {
    const versions: object[] = [];
    // Only the read-only date preview reaches the server.
    await page.route("**/api/reports**", async (route) => {
      const req = route.request();
      const path = new URL(req.url()).pathname;
      if (path === "/api/reports/preview") return route.continue();
      if (path === "/api/reports/publish") {
        const key = crypto.randomUUID();
        const body = req.postDataJSON();
        const { profiles } = await (await request.get("/api/state")).json();
        const revision = (id: string) =>
          profiles.find((p: { key: string }) => p.key === id)?.revision;
        versions.push({
          ...body,
          key,
          group: key,
          archived: false,
          paused: false,
          revision: revision(body.provider),
          mcpRevision: revision(body.mcp),
        });
        return route.fulfill({ json: { key } });
      }
      if (req.method() !== "GET") return route.abort();
      return route.fulfill({
        json: { versions, history: [], jobs: [], flows: [], runs: [] },
      });
    });
    await page.goto("/agents");
    const desk = page.locator(".agents-desk");
    const button = (name: string | RegExp) =>
      desk.getByRole("button", { name, exact: typeof name === "string" });
    await desk.getByLabel("Agent name").fill("My draft");
    await button("VPN sessions").click();
    await button("Undo template").click();
    await expect(desk.getByLabel("Agent name")).toHaveValue("My draft");
    await button("Router health").click();
    if (
      await desk
        .locator(".ag-between")
        .getByRole("button", { name: "Clear", exact: true })
        .count()
    )
      await desk
        .locator(".ag-between")
        .getByRole("button", { name: "Clear", exact: true })
        .click();
    await button("Select all").click();
    await button(/^Versions/).click();
    await button("Builder").click();
    await expect(desk.getByLabel("Agent name")).toHaveValue("Router health");
    await button("Publish agent").click();
    await expect(button("Preview")).toBeVisible();
    expect(versions).toMatchObject([
      { operations: ["get_system_resources", "get_system_health"] },
    ]);
    await button("Preview").click();
    await expect(desk.locator(".ag-dates li")).toHaveCount(5);
    await expect(button("Activate")).toBeEnabled();
    await button("Every hour").click();
    await expect(button("Activate")).toHaveCount(0);
    await page.setViewportSize({ width: 390, height: 844 });
    await button("Builder").click();
    expect(
      await desk.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
  } finally {
    await request.post("/api/logout", { headers });
  }
});
