import { test, expect } from "@playwright/test";

test("install, disable, use and uninstall a skill without losing the chat attribution", async ({
  page,
}) => {
  await page.goto("/skills");
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  const card = page.locator('[data-skill="vitals"]');
  await expect(page.locator("[data-skill]")).toHaveCount(24);
  await card.getByText("Install", { exact: true }).click();
  await card.getByText("Disable").click();
  await page.reload();
  await card.getByText("Enable").click();
  await card.getByText("Use in chat").click();
  await expect(page.locator(".skill-choice")).toContainText("Router vitals");
  await page.locator("textarea").fill("Check this router");
  await page.locator("textarea").press("Enter");
  await expect(page.locator(".skill-used")).toContainText(
    "Skill used · Router vitals · v1",
  );
  await expect(page.locator(".answer")).toContainText("17");
  const chat = page.url();
  await page.goto("/skills");
  await card.getByText("Uninstall").click();
  await expect(card.getByText("Install", { exact: true })).toBeVisible();
  await page.goto(chat);
  await expect(page.locator(".skill-used")).toContainText("Router vitals");
  await expect(page.locator(".skill-choice")).toHaveCount(0);
});

test("personal skills are read-only, versioned and attributed to their original turn", async ({
  page,
}) => {
  await page.goto("/skills");
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  await page.getByRole("button", { name: "Add skill" }).click();
  const modal = page.getByRole("dialog");
  const submit = modal.getByRole("button", { name: "Create and install" });
  const name = "بررسی دستی حافظه";
  await modal.getByLabel("Skill name").fill(name);
  await modal
    .getByLabel("Instructions", { exact: true })
    .fill("Summarize memory on this router.");
  await expect(submit).toBeDisabled();
  expect(
    await modal
      .locator("textarea")
      .evaluate(
        (el) => el.clientWidth / el.closest(".ui-tac__box")!.clientWidth,
      ),
  ).toBeGreaterThan(0.9);
  await modal.getByText("get_system_resources", { exact: true }).click();
  await submit.click();
  const card = page
    .locator('[data-skill^="custom-"]')
    .filter({ hasText: name })
    .first();
  await expect(card).toContainText("v1");
  const id = await card.getAttribute("data-skill");
  const headers = { Origin: new URL(page.url()).origin, "X-Relay": "1" };
  const valid = {
    name,
    instruction: "Check memory",
    tools: ["get_system_resources"],
  };
  for (const data of [
    { ...valid, tools: ["set_system_identity"] },
    { ...valid, tools: [] },
    { ...valid, tools: [...valid.tools, ...valid.tools] },
    { ...valid, id: "vitals" },
    { ...valid, instruction: "   " },
  ]) {
    expect(
      (await page.request.post("/api/skills", { headers, data })).status(),
    ).toBe(400);
  }
  expect(
    (
      await page.request.put("/api/skills/vitals", {
        headers,
        data: { version: 1, definition: valid },
      })
    ).status(),
  ).toBe(404);
  await page.reload();
  await card.getByText("Use in chat").click();
  await expect(page.locator(".skill-choice")).toContainText(name);
  await page.locator("textarea").fill("Read the selected router");
  await page.locator("textarea").press("Enter");
  await expect(page.locator(".answer")).toContainText("17");
  const chat = page.url();
  await expect(page.locator(".skill-used")).toContainText(name + " · v1");
  await page.goto("/skills");
  await card.getByText("Disable").click();
  await card.getByRole("button", { name: "Edit" }).click();
  await expect(modal.getByLabel("Instructions", { exact: true })).toHaveValue(
    "Summarize memory on this router.",
  );
  await modal
    .getByLabel("Instructions", { exact: true })
    .fill("Compare memory and CPU.");
  await modal.getByText("list_interfaces", { exact: true }).click();
  await modal.getByRole("button", { name: "Save changes" }).click();
  await expect(card).toContainText("v2");
  await expect(card).toContainText("list_interfaces");
  await expect(card.getByText("Enable")).toBeVisible();
  expect(
    (
      await page.request.put("/api/skills/" + id, {
        headers,
        data: { version: 1, definition: valid },
      })
    ).status(),
  ).toBe(409);
  await card.getByText("Delete").click();
  await modal.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(card).toHaveCount(0);
  expect(
    (
      await page.request.post("/api/skills/" + id, {
        headers,
        data: { enabled: true },
      })
    ).status(),
  ).toBe(404);
  await page.goto(chat);
  await expect(page.locator(".skill-used")).toContainText(name + " · v1");
});
