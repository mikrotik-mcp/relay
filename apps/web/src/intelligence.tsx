import { useEffect, useState } from "react";
import { FieldSelect as Select } from "@/components/ui/field-select";
import { TextArea } from "@/components/affect/text-area";
import { api, Button as B, Input, type State, type Row, useLang } from "./ui";
import { ids } from "./provider-choice";
import type { Preferences, Choice } from "../../../packages/core/intelligence";

type Data = {
  prefs: Preferences;
  docs: { key: string; title: string; category: string }[];
  benchmarks: {
    key: string;
    device: string;
    at: number;
    rows: {
      provider: string;
      model: string;
      ok: boolean;
      ms: number;
      tokens: number;
      score: number;
      micros: number | null;
    }[];
  }[];
};
const code = (m?: Choice) =>
  m ? JSON.stringify([m.provider, m.revision, m.model]) : "";
export default function Intelligence({ state }: { state: State }) {
  const t = useLang();
  const choices = state.profiles
    .filter((p) => p.adapter !== "mcp" && p.key !== "local-codex")
    .flatMap((p) =>
      ids(p).map((model) => ({
        model,
        revision: p.revision,
        provider: p.key,
        name: p.name + " / " + model,
        local: [
          "http://127.0.0.1:11434/v1",
          "http://127.0.0.1:1234/v1",
        ].includes(p.url),
      })),
    );
  const select = (v: string): Choice | undefined => {
    const m = choices.find((c) => code(c) === v);
    return m && { provider: m.provider, model: m.model, revision: m.revision };
  };
  const sources = state.profiles.filter((p) => p.adapter === "mcp");
  const [data, set] = useState<Data>(),
    [prefs, edit] = useState<Preferences>(),
    [busy, lock] = useState(false),
    [message, show] = useState("");
  const [category, C] = useState("RouterOS"),
    [title, T] = useState(""),
    [text, X] = useState(""),
    [q, Q] = useState(""),
    [results, R] =
      useState<{ key: string; part: number; title: string; text: string }[]>(),
    [models, M] = useState<string[]>([]),
    [server, S] = useState(sources[0]?.key),
    [device, D] = useState(sources[0]?.devices[0]);
  const source = sources.find((p) => p.key === server);
  useEffect(() => {
    api("intelligence")
      .then((d: Data) => {
        set(d);
        edit(d.prefs);
      })
      .catch(() => show("Unavailable"));
  }, []);
  async function act(fn: () => Promise<void>) {
    lock(true);
    show("");
    try {
      await fn();
      set(await api("intelligence"));
    } catch {
      show(
        t(
          "Check access, model availability and input.",
          "دسترسی، مدل و ورودی را بررسی کنید.",
        ),
      );
    } finally {
      lock(false);
    }
  }
  const options = choices.map((m): [string, string] => [code(m), m.name]);
  if (!data || !prefs) return <p>{message || "…"}</p>;
  return (
    <div className="stack">
      {message && <p role="status">{message}</p>}
      <div className="sheet stack">
        <strong>{t("Model routing", "مسیریابی مدل")}</strong>
        <small>
          {t(
            "Overrides the picker in eligible text chats. A backup may receive the question on timeout, quota or server error before the first tool or answer. Excludes Plan, voice, agents, changes and attachments.",
            "در چت متنی مجاز بر انتخاب دستی مقدم است. مدل جایگزین پیش از اولین ابزار یا پاسخ در خطای سرویس یا سهمیه استفاده می‌شود. شامل پلن، صوت، عامل، تغییر و فایل نیست.",
          )}
        </small>
        {(["simple", "complex", "backup", "embedding"] as const).map((k) => {
          const label = {
            simple: t("Simple questions", "سؤال ساده"),
            complex: t("Analysis & comparisons", "تحلیل و مقایسه"),
            backup: t("Fallback", "جایگزین"),
            embedding: t("Local embeddings", "بردارهای محلی"),
          }[k];
          return (
            <div key={k}>
              <small>{label}</small>
              <Select
                label={label}
                value={code(prefs[k])}
                options={[
                  [
                    "",
                    k === "embedding"
                      ? t("Local keyword matching", "واژه‌های هم‌معنی")
                      : k === "backup"
                        ? t("Off", "خاموش")
                        : t("Chat selection", "انتخاب چت"),
                  ],
                  ...options.filter(
                    ([v]) =>
                      k !== "embedding" ||
                      choices.find((c) => code(c) === v)?.local,
                  ),
                ]}
                onChange={(v) => edit({ ...prefs, [k]: select(v) })}
              />
            </div>
          );
        })}
        <small>
          {t(
            "Connect Ollama or LM Studio in Providers. Choose a local embedding model before indexing for vector search.",
            "Ollama یا LM Studio را در ارائه‌دهندگان متصل کنید. برای جست‌وجوی برداری مدل محلی را پیش از ثبت اسناد انتخاب کنید.",
          )}
        </small>
        <label>
          <input
            type="checkbox"
            checked={prefs.prompt}
            onChange={(e) => edit({ ...prefs, prompt: e.target.checked })}
          />{" "}
          {t(
            "Provider prompt caching · OpenAI Responses / Anthropic",
            "کش پرامپت · OpenAI Responses / Anthropic",
          )}
        </label>
        <label>
          <input
            type="checkbox"
            checked={prefs.retrieval}
            onChange={(e) => edit({ ...prefs, retrieval: e.target.checked })}
          />{" "}
          {t(
            "Send matching knowledge excerpts in eligible chats",
            "ارسال بخش‌های مرتبط از دانش در چت‌های مجاز",
          )}
        </label>
        <small>
          {t(
            "Semantic cache · standalone definitions only",
            "کش معنایی · فقط تعریف‌های مستقل",
          )}
        </small>
        <Select
          label={t("Cache lifetime", "عمر کش")}
          options={["0", "5", "15", "60", "1440"].map((v) => [
            v,
            v === "0" ? t("Off", "خاموش") : v + " min",
          ])}
          value={String(prefs.ttl)}
          onChange={(v) => edit({ ...prefs, ttl: +v })}
        />
        <div className="row flex-wrap">
          <B
            disabled={busy}
            onClick={() =>
              act(async () => {
                await api("intelligence", prefs, "PUT");
                show(t("Saved", "ذخیره شد"));
              })
            }
          >
            {t("Save routing", "ذخیرهٔ مسیریابی")}
          </B>
          <B
            disabled={busy}
            onClick={() =>
              act(async () => {
                await api("intelligence/cache", undefined, "DELETE");
                show(t("Cleared", "پاک شد"));
              })
            }
          >
            {t("Clear cache", "پاک کردن کش")}
          </B>
        </div>
      </div>
      <div className="sheet stack">
        <strong>{t("Knowledge base", "پایگاه دانش")}</strong>
        <Select
          label={t("Document type", "نوع سند")}
          value={category}
          options={["RouterOS", "Organization", "Report"].map((v) => [v, v])}
          onChange={C}
        />
        {category === "Report" && (
          <Select
            label={t("Import answer", "ورود پاسخ")}
            value=""
            options={state.chats.map((c) => [c.key, c.title])}
            onChange={(id) =>
              act(async () => {
                const rows: Row[] = await api("chats/" + id);
                X(
                  rows
                    .findLast((r) => r.status === "done")
                    ?.output?.slice(0, 24000) ?? "",
                );
                T(state.chats.find((c) => c.key === id)!.title.slice(0, 100));
              })
            }
          />
        )}
        <Input
          label={t("Document title", "عنوان سند")}
          value={title}
          onChange={T}
        />
        <TextArea
          label={t("Reviewed text", "متن بازبینی‌شده")}
          value={text}
          onChange={(e) => X(e.currentTarget.value)}
          minRows={4}
          maxRows={9}
          maxLength={24000}
        />
        <input
          type="file"
          accept=".txt,.md"
          aria-label="Markdown"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file)
              void act(async () => {
                if (file.size > 96000) throw Error();
                const v = await file.text();
                if (v.length > 24000) throw Error();
                X(v);
                T(file.name.slice(0, 100));
              });
          }}
        />
        <B
          disabled={busy || !text.trim() || !title.trim()}
          onClick={() =>
            act(async () => {
              await api("intelligence/documents", { title, text, category });
              T("");
              X("");
            })
          }
        >
          {t("Index document", "ثبت سند")}
        </B>
        {data.docs.map((d) => (
          <div key={d.key} className="row flex-wrap">
            <small>{d.category}</small>
            <bdi>{d.title}</bdi>
            <B
              variant="ghost"
              disabled={busy}
              onClick={() =>
                act(async () => {
                  if (confirm(t("Delete document?", "سند حذف شود؟"))) {
                    await api(
                      "intelligence/documents/" + d.key,
                      undefined,
                      "DELETE",
                    );
                    R(undefined);
                  }
                })
              }
            >
              {t("Delete", "حذف")}
            </B>
          </div>
        ))}
        <Input
          label={t("Search knowledge", "جست‌وجوی دانش")}
          value={q}
          onChange={Q}
        />
        <B
          disabled={busy || !q.trim()}
          onClick={() =>
            act(async () => R(await api("intelligence/search", { q })))
          }
        >
          {t("Find excerpts", "یافتن بخش‌ها")}
        </B>
        {results?.map((r) => (
          <article key={r.key + r.part}>
            <strong>
              {r.title} · #{r.part}
            </strong>
            <p dir="auto" style={{ overflowWrap: "anywhere" }}>
              {r.text}
            </p>
          </article>
        ))}
        {results?.length === 0 && (
          <small>{t("No matches", "موردی پیدا نشد")}</small>
        )}
      </div>
      <div className="sheet stack">
        <strong>{t("Model benchmark", "ارزیابی مدل‌ها")}</strong>
        <small>
          {t(
            "Send four numbers from the last hour to up to four models. Scored on CPU, PPP, WireGuard and IPv4 extraction. Usage is metered.",
            "چهار مقدار ساعت اخیر برای حداکثر چهار مدل ارسال می‌شود. دقت گزارش CPU، PPP، وایرگارد و IPv4 سنجیده می‌شود. مصرف محاسبه می‌شود.",
          )}
        </small>
        <Select
          label="MCP"
          options={sources.map((p) => [p.key, p.name])}
          value={server ?? ""}
          onChange={(v) => {
            S(v);
            D(sources.find((p) => p.key === v)!.devices[0]);
          }}
        />
        <Select
          label={t("Benchmark router", "روتر ارزیابی")}
          options={(source?.devices ?? []).map((d) => [d, d])}
          value={device ?? ""}
          onChange={D}
        />
        <Select
          label={t("Add model", "افزودن مدل")}
          value=""
          options={options.filter(([v]) => !models.includes(v))}
          disabled={models.length >= 4}
          onChange={(v) => M([...models, v])}
        />
        {models.map((k) => (
          <B key={k} onClick={() => M(models.filter((v) => v !== k))}>
            {choices.find((c) => code(c) === k)?.name} ×
          </B>
        ))}
        <B
          disabled={busy || !models.length || !device}
          onClick={() =>
            act(async () => {
              await api("intelligence/benchmark", {
                models: models.map(select),
                mcp: server,
                revision: source?.revision,
                device,
              });
            })
          }
        >
          {t("Run benchmark", "اجرای ارزیابی")}
        </B>
        {data.benchmarks.map((b) => (
          <div key={b.key}>
            <small>
              {b.device} · {new Date(b.at).toLocaleString()}
            </small>
            {b.rows.map((r, i) => (
              <p key={i} dir="ltr">
                {r.model} ·{" "}
                {r.ok
                  ? r.score +
                    "/4 · " +
                    r.tokens +
                    " tokens · " +
                    (r.micros == null ? "—" : "$" + r.micros / 1e6)
                  : "Failed"}{" "}
                · {r.ms} ms
              </p>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
