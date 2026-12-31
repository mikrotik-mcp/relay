import { streamText, tool } from "ai";
import { get, uid, entry, entries } from "../db";
import { model, active, selectModel, generationSettings } from "./runner";
import { connection, clean, transport } from "./security";
import { reserve, estimate, settle } from "./meter";
import { planKey, planSettings } from "./subscription";
import type { PlanOptions } from "./plan-models";
import { dashboardTool } from "./dashboard";
import { privacyFor } from "./governance";

import { localStream } from "./local-stream";
export async function analyze(
  scope: string,
  provider: string,
  revision: string,
  purpose: string,
  system: string,
  prompt: string,
  modelId?: string,
  context?: {
    plan?: PlanOptions;
    signal: AbortSignal;
    devices: string[];
    mode?: "logs";
  },
) {
  const dashboard = context?.mode === "logs" ? undefined : context;
  const user = await active(scope),
    p = await connection(scope, provider);
  if (
    p.adapter === "mcp" ||
    (dashboard && !p.tools) ||
    (context?.plan && p.key !== planKey) ||
    (p.key === planKey &&
      (!context || user.role !== "admin" || !scope.endsWith("/owner"))) ||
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
  const plan =
    p.key === planKey ? planSettings(selected.model, context?.plan) : undefined;
  const mask = await privacyFor(scope, context?.devices);
  if (mask) {
    system = mask.hide(system);
    prompt = mask.hide(prompt);
  }
  const limits = (await get(user.workspace, "policy", "active"))?.data;
  const settings = generationSettings(
    selected,
    dashboard ? 6000 : 1600,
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
  const inference = localStream(selected);
  try {
    await reserve(scope, limits?.limit ?? 10000, new Date(), {
      attempt,
      cap: limits?.cap ?? null,
      max: estimate(selected, selected.contextTokens, settings.maxOutputTokens),
    });
    const native = !!dashboard && p.key !== planKey;
    const result = streamText({
      model: model(
        selected,
        inference?.wrap(transport(selected, plan)) ?? transport(selected, plan),
      ),
      timeout: inference?.timeout,
      ...(native
        ? {
            tools: {
              build_dashboard: tool({
                description:
                  "Request read-only MikroTik MCP operations and bind the resulting data to widgets in display order. One call for the whole dashboard.",
                inputSchema: dashboardTool,
              }),
            },
            toolChoice: "required" as const,
          }
        : {}),
      ...settings,
      maxRetries: 0,
      abortSignal: AbortSignal.any([
        ...(inference
          ? []
          : [AbortSignal.timeout(p.key === planKey ? 180000 : p.timeoutMs)]),
        ...(context ? [context.signal] : []),
      ]),
      system,
      prompt,
      onError: () => {},
    });
    let text = "";
    const calls: unknown[] = [];
    for await (const part of result.fullStream) {
      if (part.type === "error" || part.type === "abort")
        throw Error("provider");
      if (part.type === "text-delta") text += part.text;
      if (part.type === "tool-call")
        calls.push(
          part.toolName === "build_dashboard" ? part.input : undefined,
        );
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
      (!native && !text.trim()) ||
      (await connection(scope, provider)).revision !== revision
    )
      throw Error("empty or revoked");
    return {
      text: clean(text).slice(0, 12000),
      model: selected.model,
      attempt,
      ...(dashboard && {
        dashboardInput: native
          ? calls.length === 1
            ? calls[0]
            : undefined
          : text.trim(),
        resolve: mask?.resolve,
      }),
    };
  } catch (e) {
    await entries.updateOne(
      { scope, kind: "usage", key: attempt, "data.state": "started" },
      { $set: { "data.state": "failed", "data.ms": Date.now() - started } },
    );
    throw e;
  } finally {
    inference?.close();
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
