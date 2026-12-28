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

test("the report, source brief and exports keep mixed-direction Markdown readable", async ({
  page,
}) => {
  await page.locator("textarea").fill("CPU and uptime for lab-edge");
  await page.locator("textarea").press("Enter");
  await expect(page.locator(".answer")).toContainText("17");
  const chat = new URL(page.url()).pathname.split("/").at(-1);
  const output = [
    "**پیش‌نویس یادداشت MCP**",
    "",
    "- دستگاه: `home-ax3`",
    "- نوع: `preference`",
    "- گزارش ترافیک بر حسب Mbps",
    "",
    "Awaiting confirmation.",
    "",
    "جزئیات ".repeat(30) + "**پایان**",
    "![external](https://example.invalid/a.png) <script>alert(1)</script>",
  ].join("\n");
  await page.route("**/api/chats/" + chat, async (route) => {
    const response = await route.fetch();
    const [row] = await response.json();
    await route.fulfill({
      response,
      json: [
        {
          ...row,
          input: "برای روتر یک یادداشت MCP بنویس.",
          output,
          evidence: [],
        },
      ],
    });
  });
  await page.reload();
  await page.locator(".inspect-run").first().click();
  const run = page.locator(".run-workspace");
  await run.locator("[data-view=report]").click();
  await expect(run.locator(".kit-print blockquote")).toHaveCSS(
    "direction",
    "rtl",
  );
  for (const section of [run.locator(".kit-print"), run.locator(".rw-brief")]) {
    await expect(section.locator("li")).toHaveCount(3);
    await expect(section.locator("li").first()).toHaveCSS("direction", "rtl");
    await expect(section.locator("code").first()).toHaveCSS("direction", "ltr");
    await expect(section.getByText("Awaiting confirmation.")).toHaveCSS(
      "direction",
      "ltr",
    );
    await expect(section.locator("strong").last()).toHaveText("پایان");
    await expect(section.locator("img,script")).toHaveCount(0);
  }
  const thumbnail = run.locator(".rw-report img").first();
  await expect(thumbnail).toHaveJSProperty("naturalWidth", 1000);
  // The short Persian heading starts at the right, independent of the English UI.
  const ink = await thumbnail.evaluate((img: HTMLImageElement) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1000;
    canvas.height = 550;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(img, 0, 0);
    return [44, 656].map((x) =>
      ctx
        .getImageData(x, 157, 300, 72)
        .data.some((v, i) => i % 4 === 1 && v > 150),
    );
  });
  expect(ink).toEqual([false, true]);
  const preview = await thumbnail.getAttribute("src");
  await run.getByText("summary.png", { exact: true }).click();
  await expect(run.locator(".rw-artifact img").first()).toHaveAttribute(
    "src",
    preview!,
  );
  await run.getByText("print.html", { exact: true }).click();
  const print = run.frameLocator("iframe");
  await expect(print.locator("blockquote p")).toHaveCSS("direction", "rtl");
  await expect(print.locator("li code").first()).toHaveText("home-ax3");
  await expect(print.locator("script,img")).toHaveCount(0);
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

test("mobile run views connect the selected observation, flow, report and comparison", async ({
  page,
}) => {
  test.setTimeout(45000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator("textarea").fill("CPU and uptime for lab-edge");
  await page.locator("textarea").press("Enter");
  await expect(page.locator(".answer")).toContainText("17");
  const chat = new URL(page.url()).pathname.split("/").at(-1);
  // Replay two recorded turns locally without submitting another request.
  await page.route("**/api/chats/" + chat, async (route) => {
    const response = await route.fetch();
    const [first] = await response.json();
    const next = {
      ...first,
      key: crypto.randomUUID(),
      parent: first.key,
      input: "Compare observations",
      evidence: [
        ...first.evidence,
        {
          ...first.evidence[0],
          tool: "get_ppp_active",
          device: "lab-west",
          value: "3 active sessions",
          modelCall: "west",
          ref: "west",
          metric: undefined,
        },
      ],
      timeline: [
        ...first.timeline,
        {
          type: "call",
          modelCall: "west",
          device: "lab-west",
          operation: "get_ppp_active",
        },
      ],
    };
    await route.fulfill({ response, json: [first, next] });
  });
  const posts: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().endsWith("/runs")) posts.push(r.url());
  });
  await page.reload();
  await expect(page.locator(".inspect-run")).toHaveCount(2);
  await page.locator(".inspect-run").last().click();
  const run = page.locator(".run-workspace");
  await expect(run.getByRole("tab")).toHaveCount(6);
  await run.getByRole("tab", { name: "Overview" }).press("ArrowRight");
  await expect(run.getByRole("tab", { name: "Evidence" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  const search = run.getByPlaceholder("Filter routers and tools");
  await search.press("ArrowDown");
  await expect(run.locator(".rw-reading h2")).toContainText("lab-west");
  await search.fill("missing-device");
  await expect(run).toContainText("No matches");
  await search.fill("lab-edge");
  await expect(run.locator(".rw-reading h2")).toContainText("lab-edge");
  await run.locator("[data-view=map]").click();
  await run.locator(".rw-route").getByText("get_ppp_active").click();
  await expect(run.locator(".rw-stage")).toContainText("3 active sessions");
  await expect(run.locator(".react-flow__node")).toHaveCount(3);
  await expect
    .poll(() =>
      run
        .locator(".react-flow__edge-path")
        .evaluateAll(
          (paths) =>
            paths.filter((p) => (p as SVGPathElement).getTotalLength() > 5)
              .length,
        ),
    )
    .toBe(2);
  await run.getByRole("button", { name: "View evidence" }).click();
  await expect(run.locator(".rw-reading h2")).toContainText("lab-west");
  await run.locator("[data-view=report]").click();
  await run.getByText("summary.png", { exact: true }).click();
  await expect(run.locator(".rw-artifact img").first()).toHaveJSProperty(
    "naturalWidth",
    1000,
  );
  await run.locator("[data-view=diagnostics]").click();
  await run.getByRole("button", { name: "No result", exact: true }).click();
  await expect(run).toContainText("No calls match");
  const snapshot = run.locator("pre.shiki").last();
  await expect(snapshot.locator(".line").first()).toBeVisible();
  await expect(snapshot).toHaveCSS("direction", "ltr");
  const layout = await snapshot.evaluate((pre) => {
    const lines = Array.from(pre.querySelectorAll(".line"));
    const key = JSON.parse(pre.textContent!).key;
    const value = Array.from(pre.querySelectorAll(".line > span")).find(
      (token) => token.textContent === JSON.stringify(key),
    );
    return {
      fits: pre.scrollWidth <= pre.clientWidth,
      intact:
        !!value &&
        value.getBoundingClientRect().height <=
          parseFloat(getComputedStyle(value).lineHeight) + 1,
      separated: lines.every((line, i) => {
        const style = getComputedStyle(line);
        return (
          style.padding === "0px" &&
          style.borderWidth === "0px" &&
          (i === 0 ||
            line.getBoundingClientRect().top >=
              lines[i - 1].getBoundingClientRect().bottom - 1)
        );
      }),
    };
  });
  expect(layout).toEqual({ fits: true, intact: true, separated: true });
  await run.locator("[data-view=history]").click();
  await expect(run.locator(".rw-compare")).toContainText(
    "Compare observations",
  );
  await run
    .getByRole("button", { name: "Accept", exact: true })
    .first()
    .click();
  await run.getByRole("button", { name: /Append selected changes/ }).click();
  await expect(page.locator("textarea")).toHaveValue(/3 active sessions/);
  expect(posts).toEqual([]);
  expect(errors).toEqual([]);
});
