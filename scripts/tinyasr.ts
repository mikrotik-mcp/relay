import { tinyBase, tinyPacks, bundled } from "../packages/core/tinyasr";
const assets = [
  [
    "web/tinyasr.wasm",
    "runtime.wasm",
    "feaf674f85b66ff80243397f3c10f103d5eef92ffae277490601ea45af2eb0e7",
  ],
  [
    "models/tinylid.bin.gz",
    "lid.bin",
    "3c5a84e8ef21c8245f07a9fe1f3ea2c0bf1366b2a2db7ecc26668d491ecf8e79",
  ],
  ...tinyPacks
    .filter(bundled)
    .map((p) => ["models/" + p.id + ".tzf.gz", p.id + ".bin", p.sha256]),
  [
    "models/silero_vad.onnx.gz",
    "vad.bin",
    "4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13",
  ],
];
for (const [path, name, hash] of assets) {
  const file = Bun.file("apps/web/public/tinyasr/" + name);
  const matches = (bytes: Uint8Array) =>
    new Bun.CryptoHasher("sha256").update(bytes).digest("hex") === hash;
  if ((await file.exists()) && matches(await file.bytes())) continue;
  const response = await fetch(tinyBase + path, {
    signal: AbortSignal.timeout(180000),
  });
  if (!response.ok)
    throw Error("TinyASR download failed: " + name + " " + response.status);
  const bytes = await response.bytes();
  if (!matches(bytes)) throw Error("TinyASR integrity check failed: " + name);
  await Bun.write(file, bytes);
}
