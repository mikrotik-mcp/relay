// The en-fa weights also match TelegramMessenger/TinyASR@7a22af6ecb5b28aab96afb92be6b528b079a4d7d.
const base =
  "https://raw.githubusercontent.com/dkaraush/tinyasr/39021c5372df3d311c9968583c60331e03ab097b/";
const assets = [
  [
    "web/tinyasr.wasm",
    "runtime.wasm",
    "feaf674f85b66ff80243397f3c10f103d5eef92ffae277490601ea45af2eb0e7",
  ],
  [
    "models/fa.tzf.gz",
    "fa.bin",
    "aaec798b1752cac92070a21f76ade1eb5773d118990345006f92891978a81514",
  ],
  [
    "models/en-fa.tzf.gz",
    "en-fa.bin",
    "026ec5da9f9eede7619f2c18e1fe2766a389dd6368f998572d2edc7cb9e36411",
  ],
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
  const response = await fetch(base + path, {
    signal: AbortSignal.timeout(180000),
  });
  if (!response.ok)
    throw Error("TinyASR download failed: " + name + " " + response.status);
  const bytes = await response.bytes();
  if (!matches(bytes)) throw Error("TinyASR integrity check failed: " + name);
  await Bun.write(file, bytes);
}
export {};
