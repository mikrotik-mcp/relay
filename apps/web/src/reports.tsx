import { FieldCheckbox } from "@/components/ui/field-checkbox";
import { NotificationStack } from "@/components/affect/notification-stack";
import { ToggleGroup } from "@/components/affect/toggle-group";
import { TextField } from "@/components/affect/text-field";
import { TextArea } from "@/components/affect/text-area";
import { NumberInput } from "@/components/affect/number-input";
import { reads } from "../../../packages/core/catalog";
import WorkflowEditor, { type FlowData } from "./workflow";
import type { Row } from "./ui";
import { useEffect, useState } from "react";
import { api, Button as B, Input, Pick, useLang, type State } from "./ui";
type Version = {
  key: string;
  group: string;
  paused: boolean;
  archived: boolean;
  name: string;
  input: string;
  provider: string;
  mcp: string;
  devices: string[];
  operations?: string[];
  timeout?: number;
  tokens?: number;
  format?: string;
};
type Job = {
  key: string;
  version: string;
  due: string;
  kind: string;
  tz: string;
  when: string;
  active: boolean;
};
export function Reports({
  workflows,
  state,
  initial,
  source,
  reload,
  provider,
  mcp,
  device,
  open,
}: {
  state: State;
  workflows?: boolean;
  initial: string;
  source: Row[];
  reload: () => Promise<void>;
  provider: string;
  mcp: string;
  device: string;
  open: (id: string) => void;
}) {
  const t = useLang();
  const [archived, Archive] = useState(false);
  const [parts, selectParts] = useState<string[]>([]);
  const [data, set] = useState<
    FlowData & {
      versions: Version[];
      jobs: Job[];
      history: { key: string; status: string; due: string }[];
    }
  >({ versions: [], jobs: [], history: [], flows: [], runs: [] });
  const [timeout, Timeout] = useState("60"),
    [tokens, Tokens] = useState("1400"),
    [format, Format] = useState("brief");
  const model = state.profiles.find((p) => p.key === provider);
  const [editing, Edit] = useState("");
  const [targets, Targets] = useState(device ? [device] : []);
  const [ops, Ops] = useState<string[]>([]);
  const maxCost =
    model?.contextTokens &&
    model.inputPrice != null &&
    model.outputPrice != null
      ? (model.contextTokens * model.inputPrice +
          Number(tokens) * model.outputPrice) *
        (ops.length || !targets.length ? 1 : 4)
      : null;
  const [input, I] = useState(initial),
    [name, N] = useState(""),
    [previous, P] = useState(""),
    [version, V] = useState(""),
    [kind, K] = useState("cron"),
    [when, W] = useState("0 8 * * 1-5"),
    [tz, T] = useState(Intl.DateTimeFormat().resolvedOptions().timeZone),
    [preview, X] = useState<string[]>([]);
  async function refresh() {
    set(await api("reports"));
  }
  useEffect(() => {
    void refresh();
    const timer = setInterval(refresh, 10000);
    return () => clearInterval(timer);
  }, []);
  const spec = { version, kind, when, tz };
  return (
    <div className="stack">
      {state.notifications.some((n) => !n.seen) && (
        <NotificationStack
          notices={state.notifications
            .filter((n) => !n.seen)
            .map((n) => ({
              id: n.key,
              title:
                state.chats.find((x) => x.key === n.chat)?.title ||
                t("Report", "گزارش"),
              text: n.status,
              action: {
                label: t("Open report", "مشاهدهٔ گزارش"),
                onClick: async () => {
                  await api("notifications/" + n.key, {});
                  await reload();
                  if (n.chat) open(n.chat);
                },
              },
            }))}
          onDismiss={async (n) => {
            await api("notifications/" + n.id, {});
            await reload();
          }}
        />
      )}
      {state.role !== "viewer" && (
        <WorkflowEditor expanded={workflows} {...{ state, device, mcp, data, refresh, open }} />
      )}
      <div className="split reports">
        <div className="stack sheet">
          <h2>{t("Report builder", "ساخت گزارش")}</h2>
          {!!source.length && (
            <details>
              <summary>{t("Select chat context", "انتخاب متن گفتگو")}</summary>
              {source
                .flatMap((r) => [r.input, r.output])
                .filter(Boolean)
                .map((text, i) => (
                  <FieldCheckbox
                    key={i}
                    variant="card"
                    label={<bdi>{text.slice(0, 120)}</bdi>}
                    checked={parts.includes(String(i))}
                    onChange={(e) =>
                      selectParts(
                        e.target.checked
                          ? [...parts, String(i)]
                          : parts.filter((p) => p !== String(i)),
                      )
                    }
                  />
                ))}
              <B
                disabled={!parts.length}
                onClick={() =>
                  I(
                    source
                      .flatMap((r) => [r.input, r.output])
                      .filter(Boolean)
                      .filter((_, i) => parts.includes(String(i)))
                      .join("\n\n")
                      .slice(0, 4000),
                  )
                }
              >
                {t(
                  "Replace draft · first 4,000 characters",
                  "جایگزینی پیش‌نویس · ۴۰۰۰ نویسهٔ اول",
                )}
              </B>
            </details>
          )}
          <TextField
            label={t("Agent name", "نام عامل")}
            value={name}
            onChange={(e) => N(e.currentTarget.value)}
            maxLength={100}
          />
          <TextArea
            label={t("Report instructions", "دستور گزارش")}
            value={input}
            onChange={(e) => I(e.currentTarget.value)}
            minRows={3}
            maxRows={7}
            maxLength={4000}
            counter
          />
          <ToggleGroup
            type="multiple"
            value={targets}
            onChange={Targets}
            aria-label={t("Routers", "روترها")}
            items={(
              state.profiles.find((p) => p.key === mcp)?.devices ?? []
            ).map((d) => ({
              value: d,
              label: d,
              disabled: targets.length >= 8 && !targets.includes(d),
            }))}
          />
          <Pick
            value={ops.join(",")}
            set={(v) => Ops(v ? v.split(",") : [])}
            label={t("Playbook", "برنامه بررسی")}
            options={[
              [
                "",
                t("Model chooses reviewed reads", "انتخاب خواندن مجاز با مدل"),
              ],
              [
                "get_system_resources,list_interfaces",
                t("CPU and interfaces", "پردازنده و رابط‌ها"),
              ],
              ["get_system_resources,get_system_health", t("Health", "سلامت")],
              ...reads.map((v) => [v, v] as [string, string]),
            ]}
          />
          <div className="row flex-wrap">
            <Pick
              label={t("Output", "خروجی")}
              value={format}
              set={Format}
              options={[
                ["brief", t("Brief", "خلاصه")],
                ["table", t("Table", "جدول")],
                ["changes", t("Changes only", "فقط تغییرات")],
              ]}
            />
            <NumberInput
              label={t("Time limit (seconds)", "مهلت (ثانیه)")}
              min={5}
              max={60}
              value={Number(timeout)}
              onValueChange={(v) => Timeout(String(v ?? 5))}
            />
            <NumberInput
              label={t("Output tokens", "توکن خروجی")}
              min={32}
              max={1400}
              value={Number(tokens)}
              onValueChange={(v) => Tokens(String(v ?? 32))}
            />
          </div>
          <p>
            {t("Maximum estimated USD per run", "حداکثر برآورد دلار هر اجرا")} ·{" "}
            {maxCost != null && Number.isFinite(maxCost)
              ? maxCost / 1e6
              : t("Unknown", "نامشخص")}
          </p>
          <p>
            {ops.length
              ? targets
                  .flatMap((d) => ops.map((op) => d + " · " + op))
                  .join(" / ")
              : ""}
          </p>
          <p>
            {t("Read only", "فقط خواندن")} ·{" "}
            {state.profiles.find((p) => p.key === provider)?.name} ·{" "}
            {targets.join(", ") || "—"}
          </p>
          {provider === "local-codex" && (
            <p role="status">
              {t(
                "Select an API provider in chat to publish an agent.",
                "برای انتشار عامل، در چت یک ارائه‌دهندهٔ API انتخاب کنید.",
              )}
            </p>
          )}
          <B
            disabled={
              !name || !input || !provider || provider === "local-codex"
            }
            onClick={async () => {
              const r = await api("reports/publish", {
                name,
                input,
                provider,
                mcp,
                devices: targets,
                timeout: Number(timeout),
                tokens: Number(tokens),
                format,
                operations: ops.length ? ops : undefined,
                previous: previous || undefined,
              });
              V(r.key);
              Edit("");
              X([]);
              P("");
              await refresh();
            }}
          >
            {previous
              ? t("Publish new version", "انتشار نسخه جدید")
              : t("Publish agent", "انتشار عامل")}
          </B>
        </div>
        <div className="stack">
          <h2>{t("Versions", "نسخه‌ها")}</h2>
          <B
            variant="outline"
            aria-pressed={archived}
            onClick={() => Archive(!archived)}
          >
            {archived
              ? t("Active agents", "عامل‌های فعال")
              : t("Archived agents", "عامل‌های بایگانی")}
          </B>
          {data.versions
            .filter((a) => a.archived === archived)
            .map((a) => (
              <div className="panel-row" key={a.key}>
                <strong>
                  {a.name} · {a.key.slice(0, 6)}
                </strong>{" "}
                {a.devices.join(", ")}
                <p>{a.input}</p>
                <small>
                  {a.format ?? "brief"} · {a.tokens ?? 1400} tokens ·{" "}
                  {a.timeout ?? 60}s
                </small>
                <div className="row flex-wrap">
                  <B
                    disabled={a.paused || a.archived}
                    onClick={async () =>
                      open((await api("reports/run/" + a.key, {})).chat)
                    }
                  >
                    {t("Run", "اجرا")}
                  </B>
                  <B
                    variant="outline"
                    onClick={async () => {
                      await api("reports/agent/" + a.group, {
                        paused: true,
                        archived: !a.archived,
                      });
                      await refresh();
                    }}
                  >
                    {a.archived
                      ? t("Restore paused", "بازگردانی در مکث")
                      : t("Archive group", "بایگانی گروه")}
                  </B>
                  <B
                    variant="outline"
                    onClick={() => {
                      Timeout(String(a.timeout ?? 60));
                      Tokens(String(a.tokens ?? 1400));
                      Format(a.format ?? "brief");
                      N(a.name);
                      I(a.input);
                      Targets(a.devices);
                      Ops(a.operations ?? []);
                      P(a.key);
                    }}
                  >
                    {t("Revise", "ویرایش")}
                  </B>
                  <B
                    variant="outline"
                    onClick={() => {
                      Timeout(String(a.timeout ?? 60));
                      Tokens(String(a.tokens ?? 1400));
                      Format(a.format ?? "brief");
                      N(a.name);
                      I(a.input);
                      Targets(a.devices);
                      Ops(a.operations ?? []);
                      P("");
                    }}
                  >
                    {t("Duplicate", "تکثیر")}
                  </B>
                  <B
                    variant="outline"
                    onClick={async () => {
                      await api("reports/agent/" + a.group, {
                        paused: !a.paused,
                      });
                      await refresh();
                    }}
                  >
                    {a.paused ? t("Resume", "ادامه") : t("Pause", "مکث")}
                  </B>
                  <B
                    variant="outline"
                    onClick={() => {
                      V(a.key);
                      Edit("");
                      X([]);
                    }}
                  >
                    {t("Schedule", "زمان‌بندی")}
                  </B>
                </div>
              </div>
            ))}
          {!data.versions.some((a) => a.archived === archived) && (
            <div className="blank">
              <p>
                {archived
                  ? t("No archived agents", "عاملی بایگانی نشده است")
                  : t(
                      "Publish a version to schedule a report.",
                      "برای زمان‌بندی گزارش یک نسخه منتشر کنید.",
                    )}
              </p>
            </div>
          )}
        </div>
      </div>
      {version && (
        <>
          <h2>
            {t("Portal schedule", "زمان‌بندی پرتال")} · {version.slice(0, 6)}
          </h2>
          <Pick
            value={kind}
            label={t("Repeat", "تکرار")}
            set={(v) => {
              K(v);
              X([]);
              W(
                v === "cron"
                  ? "0 8 * * 1-5"
                  : v === "interval"
                    ? "3600"
                    : new Date(Date.now() + 3600000).toISOString(),
              );
            }}
            options={[
              ["cron", "Cron"],
              ["interval", t("Seconds", "ثانیه")],
              ["once", t("Once UTC", "یک بار UTC")],
            ]}
          />
          <Input
            label={t("Expression", "عبارت")}
            value={when}
            onChange={(v) => {
              W(v);
              X([]);
            }}
          />
          <Input
            label={t("Timezone", "منطقه زمانی")}
            value={tz}
            onChange={(v) => {
              T(v);
              X([]);
            }}
          />
          <B onClick={async () => X(await api("reports/preview", spec))}>
            {t("Preview", "پیش‌نمایش")}
          </B>
          {preview.map((d) => (
            <bdi key={d}>
              {new Date(d).toLocaleString(document.documentElement.lang, {
                timeZone: tz,
              })}
            </bdi>
          ))}
          {!!preview.length && (
            <B
              onClick={async () => {
                await api("reports/schedules", {
                  ...spec,
                  key: editing || undefined,
                });
                Edit("");
                V("");
                X([]);
                await refresh();
              }}
            >
              {t("Activate", "فعال‌سازی")}
            </B>
          )}
        </>
      )}
      {data.jobs.map((j) => (
        <div className="panel-row" key={j.key}>
          {j.version.slice(0, 6)} · {j.when} · {j.tz} ·{" "}
          {new Date(j.due).toLocaleString(document.documentElement.lang, {
            timeZone: j.tz,
          })}
          <B
            variant="outline"
            onClick={() => {
              Edit(j.key);
              V(j.version);
              K(j.kind);
              W(j.when);
              T(j.tz);
              X([]);
            }}
          >
            {t("Edit", "ویرایش")}
          </B>
          <B
            variant="outline"
            onClick={async () =>
              open((await api("reports/run/" + j.version, {})).chat)
            }
          >
            {t("Run now", "اجرای فوری")}
          </B>
          <B
            variant="outline"
            onClick={async () => {
              await api("reports/schedules/" + j.key, { active: !j.active });
              await refresh();
            }}
          >
            {j.active ? t("Pause", "مکث") : t("Resume", "ادامه")}
          </B>
        </div>
      ))}
      {data.history.map((h) => (
        <B
          key={h.key}
          disabled={["denied", "skipped", "claimed"].includes(h.status)}
          onClick={() => open(h.key)}
        >
          {h.status} · {h.due}
        </B>
      ))}
    </div>
  );
}
