import { test, expect } from "@playwright/test";
test.use({
  permissions: ["microphone"],
  launchOptions: {
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
  },
});

test("TinyASR runs in-browser by default without opening a speech socket or posting a message", async ({
  page,
}) => {
  const sockets: string[] = [];
  page.on("websocket", (s) => sockets.push(s.url()));
  await page.goto("/chat");
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  const draft = page.locator("textarea");
  await draft.fill("Existing draft");
  const model = page.waitForResponse("**/tinyasr/en-fa.bin");
  page.on("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Voice", exact: true }).click();
  expect((await model).ok()).toBe(true);
  await expect(page.locator(".voice")).toHaveText("Listening…", {
    timeout: 12000,
  });
  await page.locator(".voice-expand").click();
  const session = page.locator(".kit-session");
  const toggle = session.getByLabel("Toggle microphone");
  await toggle.click();
  await expect(
    page.getByRole("button", {
      name: "Mute",
      exact: true,
      includeHidden: true,
    }),
  ).toHaveAttribute("aria-pressed", "true");
  await session.getByLabel("Minimize").click();
  await page.getByRole("button", { name: "End voice" }).click();
  await expect(page.locator(".voice")).toHaveCount(0);
  await expect(draft).toHaveValue("Existing draft");
  expect(sockets).toEqual([]);
  await expect(page.locator(".answer")).toHaveCount(0);
});

test("voice settings keep local audio on loopback and require encrypted cloud streaming", async ({
  page,
}) => {
  await page.goto("/settings");
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  const tab = page.getByRole("button", { name: "Voice", exact: true });
  await tab.click();
  const picker = page
    .locator("button.compact")
    .filter({ hasText: "Speech model" });
  await expect(picker).toContainText("Telegram TinyASR");
  await picker.click();
  await page.getByText("Custom local model", { exact: true }).click();
  const save = page.getByText("Save voice settings");
  await page.getByLabel("Speech model ID").fill("vosk-test");
  const url = page.getByLabel("Streaming WebSocket URL");
  await url.fill("ws://untrusted.invalid/asr");
  await expect(save).toBeDisabled();
  await url.fill("ws://127.0.0.1:2700");
  await save.click();
  await page.reload();
  await tab.click();
  await expect(url).toHaveValue("ws://127.0.0.1:2700");
  await picker.click();
  await page.getByText("Custom cloud model", { exact: true }).click();
  await page.getByLabel("Speech model ID").fill("vosk-cloud");
  for (const bad of [
    "ws://example.org/asr",
    "wss://user:password@example.org",
    "wss://example.org/?token=test",
  ]) {
    await url.fill(bad);
    await expect(save).toBeDisabled();
  }
  await url.fill("wss://example.org/asr");
  await expect(save).toBeEnabled();
});

test("the microphone sample plays from a local blob without a file upload", async ({
  page,
}) => {
  const uploads: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().endsWith("/api/files"))
      uploads.push(r.url());
  });
  await page.goto("/settings");
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  await page.getByRole("button", { name: "Voice", exact: true }).click();
  await page.getByText("Record a 5s test").click();
  const sample = page.locator('.speech-devices audio[src^="blob:"]');
  await sample.waitFor({ state: "attached", timeout: 10000 });
  await sample.evaluate(async (audio: HTMLAudioElement) => audio.play());
  await expect
    .poll(() => sample.evaluate((audio: HTMLAudioElement) => audio.currentTime))
    .toBeGreaterThan(0);
  expect(uploads).toEqual([]);
});
