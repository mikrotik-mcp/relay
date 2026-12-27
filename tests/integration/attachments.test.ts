import { test, expect } from "bun:test";
import sharp from "sharp";
import { blob, upload, remove } from "../../packages/core/files";
import { uid, entries } from "../../packages/db";
function samplePDF() {
  const content = "BT /F1 12 Tf 12 50 Td (local password=private-test) Tj ET";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 180] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Length " + content.length + " >>\nstream\n" + content + "\nendstream",
  ];
  let data = "%PDF-1.4\n",
    xref = "xref\n0 6\n0000000000 65535 f \n";
  for (const [i, o] of objects.entries()) {
    xref += String(data.length).padStart(10, "0") + " 00000 n \n";
    data += i + 1 + " 0 obj\n" + o + "\nendobj\n";
  }
  return Buffer.from(
    data +
      xref +
      "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" +
      data.length +
      "\n%%EOF",
  );
}
test("PDF text is paginated, private values masked, images normalized without metadata", async () => {
  const scope = uid();
  try {
    const result = await upload(scope, "review.pdf", samplePDF());
    expect(result.preview).toContain("[p.1]");
    expect(result.preview).not.toContain("private-test");
    const image = sharp({
      create: { width: 24, height: 12, channels: 3, background: "blue" },
    }).withMetadata({ orientation: 3 });
    for (const type of ["png", "webp", "jpeg"] as const) {
      const cleaned = await upload(
        scope,
        "test." + type,
        await image.clone()[type]().toBuffer(),
      );
      const { file } = await blob(scope, cleaned.key);
      const meta = await sharp(await file.bytes()).metadata();
      expect(meta.format).toBe("jpeg");
      expect(meta.exif).toBeUndefined();
      await expect(blob("foreign", cleaned.key)).rejects.toThrow();
    }
    await expect(
      upload(
        scope,
        "bad.pdf",
        Buffer.concat([samplePDF(), Buffer.from("/OpenAction")]),
      ),
    ).rejects.toThrow();
  } finally {
    for await (const row of entries.find({ scope, kind: "file" }))
      await remove(scope, row.key);
    await entries.deleteMany({ scope });
  }
}, 20000);
