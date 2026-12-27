import { mkdir, unlink } from "node:fs/promises";
import { get, uid, entry, entries } from "../db";
import { clean } from "./security";
import { z } from "zod";
const path = (key: string) => ".data/" + z.uuid().parse(key);
export async function upload(scope: string, raw: string, bytes: Uint8Array) {
  if (
    (await entries.countDocuments({ scope, kind: "file" })) >= 20 ||
    !bytes.byteLength ||
    bytes.byteLength > 4_000_000
  )
    throw Error("quota");
  const name = clean(
    z
      .string()
      .regex(/^[\p{L}\p{N}_. -]{1,120}\.[a-zA-Z]+$/u)
      .parse(raw),
  );
  const ext = name.split(".").at(-1)!.toLowerCase();
  const image = ["jpg", "png", "jpeg", "webp"].includes(ext);
  const child = Bun.spawn(
    [process.execPath, "--no-env-file", import.meta.dir + "/parse.ts", ext],
    { stdin: bytes, env: {}, stderr: "ignore", stdout: "pipe", timeout: 8000 },
  );
  const output = await new Response(child.stdout).bytes();
  if ((await child.exited) !== 0 || !output.length || output.length > 4_000_000)
    throw Error("format");
  const content = image ? output : clean(new TextDecoder().decode(output));
  const key = uid();
  await mkdir(".data", { recursive: true, mode: 0o700 });
  await Bun.write(path(key), content, { mode: 0o600 });
  const data = { name, image, size: Bun.file(path(key)).size };
  try {
    await entries.insertOne(entry(scope, "file", key, data));
  } catch (e) {
    await unlink(path(key));
    throw e;
  }
  return {
    key,
    ...data,
    preview: typeof content === "string" ? content : null,
  };
}
export async function blob(scope: string, key: string) {
  const row = await get(scope, "file", key);
  if (!row) throw Error("file");
  return {
    file: Bun.file(path(key)),
    image: !!row.data.image,
    name: String(row.data.name),
  };
}
export async function remove(scope: string, key: string) {
  if ((await entries.deleteOne({ scope, kind: "file", key })).deletedCount)
    await unlink(path(key));
}
