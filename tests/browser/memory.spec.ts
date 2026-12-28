import { test, expect } from "@playwright/test";

test("a model suggestion waits for review in a visible chat dialog", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/chat");
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  await page.locator("textarea").waitFor();
  const { demo, policy } = await (await page.request.get("/api/state")).json();
  expect(demo).toBe(true);
  const headers = { Origin: new URL(page.url()).origin, "X-Relay": "1" };
  const update = async (memory: boolean) => {
    const { instructions, limit, cap } = policy;
    expect(
      (
        await page.request.post("/api/admin/policy", {
          headers,
          data: { instructions, limit, cap, memory },
        })
      ).ok(),
    ).toBe(true);
  };
  const writes: string[] = [];
  await page.route("**/api/memory", async (route) => {
    const data = route.request().postDataJSON();
    if (data.action === "review") return route.fulfill({ json: { items: [] } });
    writes.push(data.note.content);
    await route.fulfill({ json: { ...data, id: 5 } });
  });
  await update(true);
  try {
    const chat = await (
      await page.request.post("/api/chats", {
        headers,
        data: { title: "Memory review" },
      })
    ).json();
    const path = "/api/chats/" + chat.key + "/runs";
    const data = {
      key: crypto.randomUUID(),
      input: "remember Main rack",
      mcp: "lab",
      devices: ["lab-edge"],
      provider: "demo",
    };
    expect((await page.request.post(path, { headers, data })).ok()).toBe(true);
    await page.goto("/chat/" + chat.key);
    await page.getByText("Review & save").click();
    const dialog = page.getByRole("dialog", { name: "MCP Memory" });
    await expect(dialog).toBeInViewport({ ratio: 0.98 });
    await expect(dialog.locator("textarea")).toHaveValue("Main rack");
    const type = dialog.getByRole("combobox", { name: /Type/ });
    await type.click();
    await page.getByRole("option", { name: "Constraint" }).click();
    await expect(type).toHaveText("Constraint");
    await dialog.locator("textarea").fill("رک اصلی");
    expect(writes).toEqual([]);
    await dialog.getByText("Confirm & save").click();
    await expect(dialog.getByRole("status")).toContainText("lab-edge #5");
    expect(writes).toEqual(["رک اصلی"]);
    await dialog.getByText("Done", { exact: true }).click();
    const toolbar = page.getByRole("group", { name: "Response actions" });
    const save = toolbar.getByRole("button", { name: "Save answer to MCP" });
    const copy = toolbar.getByRole("button", { name: "Copy message" });
    const retry = toolbar.getByRole("button", { name: "Regenerate response" });
    await expect(save).toBeVisible();
    expect((await save.boundingBox())?.y).toBe((await copy.boundingBox())?.y);
    expect((await save.boundingBox())?.y).toBe((await retry.boundingBox())?.y);
    await save.press("Enter");
    await expect(dialog.locator("textarea")).toHaveValue(
      "Review your note before saving.",
    );
    await page.keyboard.press("Escape");
    expect(writes).toHaveLength(1);
  } finally {
    await update(!!policy.memory);
  }
});
