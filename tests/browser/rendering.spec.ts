import { test, expect } from "@playwright/test";

test("a saved answer renders RTL math and interactive durations without altering code or loading remote resources", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      if (event.blockedURI === "eval") throw new Error("Blocked dynamic evaluation");
    });
  });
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
    "- **نوع:** `preference`",
    "- **متن:** گزارش ترافیک را با واحد مگابیت بر ثانیه (Mbps) نمایش بده.",
    "",
    "7. Check home-ax3",
    "8. بررسی روتر",
    "   - `" + "long-alias-".repeat(12) + "`",
    "",
    "- [x] تأیید",
    "- [ ] Ready",
    "",
    "| روتر | RAM | زمان روشن بودن (Uptime) |",
    "|---|---|---|",
    "| **lab-edge** | 76.7% (785 / 1024 MiB) | 2w1d19h30m55s |",
    "| lab-west | ۱۳٪ | `3w6d1h13m41s` |",
    "",
    "| VPN | Status |",
    "|---|---|",
    "| WireGuard | 11 peers |",
    "| PPP | 3 active sessions |",
    "| IPsec | 0 sessions |",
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
  const rows = answer.locator(".reply-row");
  await expect(rows).toHaveCount(7);
  await expect(answer.locator("ol")).toHaveAttribute("start", "7");
  await expect(answer.getByRole("checkbox").first()).toBeChecked();
  await expect(answer.getByRole("checkbox").first()).toBeDisabled();
  await expect(answer.getByRole("checkbox").last()).not.toBeChecked();
  async function checkLists() {
    const markers = await rows.evaluateAll((items) =>
      items.slice(0, 4).map((row) => {
        const box = row.getBoundingClientRect();
        const text = row.children[0].getBoundingClientRect();
        const bubble = row.closest(".answer")!.getBoundingClientRect();
        return {
          inside:
            box.left >= bubble.left &&
            box.right <= bubble.right &&
            row.scrollWidth <= row.clientWidth,
          side:
            box.right - text.right > text.left - box.left ? "right" : "left",
        };
      }),
    );
    expect(markers.map((m) => m.side)).toEqual([
      "right",
      "right",
      "left",
      "right",
    ]);
    expect(markers.every((m) => m.inside)).toBe(true);
  }
  await checkLists();
  await expect(answer.locator(".reply-percent")).toHaveText(["76.7%", "۱۳٪"]);
  await expect(answer.locator(".reply-percent i").last()).toHaveAttribute(
    "style",
    /width: 13%/,
  );
  await expect(answer.locator(".reply-table td > bdi > svg")).toHaveCount(5);
  await expect(answer.locator(".reply-number")).toHaveText(["11", "3", "0"]);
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
  await checkLists();
  await expect(answer.locator('[data-symbol="wireguard"] > bdi')).toHaveCSS(
    "white-space",
    "nowrap",
  );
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
  await expect(pane.locator(".reply-row")).toHaveCount(7);
  await expect(pane.locator(".katex math mfrac")).toHaveCount(2);
  await expect(pane.locator(".elapsed")).toHaveCount(3);
  expect(requests).toEqual([]);
  expect(errors).toEqual([]);
});
