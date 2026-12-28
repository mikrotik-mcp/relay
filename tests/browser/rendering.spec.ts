import { test, expect } from "@playwright/test";

test("a saved answer renders RTL math and interactive durations without altering code or loading remote resources", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.goto("/chat");
  await page.getByText("فارسی", { exact: true }).click();
  await page.locator("input[type=password]").fill(process.env.OWNER_PASSWORD!);
  await page.locator("input[type=password]").press("Enter");
  await page.locator("textarea").fill("CPU and uptime for lab-edge");
  await page.locator("textarea").press("Enter");
  const answer = page.locator(".answer").first();
  await expect(answer.locator(".elapsed time")).toHaveText("04:12:07");
  const id = new URL(page.url()).pathname.split("/").at(-1);
  const output = [
    "بررسی روترها",
    "",
    "| روتر | RAM | زمان روشن بودن (Uptime) |",
    "|---|---|---|",
    "| **lab-edge** | 76.7% (785 / 1024 MiB) | 2w1d19h30m55s |",
    "| lab-west | 13% | `3w6d1h13m41s` |",
    "",
    "**فرمول محاسبه:**",
    String.raw`$$\text{RAM (\%)} = \left(\frac{\text{Used RAM}}{\text{Total RAM}}\right) \times 100$$`,
    "",
    "Elapsed 2h4m. Clock 10:11:12. Router ID wan-3w4d. Cost $5 and $20.",
    "",
    "$$",
    String.raw`\frac{x}{y}`,
    "$$",
    "",
    "Inline $a^2$",
    "",
    "```text",
    String.raw`uptime 2w1d19h30m55s $$\frac{x}{y}$$`,
    "```",
    "",
    String.raw`$$\href{https://example.invalid}{blocked}$$`,
    "",
    "![remote](https://example.invalid/a.png) <script>throw 1</script>",
  ].join("\n");
  await page.route("**/api/chats/" + id, async (route) => {
    const response = await route.fetch();
    const rows = await response.json();
    await route.fulfill({ response, json: [{ ...rows[0], output }] });
  });
  const requests: string[] = [];
  page.on("request", (r) => {
    if (
      r.url().includes("example.invalid") ||
      (r.method() === "POST" && r.url().includes("/runs"))
    )
      requests.push(r.url());
  });
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text().slice(0, 100));
  });
  await page.reload();
  await expect(answer.locator(".katex math mfrac")).toHaveCount(2);
  await expect(answer.locator(".katex math msup")).toHaveCount(1);
  await expect(answer.locator(".katex-display .mfrac")).toHaveCount(2);
  await expect(answer.locator(".elapsed time")).toHaveText([
    "19:30:55",
    "01:13:41",
    "02:04:00",
  ]);
  await expect(answer.locator(".elapsed").first()).toContainText("15 روز");
  await expect(answer).toContainText("Clock 10:11:12. Router ID wan-3w4d.");
  await expect(answer.locator("pre")).toContainText("uptime 2w1d19h30m55s");
  await expect(answer).toContainText("Cost $5 and $20");
  await expect(answer.locator("a,img,script")).toHaveCount(0);
  await answer.locator(".elapsed").first().press("Enter");
  await expect(page.locator(".elapsed-detail code")).toHaveText(
    "2w1d19h30m55s",
  );
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(answer.locator("tbody tr").first()).toHaveCSS("display", "grid");
  await expect(answer.locator("td:nth-child(2) bdi").first()).toHaveCSS(
    "direction",
    "ltr",
  );
  expect(await answer.evaluate((el) => el.clientWidth >= el.scrollWidth)).toBe(
    true,
  );
  await page.locator(".inspect-run").first().click();
  const pane = page.locator(".kit-answer");
  await expect(pane.locator(".katex math mfrac")).toHaveCount(2);
  await expect(pane.locator(".elapsed")).toHaveCount(3);
  expect(requests).toEqual([]);
  expect(errors).toEqual([]);
});
