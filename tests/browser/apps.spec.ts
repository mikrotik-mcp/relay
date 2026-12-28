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
