import { Reading } from "./elapsed";
import { SpeechSettings } from "./speech";
import { DatePicker } from "@/components/affect/date-picker";
import { Card } from "@/components/affect/card";
import { Badge } from "@/components/affect/badge";
import { TagInput } from "@/components/affect/tag-input";
import { Switch } from "@/components/affect/switch";
import { Checkbox } from "@/components/affect/checkbox";
import { CodeBlock } from "@/components/affect/code-block";
import { Separator } from "@/components/affect/separator";
import { Button as AffectButton } from "@/components/affect/button";
import { Chart } from "./metrics";
import { Meter, CpuReading } from "./visuals";
import {
  Router,
  Activity,
  SlidersHorizontal,
  Network,
  AudioLines,
  Files,
  Text,
  Users,
} from "lucide-react";
import { Operations } from "./operations";
import { Admin } from "./admin";
import { useEffect, useState } from "react";
import { api, Button as B, Input, Pick, useLang, type State } from "./ui";
import { policy, reads } from "../../../packages/core/catalog";
export function Settings({
  section,
  changes,
  setChanges,
  state,
  reload,
  mcp,
  M,
  V,
}: {
  section: string;
  changes: boolean;
  setChanges: (active: boolean) => void;
  state: State;
  reload: () => Promise<void>;
  mcp: string;
  M: (k: string) => void;
  V: (d: string) => void;
}) {
  const t = useLang();
  const [tab, setTab] = useState("connections");

  const [instructions, I] = useState(state.instructions),
    [adapter, A] = useState("openai"),
    [tools, T] = useState(false),
    [vision, Y] = useState(false),
    [result, R] = useState(""),
    [editing, H] = useState("");
  const [from, From] = useState(""),
    [to, To] = useState(""),
    [group, Group] = useState("day");
  const [usage, Ledger] = useState<State["usage"]>(state.usage);
  const [nextPage, NextPage] = useState("");
  const [totals, Totals] = useState<
    { _id: string; n: number; cost: number; unknown: number; audioMs: number }[]
  >([]);
  const period = new URLSearchParams({ from, to }).toString();
  useEffect(() => {
    let active = true;
    if (section === "usage") {
      Ledger([]);
      Totals([]);
      NextPage("");
      if (from && to && from > to) return;
      Promise.all([
        api("history?kind=usage&" + period),
        api("usage?group=" + group + "&" + period),
      ]).then(([page, summary]) => {
        if (active) {
          Ledger(page.items);
          NextPage(page.next);
          Totals(summary);
        }
      });
    }
    return () => {
      active = false;
    };
  }, [state, section, group, period]);
  const format = (micros: number) =>
    new Intl.NumberFormat(document.documentElement.lang, {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 6,
    }).format(micros / 1e6);
  const edit = state.profiles.find((p) => p.key === editing);
  const [operation, Op] = useState<string>("get_system_resources");
  const [observations, Obs] = useState<
    import("../../../packages/core/telemetry").Reading[]
  >([]);
  const [watch, Watch] = useState(false),
    [live, Live] = useState<{
      at: string;
      subscribed: boolean;
      devices: { device: string; value: string | null }[];
    }>();
  useEffect(() => {
    Live(undefined);
    if (!mcp || !watch || section !== "devices") return;
    const source = new EventSource("/api/devices/" + mcp + "/live");
    source.onmessage = (e) => Live(JSON.parse(e.data));
    source.onerror = () => Live(undefined);
    return () => source.close();
  }, [watch, mcp, section]);
  const servers = state.profiles.filter((p) => p.adapter === "mcp");
  if (section === "devices")
    return (
      <div className="stack devices">
        <div className="row toolbar">
          {servers.length ? (
            <Pick
              label="MCP"
              options={servers.map((s) => [s.key, s.name])}
              value={mcp}
              set={(k) => {
                M(k);
                V("");
                Obs([]);
                R("");
                setChanges(false);
              }}
            />
          ) : (
            t(
              "Add an MCP connection in Settings.",
              "در تنظیمات یک اتصال MCP اضافه کنید.",
            )
          )}
          {mcp && (
            <B
              variant="outline"
              aria-pressed={watch}
              onClick={() => Watch(!watch)}
            >
              {watch
                ? t("Stop monitoring", "توقف پایش")
                : t("Monitor Safe Mode", "پایش Safe Mode")}
            </B>
          )}
          {mcp && (
            <B
              onClick={async () =>
                R(JSON.stringify(await api("profiles/" + mcp + "/test", {})))
              }
            >
              {t("Check access", "بررسی دسترسی")}
            </B>
          )}
          <pre>{result}</pre>
        </div>
        {watch && (
          <div role="status">
            {live ? (
              <>
                <small>
                  {new Date(live.at).toLocaleString()} ·{" "}
                  {live.subscribed
                    ? t("Subscribed", "اشتراک فعال")
                    : t("Periodic checks", "بررسی دوره‌ای")}
                </small>
                {live.devices.map((d) => (
                  <p key={d.device}>
                    <bdi>{d.device}</bdi> ·{" "}
                    {d.value ?? t("Unavailable", "نامشخص")}
                  </p>
                ))}
              </>
            ) : (
              t("Connecting…", "در حال اتصال…")
            )}
          </div>
        )}
        {mcp && state.role !== "viewer" && (
          <div className="tabs">
            <B
              variant="ghost"
              aria-pressed={!changes}
              onClick={() => setChanges(false)}
            >
              <Activity />
              {t("Diagnostics", "عیب‌یابی")}
            </B>
            <B
              variant="ghost"
              aria-pressed={changes}
              onClick={() => setChanges(true)}
            >
              <SlidersHorizontal />
              {t("Changes", "تغییرات")}
            </B>
          </div>
        )}
        <div hidden={!changes}>
          {mcp && state.role !== "viewer" && (
            <Operations
              key={mcp}
              {...{ mcp, state, reload }}
              devices={servers.find((s) => s.key === mcp)?.devices ?? []}
            />
          )}
        </div>
        <div hidden={changes}>
          <section className="split">
            <div className="stack sheet">
              <h2>{t("Run a check", "اجرای بررسی")}</h2>
              <Pick
                value={operation}
                set={Op}
                label={t("Read", "بررسی")}
                options={reads.map((k) => [k, k])}
              />
              {servers
                .find((s) => s.key === mcp)
                ?.devices.slice(0, 8)
                .map((d) => (
                  <B
                    variant="outline"
                    key={d}
                    onClick={async () =>
                      Obs(
                        await api("devices/" + mcp + "/check", {
                          operation,
                          devices: [d],
                        }),
                      )
                    }
                  >
                    <Router />
                    <bdi>{d}</bdi>
                  </B>
                ))}
              {mcp && (
                <B
                  onClick={async () =>
                    Obs(
                      await api("devices/" + mcp + "/check", {
                        operation,
                        devices: servers
                          .find((s) => s.key === mcp)
                          ?.devices.slice(0, 8),
                      }),
                    )
                  }
                >
                  {t("Compare first eight devices", "مقایسه هشت روتر اول")}
                </B>
              )}
            </div>
            <div className="stack outputs">
              <h2>{t("Results", "نتایج")}</h2>
              {!observations.length && (
                <div className="blank">
                  <Activity />
                  <p>
                    {t(
                      "Choose a router to run the selected check.",
                      "برای اجرای بررسی روتر را انتخاب کنید.",
                    )}
                  </p>
                </div>
              )}
              {observations.map((o) => (
                <div key={o.device} className="line">
                  <CpuReading value={o.value} />
                  <strong>{o.device}</strong>
                  <p>{o.tool}</p>
                  <Chart reading={o} />
                  <pre>
                    {o.value ? (
                      <Reading text={o.value} />
                    ) : (
                      t("Unavailable or denied", "در دسترس نیست یا مجاز نیست")
                    )}
                  </pre>
                  <small>
                    {o.at &&
                      new Date(o.at).toLocaleString(
                        document.documentElement.lang,
                      )}{" "}
                    {o.ref}
                  </small>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    );
  const largest = totals.reduce((high, row) => Math.max(high, row.n), 1);
  if (section === "usage")
    return (
      <div className="stack usage">
        <section className="sheet stack">
          <h2>
            {t("Requests this month", "درخواست‌های این ماه")}
            <bdi dir="ltr">
              <strong>{state.requests.toLocaleString("en-US")}</strong> /{" "}
              {state.policy.limit.toLocaleString("en-US")}
            </bdi>
          </h2>
          <Meter value={state.requests} limit={state.policy.limit} />
          <p role="status">
            {t("Monthly estimates and holds", "برآورد و رزرو ماهانه")} ·{" "}
            {state.unpriced ? t("Unknown", "نامشخص") : format(state.micros)}{" "}
            {state.policy.cap != null && (
              <>
                / {format(state.policy.cap)}{" "}
                {state.micros >= state.policy.cap * 0.8 &&
                  t("Budget warning", "هشدار بودجه")}
              </>
            )}
          </p>
          {state.requests >= state.policy.limit * 0.8 && (
            <p role="status">
              {t(
                "Monthly request limit approaching or reached",
                "نزدیک سقف ماهانه یا در سقف مجاز",
              )}
            </p>
          )}
        </section>
        <div className="row toolbar">
          {[
            { label: t("From", "از"), date: from, set: From },
            { label: t("To", "تا"), date: to, set: To },
          ].map(({ label, date, set }) => (
            <DatePicker
              key={label}
              label={label}
              placeholder={t("Choose date", "انتخاب تاریخ")}
              locale={t("en-US", "fa-IR-u-ca-gregory")}
              value={date ? new Date(date + "T12:00:00") : null}
              onChange={(d) =>
                set(
                  [
                    d.getFullYear(),
                    String(d.getMonth() + 1).padStart(2, "0"),
                    String(d.getDate()).padStart(2, "0"),
                  ].join("-"),
                )
              }
            />
          ))}
          {(from || to) && (
            <B
              variant="ghost"
              onClick={() => {
                From("");
                To("");
              }}
            >
              {t("Clear dates", "پاک کردن تاریخ‌ها")}
            </B>
          )}
          <Pick
            label={t("Group by", "گروه‌بندی")}
            options={[
              ["day", t("Day", "روز")],
              ["month", t("Month", "ماه")],
              ["model", t("Model", "مدل")],
              ["provider", t("Provider", "سرویس")],
              ["agent", t("Agent version", "نسخه عامل")],
            ]}
            value={group}
            set={Group}
          />
          <B
            disabled={!totals.length}
            onClick={() => location.assign("/api/usage?csv=1&" + period)}
          >
            CSV
          </B>
        </div>
        <div className="breakdown">
          {totals.map((row) => (
            <div key={row._id}>
              <bdi>{row._id || "—"}</bdi>
              <Meter value={row.n} limit={largest} />
              <strong>{row.n}</strong>
              <small>
                {row.unknown < row.n && format(row.cost)}{" "}
                {row.unknown > 0 &&
                  row.unknown + " " + t("unknown costs", "هزینه نامشخص")}{" "}
                {row.audioMs > 0 && row.audioMs / 1000 + " s"}
              </small>
            </div>
          ))}
        </div>
        <h2>{t("Request history", "تاریخچهٔ درخواست‌ها")}</h2>
        <div className="row">
          <small>
            {usage.length} ·{" "}
            {t("Loaded attempts · UTC", "درخواست‌های بارگذاری‌شده · UTC")}
          </small>
          {nextPage && (
            <B
              variant="outline"
              onClick={async () => {
                const page = await api(
                  "history?kind=usage&" + period + "&before=" + nextPage,
                );
                Ledger((v) => [...v, ...page.items]);
                NextPage(page.next);
              }}
            >
              {t("Load older usage", "سوابق قدیمی‌تر")}
            </B>
          )}
        </div>
        {usage.length === 0 && t("No attempts yet", "هنوز درخواستی ثبت نشده")}
        <div className="ledger">
          {usage.map((a, i) => (
            <div className="line" key={i}>
              <strong>{a.model}</strong>
              <p>
                {new Date(a.created).toLocaleString(
                  document.documentElement.lang,
                )}{" "}
                · {a.ms} ms
              </p>
              {a.audioMs != null ? <span>{a.audioMs / 1000} s · </span> : null}
              {t("Tokens in / out", "توکن ورودی و خروجی")} {a.input ?? "—"} /{" "}
              {a.output ?? "—"} ·{" "}
              {a.micros == null
                ? t("Cost unknown", "هزینه نامشخص")
                : format(a.micros)}
            </div>
          ))}
        </div>
      </div>
    );
  if (section !== "settings") return null;
  return (
    <div className="settings">
      <div className="tabs">
        {(
          [
            ["connections", Network, t("Connections", "اتصال‌ها")],
            ["speech", AudioLines, t("Voice", "گفتار")],
            ["instructions", Text, t("Instructions", "دستورها")],
            ["files", Files, t("Files", "فایل‌ها")],
            ["workspace", Users, t("Workspace", "فضای کاری")],
          ] as const
        ).map(([id, Icon, label]) =>
          id === "workspace" && state.role !== "admin" ? null : (
            <B
              variant="ghost"
              aria-pressed={tab === id}
              key={id}
              onClick={() => setTab(id)}
            >
              <Icon />
              {label}
            </B>
          ),
        )}
      </div>
      <div className="stack">
        {tab === "speech" && (
          <SpeechSettings login={state.login} demo={state.demo} />
        )}
        <section hidden={tab !== "connections"}>
          <div className="stack">
            {state.subscription && (
              <Card as="section" className="sheet stack plan-link">
                <h2>ChatGPT Plan</h2>
                <p>
                  {t(
                    "Uses the ChatGPT account signed into Codex on this computer. Only the portal owner can use it for text and read-only router checks.",
                    "از حساب ChatGPT واردشده در Codex همین رایانه استفاده می‌کند. فقط مالک پورتال می‌تواند چت متنی و بررسی فقط‌خواندنی روترها را با این حساب انجام دهد.",
                  )}
                </p>
                <small>
                  {t(
                    "The reply appears when Codex finishes. Each new chat also uses a separate title request.",
                    "پاسخ پس از پایان کار Codex نمایش داده می‌شود. برای عنوان هر چت جدید یک درخواست جداگانه ارسال می‌شود.",
                  )}
                </small>
                <strong role="status">
                  <Badge
                    dot
                    live={state.subscription.online}
                    tone={state.subscription.online ? "success" : "neutral"}
                  >
                    {state.subscription.online
                      ? state.subscription.enabled
                        ? t("Connected", "متصل")
                        : t("Codex is ready", "Codex آماده است")
                      : t("Local connector is offline", "رابط محلی آفلاین است")}
                  </Badge>
                </strong>
                {!state.subscription.online && (
                  <>
                    <small>
                      {t(
                        "Run these commands in the project on your computer, then check again.",
                        "این دستورها را در پوشهٔ پروژه روی رایانه اجرا کنید و دوباره بررسی کنید.",
                      )}
                    </small>
                    <CodeBlock
                      language="bash"
                      code={"codex login\nbun run subscription"}
                      wrap
                    />
                  </>
                )}
                <div className="row">
                  {(state.subscription.online ||
                    state.subscription.enabled) && (
                    <B
                      className="toggle-plan"
                      onClick={async () => {
                        await api("subscription", {
                          enabled: !state.subscription?.enabled,
                        });
                        await reload();
                      }}
                    >
                      {state.subscription.enabled
                        ? t("Disconnect ChatGPT", "قطع اتصال ChatGPT")
                        : t("Connect ChatGPT", "اتصال ChatGPT")}
                    </B>
                  )}
                  <AffectButton
                    variant="secondary"
                    onClick={() => void reload()}
                  >
                    {t("Check connection", "بررسی اتصال")}
                  </AffectButton>
                </div>
                <Separator />
                <details>
                  <summary>Claude Code</summary>
                  <p>
                    {t(
                      "Open Claude Code in this project and use relay_resources to read saved CPU and memory samples. To add the tool, run this once in the project directory.",
                      "در Claude Code همین پروژه از relay_resources برای خواندن نمونه‌های ذخیره‌شدهٔ پردازنده و حافظه استفاده کنید. برای افزودن ابزار، این دستور را یک بار در پوشهٔ پروژه اجرا کنید.",
                    )}
                  </p>
                  <CodeBlock
                    wrap
                    language="bash"
                    code={
                      'claude mcp add --scope local --transport stdio relay-portal -- "$(which bun)" --cwd "$PWD" scripts/claude-mcp.ts'
                    }
                  />
                </details>
              </Card>
            )}
            {state.profiles
              .filter((p) => p.key !== "local-codex")
              .map((p) => (
                <div className="line" key={p.key}>
                  <bdi>
                    {p.name} · {p.adapter} · {p.model}
                  </bdi>
                  <div className="row">
                    {p.discovery && (
                      <small>
                        {p.discovery.listed
                          ? t("Model listed", "مدل در فهرست است")
                          : t("Model not listed", "مدل در فهرست نیست")}{" "}
                        · {p.discovery.models.length} {t("models", "مدل")} ·{" "}
                        {new Date(p.discovery.testedAt).toLocaleString()}
                      </small>
                    )}
                    {p.adapter !== "mcp" && (
                      <small>
                        {t("Declared", "تعریف‌شده")} ·{" "}
                        {p.tools ? t("tools", "ابزار") : t("text", "متن")}{" "}
                        {p.vision ? t("and vision", "و تصویر") : ""}
                      </small>
                    )}
                    {p.key !== "demo" && (
                      <B
                        variant="outline"
                        onClick={async () => {
                          const probe = await api(
                            "profiles/" + p.key + "/test",
                            {},
                          );
                          R(
                            probe.models
                              ? p.name +
                                  " · " +
                                  probe.models.length +
                                  " " +
                                  t("models", "مدل")
                              : JSON.stringify(probe),
                          );
                          await reload();
                        }}
                      >
                        {t("Test", "آزمون")}
                      </B>
                    )}
                    {state.role === "admin" &&
                      !["demo", "lab"].includes(p.key) && (
                        <B
                          variant="outline"
                          onClick={() => {
                            H(p.key);
                            T(p.tools);
                            Y(p.vision);
                            A(p.adapter);
                          }}
                        >
                          {t("Edit / rotate key", "ویرایش یا تغییر کلید")}
                        </B>
                      )}
                    {state.role === "admin" &&
                      !["demo", "lab"].includes(p.key) && (
                        <B
                          variant="ghost"
                          onClick={async () => {
                            if (confirm(t("Remove profile?", "حذف اتصال؟"))) {
                              await api(
                                "profiles/" + p.key,
                                undefined,
                                "DELETE",
                              );
                              await reload();
                            }
                          }}
                        >
                          {t("Remove", "حذف")}
                        </B>
                      )}
                  </div>
                </div>
              ))}
            <pre>{result}</pre>
            {state.role === "admin" && (
              <form
                key={editing}
                className="stack sheet profile-form"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget,
                    fields = Object.fromEntries(new FormData(form));
                  if (
                    editing &&
                    !confirm(
                      t(
                        "Replacing credentials revokes existing member grants. Continue?",
                        "با تعویض کلید، دسترسی اعضا به این اتصال لغو می‌شود. ادامه می‌دهید؟",
                      ),
                    )
                  )
                    return;
                  await api("profiles", {
                    ...fields,
                    key: editing || undefined,
                    timeoutMs: Number(fields.timeoutMs || 30000),
                    contextTokens: fields.contextTokens
                      ? Number(fields.contextTokens)
                      : null,
                    inputPrice: fields.inputPrice
                      ? Number(fields.inputPrice)
                      : null,
                    outputPrice: fields.outputPrice
                      ? Number(fields.outputPrice)
                      : null,
                    adapter,
                    tools,
                    vision,
                    model: fields.model ?? "",
                    devices: new FormData(form).getAll("devices").map(String),
                  });
                  form.reset();
                  H("");
                  await reload();
                }}
              >
                <h2>
                  {editing
                    ? t("Edit connection", "ویرایش اتصال")
                    : t("Add connection", "افزودن اتصال")}
                </h2>
                <Pick
                  value={adapter}
                  set={A}
                  label={t("Protocol", "پروتکل")}
                  options={[
                    "openai",
                    "responses",
                    "anthropic",
                    "google",
                    "mcp",
                  ].map((v) => [v, v])}
                />
                <Input
                  label={t("Display name", "نام نمایشی")}
                  name="name"
                  defaultValue={edit?.name}
                  isRequired
                />
                <Input
                  label={t("Approved endpoint URL", "نشانی مجاز")}
                  name="url"
                  defaultValue={edit?.url}
                  isRequired
                />
                <Input
                  name="secret"
                  label={t(
                    "API key, MCP bearer or OAuth client secret",
                    "کلید مدل، توکن MCP یا رمز کلاینت OAuth",
                  )}
                  type="password"
                  autoComplete="new-password"
                />
                {adapter === "mcp" ? (
                  <>
                    <Input
                      label="OAuth issuer"
                      name="issuer"
                      defaultValue={edit?.issuer}
                    />
                    <Input
                      label="OAuth client ID"
                      name="clientId"
                      defaultValue={edit?.clientId}
                    />
                    <Input
                      label="OAuth scopes"
                      name="oauthScope"
                      defaultValue={edit?.oauthScope}
                    />
                    <TagInput
                      name="devices"
                      defaultValue={edit?.devices}
                      max={64}
                      splitOnSpace={false}
                      label={t("Allowed aliases", "نام روترهای مجاز")}
                      hint={t(
                        "Press Enter or comma after each router",
                        "پس از هر نام، Enter یا ویرگول انگلیسی بزنید",
                      )}
                    />
                  </>
                ) : (
                  <>
                    <Input
                      name="model"
                      defaultValue={edit?.model}
                      label={t("Model ID", "شناسه مدل")}
                      isRequired
                    />
                    <Switch
                      checked={tools}
                      onChange={(e) => T(e.currentTarget.checked)}
                      label={t("Tool support", "پشتیبانی ابزار")}
                    />
                    <Checkbox
                      checked={vision}
                      onChange={(e) => Y(e.currentTarget.checked)}
                      label={t("Vision", "تصویر")}
                    />
                  </>
                )}
                {adapter !== "mcp" && (
                  <Input
                    name="timeoutMs"
                    defaultValue={String(edit?.timeoutMs ?? 30000)}
                    label={t(
                      "Model timeout (ms)",
                      "مهلت پاسخ مدل (میلی‌ثانیه)",
                    )}
                  />
                )}
                {adapter !== "mcp" && (
                  <Input
                    name="contextTokens"
                    defaultValue={edit?.contextTokens?.toString()}
                    label={t(
                      "Provider context token ceiling for budgets",
                      "سقف توکن مدل برای رزرو بودجه",
                    )}
                  />
                )}
                <Input
                  name="inputPrice"
                  defaultValue={edit?.inputPrice?.toString()}
                  label={t(
                    "Input USD per million tokens · whole dollars",
                    "قیمت ورودی به دلار صحیح برای یک میلیون توکن",
                  )}
                />
                <Input
                  name="outputPrice"
                  defaultValue={edit?.outputPrice?.toString()}
                  label={t(
                    "Output USD per million tokens · whole dollars",
                    "قیمت خروجی به دلار صحیح برای یک میلیون توکن",
                  )}
                />
                <B type="submit">{t("Save connection", "ذخیره اتصال")}</B>
              </form>
            )}
          </div>
        </section>
        <section hidden={tab !== "instructions"}>
          <div className="stack sheet">
            <h2>{t("Instructions", "دستورها")}</h2>
            <p>{policy}</p>
            <p>{state.policy.instructions}</p>
            <Input
              label={t("Personal defaults", "دستورهای شخصی")}
              value={instructions}
              onChange={I}
            />
            <B
              onClick={async () => {
                await api("instructions", { text: instructions });
                await reload();
              }}
            >
              {t("Save", "ذخیره")}
            </B>
          </div>
        </section>
        <section hidden={tab !== "files"}>
          <div className="stack sheet">
            <h2>{t("Files", "فایل‌ها")}</h2>
            {!state.files.length && (
              <p>{t("No files uploaded", "فایلی بارگذاری نشده است")}</p>
            )}
            {state.files.map((file) => (
              <div className="row" key={file.key}>
                <a href={"/api/files/" + file.key} download>
                  {file.name}
                </a>
                <B
                  variant="outline"
                  onClick={async () => {
                    await api("files/" + file.key, undefined, "DELETE");
                    await reload();
                  }}
                >
                  {t("Delete file", "حذف فایل")}
                </B>
              </div>
            ))}
          </div>
        </section>
        {state.role === "admin" && (
          <section hidden={tab !== "workspace"} className="sheet">
            <Admin {...{ state, reload }} />
          </section>
        )}
        <p>
          {t("Shortcuts · New chat", "میان‌برها · چت جدید")} ⌘/Ctrl ⇧ O ·{" "}
          {t("Search", "جست‌وجو")} ⌘/Ctrl K · {t("Sidebar", "منو")} ⌘/Ctrl B ·{" "}
          {t("Focus", "تمرکز")} /
        </p>
      </div>
    </div>
  );
}
