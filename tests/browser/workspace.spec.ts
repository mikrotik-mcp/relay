import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

test.beforeEach(async ({ page }) => {
  await page.goto("/chat");
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  await page.locator(".kit-open").waitFor();
});
test("compose surfaces keep a shared draft and submit through the conversation", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  const question =
    "What is the CPU usage of lab-edge? " +
    "Include the recorded CPU value in the network report. ".repeat(5).trim();
  await page.locator("textarea").fill(question);
  await page.locator(".kit-open").click();
  const dialog = page.locator(".kit-compose");
  for (const mode of ["model", "voice", "files", "focus", "guide"]) {
    await dialog.locator("[data-mode=" + mode + "]").click();
    await expect(
      dialog.locator("[data-mode-content=" + mode + "]"),
    ).toBeVisible();
  }
  await dialog
    .getByText("Read current router vitals.", { exact: true })
    .click();
  await page.keyboard.press("Escape");
  await expect(page.locator("textarea")).toHaveValue(
    question + "\nRead current router vitals.",
  );
  await page.locator(".kit-open").click();
  await dialog.locator("textarea").first().fill(question);
  await dialog.getByRole("button", { name: "Send message" }).click();
  await expect(page.locator(".answer")).toContainText("17");
  await expect(page.locator(".inspect-run")).toHaveCount(1);
  await page.locator(".inspect-run").click();
  const run = page.locator(".run-workspace");
  await expect(run.locator(".kit-answer")).toContainText("17");
  expect(await run.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await expect(run.getByLabel("Close workspace")).toBeInViewport();
  await run.locator("[data-view=evidence]").click();
  await run.getByPlaceholder("Filter routers and tools").fill("lab-edge");
  await expect(run).toContainText("17");
  await run.locator("[data-view=map]").click();
  await expect(run.locator(".react-flow__node").first()).toBeVisible();
  await run.locator("[data-view=history]").click();
  await expect(run).toContainText("Compare turns");
  await run.locator("[data-view=diagnostics]").click();
  await expect(run).toContainText("Recorded events");
  await run.locator("[data-view=report]").click();
  await run.getByText("print.html", { exact: true }).first().click();
  await expect(run.locator("iframe")).toHaveAttribute("sandbox", "");
  await run.getByText("observations.json", { exact: true }).first().click();
  await run.getByRole("button", { name: "Export", exact: true }).click();
  const download = page.waitForEvent("download");
  await run.getByRole("button", { name: "Save", exact: true }).click();
  const result = await download;
  expect(result.suggestedFilename()).toBe("observations.json");
  const data = JSON.parse(await readFile(await result.path(), "utf8"));
  expect(data[0]).toMatchObject({
    device: "lab-edge",
    value: expect.stringContaining("17"),
  });
  expect(errors).toEqual([]);
});

test("mobile composer attaches a file once and retains the draft on close", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("textarea").fill("Inspect this note");
  await page.locator(".kit-open").click();
  await page.locator("[data-mode=files]").click();
  const kit = page.locator(".kit-compose");
  const uploads: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().endsWith("/api/files"))
      uploads.push(r.url());
  });
  await kit
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "observation.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("router note"),
    });
  await expect(kit).toContainText("observation.txt");
  await page.keyboard.press("Escape");
  await expect(page.locator(".preview")).toContainText("observation.txt");
  await expect(page.locator("textarea")).toHaveValue("Inspect this note");
  expect(uploads).toHaveLength(1);
  await page.goto("/settings/files");
  await page.getByLabel("Search library").fill("observation");
  const files = page.locator(".file-items");
  await expect(files).toContainText("observation.txt");
  await page.getByRole("button", { name: "List", exact: true }).click();
  await expect(files).toHaveAttribute("data-grid", "false");
  await page.locator(".file-filters").getByText("Images").click();
  await expect(files).not.toContainText("observation.txt");
  await page.locator(".file-filters").getByText("Documents").click();
  await expect(files).toContainText("observation.txt");
});
