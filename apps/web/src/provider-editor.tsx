import { ScrollArea } from "@/components/ui/scroll-area";
import { FieldCheckbox } from "@/components/ui/field-checkbox";
import { FieldSelect } from "@/components/ui/field-select";
import { useState, type ReactNode } from "react";
import { Dialog } from "radix-ui";
import {
  Plus,
  Trash2,
  X,
  RefreshCw,
  SlidersHorizontal,
  Server,
  Globe,
  Bot,
  ChevronRight,
} from "lucide-react";
import { api, useLang } from "./ui";
import {
  type ModelRuntime,
  modelRuntime,
  localPrograms,
  validProviderBase,
} from "../../../packages/core/local-providers";
import type { Provider } from "./provider-choice";
import type { ModelSpec } from "../../../packages/core/contracts";

export type Draft = {
  name: string;
  brand: string;
  url?: string;
  adapter?: string;
  runtime?: ModelRuntime;
  edit?: Provider;
  discovered?: string[];
};
const blank = (): ModelSpec => ({ id: "", name: "", images: false });
const number = (s: string) => (s ? Number(s) : undefined);
export function Editor({
  draft,
  change,
  close,
  saved,
  urls,
}: {
  draft: Draft;
  change: (v: Draft) => void;
  close: () => void;
  saved: (id: string) => Promise<void>;
  urls: string[];
}) {
  const t = useLang(),
    p = draft.edit,
    pick = draft.brand === "choose";
  const [models, setModels] = useState<ModelSpec[]>(
    p?.models?.length
      ? p.models
      : [
          {
            ...blank(),
            id: p?.model ?? "",
            context: p?.contextTokens ?? undefined,
            images: p?.vision ?? false,
          },
        ],
  );
  const [primary, setPrimary] = useState(p?.model ?? "");
  const modelIds = [...new Set(models.map((m) => m.id.trim()).filter(Boolean))];
  const [headers, setHeaders] = useState(
    p?.headerNames?.length
      ? p.headerNames.map((name) => ({ name, value: "" }))
      : [{ name: "", value: "" }],
  );
  const [runtime, setRuntime] = useState(p?.runtime ?? draft.runtime);
  const [url, setUrl] = useState(p?.url ?? draft.url ?? ""),
    [adapter, setAdapter] = useState<string>(
      p?.adapter ??
        draft.adapter ??
        (runtime === "lmstudio" ? "responses" : "openai"),
    );
  const [busy, setBusy] = useState(false),
    [error, fail] = useState(""),
    [found, results] = useState<string[]>(draft.discovered ?? []),
    [query, search] = useState("");
  const same = !!p && p.url === url && p.adapter === adapter;
  const custom = draft.brand === "custom";
  async function request(form: HTMLFormElement, find: boolean) {
    const fields = Object.fromEntries(new FormData(form)) as Record<
      string,
      string
    >;
    const entries = headers.filter((h) => h.name || h.value);
    const rows = models
      .filter((m) => m.id.trim())
      .map((m) => ({
        ...m,
        id: m.id.trim(),
        effort: ["openai", "responses"].includes(adapter)
          ? m.effort
          : undefined,
      }));
    fail("");
    if (
      new Set(entries.map((h) => h.name.toLowerCase())).size !==
        entries.length ||
      entries.some(
        (h) =>
          !h.name || (!h.value && !(same && p.headerNames?.includes(h.name))),
      )
    )
      return fail(
        t(
          "Complete each header and use unique names.",
          "نام و مقدار هر هدر را کامل و نام‌ها را یکتا کنید.",
        ),
      );
    if (
      !find &&
      (!rows.length || new Set(rows.map((m) => m.id)).size !== rows.length)
    )
      return fail(
        t("Enter unique model IDs.", "شناسه‌های یکتا برای مدل‌ها وارد کنید."),
      );
    if (!validProviderBase(url))
      return fail(
        t(
          "Enter an HTTP or HTTPS base URL without credentials, a query or a fragment.",
          "نشانی پایه را با HTTP یا HTTPS و بدون اطلاعات ورود، پارامتر جست‌وجو یا # وارد کنید.",
        ),
      );
    if (
      !find &&
      p &&
      !confirm(
        t(
          "Updating this endpoint revokes existing member grants. Continue?",
          "با ویرایش این اتصال دسترسی اعضا به آن لغو می‌شود. ادامه می‌دهید؟",
        ),
      )
    )
      return;
    setBusy(true);
    try {
      const current = rows.find((m) => m.id === primary) ?? rows[0];
      const value = await api(find ? "provider-models" : "profiles", {
        key: p?.key,
        name: fields.name || draft.name || "Provider",
        providerId: fields.id || undefined,
        brand: draft.brand,
        runtime:
          adapter === "responses" || adapter === "openai" ? runtime : undefined,
        adapter,
        url,
        secret: fields.secret,
        keepKey: same && !fields.secret && !fields.clear,
        keepHeaders: entries.filter((h) => !h.value).map((h) => h.name),
        headers: Object.fromEntries(
          entries.filter((h) => h.value).map((h) => [h.name, h.value]),
        ),
        models: find ? undefined : rows,
        model: current?.id ?? "",
        vision: current?.images ?? false,
        tools: !!fields.tools,
        timeoutMs: number(fields.timeout) || 30000,
        contextTokens: current?.context ?? null,
        inputPrice: number(fields.inputPrice) ?? null,
        outputPrice: number(fields.outputPrice) ?? null,
      });
      if (find) {
        results(value.models);
        search("");
        if (!value.models.length)
          fail(t("No models returned.", "مدلی پیدا نشد."));
      } else await saved(value.key);
    } catch {
      fail(
        t(
          "Check the endpoint, credentials and field values.",
          "نشانی، اطلاعات ورود و مقادیر فرم را بررسی کنید.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  const options = [
    ["Ollama", "ollama", Server],
    ["LM Studio", "lmstudio", Server],
    [t("OpenAI-compatible endpoint", "اتصال سازگار با OpenAI"), "", Globe],
    [t("Custom ACP agent", "عامل سفارشی ACP"), "", Bot],
  ] as const;
  function field(title: string, control: ReactNode, hint?: string) {
    return (
      <label>
        {title}
        {control}
        {hint && <small>{hint}</small>}
      </label>
    );
  }
  return (
    <Dialog.Root open onOpenChange={(v) => !v && !busy && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="provider-shade" />
        <Dialog.Content
          className={"provider-dialog" + (pick ? " choose-provider" : "")}
          dir={t("ltr", "rtl")}
          onInteractOutside={(e) => e.preventDefault()}
        >
          <header>
            {pick ? <Plus /> : <SlidersHorizontal />}
            <div>
              <Dialog.Title>
                {pick
                  ? t("Add custom", "افزودن سفارشی")
                  : custom
                    ? t("Custom provider", "ارائه‌دهندهٔ سفارشی")
                    : draft.name || t("Custom agent", "عامل سفارشی")}
              </Dialog.Title>
              <Dialog.Description>
                {pick
                  ? t(
                      "Add a model server or an agent.",
                      "یک سرویس مدل یا عامل اضافه کنید.",
                    )
                  : draft.brand === "acp"
                    ? t(
                        "Connect an ACP agent via its OpenAI-compatible bridge.",
                        "عامل ACP را از طریق پل سازگار با OpenAI وصل کنید.",
                      )
                    : t(
                        "Connect a model endpoint to Relay.",
                        "سرویس مدل را به Relay متصل کنید.",
                      )}
              </Dialog.Description>
            </div>
            <Dialog.Close disabled={busy} aria-label={t("Close", "بستن")}>
              <X />
            </Dialog.Close>
          </header>
          {pick ? (
            <ScrollArea className="provider-choices">
              <small>{t("Models", "مدل‌ها")}</small>
              {options.map(([name, engine, Icon], i) => (
                <div key={name}>
                  {i === 3 && <small>{t("Agents", "عامل‌ها")}</small>}
                  <button
                    onClick={() =>
                      change({
                        brand: i === 3 ? "acp" : "custom",
                        name: i < 2 ? name : "",
                        runtime: engine || undefined,
                        url: engine === "lmstudio" ? draft.url : undefined,
                      })
                    }
                  >
                    <Icon />
                    <span>
                      {name}
                      <small>
                        {engine
                          ? t(
                              "Use your server address",
                              "اتصال با نشانی سرور شما",
                            )
                          : i === 3
                            ? t(
                                "Use a configured HTTP bridge.",
                                "اتصال از طریق پل HTTP",
                              )
                            : t(
                                "Any server that has the OpenAI chat API.",
                                "هر سرور با API چت OpenAI",
                              )}
                      </small>
                    </span>
                    <ChevronRight />
                  </button>
                </div>
              ))}
            </ScrollArea>
          ) : (
            <form
              autoComplete="off"
              onSubmit={(e) => {
                e.preventDefault();
                void request(e.currentTarget, false);
              }}
            >
              <ScrollArea className="provider-scroll">
                <div className="provider-fields">
                  {field(
                    t("Provider ID", "شناسهٔ سرویس") + " *",
                    <input
                      name="id"
                      dir="ltr"
                      defaultValue={
                        p?.providerId ??
                        p?.key ??
                        draft.name.toLowerCase().replace(/[^a-z0-9_-]+/g, "-")
                      }
                      required
                      pattern="[a-z0-9_\\-]{1,80}"
                      placeholder="my-provider"
                    />,
                    t(
                      "Lowercase letters, numbers, hyphens, or underscores.",
                      "حروف کوچک انگلیسی، اعداد، خط تیره و زیرخط",
                    ),
                  )}
                  {field(
                    t("Display name", "نام نمایشی") + " *",
                    <input
                      name="name"
                      required
                      maxLength={100}
                      defaultValue={p?.name ?? draft.name}
                      placeholder="My Provider"
                    />,
                  )}
                  {field(
                    t("Base URL", "نشانی پایه") + " *",
                    <input
                      name="url"
                      required
                      dir="ltr"
                      type="url"
                      list="provider-url-suggestions"
                      placeholder="https://models.example.com/api"
                      value={url}
                      onChange={(e) => {
                        setUrl(e.target.value.trim());
                        results([]);
                      }}
                    />,
                    t(
                      "Enter a base URL reachable from Relay. Use HTTPS for remote servers.",
                      "نشانی پایه باید از سرور Relay در دسترس باشد. برای اتصال از راه دور از HTTPS استفاده کنید.",
                    ),
                  )}
                  {custom &&
                    (adapter === "openai" || adapter === "responses") &&
                    field(
                      t("Model server", "سرویس مدل"),
                      <FieldSelect
                        label={t("Model server", "سرویس مدل")}
                        value={runtime ?? ""}
                        onChange={(v) => {
                          const next = v ? modelRuntime.parse(v) : undefined;
                          setRuntime(next);
                          if (!p)
                            setAdapter(
                              next === "lmstudio" ? "responses" : "openai",
                            );
                        }}
                        options={[
                          ["", t("Generic", "عمومی")],
                          ...modelRuntime.options.map(
                            (id): [string, string] => [
                              id,
                              localPrograms[id][0],
                            ],
                          ),
                        ]}
                      />,
                      runtime === "lmstudio"
                        ? t(
                            "Enable tool support for RouterOS reference lookups.",
                            "برای جست‌وجو در مرجع RouterOS، پشتیبانی ابزار را فعال کنید.",
                          )
                        : undefined,
                    )}
                  {field(
                    t("Runs on", "پروتکل اجرا"),
                    <FieldSelect
                      value={adapter}
                      onChange={setAdapter}
                      options={[
                        ["openai", "OpenAI-compatible"],
                        ["responses", "OpenAI Responses"],
                        ["anthropic", "Anthropic"],
                        ["google", "Google"],
                      ]}
                    />,
                    t(
                      "The adapter Relay uses to send requests.",
                      "رابطی که Relay برای ارسال درخواست استفاده می‌کند.",
                    ),
                  )}
                  <datalist id="provider-url-suggestions">
                    {urls.map((a) => (
                      <option key={a} value={a} />
                    ))}
                  </datalist>
                  {field(
                    t("API key", "کلید API"),
                    <input
                      name="secret"
                      type="password"
                      dir="ltr"
                      autoComplete="new-password"
                      maxLength={4096}
                    />,
                    same
                      ? t(
                          "Leave empty to keep the current key.",
                          "برای حفظ کلید فعلی خالی بگذارید.",
                        )
                      : t(
                          "Optional when using headers.",
                          "در صورت استفاده از هدر اختیاری است.",
                        ),
                  )}
                  {same && (
                    <FieldCheckbox
                      label={t("Remove saved key", "حذف کلید ذخیره‌شده")}
                      name="clear"
                    />
                  )}
                </div>
                <div className="provider-line">
                  {t("Models", "مدل‌ها")}
                  <button
                    type="button"
                    disabled={!url || busy}
                    onClick={(e) => request(e.currentTarget.form!, true)}
                  >
                    <RefreshCw className={busy ? "animate-spin" : ""} />
                    {t("Find models", "یافتن مدل‌ها")}
                  </button>
                </div>
                {found.length > 0 && (
                  <ScrollArea className="found-models">
                    <input
                      aria-label={t("Search models", "جست‌وجوی مدل")}
                      value={query}
                      onChange={(e) => search(e.target.value)}
                      placeholder={t("Search models", "جست‌وجوی مدل")}
                    />
                    {found
                      .filter((m) =>
                        m.toLowerCase().includes(query.toLowerCase()),
                      )
                      .map((id) => (
                        <button
                          type="button"
                          key={id}
                          disabled={
                            models.some((m) => m.id === id) ||
                            models.length >= 100
                          }
                          onClick={() =>
                            setModels([
                              ...models.filter((m) => m.id),
                              { ...blank(), id },
                            ])
                          }
                        >
                          <Plus />
                          {id}
                        </button>
                      ))}
                  </ScrollArea>
                )}
                {models.map((m, i) => {
                  function patch(value: Partial<ModelSpec>) {
                    if (
                      value.id !== undefined &&
                      primary &&
                      primary === m.id.trim()
                    )
                      setPrimary(value.id.trim());
                    setModels(
                      models.map((r, j) => (i === j ? { ...r, ...value } : r)),
                    );
                  }
                  return (
                    <div className="provider-spec" key={i}>
                      {field(
                        t("Model ID", "شناسهٔ مدل"),
                        <input
                          required
                          dir="ltr"
                          placeholder="model-id"
                          maxLength={100}
                          value={m.id}
                          onChange={(e) => patch({ id: e.target.value })}
                        />,
                      )}
                      {field(
                        t("Display name", "نام نمایشی"),
                        <input
                          placeholder="Display Name"
                          value={m.name}
                          maxLength={100}
                          onChange={(e) => patch({ name: e.target.value })}
                        />,
                      )}
                      {field(
                        t("Context window", "ظرفیت متن"),
                        <input
                          type="number"
                          dir="ltr"
                          min={1}
                          max={10000000}
                          placeholder="Tokens"
                          value={m.context ?? ""}
                          onChange={(e) =>
                            patch({ context: number(e.target.value) })
                          }
                        />,
                      )}
                      {field(
                        t("Max output", "حد خروجی"),
                        <input
                          type="number"
                          dir="ltr"
                          min={1}
                          max={10000000}
                          placeholder="Tokens"
                          value={m.output ?? ""}
                          onChange={(e) =>
                            patch({ output: number(e.target.value) })
                          }
                        />,
                      )}
                      {field(
                        t("Effort", "استدلال"),
                        <FieldSelect
                          disabled={!["openai", "responses"].includes(adapter)}
                          value={m.effort ?? ""}
                          onChange={(v) =>
                            patch({
                              effort: (v || undefined) as ModelSpec["effort"],
                            })
                          }
                          options={Object.entries({
                            "": "Default",
                            off: "No reasoning",
                            none: "None",
                            minimal: "Minimal",
                            low: "Low",
                            medium: "Medium",
                            high: "High",
                            xhigh: "Extra high",
                            max: "Max",
                          })}
                        />,
                      )}
                      {field(
                        t("Accepts", "ورودی"),
                        <FieldSelect
                          value={m.images ? "images" : "text"}
                          onChange={(v) => patch({ images: v === "images" })}
                          options={[
                            ["images", t("Images", "تصویر")],
                            ["text", t("Text", "متن")],
                          ]}
                        />,
                      )}
                      <button
                        type="button"
                        disabled={models.length === 1}
                        aria-label={t("Remove model ", "حذف مدل ") + (i + 1)}
                        onClick={() =>
                          setModels(models.filter((_, j) => i !== j))
                        }
                      >
                        <Trash2 />
                      </button>
                    </div>
                  );
                })}
                <button
                  type="button"
                  disabled={models.length >= 100}
                  onClick={() => setModels([...models, blank()])}
                >
                  <Plus />
                  {t("Add model", "افزودن مدل")}
                </button>
                <div className="provider-line">
                  {t("Headers", "هدرها")}
                  <small dir="ltr">Authorization · X-*</small>
                </div>
                {headers.map((h, i) => (
                  <div className="header-spec" key={i}>
                    {(["name", "value"] as const).map((k) => (
                      <input
                        dir="ltr"
                        key={k}
                        type={k === "value" ? "password" : "text"}
                        aria-label={"Header " + (i + 1) + " " + k}
                        autoComplete="new-password"
                        placeholder={
                          k === "name"
                            ? "Header-Name"
                            : same && p.headerNames?.includes(h.name)
                              ? "••••••"
                              : "value"
                        }
                        value={h[k]}
                        onChange={(e) =>
                          setHeaders(
                            headers.map((v, j) =>
                              j === i ? { ...v, [k]: e.target.value } : v,
                            ),
                          )
                        }
                      />
                    ))}
                    <button
                      type="button"
                      disabled={headers.length === 1 && !h.name && !h.value}
                      aria-label={t("Remove header ", "حذف هدر ") + (i + 1)}
                      onClick={() =>
                        setHeaders(
                          headers.length === 1
                            ? [{ name: "", value: "" }]
                            : headers.filter((_, j) => i !== j),
                        )
                      }
                    >
                      <Trash2 />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  disabled={headers.length >= 12}
                  onClick={() =>
                    setHeaders([...headers, { name: "", value: "" }])
                  }
                >
                  <Plus />
                  {t("Add header", "افزودن هدر")}
                </button>
                <details>
                  <summary>{t("Advanced", "پیشرفته")}</summary>
                  <div className="provider-fields">
                    <FieldCheckbox
                      label={t("Tool support", "پشتیبانی ابزار")}
                      name="tools"
                      defaultChecked={p?.tools ?? true}
                    />
                    {field(
                      t("Primary model", "مدل اصلی"),
                      <FieldSelect
                        value={
                          modelIds.includes(primary)
                            ? primary
                            : (modelIds[0] ?? "")
                        }
                        onChange={setPrimary}
                        options={modelIds.map((id) => [id, id])}
                      />,
                    )}
                    {field(
                      runtime && (adapter === "openai" || adapter === "responses")
                        ? t("Stream inactivity timeout (ms)", "مهلت توقف جریان پاسخ (میلی‌ثانیه)")
                        : t("Timeout (ms)", "مهلت (میلی‌ثانیه)"),
                      <input
                        type="number"
                        name="timeout"
                        min="1000"
                        max="60000"
                        defaultValue={
                          p?.timeoutMs ??
                          (runtime === "lmstudio" ? 60000 : 30000)
                        }
                      />,
                    )}
                    {field(
                      t(
                        "Input USD / million tokens",
                        "دلار هر میلیون توکن ورودی",
                      ),
                      <input
                        name="inputPrice"
                        type="number"
                        min="0"
                        defaultValue={p?.inputPrice ?? ""}
                      />,
                    )}
                    {field(
                      t(
                        "Output USD / million tokens",
                        "دلار هر میلیون توکن خروجی",
                      ),
                      <input
                        name="outputPrice"
                        type="number"
                        min="0"
                        defaultValue={p?.outputPrice ?? ""}
                      />,
                    )}
                  </div>
                </details>
              </ScrollArea>
              <footer>
                {error && <p role="alert">{error}</p>}
                <button disabled={busy} type="submit">
                  {t("Submit", "ثبت")}
                </button>
              </footer>
            </form>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
