import { FileLibrary, UsageSummary } from "./library";
import { PreferencesPanel } from "./preferences-panel";
import type { Preferences } from "./preferences";
import { Devices } from "./devices";
import { SpeechSettings } from "./speech";
import { DatePicker } from "@/components/affect/date-picker";
import { Card } from "@/components/affect/card";
import { Badge } from "@/components/affect/badge";
import { ServerList } from "./apps";

import { PlanCard, type Plan } from "./plan";
import { Providers } from "./providers";
import Integrations from "./integrations";
import Intelligence from "./intelligence";
import type { Selection } from "./provider-choice";
import { CodeBlock } from "@/components/affect/code-block";
import { Button as AffectButton } from "@/components/affect/button";
import { Meter } from "./visuals";
import { Admin } from "./admin";
import { useEffect, useState } from "react";
import { api, Button as B, Input, Pick, useLang, type State } from "./ui";
import { policy } from "../../../packages/core/catalog";
export function Settings({
  plan,
  section,
  tab,
  setTab,
  openApps,
  detail,
  prefs,
  updatePrefs,
  preferences,
  changes,
  setChanges,
  state,
  reload,
  mcp,
  M,
  V,
}: {
  plan: Plan;
  section: string;
  tab: string;
  openApps: (id?: string, branch?: string) => void;
  setTab: (k: string, id?: string) => void;
  detail: string;
  prefs: Selection;
  updatePrefs: (v: Selection) => void;
  preferences: Preferences;
  changes: boolean;
  setChanges: (active: boolean) => void;
  state: State;
  reload: () => Promise<void>;
  mcp: string;
  M: (k: string) => void;
  V: (d: string) => void;
}) {
  const t = useLang();

  const [instructions, I] = useState(state.instructions);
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

  if (section === "devices")
    return (
      <Devices
        {...{ mcp, state, reload, changes, setChanges }}
        connect={() => openApps()}
        switchServer={(key) => {
          M(key);
          V("");
          setChanges(false);
        }}
      />
    );
  const largest = totals.reduce((high, row) => Math.max(high, row.n), 1);
  if (section === "usage")
    return (
      <div className="stack usage">
        {state.subscription?.online && state.subscription.enabled && (
          <PlanCard plan={plan} />
        )}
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
        {totals.length > 0 && (
          <UsageSummary totals={totals} group={group} format={format} />
        )}
        <h2>{t("Breakdown", "جزئیات مصرف")}</h2>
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
            <div className="panel-row" key={i}>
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
    <PreferencesPanel {...{ state, tab, setTab, preferences }}>
      {tab === "intelligence" && state.role !== "viewer" && (
        <Intelligence state={state} />
      )}
      {tab === "speech" && (
        <SpeechSettings login={state.login} demo={state.demo} />
      )}
      {tab === "providers" && (
        <Providers
          {...{ state, reload, detail, prefs, updatePrefs }}
          open={(id) => setTab("providers", id)}
        >
          {(discovery) =>
            state.subscription &&
            (detail === "claude" ? (
              <Card as="section" className="sheet stack plan-link">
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
            ) : (
              <Card as="section" className="sheet stack plan-link">
                <h2>ChatGPT Plan</h2>
                {!state.subscription.enabled &&
                  discovery.enabled &&
                  state.subscription.online && (
                    <div className="detected-account">
                      <bdi>{state.subscription.host?.name || "Codex"}</bdi>
                      <small>
                        {[
                          state.subscription.host?.plan,
                          state.subscription.host?.models &&
                            state.subscription.host.models +
                              t(" models", " مدل"),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>
                    </div>
                  )}
                {state.subscription.online && state.subscription.enabled && (
                  <PlanCard plan={plan} />
                )}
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
                    {discovery.scanning && !state.subscription.online
                      ? t("Looking for Codex…", "در حال جست‌وجوی Codex…")
                      : state.subscription.online
                        ? state.subscription.enabled
                          ? t("Connected", "متصل")
                          : t("Codex is ready", "Codex آماده است")
                        : state.subscription.host?.codex === "missing"
                          ? t(
                              "Install Codex to use a plan",
                              "برای استفاده از اشتراک، Codex را نصب کنید",
                            )
                          : state.subscription.host?.codex === "signed-out"
                            ? t(
                                "Sign in to Codex with ChatGPT",
                                "با حساب ChatGPT وارد Codex شوید",
                              )
                            : state.subscription.host
                              ? t(
                                  "Codex did not return a usable model list",
                                  "فهرست مدل‌های Codex در دسترس نیست",
                                )
                              : t(
                                  "Local connector is offline",
                                  "رابط محلی آفلاین است",
                                )}
                  </Badge>
                </strong>
                {!state.subscription.online &&
                  !discovery.scanning &&
                  (!state.subscription.host ||
                    state.subscription.host.codex === "signed-out") && (
                    <>
                      <small>
                        {state.subscription.host
                          ? t(
                              "Choose Sign in with ChatGPT, then return to Relay.",
                              "گزینهٔ ورود با ChatGPT را انتخاب کنید و به Relay برگردید.",
                            )
                          : t(
                              "Start the host connector in the project terminal. Keep it running while using local accounts.",
                              "رابط میزبان را در پوشهٔ پروژه اجرا کنید و هنگام استفاده از حساب‌های محلی باز بگذارید.",
                            )}
                      </small>
                      <CodeBlock
                        language="bash"
                        code={
                          state.subscription.host
                            ? "codex login"
                            : "bun run subscription"
                        }
                        wrap
                      />
                    </>
                  )}
                {discovery.failed && (
                  <p role="alert">
                    {t(
                      "Could not check the local account. Try again.",
                      "بررسی حساب محلی ناموفق بود. دوباره تلاش کنید.",
                    )}
                  </p>
                )}
                <div className="row">
                  {(state.subscription.online ||
                    state.subscription.enabled) && (
                    <B
                      className="toggle-plan"
                      onClick={async () => {
                        try {
                          await api("subscription", {
                            enabled: !state.subscription?.enabled,
                          });
                        } catch {
                          await discovery.detect();
                        }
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
                    disabled={discovery.scanning}
                    onClick={async () => {
                      await discovery.detect();
                      await reload();
                      await plan.refresh();
                    }}
                  >
                    {t("Check connection", "بررسی اتصال")}
                  </AffectButton>
                </div>
              </Card>
            ))
          }
        </Providers>
      )}
      {tab === "mcp" && (
        <ServerList state={state} reload={reload} open={openApps} settings />
      )}
      {tab === "integrations" && state.role === "admin" && (
        <Integrations state={state} />
      )}
      <section hidden={tab !== "instructions"}>
        <div className="stack sheet">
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
      {tab === "files" && <FileLibrary state={state} reload={reload} />}
      {state.role === "admin" && (
        <section hidden={tab !== "workspace"} className="sheet">
          <Admin {...{ state, reload }} />
        </section>
      )}
    </PreferencesPanel>
  );
}
