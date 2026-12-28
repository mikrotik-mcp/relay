import { test, expect } from "@playwright/test";
test("edit, preview and save a workflow without enabling automation", async ({
  page,
}) => {
  await page.goto("/agents");
  const password = page.locator("input[type=password]");
  await password.fill(process.env.OWNER_PASSWORD!);
  await password.press("Enter");
  const editor = page.locator(".wf");
  await editor.locator("summary").first().click();
  await expect(editor.locator(".react-flow__node")).toHaveCount(3);
  await editor.getByRole("button", { name: "MEMORY", exact: true }).click();
  await editor.getByRole("button", { name: "Preview path" }).click();
  await expect(editor.locator(".wf-result").first()).toContainText(
    /ready|missing/,
  );
  await editor.getByRole("button", { name: "Save workflow" }).click();
  await expect(
    editor.getByRole("button", { name: "Run workflow" }),
  ).toBeEnabled();
  await page.reload();
  await editor.locator("summary").first().click();
  await editor
    .getByRole("button", { name: /MEMORY > 85/ })
    .first()
    .click();
  await editor.getByRole("button", { name: "+ Notify" }).click();
  await expect(editor.locator(".react-flow__node")).toHaveCount(4);
  await expect(
    editor.getByRole("button", { name: "Run workflow" }),
  ).toBeDisabled();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() => editor.evaluate((e) => e.scrollWidth - e.clientWidth))
    .toBeLessThanOrEqual(1);
});
