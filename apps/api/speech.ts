import { z } from "zod";
import { id } from "../../packages/core/contracts";
import { neonModel, neonVoice, speechModel } from "../../packages/core/live";
import { reserve, settle } from "../../packages/core/meter";
import { clean, connection, transport } from "../../packages/core/security";
import { entries, entry, get, turns, uid } from "../../packages/db";

const speech = z.strictObject({
  run: id,
  text: z.string().trim().min(1).max(480),
});

// Synthesize through the same account and revision that received the voice turn.
export async function synthesize(
  scope: string,
  input: unknown,
  signal: AbortSignal,
) {
  const { run, text } = speech.parse(input);
  const row = await turns.findOne(
    { scope, key: run, "config.voice": true, "config.model": neonModel },
    { projection: { config: 1, chat: 1 } },
  );
  if (!row?.config.voiceSession) return new Response(null, { status: 404 });
  const provider = await connection(scope, row.config.provider);
  const discovery = (await get(scope, "discovery", provider.key))?.data;
  if (
    !provider.secret ||
    provider.revision !== row.config.revision ||
    discovery?.revision !== provider.revision ||
    !neonVoice({ ...provider, discovery })
  )
    return new Response(null, { status: 403 });
  const policy = (await get(scope.split("/")[0], "policy", "active"))?.data;
  if (policy?.cap != null) return new Response(null, { status: 403 });
  const request = transport(provider);
  const attempt = uid(),
    start = Date.now();
  await entries.insertOne(
    entry(scope, "usage", attempt, {
      run,
      chat: row.chat,
      state: "started",
      provider: provider.key,
      model: speechModel,
      currency: "USD",
      priceRevision: provider.revision,
    }),
  );
  try {
    await reserve(scope, policy?.limit ?? 10000, new Date(), {
      attempt,
      cap: null,
      max: null,
    });
  } catch {
    await entries.deleteOne({
      scope,
      kind: "usage",
      key: attempt,
      "data.month": { $exists: false },
    });
    return new Response(null, { status: 429 });
  }
  try {
    const response = await request(provider.url + "/audio/speech", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + provider.secret,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        input: clean(text),
        model: speechModel,
        voice: "Kore",
        response_format: "wav",
      }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(25000)]),
    });
    if (
      !response.ok ||
      !response.headers.get("content-type")?.startsWith("audio/wav") ||
      !response.body
    )
      throw Error("speech");
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.byteLength;
      if (size > 4_000_000) throw Error("speech size");
      chunks.push(chunk);
    }
    const wav = Buffer.concat(chunks);
    if (
      wav.toString("ascii", 0, 4) !== "RIFF" ||
      wav.toString("ascii", 8, 12) !== "WAVE"
    )
      throw Error("audio");
    return new Response(wav, {
      headers: { "Content-Type": "audio/wav", "Cache-Control": "no-store" },
    });
  } catch {
    return new Response(null, { status: 502 });
  } finally {
    await settle(scope, attempt, null, { "data.ms": Date.now() - start });
  }
}
