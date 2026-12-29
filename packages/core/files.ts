import { serverSettings } from "./server-settings";
import { mkdir, unlink, readdir, lstat } from "node:fs/promises";
import { get, uid, entry, entries, client } from "../db";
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
    await client.withSession((session) =>
      session.withTransaction(async () => {
        await entries.updateOne(
          { scope, kind: "file-quota", key: "counter" },
          {
            $inc: { "data.generation": 1 },
            $setOnInsert: { created: new Date() },
          },
          { upsert: true, session },
        );
        if (
          (await entries.countDocuments(
            { scope, kind: "file" },
            { session },
          )) >= 20
        )
          throw Error("quota");
        await entries.insertOne(entry(scope, "file", key, data), { session });
      }),
    );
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
  if (
    !row ||
    expired(row.created, (await serverSettings()).settings.retentionDays)
  )
    throw Error("file");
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

function expired(date: Date, retention: number) {
  return retention > 0 && +date < Date.now() - retention * 86400000;
}
export async function sweepFiles() {
  const retention = (await serverSettings()).settings.retentionDays;
  if (!retention) return;
  await mkdir(".data", { recursive: true, mode: 0o700 });
  for await (const row of entries.find({
    kind: "file",
    created: { $lt: new Date(Date.now() - retention * 86400000) },
  })) {
    await remove(row.scope, row.key).catch(() =>
      console.warn("File cleanup incomplete"),
    );
  }
  for (const key of await readdir(".data")) {
    if (!z.uuid().safeParse(key).success) continue;
    const meta = await lstat(path(key)).catch(() => null);
    if (
      meta?.isFile() &&
      meta.mtimeMs < Date.now() - 86400000 &&
      !(await entries.findOne({ kind: "file", key }))
    )
      await unlink(path(key));
  }
}
