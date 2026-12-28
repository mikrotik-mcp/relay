import { test, expect } from "@playwright/test";
test("review, index, search and remove a private document", async ({
  page,
}) => {
  await page.goto("/settings/intelligence");
  const pwd = page.locator("input[type=password]").first();
  await pwd.fill(process.env.OWNER_PASSWORD!);
  await pwd.press("Enter");
  const body = page.locator(".pref-content");
  await body.getByRole("button", { name: "Save routing" }).click();
  await expect(body.getByRole("status")).toContainText("Saved");
  await body
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "fixture.md",
      mimeType: "text/markdown",
      buffer: Buffer.from("WireGuard tunnel peer interface"),
    });
  await body.getByRole("button", { name: "Index document" }).click();
  await expect(
    body.getByText("fixture.md", { exact: true }).first(),
  ).toBeVisible();
  await body
    .locator("input:visible:not([type=checkbox]):not([type=file])")
    .last()
    .fill("تونل وایرگارد");
  await body.getByRole("button", { name: "Find excerpts" }).click();
  await expect(body.locator("article").first()).toContainText(
    "WireGuard tunnel",
  );
  page.once("dialog", (d) => d.accept());
  await body
    .getByRole("button", { name: "Delete", exact: true })
    .first()
    .click();
  await expect(body.locator("article")).toHaveCount(0);
});
