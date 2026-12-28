import { test, expect } from "@playwright/test";
test("compare ports and simulate an outage entirely in the browser", async ({
  page,
}) => {
  await page.goto("/network");
  const password = page.locator("input[type=password]");
  await password.fill(process.env.OWNER_PASSWORD!);
  await password.press("Enter");
  const panel = page.locator(".nt");
  await expect(panel.getByLabel("Router")).toHaveText("lab-edge");
  await panel.getByRole("button", { name: "Sample now" }).click();
  await expect(panel.getByRole("button", { name: "Sample now" })).toBeEnabled();
  await panel.getByRole("button", { name: "Network map" }).click();
  await expect(panel.locator(".nt-table tbody tr")).toHaveCount(2);
  await expect(panel.locator(".react-flow__node")).toHaveCount(3);
  const writes: string[] = [];
  page.on("request", (r) => {
    if (r.method() !== "GET") writes.push(r.url());
  });
  await panel.getByRole("button", { name: "Simulate outage" }).click();
  await expect(panel.locator(".nt-cut")).toHaveCount(1);
  await panel.getByRole("button", { name: "Reset simulation" }).click();
  await expect(panel.locator(".nt-cut")).toHaveCount(0);
  await panel
    .locator(".nt-table")
    .getByRole("button", { name: "ether2" })
    .click();
  await panel.getByRole("button", { name: "Traffic history" }).click();
  await expect(panel.getByLabel("Interface", { exact: true })).toHaveText(
    "ether2",
  );
  await expect(panel.locator("h2")).toHaveText("0 bit/s");
  expect(writes).toEqual([]);
});
