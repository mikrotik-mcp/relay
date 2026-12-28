import { z } from "zod";
import { createHash } from "node:crypto";
import { entries, entry, get, list, uid, save } from "../db";
import { id, label, type Turn, type Profile } from "./contracts";
import { connection, transport, safeNote, clean } from "./security";
import { planKey } from "./subscription";
import { policyFor } from "./governance";

export const choice = z.strictObject({
  provider: id,
  revision: id,
  model: label,
});
export type Choice = z.infer<typeof choice>;
export const preferences = z.strictObject({
  simple: choice.optional(),
  complex: choice.optional(),
  backup: choice.optional(),
  embedding: choice.optional(),
  retrieval: z.boolean().default(false),
  prompt: z.boolean().default(false),
  ttl: z.number().int().min(0).max(1440).default(0),
});
export type Preferences = z.infer<typeof preferences>;
export const digest = (data: unknown) =>
  createHash("sha256").update(JSON.stringify(data)).digest("hex");
export const settings = async (scope: string) =>
  preferences.parse((await get(scope, "intelligence", "settings"))?.data ?? {});
export async function resolveChoice(scope: string, c: Choice, tools = false) {
  const p = await connection(scope, c.provider);
  if (
    p.key === planKey ||
    p.adapter === "mcp" ||
    p.revision !== c.revision ||
    (tools && !p.tools)
  )
    throw Error("model");
  if (p.model !== c.model && !p.models?.some((m) => m.id === c.model)) {
    const catalog = (await get(scope, "discovery", c.provider))?.data;
    if (catalog?.revision !== p.revision || !catalog.models?.includes(c.model))
      throw Error("model");
  }
  return p;
}
export function local(p: Profile) {
  return (
    p.adapter === "openai" &&
    ["http://127.0.0.1:11434/v1", "http://127.0.0.1:1234/v1"].includes(p.url)
  );
}
export function classify(input: string) {
  return input.length > 480 ||
    /analy[sz]|compare|diagnos|troubleshoot|root cause|audit|drift|why|مقایسه|تحلیل|مشکل|علت|چرا|عیب/.test(
      input.toLowerCase(),
    )
    ? "complex"
    : "simple";
}
export function eligible(t: Turn, agent?: string) {
  return (
    !agent &&
    !t.change &&
    !t.voice &&
    !t.files.length &&
    !t.plan &&
    t.provider !== planKey
  );
}
export function general(t: Turn) {
  return (
    eligible(t) &&
    !t.parent &&
    !t.skill &&
    !t.mentions?.length &&
    /^(what is |explain |define |تعریف |توضیح |.{1,60} چیست)/i.test(
      t.input.trim(),
    ) &&
    !/live|current|my |today|now|latest|status|time|الان|آخرین|فعلی|امروز|وضعیت|من |@|\d/i.test(
      t.input,
    )
  );
}
export function promptKey(scope: string, profile: Profile, context: string) {
  return digest([scope, profile.key, profile.revision, context]);
}

const terms = (s: string) =>
  s
    .toLowerCase()
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/wire[ -]?guard|وایرگارد/g, "wg")
    .replace(/مسیریابی|routes?|routing/g, "route")
    .replace(/processor|پردازنده/g, "cpu")
    .replace(/حافظه|رم|memory/g, "ram")
    .replace(/ترافیک/g, "traffic")
    .replace(/شبکه/g, "network")
    .replace(/تونل/g, "tunnel")
    .match(/[\p{L}\p{N}_]+/gu) ?? [];
function bag(s: string) {
  return [
    ...new Set(
      terms(s).filter(
        (w) =>
          ![
            "a",
            "the",
            "of",
            "is",
            "what",
            "explain",
            "please",
            "define",
            "چیست",
            "را",
            "در",
            "توضیح",
            "بده",
            "و",
          ].includes(w),
      ),
    ),
  ];
}
export function similarity(a: string, b: string) {
  const x = bag(a),
    y = new Set(bag(b));
  return x.length && y.size
    ? x.filter((w) => y.has(w)).length / Math.sqrt(x.length * y.size)
    : 0;
}
function cosine(a: number[], b: number[]) {
  if (a.length !== b.length || !a.length) return 0;
  const dot = (a: number[], b: number[]) =>
    a.reduce((n, x, i) => n + x * b[i], 0);
  return dot(a, b) / Math.sqrt(dot(a, a) * dot(b, b)) || 0;
}
async function embed(scope: string, c: Choice, texts: string[]) {
  const p = await resolveChoice(scope, c);
  if (!local(p)) throw Error("local embeddings required");
  const r = await transport(p)(p.url + "/embeddings", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer " + p.secret,
    },
    body: JSON.stringify({ input: texts, model: c.model }),
  });
  if (!r.ok) throw Error("embeddings");
  const { data } = z
    .object({
      data: z
        .array(
          z.object({
            index: z.number().int(),
            embedding: z.array(z.number()).min(1).max(4096),
          }),
        )
        .length(texts.length),
    })
    .parse(await r.json());
  const sorted = data.sort((a, b) => a.index - b.index);
  if (
    sorted.some(
      (v, i) =>
        v.index !== i || v.embedding.length !== sorted[0].embedding.length,
    )
  )
    throw Error("vectors");
  return sorted.map((v) => v.embedding);
}
export const documentSpec = z.strictObject({
  title: label,
  category: z.enum(["RouterOS", "Organization", "Report"]),
  text: z.string().trim().min(1).max(24000).refine(safeNote),
});
export async function indexDocument(scope: string, raw: unknown) {
  const doc = documentSpec.parse(raw);
  if (!safeNote(doc.title)) throw Error("title");
  const { embedding } = await settings(scope);
  const chunks = doc.text.match(/[\s\S]{1,950}/gu) ?? [];
  const vectors = embedding ? await embed(scope, embedding, chunks) : [];
  const key = uid();
  if ((await entries.countDocuments({ scope, kind: "knowledge" })) >= 60)
    throw Error("capacity");
  await entries.insertOne(
    entry(scope, "knowledge", key, {
      title: doc.title,
      category: doc.category,
      chunks,
      vectors,
      embedding: digest(embedding ?? null),
    }),
  );
  return key;
}
export async function retrieve(
  scope: string,
  input: string,
  prefs: Preferences,
) {
  const docs = await list(scope, "knowledge");
  if (!docs.length) return [];
  const vector = prefs.embedding
    ? (await embed(scope, prefs.embedding, [input]))[0]
    : undefined;
  return docs
    .flatMap(
      (d) =>
        d.data.chunks.map((text: string, i: number) => {
          const score =
            vector &&
            d.data.embedding === digest(prefs.embedding ?? null) &&
            d.data.vectors[i]
              ? cosine(vector, d.data.vectors[i])
              : similarity(input, d.data.title + " " + text);
          return {
            key: d.key,
            title: d.data.title as string,
            part: i + 1,
            text,
            score,
          };
        }) as {
          key: string;
          title: string;
          part: number;
          text: string;
          score: number;
        }[],
    )
    .filter((v) => v.score > 0.08)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);
}

export async function cacheLookup(
  scope: string,
  input: string,
  context: unknown,
  prefs: Preferences,
) {
  const group = digest([context, prefs, await policyFor(scope)]),
    now = Date.now();
  const embedding = prefs.embedding
    ? (await embed(scope, prefs.embedding, [input]))[0]
    : [];
  const rows = await entries
    .find({
      scope,
      kind: "answer-cache",
      "data.group": group,
      "data.expires": { $gt: now },
    })
    .sort({ created: -1 })
    .limit(80)
    .toArray();
  const best = rows.find(({ data: d }) => {
    if (input === d.question) return true;
    const lexical = similarity(input, d.question);
    const neg = /\b(not|without|disable|no)\b|نیست|بدون|غیر|نکن/i;
    if (neg.test(input) || neg.test(d.question) || !bag(input).length)
      return false;
    return embedding.length
      ? cosine(embedding, d.embedding) > 0.96 && lexical >= 0.5
      : lexical > 0.999 &&
          terms(input).length >= 2 &&
          bag(input).join(" ") === bag(d.question).join(" ");
  });
  return {
    hit: best?.data.answer as string | undefined,
    at: best?.created as Date | undefined,
    store: async (answer: string) => {
      if (!answer.trim() || answer.length > 12000) return;
      await entries.deleteMany({
        scope,
        kind: "answer-cache",
        "data.expires": { $lte: Date.now() },
      });
      await save(scope, "answer-cache", digest([group, input]), {
        group,
        question: clean(input),
        embedding,
        answer: clean(answer),
        expires: now + 60000 * prefs.ttl,
      });
    },
  };
}
