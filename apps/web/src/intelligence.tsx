import { useUrlTab } from "./use-url-tab";
import { localEmbeddings } from "../../../packages/core/local-providers";
import { useEffect, useState } from "react";
import { Switch, Tabs } from "radix-ui";
import {
  ArrowUpFromLine,
  BookOpen,
  ChartNoAxesColumn,
  Check,
  Database,
  FileText,
  GitFork,
  Layers,
  MessagesSquare,
  Network,
  Play,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Timer,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import "../styles/intelligence.css";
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

function RoutingMap({ prefs }: { prefs: Preferences }) {
  return (
    <div className="ai-map" aria-hidden="true">
      <svg viewBox="0 0 202 216" preserveAspectRatio="none">
        <path className="simple" d="M80 108 H102 C150 108 122 36 168 36 H202" />
        <path className="complex" d="M80 108 H202" />
        <path
          className="backup"
          data-disabled={!prefs.backup}
          d="M80 108 H102 C150 108 122 180 168 180 H202"
        />
      </svg>
      <div className="ai-stack">
        <i />
        <i />
        <i />
        <Sparkles size={28} />
      </div>
    </div>
  );
}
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
        local: localEmbeddings(p),
      })),
    );
  const select = (v: string): Choice | undefined => {
    const m = choices.find((c) => code(c) === v);
    return m && { provider: m.provider, model: m.model, revision: m.revision };
  };
  const sources = state.profiles.filter((p) => p.adapter === "mcp");
  const [data, set] = useState<Data>(),
    [prefs, setPrefs] = useState<Preferences>(),
    [busy, lock] = useState(false),
    [message, show] = useState("");
  const [tab, selectTab] = useUrlTab<string>("routing", ["routing", "knowledge", "benchmark"]);
  const [category, C] = useState("RouterOS"),
    [title, T] = useState(""),
    [text, setText] = useState(""),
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
        setPrefs(d.prefs);
      })
      .catch(() => show(t("Unavailable", "در دسترس نیست")));
  }, []);
  function edit(next: Preferences) {
    show("");
    setPrefs(next);
  }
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
  if (!data || !prefs)
    return <p role="status">{message || t("Loading…", "در حال بارگذاری…")}</p>;
  const dirty =
    (["simple", "complex", "backup", "embedding"] as const).some(
      (k) => code(prefs[k]) !== code(data.prefs[k]),
    ) ||
    prefs.prompt !== data.prefs.prompt ||
    prefs.retrieval !== data.prefs.retrieval ||
    prefs.ttl !== data.prefs.ttl;
  const routes = [
    [
      "simple",
      Zap,
      t("Simple questions", "سؤال ساده"),
      t("Quick answers and lookups", "پاسخ کوتاه و جست‌وجو"),
    ],
    [
      "complex",
      Network,
      t("Analysis & comparisons", "تحلیل و مقایسه"),
      t("Multi-step requests", "درخواست‌های چندمرحله‌ای"),
    ],
    [
      "backup",
      ShieldCheck,
      t("Fallback", "جایگزین"),
      t("Timeout, quota or server error", "وقفه، اتمام سهمیه یا خطای سرور"),
    ],
  ] as const;
  const tabs = [
    [
      "routing",
      GitFork,
      t("Model routing", "مسیریابی مدل"),
      t("Routing", "مسیریابی"),
    ],
    [
      "knowledge",
      BookOpen,
      t("Knowledge base", "پایگاه دانش"),
      t("Knowledge", "دانش"),
    ],
    [
      "benchmark",
      ChartNoAxesColumn,
      t("Model benchmark", "ارزیابی مدل‌ها"),
      t("Benchmark", "ارزیابی"),
    ],
  ] as const;
  return (
    <Tabs.Root
      className="ai-settings"
      value={tab}
      onValueChange={(id) => { selectTab(id); show(""); }}
    >
      <Tabs.List aria-label={t("AI & knowledge", "هوش مصنوعی و دانش")}>
        {tabs.map(([id, Icon, label, short]) => (
          <Tabs.Trigger key={id} value={id} aria-label={label}>
            <Icon size={16} />
            <span>{label}</span>
            <span>{short}</span>
            {id === "routing" && dirty && (
              <i title={t("Unsaved changes", "تغییرات ذخیره نشده")} />
            )}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      {message && <div role="status">{message}</div>}
      <Tabs.Content value="routing">
        <section className="ai-network">
          <div className="ai-routes">
            <RoutingMap prefs={prefs} />
            {routes.map(([k, Icon, label, hint]) => (
              <div key={k} className={"ai-route " + k} data-custom={!!prefs[k]}>
                <Icon size={18} />
                <div>
                  <strong>{label}</strong>
                  <p>{hint}</p>
                </div>
                <Select
                  label={label}
                  value={code(prefs[k])}
                  options={[
                    [
                      "",
                      k === "backup"
                        ? t("Off", "خاموش")
                        : t("Chat selection", "انتخاب چت"),
                    ],
                    ...options,
                  ]}
                  placeholder={t("Model unavailable", "مدل در دسترس نیست")}
                  onChange={(v) => edit({ ...prefs, [k]: select(v) })}
                />
              </div>
            ))}
          </div>
          <div className="ai-caption">
            <MessagesSquare size={16} />
            <p>
              {t(
                "Routes override the chat picker for eligible text messages. A fallback can receive the question only before the first tool call or reply. Plan, voice, agents, changes and attachments are excluded.",
                "این مسیرها در چت متنی مجاز بر انتخاب دستی مقدم‌اند. مدل جایگزین فقط پیش از اولین فراخوانی ابزار یا پاسخ ممکن است سؤال را دریافت کند. پلن، صوت، عامل‌ها، تغییرات و پیوست‌ها مستثنا هستند.",
              )}
            </p>
          </div>
        </section>
        <h3>{t("Knowledge & caching", "دانش و حافظهٔ موقت")}</h3>
        <section className="ai-options">
          <div className="ai-option">
            <Layers size={17} />
            <div>
              <strong>{t("Local embeddings", "بردارهای محلی")}</strong>
              <p>
                {t(
                  "For vector search, connect Ollama or LM Studio in Providers and select a model before indexing.",
                  "برای جست‌وجوی برداری، ابتدا Ollama یا LM Studio را در ارائه‌دهندگان متصل کنید و پیش از ثبت سند مدل را انتخاب کنید.",
                )}
              </p>
            </div>
            <Select
              label={t("Local embeddings", "بردارهای محلی")}
              value={code(prefs.embedding)}
              options={[
                ["", t("Local keyword matching", "جست‌وجوی کلیدواژهٔ محلی")],
                ...options.filter(
                  ([v]) => choices.find((c) => code(c) === v)?.local,
                ),
              ]}
              placeholder={t("Model unavailable", "مدل در دسترس نیست")}
              onChange={(v) => edit({ ...prefs, embedding: select(v) })}
            />
          </div>
          {(
            [
              [
                "retrieval",
                BookOpen,
                t("Knowledge excerpts", "بخش‌های مرتبط اسناد"),
                t(
                  "Send matching excerpts to the model in eligible chats.",
                  "بخش‌های مرتبط اسناد را در چت‌های مجاز به مدل بفرست.",
                ),
              ],
              [
                "prompt",
                Database,
                t("Provider prompt caching", "کش پرامپت ارائه‌دهنده"),
                "OpenAI Responses / Anthropic",
              ],
            ] as const
          ).map(([k, Icon, label, hint]) => (
            <div className="ai-option" key={k}>
              <Icon size={17} />
              <div>
                <strong>{label}</strong>
                <p>{hint}</p>
              </div>
              <Switch.Root
                className="pref-switch"
                aria-label={label}
                checked={prefs[k]}
                onCheckedChange={(v) => edit({ ...prefs, [k]: v })}
              />
            </div>
          ))}
          <div className="ai-option">
            <Timer size={17} />
            <div>
              <strong>{t("Semantic cache", "کش معنایی")}</strong>
              <p>
                {t(
                  "Reuse answers to standalone definitions only.",
                  "فقط پاسخ تعریف‌های مستقل دوباره استفاده می‌شود.",
                )}
              </p>
            </div>
            <Select
              label={t("Cache lifetime", "عمر کش")}
              options={["0", "5", "15", "60", "1440"].map((v) => [
                v,
                v === "0" ? t("Off", "خاموش") : v + t(" min", " دقیقه"),
              ])}
              value={String(prefs.ttl)}
              onChange={(v) => edit({ ...prefs, ttl: +v })}
            />
          </div>
        </section>
        <p>
          {t(
            "Saving routing clears cached answers.",
            "ذخیرهٔ مسیریابی، پاسخ‌های کش‌شده را پاک می‌کند.",
          )}
        </p>
        <div className="ai-actions">
          <B
            variant="ghost"
            disabled={busy}
            onClick={() =>
              act(async () => {
                await api("intelligence/cache", undefined, "DELETE");
                show(t("Cleared", "پاک شد"));
              })
            }
          >
            <Trash2 size={15} />
            {t("Clear cache", "پاک کردن کش")}
          </B>
          {dirty && (
            <B variant="ghost" disabled={busy} onClick={() => edit(data.prefs)}>
              <RotateCcw size={14} />
              {t("Reset", "بازنشانی")}
            </B>
          )}
          <B
            disabled={busy}
            onClick={() =>
              act(async () => {
                await api("intelligence", prefs, "PUT");
                show(t("Saved", "ذخیره شد"));
              })
            }
          >
            <Check size={16} />
            {t("Save routing", "ذخیرهٔ مسیریابی")}
          </B>
        </div>
      </Tabs.Content>
      <Tabs.Content value="knowledge">
        <div className="ai-title">
          <BookOpen />
          <div>
            <h3>{t("Add a document", "افزودن سند")}</h3>
            <p>
              {t(
                "Review text before indexing. Import Markdown, plain text or a completed chat answer.",
                "پیش از ثبت، متن را بازبینی کنید. می‌توانید فایل متنی، مارک‌داون یا پاسخ نهایی چت را وارد کنید.",
              )}
            </p>
          </div>
        </div>
        <section className="ai-form">
          <div className="ai-fields">
            <div>
              {t("Document type", "نوع سند")}
              <Select
                label={t("Document type", "نوع سند")}
                value={category}
                options={["RouterOS", "Organization", "Report"].map((v) => [
                  v,
                  v,
                ])}
                onChange={C}
              />
            </div>
            {category === "Report" && (
              <div>
                {t("Import answer", "ورود پاسخ")}
                <Select
                  label={t("Import answer", "ورود پاسخ")}
                  value=""
                  placeholder={
                    state.chats.length
                      ? t("Choose a chat", "انتخاب چت")
                      : t("No chats", "چتی وجود ندارد")
                  }
                  options={state.chats.map((c) => [c.key, c.title])}
                  onChange={(id) =>
                    act(async () => {
                      const rows: Row[] = await api("chats/" + id);
                      setText(
                        rows
                          .findLast((r) => r.status === "done")
                          ?.output?.slice(0, 24000) ?? "",
                      );
                      T(
                        state.chats
                          .find((c) => c.key === id)!
                          .title.slice(0, 100),
                      );
                    })
                  }
                />
              </div>
            )}
          </div>
          <Input
            label={t("Document title", "عنوان سند")}
            maxLength={100}
            value={title}
            onChange={T}
          />
          <TextArea
            label={t("Reviewed text", "متن بازبینی‌شده")}
            value={text}
            onChange={(e) => setText(e.currentTarget.value)}
            minRows={4}
            maxRows={9}
            maxLength={24000}
          />
          <div className="ai-actions">
            <label className="ai-file">
              <ArrowUpFromLine size={16} />
              {t("Import file", "ورود فایل")}
              <input
                type="file"
                disabled={busy}
                accept=".txt,.md"
                aria-label="Markdown"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file)
                    void act(async () => {
                      if (file.size > 96000) throw Error();
                      const v = await file.text();
                      if (v.length > 24000) throw Error();
                      setText(v);
                      T(file.name.slice(0, 100));
                    });
                }}
              />
            </label>
            <small dir="ltr">{text.length.toLocaleString()} / 24,000</small>
            <B
              disabled={busy || !text.trim() || !title.trim()}
              onClick={() =>
                act(async () => {
                  await api("intelligence/documents", {
                    title,
                    text,
                    category,
                  });
                  T("");
                  setText("");
                  R(undefined);
                })
              }
            >
              {t("Index document", "ثبت سند")}
            </B>
          </div>
        </section>
        <h3>
          {t("Indexed documents", "اسناد ثبت‌شده")} · {data.docs.length}
        </h3>
        <section className="ai-options">
          {!data.docs.length && (
            <p className="ai-empty">
              {t(
                "Indexed documents will appear here.",
                "اسناد پس از ثبت اینجا نمایش داده می‌شوند.",
              )}
            </p>
          )}
          {data.docs.map((d) => (
            <div key={d.key} className="ai-option">
              <FileText size={17} />
              <div>
                <bdi>{d.title}</bdi>
                <p>{d.category}</p>
              </div>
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
        </section>
        <div className="ai-search">
          <Input
            label={t("Search knowledge", "جست‌وجوی دانش")}
            value={q}
            maxLength={1000}
            leadingIcon={Search}
            onChange={(v) => {
              Q(v);
              R(undefined);
            }}
          />
          <B
            disabled={busy || !q.trim()}
            onClick={() =>
              act(async () => R(await api("intelligence/search", { q })))
            }
          >
            {t("Find excerpts", "یافتن بخش‌ها")}
          </B>
        </div>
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
      </Tabs.Content>
      <Tabs.Content value="benchmark">
        <div className="ai-title">
          <ChartNoAxesColumn />
          <div>
            <h3>{t("Compare model accuracy", "مقایسهٔ دقت مدل‌ها")}</h3>
            <p>
              {t(
                "Send four numbers from the last hour to up to four models. Scored on CPU, PPP, WireGuard and IPv4 extraction. Usage is metered.",
                "چهار مقدار ساعت اخیر برای حداکثر چهار مدل ارسال می‌شود. دقت گزارش CPU، PPP، وایرگارد و IPv4 سنجیده می‌شود. مصرف محاسبه می‌شود.",
              )}
            </p>
          </div>
        </div>
        <section className="ai-form">
          <div className="ai-fields">
            <div>
              MCP
              <Select
                label="MCP"
                placeholder={t("No MCP connected", "بدون اتصال MCP")}
                options={sources.map((p) => [p.key, p.name])}
                value={server ?? ""}
                onChange={(v) => {
                  S(v);
                  D(sources.find((p) => p.key === v)!.devices[0]);
                }}
              />
            </div>
            <div>
              {t("Benchmark router", "روتر ارزیابی")}
              <Select
                label={t("Benchmark router", "روتر ارزیابی")}
                placeholder={t("No router available", "روتری در دسترس نیست")}
                options={(source?.devices ?? []).map((d) => [d, d])}
                value={device ?? ""}
                onChange={D}
              />
            </div>
          </div>
          <div className="ai-models">
            <strong>
              {t("Models", "مدل‌ها")} · <bdi>{models.length} / 4</bdi>
            </strong>
            <Select
              label={t("Add model", "افزودن مدل")}
              value=""
              placeholder={
                models.length >= 4
                  ? t("Limit reached", "ظرفیت تکمیل است")
                  : options.length === models.length
                    ? t("No more models", "مدل دیگری موجود نیست")
                    : t("Add model", "افزودن مدل")
              }
              options={options.filter(([v]) => !models.includes(v))}
              disabled={models.length >= 4}
              onChange={(v) => M([...models, v])}
            />
          </div>
          {models.map((k) => {
            const name = choices.find((c) => code(c) === k)?.name;
            return (
              <div key={k} className="ai-models">
                <bdi>{name}</bdi>
                <B
                  variant="ghost"
                  aria-label={t("Remove ", "حذف ") + name}
                  onClick={() => M(models.filter((v) => v !== k))}
                >
                  <X size={15} />
                </B>
              </div>
            );
          })}
          <div className="ai-run">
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
              <Play size={14} />
              {busy
                ? t("Running…", "در حال اجرا…")
                : t("Run benchmark", "اجرای ارزیابی")}
            </B>
          </div>
        </section>
        <h3>{t("Benchmark history", "سابقهٔ ارزیابی")}</h3>
        {!data.benchmarks.length && (
          <p className="ai-empty">
            {t(
              "Run a benchmark to compare accuracy, latency and cost.",
              "برای مقایسهٔ دقت، زمان پاسخ و هزینه یک ارزیابی اجرا کنید.",
            )}
          </p>
        )}
        {data.benchmarks.map((b) => (
          <section className="ai-options" key={b.key}>
            <div className="ai-sample">
              <bdi>{b.device}</bdi> · {t("Sample", "نمونه")}{" "}
              {new Date(b.at).toLocaleString(t("en", "fa"))}
            </div>
            {b.rows.map((r, i) => (
              <div key={i} className="ai-result">
                <div>
                  <bdi>
                    {state.profiles.find((p) => p.key === r.provider)?.name ??
                      r.provider}{" "}
                    / {r.model}
                  </bdi>
                  <p>
                    <bdi>{r.ms} ms</bdi>
                    {r.ok && (
                      <>
                        {" "}
                        · {r.tokens} {t("tokens", "توکن")} ·{" "}
                        <bdi>
                          {r.micros == null ? "—" : "$" + r.micros / 1e6}
                        </bdi>
                      </>
                    )}
                  </p>
                </div>
                {r.ok ? (
                  <div className="ai-score" dir="ltr">
                    {[0, 1, 2, 3].map((n) => (
                      <i key={n} data-hit={n < r.score} />
                    ))}
                    {r.score}/4
                  </div>
                ) : (
                  <span>{t("Failed", "ناموفق")}</span>
                )}
              </div>
            ))}
          </section>
        ))}
      </Tabs.Content>
    </Tabs.Root>
  );
}
