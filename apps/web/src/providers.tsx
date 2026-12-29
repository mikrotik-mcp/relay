import {
  localPrograms,
  modelServers,
  type Program,
} from "../../../packages/core/local-providers";
import { useDiscovery, type Discovery } from "./local-discovery";
import { useState, useEffect, useRef, type ReactNode } from "react";
import { catalog, brand, type Entry } from "./provider-catalog";
import {
  ChevronRight,
  ChevronLeft,
  Search,
  Plus,
  RefreshCw,
  Pencil,
  Trash2,
  HardDrive,
} from "lucide-react";
import { api, useLang, type State } from "./ui";
import { Models } from "./model-picker";
import { Editor, type Draft } from "./provider-editor";
import {
  preferred,
  visibleProviders,
  ids,
  type Selection,
  type Provider,
} from "./provider-choice";
type Agent = {
  name: string;
  id: string;
  description?: string;
  repository?: string;
  version?: string;
};
function Switch({
  name,
  on,
  toggle,
}: {
  name: string;
  on: boolean;
  toggle: () => void;
}) {
  return (
    <button
      role="switch"
      aria-label={name}
      className="pref-switch"
      aria-checked={on}
      onClick={toggle}
    />
  );
}
function Local({
  urls,
  add,
  agents,
  discovery,
}: {
  urls: string[];
  add: (d: Draft) => void;
  agents: Provider[];
  discovery: Discovery;
}) {
  const t = useLang();
  const { enabled, toggle, address, save } = discovery;
  const [search, query] = useState(""),
    [registry, list] = useState<Agent[]>(),
    [loading, load] = useState(false),
    [error, fail] = useState(false);
  const matches = registry?.filter((a) =>
    (a.name + " " + a.id + " " + a.description)
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  return (
    <>
      <section className="pref-group">
        <h3>{t("ACP registry", "فهرست ACP")}</h3>
        <small>
          {t(
            "Browse the public registry. Run the agent on its host and connect its OpenAI-compatible bridge.",
            "فهرست عمومی عامل‌ها را ببینید و عامل اجراشده را از طریق پل سازگار با OpenAI متصل کنید.",
          )}
        </small>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (registry) return;
            load(true);
            fail(false);
            try {
              list(await api("acp-registry"));
            } catch {
              fail(true);
            } finally {
              load(false);
            }
          }}
        >
          <input
            value={search}
            onChange={(e) => query(e.target.value)}
            placeholder={t("Search registry", "جست‌وجو در فهرست")}
            aria-label={t("Search registry", "جست‌وجو در فهرست")}
          />
          <button disabled={loading}>
            <Search />
            {t("Search registry", "جست‌وجو")}
          </button>
        </form>
        {error && (
          <p role="alert">{t("Registry unavailable", "فهرست در دسترس نیست")}</p>
        )}
        {matches && (
          <div className="registry-results">
            {matches.length ? (
              matches.map((a) => (
                <div className="pref-row" key={a.id}>
                  <div>
                    {a.name} · {a.version}
                    <p>{a.description}</p>
                  </div>
                  {a.repository?.startsWith("https://github.com/") && (
                    <a target="_blank" rel="noreferrer" href={a.repository}>
                      GitHub
                    </a>
                  )}
                  <button onClick={() => add({ name: a.name, brand: "acp" })}>
                    {t("Connect", "اتصال")}
                  </button>
                </div>
              ))
            ) : (
              <p>{t("No matches", "نتیجه‌ای نیست")}</p>
            )}
          </div>
        )}
      </section>
      <section className="pref-group">
        <header>
          <h3>{t("Custom agents", "عامل‌های سفارشی")}</h3>
          <button onClick={() => add({ name: "", brand: "acp" })}>
            <Plus />
            {t("Add agent", "افزودن عامل")}
          </button>
        </header>
        <div>
          {agents.length ? (
            agents.map((p) => (
              <div className="pref-row" key={p.key}>
                {p.name}
                <button
                  onClick={() => add({ brand: "acp", name: p.name, edit: p })}
                >
                  {t("Edit", "ویرایش")}
                </button>
              </div>
            ))
          ) : (
            <p>{t("No custom agents yet.", "عاملی اضافه نشده است.")}</p>
          )}
        </div>
      </section>
      <section className="pref-group">
        <h3>{t("Local detection", "شناسایی محلی")}</h3>
        <div>
          <div className="pref-row">
            <div>
              {t(
                "Look for local models and agents",
                "جست‌وجوی مدل‌ها و عامل‌های محلی",
              )}
              <p>
                {t(
                  "Suggest installed tools and check approved model servers when Providers opens.",
                  "هنگام باز شدن این صفحه، ابزارهای نصب‌شده و سرویس‌های مجاز مدل بررسی می‌شوند.",
                )}
              </p>
            </div>
            <Switch
              name={t("Look for local models and agents", "جست‌وجوی محلی")}
              on={enabled}
              toggle={toggle}
            />
          </div>
          {enabled && (
            <div className="extra-urls">
              {t("Other model server addresses", "سایر نشانی‌های سرویس مدل")}
              {address.map((v, i) => (
                <div key={i}>
                  <input
                    dir="ltr"
                    type="url"
                    aria-label={"Address " + (i + 1)}
                    value={v}
                    placeholder="http://192.168.1.20:11434/v1"
                    onChange={(e) =>
                      save(
                        address.map((a, j) => (j === i ? e.target.value : a)),
                      )
                    }
                  />
                  <button
                    aria-label={"Remove address " + (i + 1)}
                    disabled={address.length <= 1}
                    onClick={() => save(address.filter((_, j) => i !== j))}
                  >
                    <Trash2 />
                  </button>
                  {v && !urls.includes(v) && (
                    <small>{t("Not approved", "غیرمجاز")}</small>
                  )}
                </div>
              ))}
              <button
                disabled={address.length >= 10}
                onClick={() => save([...address, ""])}
              >
                <Plus />
                {t("Add address", "افزودن نشانی")}
              </button>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
export function Providers({
  state,
  detail,
  open,
  reload,
  children,
  prefs,
  updatePrefs,
}: {
  state: State;
  detail: string;
  open: (id?: string) => void;
  reload: () => Promise<void>;
  children: (discovery: Discovery) => ReactNode;
  prefs: Selection;
  updatePrefs: (v: Selection) => void;
}) {
  const t = useLang(),
    admin = state.role === "admin";
  const discovery = useDiscovery(state, reload, detail);
  const providerSearch = useRef<HTMLInputElement>(null);
  const [query, search] = useState(""),
    [draft, add] = useState<Draft>(),
    [status, say] = useState(""),
    [busy, setBusy] = useState("");
  const active = catalog.find(([id]) => id === detail);
  const profiles = state.profiles.filter((p) => p.adapter !== "mcp");
  const all = visibleProviders(state, prefs),
    current = preferred(all, prefs),
    selected = all.find((p) => p.key === current.key);
  const own = (id: string) =>
    profiles.filter(
      (p) => brand(p) === id || (id === "custom" && brand(p) === "acp"),
    );
  const matches = catalog.filter(([id, name]) =>
    [name, ...own(id).flatMap((p) => [p.name, p.url, ...ids(p)])]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const connected = (id: string) => own(id).length > 0 || id === "custom";
  const list = matches.filter(([id]) => connected(id)),
    other = matches.filter(([id]) => !connected(id));
  const info = (id: string) =>
    own(id)
      .map((p) => p.name)
      .join(" · ") ||
    (id === "custom"
      ? t("Add custom provider", "افزودن ارائه‌دهنده")
      : id === "chatgpt" && state.subscription?.online && discovery.enabled
        ? t("ChatGPT Plan available", "اشتراک ChatGPT در دسترس است")
        : t("Not connected", "متصل نیست"));
  const choose = (key: string, model: string) =>
    updatePrefs({ ...prefs, key, model });
  function change(items: string[], key: string) {
    return items.includes(key)
      ? items.filter((s) => s !== key)
      : [...items, key];
  }
  function row([id, name, Icon]: Entry) {
    return (
      <button
        key={id}
        className="provider-row"
        data-brand={id}
        aria-label={t("Open ", "باز کردن ") + name}
        onClick={() => open(id)}
      >
        <Icon />
        <span>
          {name}
          <small dir="auto">{info(id)}</small>
        </span>
        <ChevronRight />
      </button>
    );
  }
  useEffect(() => {
    say("");
    add(undefined);
    document.querySelector(".pref-scroll")?.scrollTo(0, 0);
  }, [detail]);
  async function action(p: Provider, remove = false) {
    if (
      remove &&
      !confirm(
        t(
          "Delete this connection and revoke member access?",
          "این اتصال حذف و دسترسی اعضا لغو شود؟",
        ),
      )
    )
      return;
    setBusy(p.key);
    say("");
    try {
      const result = remove
        ? await api("profiles/" + p.key, undefined, "DELETE")
        : await api("profiles/" + p.key + "/test", {});
      say(
        remove
          ? t("Deleted", "حذف شد")
          : p.name +
              " · " +
              result.models.length +
              t(" models", " مدل") +
              " · " +
              result.ms +
              " ms",
      );
      await reload();
    } catch {
      say(
        t(
          "Request failed. Check access and endpoint.",
          "درخواست انجام نشد. نشانی و دسترسی را بررسی کنید.",
        ),
      );
    } finally {
      setBusy("");
    }
  }
  function account(p: Provider) {
    const allIds = ids(p),
      toggles = allIds.map((m) => p.key + ":" + m),
      hidden = toggles.every((v) => prefs.hidden.includes(v));
    const disabled = prefs.disabled.includes(p.key);
    return (
      <section className="pref-group" key={p.key}>
        <header>
          <h3>{p.name}</h3>
          {!["demo", "local-codex"].includes(p.key) && (
            <button disabled={!!busy} onClick={() => action(p)}>
              <RefreshCw className={busy === p.key ? "animate-spin" : ""} />
              {t("Test", "آزمون")}
            </button>
          )}
        </header>
        <div>
          <div className="pref-row">
            <div>
              {t("Default for new chats", "پیش‌فرض چت‌های تازه")}
              <p dir="auto">
                {current.key === p.key ? current.model : p.model}
              </p>
            </div>
            <button
              disabled={disabled || hidden || current.key === p.key}
              onClick={() =>
                choose(p.key, all.find((v) => v.key === p.key)!.model)
              }
            >
              {current.key === p.key
                ? t("Default", "پیش‌فرض")
                : t("Make default", "انتخاب پیش‌فرض")}
            </button>
          </div>
          <div className="pref-row">
            {t("Use ", "استفاده از ") + p.name}
            <Switch
              name={t("Use ", "استفاده از ") + p.name}
              on={!disabled}
              toggle={() =>
                updatePrefs({
                  ...prefs,
                  disabled: change(prefs.disabled, p.key),
                })
              }
            />
          </div>
          <div className="pref-row">
            <div>
              {t("Models", "مدل‌ها")} · {allIds.length}
              <p>
                {t(
                  "Choose which models appear in this browser’s model picker.",
                  "مدل‌های قابل انتخاب در این مرورگر را مشخص کنید.",
                )}
              </p>
            </div>
            <button
              onClick={() =>
                updatePrefs({
                  ...prefs,
                  hidden: [
                    ...prefs.hidden.filter((v) => !toggles.includes(v)),
                    ...(hidden ? [] : toggles),
                  ],
                })
              }
            >
              {hidden
                ? t("Show all", "نمایش همه")
                : t("Hide all", "پنهان کردن همه")}
            </button>
          </div>
          <div className="model-switches">
            {allIds.map((m, i) => (
              <div className="pref-row" key={m}>
                <bdi>{p.models?.find((x) => x.id === m)?.name || m}</bdi>
                <Switch
                  name={t("Show ", "نمایش ") + m}
                  on={!prefs.hidden.includes(toggles[i])}
                  toggle={() =>
                    updatePrefs({
                      ...prefs,
                      hidden: change(prefs.hidden, toggles[i]),
                    })
                  }
                />
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }
  function suggestions() {
    const { enabled, found, detect, scanning, failed } = discovery;
    if (!admin || !enabled || query) return null;
    const sub = state.subscription,
      host = sub?.host;
    const ready = sub?.online && !sub.enabled;
    const servers =
      found?.filter((s) => !profiles.some((p) => p.url === s.url)) ?? [];
    const programs =
      host?.programs.filter(
        (id) =>
          !own(id).length &&
          !profiles.some((p) => p.name === localPrograms[id][0]) &&
          !(
            id in modelServers &&
            [...servers, ...profiles].some(
              (s) => s.url === modelServers[id as keyof typeof modelServers],
            )
          ),
      ) ?? [];
    function program(id: Program) {
      const [name] = localPrograms[id];
      const url =
        id === "ollama" || id === "lmstudio" ? modelServers[id] : undefined;
      const preset = catalog.find((r) => r[0] === id);
      const Icon = preset?.[2] ?? HardDrive;
      const needsApproval = url && !state.providerUrls?.includes(url);
      return (
        <div key={id} className="pref-row detected-provider" data-brand={id}>
          <Icon />
          <div>
            <bdi>{name}</bdi>
            <small>
              {url
                ? needsApproval
                  ? t(
                      "Allow this address in PROVIDER_URLS",
                      "این نشانی را در PROVIDER_URLS مجاز کنید",
                    )
                  : t(
                      "Installed · start the model server",
                      "نصب شده · سرویس مدل را اجرا کنید",
                    )
                : preset?.[3]
                  ? t(
                      "CLI installed · separate API key required",
                      "نصب شده · نیازمند کلید API جداگانه",
                    )
                  : t(
                      "Installed · compatible bridge required",
                      "نصب شده · نیازمند رابط سازگار",
                    )}
            </small>
            {url && <small dir="ltr">{url}</small>}
          </div>
          {!needsApproval && (
            <button
              onClick={() =>
                preset
                  ? open(id)
                  : add({ brand: url ? "custom" : "acp", name, url })
              }
            >
              {t("Set up", "راه‌اندازی")}
              <ChevronRight />
            </button>
          )}
        </div>
      );
    }
    const PlanIcon = catalog[0][2];
    return (
      <section className="pref-group local-suggestions">
        <header>
          <h3>{t("Found on this computer", "یافته‌های محلی")}</h3>
          <button disabled={scanning} onClick={detect}>
            <RefreshCw className={scanning ? "animate-spin" : ""} />
            {scanning
              ? t("Checking…", "در حال بررسی…")
              : t("Scan again", "اسکن دوباره")}
          </button>
        </header>
        <div aria-live="polite">
          {ready && (
            <button
              className="provider-row detected-plan"
              onClick={() => open("chatgpt")}
            >
              <PlanIcon />
              <span>
                ChatGPT Plan
                <small>
                  <bdi>{host?.name ?? "Codex"}</bdi>
                  {host?.plan && " · " + host.plan}
                  {host?.models && " · " + host.models + t(" models", " مدل")}
                </small>
              </span>
              <ChevronRight />
            </button>
          )}
          {servers.map(({ url, models }) => {
            const name =
              url === modelServers.ollama
                ? "Ollama"
                : url === modelServers.lmstudio
                  ? "LM Studio"
                  : url;
            return (
              <button
                key={url}
                className="provider-row"
                onClick={() =>
                  add({
                    name: name === url ? "" : name,
                    url,
                    brand: "custom",
                    discovered: models,
                  })
                }
              >
                <HardDrive />
                <span>
                  <bdi>{name}</bdi>
                  <small>
                    {t("Running", "فعال")} · {models.length}
                    {t(" models", " مدل")}
                  </small>
                </span>
                <Plus />
              </button>
            );
          })}
          {programs.map(program)}
          {!ready && !servers.length && !programs.length && (
            <p>
              {scanning
                ? t("Checking local providers…", "در حال بررسی سرویس‌های محلی…")
                : t(
                    "No new local providers found.",
                    "سرویس محلی جدیدی پیدا نشد.",
                  )}
            </p>
          )}
          {failed && (
            <p role="alert">
              {t(
                "Local discovery failed. Try again.",
                "تشخیص محلی ناموفق بود. دوباره تلاش کنید.",
              )}
            </p>
          )}
        </div>
      </section>
    );
  }
  function detailView([id, name, Icon]: Entry) {
    const rows = own(id);
    const preset = catalog.find((r) => r[0] === id)!;
    const start = () =>
      add(
        id === "custom"
          ? { brand: "choose", name: "" }
          : { brand: id, name, url: preset[3], adapter: preset[4] },
      );
    return (
      <>
        <button className="provider-back" onClick={() => open()}>
          <ChevronLeft />
          {t("Providers", "ارائه‌دهندگان")}
        </button>
        <div className="provider-hero" data-brand={id}>
          <Icon />
          <div>
            <strong>{name}</strong>
            <small>
              {rows.length ? rows.length + t(" connected", " اتصال") : info(id)}
            </small>
          </div>
        </div>
        {(id === "chatgpt" || id === "claude") && children(discovery)}
        <section className="pref-group">
          <header>
            <h3>
              {id === "custom"
                ? t("Endpoints", "نشانی‌ها")
                : t("Sign-in", "ورود")}
            </h3>
            {admin && (
              <button
                aria-label={
                  id === "custom"
                    ? t("Add custom provider", "افزودن ارائه‌دهنده")
                    : t("Add account with API key", "افزودن حساب با کلید API")
                }
                onClick={start}
              >
                <Plus />
                {t("Add", "افزودن")}
              </button>
            )}
          </header>
          <div>
            {rows.length ? (
              rows.map((p) => (
                <div key={p.key} className="pref-row endpoint">
                  <div>
                    <bdi>{p.name}</bdi>
                    <p dir="auto">
                      {p.key === "local-codex" ? (
                        t(
                          "Codex on this computer · Text and read-only checks",
                          "Codex روی این سیستم · چت متنی و بررسی فقط‌خواندنی",
                        )
                      ) : (
                        <>
                          {p.url} · {ids(p).length}
                          {t(" models", " مدل")} ·{" "}
                          {p.tools ? t("Tools", "ابزار") : t("Text", "متن")} ·{" "}
                          {p.adapter}
                        </>
                      )}
                    </p>
                  </div>
                  {admin && !["local-codex", "demo"].includes(p.key) && (
                    <>
                      <button
                        onClick={() =>
                          add({ name: p.name, brand: brand(p), edit: p })
                        }
                      >
                        <Pencil />
                        {t("Edit", "ویرایش")}
                      </button>
                      <button onClick={() => action(p, true)}>
                        <Trash2 />
                        {t("Delete", "حذف")}
                      </button>
                    </>
                  )}
                </div>
              ))
            ) : (
              <div className="pref-row">
                <div>
                  {t("Not connected", "متصل نیست")}
                  <p>
                    {preset[3]
                      ? preset[3]
                      : t(
                          "Use an approved OpenAI-compatible endpoint for this provider.",
                          "نشانی سازگار با OpenAI و مجاز این سرویس را وارد کنید.",
                        )}
                  </p>
                </div>
                {admin && (
                  <button onClick={start}>{t("Connect", "اتصال")}</button>
                )}
              </div>
            )}
          </div>
        </section>
        {status && <p role="status">{status}</p>}
        {rows.map(account)}
      </>
    );
  }
  return (
    <div className="providers">
      {active ? (
        detailView(active)
      ) : (
        <>
          <section className="pref-group">
            <div>
              <div className="pref-row default-model">
                <div>
                  {t("Default model", "مدل پیش‌فرض")}
                  <p>
                    {t(
                      "New chats start with this model.",
                      "چت‌های جدید با این مدل شروع می‌شوند.",
                    )}
                  </p>
                </div>
                <button disabled={!prefs.key} onClick={() => choose("", "")}>
                  {t("Use recommended", "انتخاب پیشنهادی")}
                </button>
                {selected ? (
                  <Models
                    providers={all}
                    prefs={prefs}
                    updatePrefs={updatePrefs}
                    selected={selected}
                    model={current.model}
                    select={choose}
                    disabled={false}
                    manage={() =>
                      requestAnimationFrame(() =>
                        providerSearch.current?.focus(),
                      )
                    }
                    defaultPicker
                  />
                ) : (
                  <small>{t("No available models", "مدلی موجود نیست")}</small>
                )}
              </div>
            </div>
          </section>
          <section className="pref-group">
            <header>
              <h3>{t("Connected", "متصل")}</h3>
              <label className="provider-search">
                <Search />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                  ref={providerSearch}
                  aria-label={t("Search providers", "جست‌وجوی سرویس‌ها")}
                  placeholder={t("Search providers", "جست‌وجوی سرویس‌ها")}
                />
              </label>
            </header>
            {list.length ? (
              <div>{list.map(row)}</div>
            ) : (
              <p>{t("No matching providers", "ارائه‌دهنده‌ای پیدا نشد")}</p>
            )}
          </section>
          {suggestions()}
          {other.length > 0 && (
            <section className="pref-group">
              <h3>{t("Other providers", "سایر ارائه‌دهندگان")}</h3>
              <div>{other.map(row)}</div>
            </section>
          )}
          {admin && !query && (
            <Local
              urls={state.providerUrls ?? []}
              add={add}
              agents={own("acp")}
              discovery={discovery}
            />
          )}
        </>
      )}
      {draft && (
        <Editor
          key={draft.brand}
          draft={draft}
          urls={state.providerUrls ?? []}
          change={add}
          close={() => add(undefined)}
          saved={async () => {
            add(undefined);
            await reload();
            if (!detail) open("custom");
            say(t("Saved", "ذخیره شد"));
          }}
        />
      )}
    </div>
  );
}
