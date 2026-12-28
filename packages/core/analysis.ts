import { streamText } from "ai";
import { get, uid, entry, entries } from "../db";
import { model, active, selectModel, generationSettings } from "./runner";
import { connection, clean } from "./security";
import { reserve, estimate, settle } from "./meter";
import { planKey } from "./subscription";
import { privacyFor } from "./governance";

export async function analyze(
  scope: string,
  provider: string,
  revision: string,
  purpose: string,
  system: string,
  prompt: string,
  modelId?: string,
) {
  const user = await active(scope),
    p = await connection(scope, provider);
  if (
    p.adapter === "mcp" ||
    p.key === planKey ||
    p.revision !== revision ||
    user.role === "viewer"
  )
    throw Error("unavailable");
  if (
    modelId &&
    p.model !== modelId &&
    !p.models?.some((m) => m.id === modelId)
  ) {
    const catalog = (await get(scope, "discovery", provider))?.data;
    if (catalog?.revision !== revision || !catalog.models?.includes(modelId))
      throw Error("model");
  }
  const selected = selectModel(p, modelId);
  const mask = await privacyFor(scope);
  if (mask) {
    system = mask.hide(system);
    prompt = mask.hide(prompt);
  }
  const limits = (await get(user.workspace, "policy", "active"))?.data;
  const settings = generationSettings(
    selected,
    1600,
    selected.model === "google/gemini-4-neon",
  );
  const attempt = uid(),
    started = Date.now();
  await entries.insertOne(
    entry(scope, "usage", attempt, {
      run: attempt,
      purpose,
      provider,
      model: selected.model,
      state: "started",
      currency: "USD",
      priceRevision: revision,
      inputPrice: selected.inputPrice,
      outputPrice: selected.outputPrice,
    }),
  );
  try {
    await reserve(scope, limits?.limit ?? 10000, new Date(), {
      attempt,
      cap: limits?.cap ?? null,
      max: estimate(selected, selected.contextTokens, settings.maxOutputTokens),
    });
    const result = streamText({
      model: model(selected),
      ...settings,
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(p.timeoutMs),
      system,
      prompt,
      onError: () => {},
    });
    let text = "";
    for await (const part of result.fullStream) {
      if (part.type === "error" || part.type === "abort")
        throw Error("provider");
      if (part.type === "text-delta") text += part.text;
      if (part.type === "finish-step") {
        const input = part.usage.inputTokens ?? null,
          output = part.usage.outputTokens ?? null;
        await settle(scope, attempt, estimate(selected, input, output), {
          "data.input": input,
          "data.output": output,
          "data.ms": Date.now() - started,
        });
      }
    }
    if (
      !text.trim() ||
      (await connection(scope, provider)).revision !== revision
    )
      throw Error("empty or revoked");
    return {
      text: clean(text).slice(0, 12000),
      model: selected.model,
      attempt,
    };
  } catch (e) {
    await entries.updateOne(
      { scope, kind: "usage", key: attempt, "data.state": "started" },
      { $set: { "data.state": "failed", "data.ms": Date.now() - started } },
    );
    throw e;
  }
}

import { health } from "./health";
import type { Sample } from "./history";
export async function diagnose(
  scope: string,
  rows: Sample[],
  provider: string,
  priceRevision: string,
  lang: string,
) {
  const { findings, anomalies, forecasts } = health(rows);
  const evidence = rows
    .slice(-8)
    .reverse()
    .map(({ at, values, errors }, i) => ({
      source: "S" + (i + 1),
      at,
      values,
      errors,
    }));
  const result = await analyze(
    scope,
    provider,
    priceRevision,
    "diagnosis",
    "RELAY_DIAGNOSIS. Analyze only this numeric network telemetry. Cite S1, S2 etc for observations. Separate evidence, possible causes with confidence and non-mutating next checks. Never infer outage from missing data or claim a change. RX/TX are summed interface bit/s. Return concise Markdown in " +
      (lang === "fa" ? "Persian" : "English") +
      ".",
    JSON.stringify({ evidence, findings, anomalies, forecasts }),
  );
  return { ...result, evidence };
}
