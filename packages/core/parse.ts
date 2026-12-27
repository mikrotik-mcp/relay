import { fileTypeFromBuffer } from "file-type";
import sharp from "sharp";
const bytes = Buffer.from(await Bun.stdin.arrayBuffer());
const ext = process.argv[2];
const detected = await fileTypeFromBuffer(bytes);
if (!bytes.length || bytes.length > 4_000_000) throw Error("size");
let text = "";
if (["jpeg", "jpg", "png", "webp"].includes(ext)) {
  if (detected?.ext !== (ext === "jpeg" ? "jpg" : ext)) throw Error("format");
  const image = sharp(bytes, { limitInputPixels: 12000000, failOn: "warning" });
  const meta = await image.metadata();
  if ((meta.pages ?? 1) > 1) throw Error("animated");
  const result = await image
    .rotate()
    .resize({
      width: 1600,
      height: 1600,
      fit: "inside",
      withoutEnlargement: true,
    })
    .jpeg()
    .toBuffer();
  await Bun.write(Bun.stdout, result);
} else {
  if (ext === "pdf") {
    if (
      detected?.ext !== "pdf" ||
      /\/(?:JavaScript|JS|Launch|EmbeddedFile|OpenAction)\b/.test(
        bytes.toString("latin1"),
      )
    )
      throw Error("unsafe");
    const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const doc = await getDocument({
      data: new Uint8Array(bytes),
      disableFontFace: true,
      stopAtErrors: true,
      verbosity: 0,
    }).promise;
    if (doc.numPages > 30) throw Error("pages");
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      text +=
        "[p." +
        n +
        "] " +
        (await page.getTextContent()).items
          .map((x) => ("str" in x ? x.str : ""))
          .join(" ") +
        "\n";
      if (text.length > 20000) break;
    }
  } else {
    if (detected || !["txt", "csv", "log", "rsc"].includes(ext))
      throw Error("type");
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    if (
      Array.from(text).some(
        (c) => c.charCodeAt(0) < 32 && !["\n", "\t", "\r"].includes(c),
      ) ||
      /^#!|<script\b/i.test(text)
    )
      throw Error("binary");
    text = text
      .slice(0, 20000)
      .split("\n")
      .map((l, i) => "[" + (i + 1) + "] " + l)
      .join("\n");
  }
  if (!text.trim()) throw Error("empty");
  await Bun.write(Bun.stdout, text.slice(0, 20000));
}
