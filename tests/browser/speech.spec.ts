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
  const model = page.waitForResponse("**/tinyasr/fa.bin");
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
  const autoplay = page.getByRole("switch", { name: "Read replies aloud" });
  const speed = page.getByRole("button", { name: "1.5×", exact: true });
  await autoplay.click();
  await speed.click();
  await save.click();
  await page.reload();
  await tab.click();
  await expect(url).toHaveValue("ws://127.0.0.1:2700");
  await expect(autoplay).not.toBeChecked();
  await expect(speed).toHaveAttribute("aria-pressed", "true");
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

test("Voice Agent streams Persian captions and PCM, reports MCP activity and releases the mic", async ({
  page,
}) => {
  await page.route("**/api/state", async (route) => {
    const response = await route.fetch();
    if (!response.ok()) return route.fulfill({ response });
    await route.fulfill({
      response,
      json: { ...(await response.json()), directLive: true },
    });
  });
  let frames = 0,
    ended = false,
    config;
  await page.routeWebSocket("**/api/live", (socket) => {
    socket.onClose(() => {
      ended = true;
    });
    socket.onMessage((data) => {
      if (typeof data === "string") {
        config = JSON.parse(data);
        socket.send(JSON.stringify({ ready: true }));
      } else if (data.length === 1600 && ++frames === 2) {
        socket.send(JSON.stringify({ role: "user", text: "وضعیت روتر" }));
        socket.send(
          JSON.stringify({
            key: "a",
            source: "Lab MCP",
            device: "lab-edge",
            operation: "get_system_resources",
            status: "running",
          }),
        );
        socket.send(
          JSON.stringify({
            key: "a",
            source: "Lab MCP",
            device: "lab-edge",
            operation: "get_system_resources",
            status: "done",
            value: "CPU 17%",
          }),
        );
        socket.send(
          JSON.stringify({
            role: "agent",
            text: "مصرف پردازنده هفده درصد است.",
          }),
        );
        socket.send(Buffer.alloc(32000));
      }
    });
  });
  await page.addInitScript(() => {
    const streams: MediaStream[] = [];
    const request = navigator.mediaDevices.getUserMedia.bind(
      navigator.mediaDevices,
    );
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      const stream = await request(constraints);
      streams.push(stream);
      return stream;
    };
    Object.assign(window, { streams });
  });
  await page.goto("/chat");
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  await page.locator("textarea").fill("Keep my draft");
  await page.getByRole("button", { name: "Voice Agent", exact: true }).click();
  const room = page.locator(".live-room");
  await expect(room).toBeVisible();
  expect(config).toBeUndefined();
  await room.getByText("Start call").click();
  await expect(room.getByRole("status")).toContainText("speaking");
  expect(config).toMatchObject({
    lang: "fa",
    change: false,
    groups: [{ devices: ["lab-edge"], mcp: "lab" }],
  });
  await expect(room).toContainText("هفده");
  await expect(room).toContainText("get_system_resources");
  await room.getByLabel("Mute microphone").click();
  await expect(room.getByLabel("Mute microphone")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await room.getByLabel("Mute speaker").click();
  await room.getByLabel("Call activity").click();
  await expect(room.locator(".live-history")).toContainText("وضعیت روتر");
  await room.locator("summary").click();
  await expect(room.locator("details")).toContainText("CPU 17%");
  await page.setViewportSize({ width: 375, height: 720 });
  await room.getByLabel("Hide activity").click();
  expect(await room.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  await room.getByText("End call").click();
  await expect(room).toHaveCount(0);
  await expect.poll(() => ended).toBe(true);
  expect(
    await page.evaluate(
      () =>
        (
          window as Window & typeof globalThis & { streams: MediaStream[] }
        ).streams
          .at(-1)
          ?.getTracks()[0].readyState,
    ),
  ).toBe("ended");
  await expect(page.locator("textarea")).toHaveValue("Keep my draft");
});

test("TinyASR installs one shared model, reuses it and deletes only its browser copy", async ({
  page,
}) => {
  await page.goto("/settings");
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  const tab = page.getByRole("button", { name: "Voice", exact: true });
  await tab.click();
  const library = page.locator(".asr-library");
  const shared = library.locator('[data-model="en-fa"]');
  await expect(library.locator(".asr-pack")).toHaveCount(38);
  const search = library.locator('input[type="search"]');
  await search.fill("العربية");
  await expect(
    library.locator('[data-model="ar"] .asr-langs button'),
  ).toHaveCount(12);
  await search.fill("English");
  let requests = 0;
  page.on("request", (r) => {
    if (r.url().endsWith("/tinyasr/en-fa.bin")) requests++;
  });
  const remove = shared.getByText("Delete", { exact: true });
  await shared.getByText("Download", { exact: true }).click();
  await expect(remove).toBeVisible({ timeout: 8000 });
  await shared.getByRole("button", { name: "English", exact: true }).click();
  await page.getByText("Save voice settings").click();
  await page.goto("/chat");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Voice", exact: true }).click();
  await expect(page.locator(".voice")).toHaveText("Listening…", {
    timeout: 8000,
  });
  expect(requests).toBe(1);
  await page.getByRole("button", { name: "End voice" }).click();
  await expect(page.locator(".voice")).toHaveCount(0);
  await page.goto("/settings");
  await tab.click();
  await library.getByText("Downloaded", { exact: true }).click();
  await expect(library.locator(".asr-pack")).toHaveCount(1);
  page.once("dialog", (d) => d.dismiss());
  await remove.click();
  await expect(remove).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await remove.click();
  await expect(library.locator(".asr-pack")).toHaveCount(0);
  await page.reload();
  await tab.click();
  await expect(shared.getByText("Download", { exact: true })).toBeVisible();
  await expect(library).toContainText("0 / 38");
});

test("cancelled or invalid TinyASR downloads never become selectable", async ({
  page,
}) => {
  await page.goto("/settings");
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  await page.getByRole("button", { name: "Voice", exact: true }).click();
  const library = page.locator(".asr-library");
  const pack = library.locator('[data-model="fr-de"]');
  await library.locator("input").fill("German");
  const button = pack.getByText("Download", { exact: true });
  let release!: () => void;
  const wait = new Promise<void>((r) => (release = r));
  await page.route("**/api/tinyasr/fr-de", async (route) => {
    await wait;
    await route.fulfill({ body: "incomplete" });
  });
  await button.click();
  await pack.getByText(/Cancel/).click();
  release();
  await expect(button).toBeEnabled();
  await button.click();
  await expect(library.getByRole("alert")).toBeVisible();
  await expect(pack.getByRole("button", { name: "German" })).toBeDisabled();
  await expect(library).toContainText("0 / 38");
  const invalid = await page.request.get("/api/tinyasr/not-a-model");
  expect(invalid.status()).toBe(404);
});

test("Auto-detect uses downloaded models only and keeps the draft intact on silence or deletion", async ({
  page,
}) => {
  await page.goto("/settings");
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  const tab = page.getByRole("button", { name: "Voice", exact: true });
  await tab.click();
  const pack = page.locator('[data-model="en-fa"]');
  const save = page.getByText("Save voice settings");
  await expect(
    page.getByRole("button", { name: "Speech language · Auto-detect" }),
  ).toBeVisible();
  await expect(save).toBeDisabled();
  await pack.getByText("Download", { exact: true }).click();
  await expect(save).toBeEnabled({ timeout: 12000 });
  await save.click();

  const downloads: string[] = [];
  page.on("request", (r) => {
    if (/\/tinyasr\/(fa\.bin|en-fa\.bin)|\/api\/tinyasr\//.test(r.url()))
      downloads.push(r.url());
  });
  // Keep the real worker, detector and VAD while silencing Chromium's fake microphone.
  await page.route("**/pcm.js", async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      "process(inputs) {",
      "process(inputs) { inputs[0][0]?.fill(0);",
    );
    await route.fulfill({ response, body });
  });
  await page.goto("/chat");
  const draft = page.locator("textarea");
  await draft.fill("Existing draft");
  page.once("dialog", (d) => d.accept());
  await page.locator(".voice-start").click();
  await expect(page.locator(".voice")).toHaveText("Detecting language…", {
    timeout: 12000,
  });
  await page.getByRole("button", { name: "End voice" }).click();
  await expect(page.locator(".voice")).toContainText("Language unclear");
  await expect(draft).toHaveValue("Existing draft");

  await page.goto("/settings");
  await tab.click();
  page.once("dialog", (d) => d.accept());
  await pack.getByText("Delete", { exact: true }).click();
  await expect(save).toBeDisabled();
  await page.goto("/chat");
  await page.locator(".voice-start").click();
  await expect(page.locator(".voice")).toContainText("Download a model");
  await expect(page.locator(".voice-expand")).toHaveCount(0);
  expect(downloads).toEqual([]);
});

test("Sotoon Live reports a rejected upgrade before microphone access and never switches providers", async ({
  page,
}) => {
  await page.route("**/api/state", async (route) => {
    const response = await route.fetch();
    if (!response.ok()) return route.fulfill({ response });
    const state = await response.json();
    state.directLive = true;
    state.profiles.push({
      key: "gateway",
      name: "Workspace",
      revision: "v1",
      adapter: "openai",
      url: "https://gateway.example.com/v1",
      sotoon: true,
      tools: true,
      model: "google/gemini-4-neon",
      discovery: { models: ["openai/gpt-live-1.2", "openai/gpt-6-luna"] },
    });
    await route.fulfill({ response, json: state });
  });
  const calls: string[] = [];
  await page.routeWebSocket("**/api/live", (socket) =>
    socket.onMessage((data) => {
      calls.push(JSON.parse(String(data)).provider);
      socket.send(JSON.stringify({ error: "forbidden" }));
    }),
  );
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      document.body.dataset.mic = "requested";
      throw Error("Unexpected microphone request");
    };
  });
  await page.goto("/chat");
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  await page.getByRole("button", { name: "Voice Agent", exact: true }).click();
  const room = page.locator(".live-room"),
    provider = room.getByLabel("Voice provider");
  await provider.click();
  await page.getByRole("option", { name: "Workspace · gpt-live-1.2" }).click();
  await room.getByText("Start call").click();
  await expect(room.getByRole("alert")).toContainText(
    "Sotoon rejected WebSocket /v1/live/sessions (HTTP 403)",
  );
  await expect(provider).toHaveText("Workspace · gpt-live-1.2");
  await provider.click();
  await page.getByRole("option", { name: "OpenAI · gpt-live-1.2" }).click();
  await expect(room.getByRole("alert")).toHaveCount(0);
  expect(calls).toEqual(["gateway"]);
  expect(await page.locator("body").getAttribute("data-mic")).toBeNull();
});

test("Neon Voice Agent keeps its scope across turns, streams tools and stops playback when interrupted", async ({
  page,
}) => {
  test.setTimeout(process.env.CI ? 150000 : 95000);
  const model = "google/gemini-4-neon";
  await page.route("**/api/state", async (route) => {
    const response = await route.fetch();
    if (!response.ok()) return route.fulfill({ response });
    const state = await response.json();
    state.profiles.push({
      key: "sotoon",
      revision: "n1",
      name: "Sotoon",
      adapter: "openai",
      tools: true,
      model,
      url: "https://gateway.example.com/v1",
      sotoon: true,
      discovery: { models: [model, "google/gemini-3.8-flash-tts"] },
    });
    await route.fulfill({ response, json: state });
  });
  const commands: {
    input: string;
    provider: string;
    voiceSession: string;
    model: string;
    mentions: unknown[];
    change?: boolean;
  }[] = [];
  await page.route("**/api/chats/*/runs", (route) => {
    const data = route.request().postDataJSON();
    commands.push(data);
    return route.continue({
      postData: JSON.stringify({
        ...data,
        provider: "demo",
        model: undefined,
        mentions: undefined,
        mcp: "lab",
        devices: ["lab-edge"],
      }),
    });
  });
  const spoken: string[] = [];
  await page.route("**/api/speech", (route) => {
    spoken.push(route.request().postDataJSON().text);
    const wav = Buffer.alloc(44 + 32000 * 5);
    wav.write("RIFF");
    wav.writeUInt32LE(wav.length - 8, 4);
    wav.write("WAVEfmt ", 8);
    wav.writeUInt32LE(16, 16);
    wav.writeUInt16LE(1, 20);
    wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(16000, 24);
    wav.writeUInt32LE(32000, 28);
    wav.writeUInt16LE(2, 32);
    wav.writeUInt16LE(16, 34);
    wav.write("data", 36);
    wav.writeUInt32LE(wav.length - 44, 40);
    return route.fulfill({ body: wav, contentType: "audio/wav" });
  });
  await page.addInitScript(() => {
    const RealWorker = window.Worker;
    window.Worker = class extends RealWorker {
      constructor(url: URL | string, options?: WorkerOptions) {
        super(url, options);
        if (String(url) === "/asr-worker.js") {
          window.addEventListener("utterance", (e) =>
            this.dispatchEvent(
              new MessageEvent("message", { data: (e as CustomEvent).detail }),
            ),
          );
        }
      }
    };
  });
  await page.goto("/chat");
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  await page.locator(".live-start").click();
  const room = page.locator(".live-room"),
    status = room.getByRole("status");
  await expect(room.getByLabel("Voice provider")).toHaveText(
    "Sotoon · Gemini Neon",
  );
  await room.getByText("Start call").click();
  await expect(status).toContainText("Listening", { timeout: 12000 });
  const say = (detail: object) =>
    page.evaluate((detail) => {
      window.dispatchEvent(new CustomEvent("utterance", { detail }));
    }, detail);
  await room.getByLabel("Minimize call").click();
  await expect(room).toHaveAttribute("data-docked", "true");
  await room.getByLabel("Playback speed").click();
  await expect(room.getByLabel("Playback speed")).toHaveText("1.25×");
  await page.locator("textarea").fill("draft during the call");
  await say({ partial: "CPU" });
  await expect(room).toContainText("CPU");
  expect(commands).toHaveLength(0);
  await room.getByLabel("Expand call").click();
  await expect(room).toHaveAttribute("data-docked", "false");
  await say({ text: "CPU lab-edge" });
  await expect(room).toContainText("get_system_resources", { timeout: 12000 });
  await expect.poll(() => spoken.some((x) => x.includes("17%"))).toBe(true);
  await expect(status).toContainText("speaking");
  await say({ partial: "سلام" });
  await expect(status).not.toContainText("speaking");
  await say({ text: "سلام" });
  await expect.poll(() => commands.length).toBe(2);
  expect(commands[0].voiceSession).toBeTruthy();
  for (const item of commands) {
    expect(item).toMatchObject({
      provider: "sotoon",
      model,
      voice: true,
      voiceSession: commands[0].voiceSession,
      mentions: [{ mcp: "lab", devices: ["lab-edge"] }],
    });
    expect(item.change).toBeFalsy();
  }
  await expect(status).toContainText("speaking");
  await room.getByLabel("Mute speaker").click();
  await expect(status).not.toContainText("speaking");
  await room.getByLabel("Call activity").click();
  await expect(room.locator(".live-history")).toContainText("17%");
  await expect(room.locator(".live-history .evidence-charts")).toBeVisible();
  await room.getByText("End call").click();
  await expect(room).toHaveCount(0);

  await page.route("**/api/metrics/*/series?*", (route) => {
    const at = Date.now();
    return route.fulfill({
      json: {
        start: at - 86400000,
        end: at,
        points: [{ at, mean: 31 }],
        latest: { id: "sample", at, values: { cpu: 31, memory: 52 } },
      },
    });
  });
  await page.locator(".live-start").click();
  await room.getByText("Voice memory").click();
  await room.getByLabel("Voice preference").fill("Use Mbps");
  await room.getByText("Save on this device").click();
  await room.getByLabel("Close", { exact: true }).click();
  await page.locator(".live-start").click();
  await room.getByText("Voice memory").click();
  await expect(room.getByLabel("Voice preference")).toHaveValue("Use Mbps");
  await expect(room.getByLabel("Include in each")).not.toBeChecked();
  await room.getByLabel("Include in each").check();
  await room.getByLabel("Require").check();
  await room.getByLabel("Read new samples").check();
  await room.getByText("Start call").click();
  await expect(status).toContainText("Hey Relay", { timeout: 12000 });
  await expect(room.locator(".call-monitor")).toContainText("CPU 31%");
  await say({ text: "background speech" });
  await page.waitForTimeout(650);
  expect(commands).toHaveLength(2);
  await say({ text: "هی ریلی" });
  await expect(status).toContainText("Listening");
  await say({ text: "CPU and" });
  await page.waitForTimeout(500);
  await say({ text: "memory?" });
  await expect.poll(() => commands.length).toBe(3);
  expect(commands[2].input).toMatch(/^CPU and memory\?[\s\S]+Use Mbps$/);
  await room.getByLabel("Minimize call").click();
  const y = (await room.boundingBox())!.y;
  await room.getByLabel("Move call").press("ArrowDown");
  await expect
    .poll(async () => (await room.boundingBox())!.y)
    .toBeGreaterThan(y);
  await expect
    .poll(
      () =>
        spoken.filter(
          (text) => text.includes("31 percent") || text.includes("31 درصد"),
        ).length,
      { timeout: 38000 },
    )
    .toBe(1);
  expect(commands).toHaveLength(3);
  await room.getByLabel("End call").click();
  await page.locator(".live-start").click();
  await room.getByText("Voice memory").click();
  await room.getByText("Forget").click();
  await expect(room.getByLabel("Voice preference")).toHaveValue("");
});
