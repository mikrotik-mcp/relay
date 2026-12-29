import { ServerConfiguration } from "./server-configuration";
import { Passkeys } from "./passkeys";
import { FileLibrary } from "./library";
import { PreferencesPanel } from "./preferences-panel";
import type { Preferences } from "./preferences";
import { Devices } from "./devices";
import { SpeechSettings } from "./speech";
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
import { Admin } from "./admin";
import { useState } from "react";
import { api, Button as B, Input, useLang, type State } from "./ui";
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
  if (section !== "settings") return null;
  return (
    <PreferencesPanel {...{ state, tab, setTab, preferences }}>
      {tab === "server" &&
        state.role === "admin" &&
        state.login === "owner" && <ServerConfiguration reload={reload} />}
      {tab === "passkeys" && <Passkeys login={state.login} />}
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
        <Integrations key={detail} state={state} initial={detail === "telegram" || detail === "api" ? detail : "prometheus"} />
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
