import { chromium } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { peers, peerImage } from "../apps/web/src/peers.ts";

// Generate the stills locally. History rows and image-only consumers need no GPU.
const library = dirname(
  fileURLToPath(import.meta.resolve("mochiz-world/standalone")),
);
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage();
  await page.route("**/*", (route) =>
    route.request().isNavigationRequest()
      ? route.fulfill({
          contentType: "text/html",
          body: '<script type="module" src="/mochiz.js"></script>',
        })
      : route.fulfill({ path: join(library, basename(route.request().url())) }),
  );
  await page.goto("http://mochi.local/");
  for (const [index, attributes] of peers.entries()) {
    await page.evaluate(
      (attrs) => {
        const bot = document.createElement("mochi-bot");
        for (const [name, value] of Object.entries(attrs))
          bot.setAttribute(name, value);
        document.body.replaceChildren(bot);
      },
      { ...attributes, size: "192", "frozen-at": "0.45" },
    );
    const data = await page
      .locator("mochi-bot[data-ready] canvas")
      .evaluate((canvas: HTMLCanvasElement) =>
        canvas.toDataURL("image/webp", 0.96),
      );
    if (!data.startsWith("data:image/webp;base64,"))
      throw Error("WebP unavailable");
    await writeFile(
      new URL("../apps/web/public" + peerImage(index), import.meta.url),
      Buffer.from(data.split(",")[1], "base64"),
    );
  }
} finally {
  await browser.close();
}
