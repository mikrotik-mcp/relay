import { test, expect } from "@playwright/test";

test("copy and quote either side, accept a follow-up without submitting", async ({ page, context }) => {
  const login = await context.request.post("/api/login", {
    headers: { Origin: process.env.ORIGIN!, "X-Relay": "1" },
    data: { login: "owner", password: process.env.OWNER_PASSWORD },
  });
  expect(login.ok()).toBe(true);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const input = "مصرف رم چقدر است؟", output = "RAM usage is high.";
  const suggestion = "مصرف حافظه را با نمونهٔ قبلی مقایسه کن و به من بگو آیا این افزایش موقتی است؟";
  const config = { provider: "demo", devices: [], files: [], mcp: "" };
  const last = {
    key: "recent", input, output, config, parent: "earlier", suggestion,
    created: new Date().toISOString(), status: "done", timeline: [], evidence: [],
  };
  const rows = [
    { ...last, key: "earlier", parent: "", input: "Previous", output: "Previous answer" },
    last,
  ];
  const sent: { input: string; parent: string; replyTo?: unknown }[] = [];
  await page.route("**/api/chats/test-replies", r => r.fulfill({ json: rows }));
  await page.route("**/api/chats/test-replies/runs", r => {
    const data = r.request().postDataJSON();
    sent.push(data);
    rows.push({ ...last, ...data, suggestion: undefined, config: {
      ...config, replyTo: data.replyTo, quotePreview: data.replyTo ? output : undefined,
    }});
    return r.fulfill({ json: { key: data.key } });
  });
  await page.goto("/chat/test-replies");
  const box = page.locator(".composer textarea");
  await expect(box).toHaveAttribute("placeholder", suggestion);
  await box.press("ArrowRight");
  await expect(box).toHaveValue(suggestion);
  expect(sent).toHaveLength(0);
  await page.reload();
  await expect(box).toHaveValue(suggestion);
  await box.fill("");
  await box.press("Shift+Tab");
  await expect(box).toHaveValue("");
  await box.press("Tab");
  await expect(box).toHaveValue(suggestion);
  await box.press("Enter");
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({ input: suggestion, parent: "recent" });
  await expect(box).toHaveValue("");
  await expect(page.locator(".accept-hint")).toHaveCount(0);
  const recent = page.locator("#recent");
  const question = recent.getByRole("group", { name: "Question actions" });
  await question.getByRole("button", { name: "Copy question" }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(input);
  await box.fill("Explain");
  await question.getByRole("button", { name: "Reply" }).click();
  await expect(box).toBeFocused();
  await expect(page.locator(".composer-quote")).toContainText(input);
  await box.press("Escape");
  await expect(page.locator(".composer-quote")).toHaveCount(0);
  await expect(box).toHaveValue("Explain");
  await recent.getByRole("group", { name: "Response actions" })
    .getByRole("button", { name: "Reply" }).click();
  await expect(page.locator(".composer-quote")).toContainText(output);
  await box.press("Enter");
  await expect.poll(() => sent.length).toBe(2);
  expect(sent[1]).toMatchObject({
    input: "Explain", parent: rows[2].key, replyTo: { key: "recent", role: "assistant" },
  });
  await expect(page.locator(".question .chat-quote")).toHaveText("Relay’s answer" + output);
  await page.reload();
  await page.locator(".question .chat-quote").click();
  await expect(recent.locator(".answer")).toBeFocused();
});
