import { localEmbeddings } from "../../packages/core/local-providers";
import { Hono } from "hono";
import { z } from "zod";
import { entries, list, get, save, uid } from "../../packages/db";
import { analyze } from "../../packages/core/analysis";
import { alias, id } from "../../packages/core/contracts";
import {
  preferences,
  settings,
  indexDocument,
  choice,
  resolveChoice,
  retrieve,
} from "../../packages/core/intelligence";
import { history } from "../../packages/core/collector";
import { hour } from "../../packages/core/history";

export const intelligence = new Hono<{
  Variables: { scope: string; role: string };
}>();
intelligence.use("*", async (c, next) => {
  if (c.get("role") === "viewer") return c.body(null, 403);
  await next();
});
intelligence.get("/", async (c) => {
  const scope = c.get("scope");
  const docs = (
    await entries
      .find(
        { scope, kind: "knowledge" },
        { projection: { key: 1, "data.title": 1, "data.category": 1 } },
      )
      .sort({ created: -1 })
      .limit(60)
      .toArray()
  ).map((d) => ({
    key: d.key,
    title: d.data.title,
    category: d.data.category,
  }));
  const benchmarks = (await list(scope, "benchmark"))
    .slice(0, 10)
    .map((r) => ({ key: r.key, created: r.created, ...r.data }));
  return c.json({ prefs: await settings(scope), docs, benchmarks });
});
intelligence.put("/", async (c) => {
  const scope = c.get("scope"),
    prefs = preferences.parse(await c.req.json());
  for (const key of ["simple", "complex", "backup", "embedding"] as const) {
    const target = prefs[key];
    if (!target) continue;
    const profile = await resolveChoice(scope, target);
    if (key === "embedding" && !localEmbeddings(profile)) throw Error("local");
  }
  await save(scope, "intelligence", "settings", prefs);
  await entries.deleteMany({ scope, kind: "answer-cache" });
  return c.json({ ok: true });
});
intelligence.post("/documents", async (c) =>
  c.json({ key: await indexDocument(c.get("scope"), await c.req.json()) }),
);
intelligence.delete("/documents/:key", async (c) => {
  const scope = c.get("scope");
  await entries.deleteOne({
    scope,
    kind: "knowledge",
    key: id.parse(c.req.param("key")),
  });
  await entries.deleteMany({ scope, kind: "answer-cache" });
  return c.json({ ok: true });
});
intelligence.post("/search", async (c) => {
  const scope = c.get("scope");
  const { q } = z
    .strictObject({ q: z.string().trim().min(1).max(1000) })
    .parse(await c.req.json());
  return c.json(await retrieve(scope, q, await settings(scope)));
});
intelligence.delete("/cache", async (c) =>
  c.json({
    deleted: (
      await entries.deleteMany({ scope: c.get("scope"), kind: "answer-cache" })
    ).deletedCount,
  }),
);
intelligence.post("/benchmark", async (c) => {
  const scope = c.get("scope");
  const { models, mcp, revision, device } = z
    .strictObject({
      models: z.array(choice).min(1).max(4),
      mcp: id,
      revision: id,
      device: alias,
    })
    .parse(await c.req.json());
  const now = Date.now();
  const s = (
    await history(scope, mcp, revision, device, now - hour, now, false)
  ).at(-1);
  if (!s || s.values.cpu == null) throw Error("sample required");
  const { cpu, ppp, recent, routes4 } = s.values;
  const evidence = { cpu, ppp, recent, routes4 };
  const system =
    "Answer using just the supplied observation, no guesses. Return one JSON object with cpu (CPU percent), ppp (active PPP), recent (recent WireGuard), routes4 (active IPv4 routes), missing fields null. Numeric values only. No markdown.";
  const rows = await Promise.all(
    models.map(async (m) => {
      const start = Date.now();
      try {
        const r = await analyze(
          scope,
          m.provider,
          m.revision,
          "benchmark",
          system,
          JSON.stringify(evidence),
          m.model,
        );
        const bill = await get(scope, "usage", r.attempt);
        let score = 0;
        try {
          const answer = JSON.parse(
            r.text.replace(/^```(?:json)?|```$/g, "").trim(),
          );
          score = Object.entries(evidence).filter(
            ([k, v]) => answer[k] === (v ?? null),
          ).length;
        } catch {}
        return {
          model: m.model,
          provider: m.provider,
          ms: Date.now() - start,
          score,
          tokens: (bill?.data.input ?? 0) + (bill?.data.output ?? 0),
          micros: bill?.data.micros ?? null,
          ok: true,
        };
      } catch {
        return {
          model: m.model,
          provider: m.provider,
          ms: Date.now() - start,
          ok: false,
        };
      }
    }),
  );
  const key = uid();
  await save(scope, "benchmark", key, { rows, device, at: s.at });
  return c.json({ key, rows });
});
