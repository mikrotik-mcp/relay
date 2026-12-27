import { z } from "zod";
import { type Profile, label } from "./contracts";
import { transport } from "./security";

export async function discover(p: Profile, request = transport(p)) {
  if (p.adapter === "mcp") throw Error("provider");
  const headers = new Headers();
  if (p.adapter === "anthropic") {
    headers.set("x-api-key", p.secret);
    headers.set("anthropic-version", "2023-06-01");
  } else if (p.adapter === "google") headers.set("x-goog-api-key", p.secret);
  else if (p.secret) headers.set("authorization", "Bearer " + p.secret);
  const r = await request(p.url.replace(/\/$/, "") + "/models", {
    headers,
    signal: AbortSignal.timeout(p.timeoutMs),
  });
  if (!r.ok || !r.body) throw Error("discovery");
  const reader = r.body.getReader(),
    chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 2000000) throw Error("size");
      chunks.push(value);
    }
  } finally {
    await reader.cancel();
  }
  const body = JSON.parse(Buffer.concat(chunks).toString());
  if (p.adapter === "google")
    return z
      .object({ models: z.array(z.object({ name: label })) })
      .parse(body)
      .models.slice(0, 2000)
      .map((x) => x.name.replace(/^models\//, ""));
  return z
    .object({ data: z.array(z.object({ id: label })) })
    .parse(body)
    .data.slice(0, 2000)
    .map((x) => x.id);
}
