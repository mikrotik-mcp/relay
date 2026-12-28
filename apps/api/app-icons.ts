import { isIP } from "node:net";
import { createHash } from "node:crypto";
import type { Profile } from "../../packages/core/contracts";
import { inspectApp } from "../../packages/core/mcp-client";
import { pinned } from "../../packages/core/security";

type Icons = Awaited<ReturnType<typeof inspectApp>>["icons"];
const limit = 256 * 1024;
const types = /^image\/(svg\+xml|png|jpeg|webp|gif)$/;

export async function readIcon(src: string, base: string) {
  let bytes: Buffer, type: string;
  if (src.startsWith("data:")) {
    if (src.length > limit * 2) throw Error("size");
    const i = src.indexOf(",");
    if (i < 6) throw Error("icon");
    const [mime, ...params] = src.slice(5, i).split(";");
    type = mime;
    bytes = params.includes("base64")
      ? Buffer.from(src.slice(i + 1), "base64")
      : Buffer.from(decodeURIComponent(src.slice(i + 1)));
  } else {
    const url = new URL(src, base);
    if (
      url.protocol !== "https:" ||
      isIP(url.hostname.replace(/^\[|\]$/g, "")) ||
      !url.hostname.includes(".") ||
      url.username ||
      url.password ||
      url.port ||
      url.href.length > 2048
    )
      throw Error("icon URL");
    // Never use the server's credentials or client headers for an icon.
    const response = await pinned(url.href)(url, {
      signal: AbortSignal.timeout(6000),
    });
    type = response.headers.get("content-type")?.split(";")[0].trim() ?? "";
    if (
      !types.test(type) ||
      !response.ok ||
      !response.body ||
      Number(response.headers.get("content-length")) > limit
    ) {
      await response.body?.cancel();
      throw Error("icon");
    }
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > limit) throw Error("size");
      chunks.push(chunk);
    }
    bytes = Buffer.concat(chunks);
  }
  if (!types.test(type) || !bytes.length || bytes.length > limit)
    throw Error("icon");
  return { type, data: bytes.toString("base64") };
}

export function previewProfile(p: Omit<Profile, "revision">): Profile {
  const revision = createHash("sha256")
    .update(
      JSON.stringify([
        p.url,
        p.launch,
        p.headers,
        p.secret,
        p.clientId,
        p.issuer,
        p.oauthScope,
      ]),
    )
    .digest("hex");
  return { ...p, key: "preview", revision };
}
export const iconKey = (scope: string, p: { key: string; revision: string }) =>
  "mcp-icon:" + scope + ":" + p.key + ":" + p.revision;
export async function cacheIcon(
  redis: Bun.RedisClient,
  scope: string,
  p: Profile,
  icons: Icons,
) {
  const key = iconKey(scope, p);
  for (const { src } of (icons ?? []).slice(0, 3)) {
    const icon = await readIcon(src, p.url).catch(() => null);
    if (icon) {
      await redis.set(key, JSON.stringify(icon), "EX", 86400);
      return icon;
    }
  }
  await redis.set(key, "null", "EX", 600);
  return null;
}
export async function appIcon(
  redis: Bun.RedisClient,
  scope: string,
  p: Profile,
) {
  const cached = await redis.get(iconKey(scope, p));
  if (cached !== null) return JSON.parse(cached);
  // Only an explicit test or a device operation may launch a process.
  if (p.launch) return null;
  const info = await inspectApp(p, true).catch(() => null);
  return cacheIcon(redis, scope, p, info?.icons);
}
