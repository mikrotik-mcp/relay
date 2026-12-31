import { ScrollArea } from "@/components/ui/scroll-area";
import { useUrlTab } from "./use-url-tab";
import { FieldCheckbox } from "@/components/ui/field-checkbox";
import { NotificationStack } from "@/components/affect/notification-stack";
import { TextField } from "@/components/affect/text-field";
import { TextArea } from "@/components/affect/text-area";
import { NumberInput } from "@/components/affect/number-input";
import { reads, reportLimits } from "../../../packages/core/catalog";
import WorkflowEditor, { type FlowData } from "./workflow";
import type { Row } from "./ui";
import { useEffect, useRef, useState } from "react";
import { api, Button as B, Input, useLang, type State } from "./ui";
type Version = {
  key: string;
  group: string;
  paused: boolean;
  archived: boolean;
  name: string;
  input: string;
  provider: string;
  model?: string;
  revision?: string;
  mcpRevision?: string;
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

import { FieldSelect } from "@/components/ui/field-select";
import {
  Activity,
  Bot,
  CalendarClock,
  CalendarDays,
  Check,
  ChevronDown,
  CircleAlert,
  Copy,
  FileText,
  GitFork,
  History,
  Layers,
  ListChecks,
  LockKeyhole,
  Network,
  Pause,
  Pencil,
  Play,
  Plus,
  Radio,
  Router,
  Search,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Table2,
  X,
} from "lucide-react";
import "../styles/reports.css";

type Translate = ReturnType<typeof useLang>;
type Page = "build" | "versions" | "schedules" | "history";
const templates = (t: Translate) => [
  {
    title: t("Router health", "سلامت روتر"),
    icon: Activity,
    tone: "blue",
    path: "M0 26H16L21 18L27 32L35 4L43 38L49 23H63L70 11L78 26H106",
    ops: ["get_system_resources", "get_system_health"],
    format: "brief",
    prompt: t(
      "Summarize CPU, memory, uptime and available health sensors for each router. Highlight unusual readings and flag missing measurements.",
      "پردازنده، حافظه، زمان کارکرد و حسگرهای موجود هر روتر را خلاصه کن. مقادیر غیرعادی و داده‌های ناموجود را مشخص کن.",
    ),
  },
  {
    title: t("Interfaces", "رابط‌ها"),
    icon: Network,
    tone: "mint",
    path: "M0 35H13V21H22V27H32V6H42V16H52V32H62V23H72V11H82V30H94V18H106",
    ops: ["list_interfaces", "get_interface_stats"],
    format: "table",
    prompt: t(
      "List interfaces by router with link state, errors and drops. Put interfaces that need attention first. Distinguish disabled ports from failed links.",
      "وضعیت اتصال، خطاها و بسته‌های ازدست‌رفته را به تفکیک روتر و رابط جدول کن. موارد نیازمند بررسی را اول بیاور و پورت غیرفعال را از اتصال قطع‌شده جدا کن.",
    ),
  },
  {
    title: t("VPN sessions", "نشست‌های VPN"),
    icon: LockKeyhole,
    tone: "lilac",
    path: "M0 33C16 33 11 8 25 8S39 33 52 33S65 8 79 8S92 33 106 33",
    ops: ["get_ppp_active", "list_wireguard_peers"],
    format: "table",
    prompt: t(
      "Compare active PPP sessions and WireGuard peer handshakes by router. Report counts and missing data without disclosing client names, keys or addresses.",
      "تعداد نشست‌های فعال PPP و آخرین ارتباط همتاهای WireGuard را به تفکیک روتر مقایسه کن. داده‌های ناموجود را مشخص کن و نام، کلید یا آدرس کاربران را ننویس.",
    ),
  },
  {
    title: t("Routing", "مسیریابی"),
    icon: GitFork,
    tone: "amber",
    path: "M0 24H16Q25 24 30 14T45 4H62Q70 4 76 16T90 28H106M20 24H41Q48 24 56 32T72 38H106",
    ops: ["list_routes", "list_ipv6_routes"],
    format: "brief",
    prompt: t(
      "Review IPv4 and IPv6 routes for each router. Identify active default routes and explain any gaps. Do not infer internet connectivity from routes alone.",
      "مسیرهای IPv4 و IPv6 هر روتر را بررسی کن. مسیرهای پیش‌فرض فعال و کمبود اطلاعات را مشخص کن. تنها از روی مسیرها دربارهٔ اتصال اینترنت نتیجه نگیر.",
    ),
  },
];
function RouteDiagram({ count, model, format }: { count: number; model: boolean; format: string }) {
  const Output = format === "table" ? Table2 : format === "changes" ? ListChecks : FileText;
  return (
    <div className="ag-diagram" aria-hidden="true">
      <svg viewBox="0 0 300 124" fill="none" stroke="currentColor" strokeWidth="1.5">
        {Array.from({ length: count || 1 }, (_, i) => {
          const y = 62 + (i - ((count || 1) - 1) / 2) * Math.min(38, 100 / Math.max(1, count - 1));
          const d = "M37 " + y + " C84 " + y + " 74 62 119 62";
          return (
            <g key={i} opacity={count ? 1 : 0.4}>
              <path d={d} />
              {count > 0 && <path className="ag-current" d={d} />}
              <circle cx="32" cy={y} r={count > 4 ? 5 : 7} fill="var(--surface)" />
              <circle cx="32" cy={y} r="2" fill="currentColor" />
            </g>
          );
        })}
        <path d="M181 62 H247" />
        {model && <path className="ag-current" d="M181 62 H247" />}
        <rect x="246" y="41" width="40" height="42" rx="11" fill="var(--surface)" />
        <Output x="255" y="51" width="22" height="22" />
        <g className="ag-chip" opacity={model ? 1 : 0.58}>
          {[0, 1, 2, 3].map((i) => (
            <path
              key={i}
              transform={"rotate(" + i * 90 + " 150 62)"}
              d="M135 25v8m10-8v8m10-8v8m10-8v8"
              strokeWidth="3"
              strokeLinecap="round"
            />
          ))}
          <rect x="120" y="32" width="60" height="60" rx="14" fill="var(--surface)" />
          <rect x="125" y="37" width="50" height="50" rx="10" fill="var(--tint)" />
          <Bot x="133" y="45" width="34" height="34" />
        </g>
      </svg>
    </div>
  );
}
function Choice({ label, ...props }: React.ComponentProps<typeof FieldSelect> & { label: string }) {
  return (
    <div className="ag-field">
      <span>{label}</span>
      <FieldSelect label={label} {...props} />
    </div>
  );
}
function Empty({
  title,
  body,
  action,
  go,
}: {
  title: string;
  body: string;
  action: string;
  go: () => void;
}) {
  return (
    <div className="ag-empty">
      <Layers />
      <h2>{title}</h2>
      <p>{body}</p>
      <B variant="outline" onClick={go}>
        {action}
      </B>
    </div>
  );
}
const dateLabel = (date: string, tz?: string) =>
  new Date(date).toLocaleString(document.documentElement.lang, {
    timeZone: tz,
    dateStyle: "medium",
    timeStyle: "short",
  });

export function Reports({
  workflows,
  state,
  initial,
  source,
  reload,
  provider,
  providers,
  initialModel,
  manage,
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
  providers: State["profiles"];
  initialModel?: string;
  manage: () => void;
  mcp: string;
  device: string;
  open: (id: string) => void;
}) {
  const t = useLang();
  const [archived, Archive] = useState(false);
  const [parts, selectParts] = useState<string[]>([]);
  const [data, set] = useState<
    FlowData & {
      workerOnline?: boolean;
      versions: Version[];
      jobs: Job[];
      history: { version: string; key: string; status: string; due: string; incomplete?: boolean }[];
    }
  >({ versions: [], jobs: [], history: [], flows: [], runs: [] });
  const [timeLimit, Timeout] = useState<number>(),
    [tokenLimit, Tokens] = useState<number>(),
    [format, Format] = useState("brief");
  const [apiKey, chooseApi] = useState(provider),
    [server, chooseServer] = useState(mcp);
  const models = state.profiles.filter((p) => providers.some((x) => x.key === p.key));
  const model = models.find((p) => p.key === apiKey);
  const plan = apiKey === "local-codex";
  const catalog = providers.find((p) => p.key === "local-codex");
  const [picked, pick] = useState(provider === "local-codex" ? initialModel : undefined);
  const planModel = picked ?? catalog?.model;
  const limits = model?.runtime || plan ? reportLimits.local : reportLimits.standard;
  const timeout = Math.min(timeLimit ?? limits.timeout, limits.timeout);
  const tokens = Math.min(tokenLimit ?? limits.tokens, limits.tokens);
  const [editing, Edit] = useState("");
  const [targets, Targets] = useState(device ? [device] : []);
  const [ops, Ops] = useState<string[]>([]);
  const maxCost =
    model?.contextTokens && model.inputPrice != null && model.outputPrice != null
      ? (model.contextTokens * model.inputPrice + tokens * model.outputPrice) *
        (ops.length || !targets.length ? 1 : 4)
      : null;
  const [input, I] = useState(initial),
    [name, N] = useState(""),
    [previous, P] = useState(""),
    [version, V] = useState(""),
    [kind, K] = useState("cron"),
    [when, W] = useState("0 8 * * 1-5"),
    [tz, T] = useState(Intl.DateTimeFormat().resolvedOptions().timeZone),
    [preview, setPreview] = useState<string[]>([]);
  async function refresh() {
    try {
      set(await api("reports"));
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }
  useEffect(() => {
    void refresh();
    const timer = setInterval(refresh, 10000);
    return () => clearInterval(timer);
  }, []);
  const spec = { version, kind, when, tz };

  const [page, show] = useUrlTab<Page>("build", ["build", "versions", "schedules", "history"]),
    [busy, setBusy] = useState(false),
    [error, fail] = useState(""),
    [offline, setOffline] = useState(false),
    [query, search] = useState("");
  const top = useRef<HTMLHeadingElement>(null);
  const servers = state.profiles.filter((p) => p.adapter === "mcp"),
    selected = servers.find((p) => p.key === server);
  const devices = selected?.devices ?? [];
  const presets = templates(t);
  const checks = targets.length * ops.length;
  const formats: [string, string][] = [
    ["brief", t("Brief", "خلاصه")],
    ["table", t("Table", "جدول")],
    ["changes", t("Changes only", "فقط تغییرات")],
  ];
  const problem = !model || (plan && !catalog?.models?.some(m => m.id === planModel))
    ? t(
        "Choose a connected provider and an available model.",
        "یک ارائه‌دهندهٔ متصل و مدل در دسترس انتخاب کنید.",
      )
    : (server && !selected) || targets.some((d) => !devices.includes(d))
      ? t("Check the MCP connection and router selection.", "اتصال MCP و روترها را بررسی کنید.")
      : ops.length && !targets.length
        ? t("Select at least one router for these checks.", "برای این بررسی‌ها یک روتر انتخاب کنید.")
        : checks > 8
          ? t(
              "Limit each report to eight reads. Remove a router or a check.",
              "سقف هر گزارش هشت خواندن است. یک روتر یا ابزار را حذف کنید.",
            )
          : !ops.length && targets.length && !model.tools
            ? t(
                "This provider requires a fixed playbook.",
                "برای این ارائه‌دهنده ابزارهای مشخص انتخاب کنید.",
              )
            : "";
  const versions = data.versions.filter((v) => v.archived === archived);
  const match = (s: string) => s.toLowerCase().includes(query.trim().toLowerCase());
  const found = versions.filter((v) =>
    match([v.name, v.input, v.model, ...v.devices, ...(v.operations ?? [])].join(" ")),
  );
  const byId = new Map(data.versions.map((v) => [v.key, v]));
  const jobs = [...data.jobs].sort(
    (a, b) => Number(b.active) - Number(a.active) || Date.parse(a.due) - Date.parse(b.due),
  );
  const active = byId.get(version);
  function outdated(v: Version) {
    return (
      (v.mcp && v.mcpRevision !== servers.find((s) => s.key === v.mcp)?.revision) ||
      (v.provider === "local-codex" && !catalog?.models?.some(m => m.id === v.model)) ||
      v.revision !== state.profiles.find((p) => p.key === v.provider)?.revision
    );
  }
  function unavailable(v?: Version) {
    return !v || v.paused || v.archived || !!outdated(v);
  }
  const next = jobs.find((j) => j.active && !unavailable(byId.get(j.version)));
  const [undo, setUndo] = useState<{
    name: string;
    input: string;
    format: string;
    ops: string[];
  }>();
  function navigate(p: Page) {
    show(p);
    fail("");
    requestAnimationFrame(() => top.current?.focus());
  }
  async function act(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    fail("");
    try {
      await task();
    } catch {
      fail(
        t(
          "Could not complete the request. Check the settings and try again.",
          "درخواست انجام نشد. تنظیمات را بررسی و دوباره تلاش کنید.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  function fill(v?: Version, revise = false) {
    Timeout(v?.timeout);
    Tokens(v?.tokens);
    Format(v?.format ?? "brief");
    N(v?.name ?? "");
    I(v?.input ?? "");
    Targets(v?.devices ?? (device ? [device] : []));
    Ops(v?.operations ?? []);
    P(revise && v ? v.key : "");
    chooseApi(v?.provider ?? provider);
    pick(v?.provider === "local-codex" ? v.model : undefined);
    chooseServer(v?.mcp ?? mcp);
    setUndo(undefined);
    selectParts([]);
    navigate("build");
  }
  function schedule(key: string, j?: Job) {
    V(key);
    Edit(j?.key ?? "");
    K(j?.kind ?? "cron");
    W(j?.when ?? "0 8 * * 1-5");
    T(j?.tz ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
    setPreview([]);
    navigate("schedules");
  }
  const run = (key: string) => act(async () => open((await api("reports/run/" + key, {})).chat));
  const tabs = [
    { id: "build", label: t("Builder", "سازنده"), icon: SlidersHorizontal },
    {
      id: "versions",
      label: t("Versions", "نسخه‌ها"),
      icon: Layers,
      count: data.versions.filter((v) => !v.archived).length,
    },
    {
      id: "schedules",
      label: t("Schedules", "زمان‌بندی‌ها"),
      icon: CalendarDays,
      count: data.jobs.length,
    },
    {
      id: "history",
      label: t("Run history", "تاریخچهٔ اجرا"),
      icon: History,
      count: data.history.length,
    },
  ] as const;
  return (
    <div className="agents-desk">
      <div className="ag-head">
        <h1 tabIndex={-1} ref={top}>
          {t("Agents & schedules", "عامل‌ها و زمان‌بندی‌ها")}
        </h1>
        {state.role !== "viewer" && (
          <WorkflowEditor expanded={workflows} {...{ state, device, mcp, data, refresh, open }} />
        )}
      </div>

      {state.notifications.some((n) => !n.seen) && (
        <NotificationStack
          notices={state.notifications
            .filter((n) => !n.seen)
            .map((n) => ({
              id: n.key,
              title: state.chats.find((x) => x.key === n.chat)?.title || t("Report", "گزارش"),
              text: n.status,
              action: {
                label: n.chat ? t("Open report", "مشاهدهٔ گزارش") : t("Mark as read", "خواندم"),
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
      <div className="ag-work" aria-busy={busy}>
        <ScrollArea axis="horizontal" className="ag-tabs-area"><nav className="ag-tabs" aria-label={t("Reports", "گزارش‌ها")}>
          {tabs.map(({ id, label, icon: Icon, ...tab }) => (
            <button key={id} disabled={busy} aria-pressed={page === id} onClick={() => navigate(id)}>
              <Icon />
              {label}
              {"count" in tab && <small>{tab.count}</small>}
            </button>
          ))}
        </nav></ScrollArea>
        {data.workerOnline === false && (
          <p className="ag-warning" role="status">
            <CircleAlert size={16} />
            {t(
              "Worker offline. Scheduled reports and workflows need the worker. You can still run reports manually.",
              "سرویس Worker در دسترس نیست. گزارش زمان‌بندی‌شده و گردش‌کار به این سرویس نیاز دارند. اجرای دستی گزارش همچنان ممکن است.",
            )}
          </p>
        )}
        {offline && (
          <p role="alert">
            {t("Unable to refresh reports. Retrying…", "گزارش‌ها به‌روز نشدند. تلاش دوباره…")}
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        {page === "build" && (
          <>
            <div className="ag-between">
              <h2>{t("Start with a template", "شروع با الگو")}</h2>
              {undo && (
                <button
                  className="ag-link"
                  onClick={() => {
                    N(undo.name);
                    I(undo.input);
                    Format(undo.format);
                    Ops(undo.ops);
                    setUndo(undefined);
                  }}
                >
                  {t("Undo template", "لغو الگو")}
                </button>
              )}
            </div>
            <div className="ag-presets">
              {presets.map(({ icon: Icon, title, tone, ops: tools, path, format: out, prompt }) => (
                <button
                  key={tone}
                  data-tone={tone}
                  aria-pressed={tools.join() === ops.join() && input === prompt}
                  onClick={() => {
                    setUndo({ name, input, ops, format });
                    I(prompt);
                    N(title);
                    Ops(tools);
                    Format(out);
                  }}
                >
                  <span>
                    <Icon size={20} />
                    <svg width="92" height="36" viewBox="0 0 106 42" aria-hidden="true">
                      <path
                        d={path}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                    </svg>
                  </span>
                  <strong>{title}</strong>
                </button>
              ))}
            </div>
            <div className="ag-layout">
              <section className="ag-card ag-form">
                <div className="ag-between">
                  <h2>
                    <Pencil />
                    {previous
                      ? t("Revise version", "ویرایش نسخه") + " · " + previous.slice(0, 6)
                      : t("Report builder", "ساخت گزارش")}
                  </h2>
                  <button
                    className="ag-link"
                    disabled={busy}
                    onClick={() => {
                      if (
                        !(name || input || previous) ||
                        confirm(t("Clear this draft?", "این پیش‌نویس پاک شود؟"))
                      )
                        fill();
                    }}
                  >
                    {t("Reset", "بازنشانی")}
                  </button>
                </div>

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
                      {t("Replace draft · first 4,000 characters", "جایگزینی پیش‌نویس · ۴۰۰۰ نویسهٔ اول")}
                    </B>
                  </details>
                )}
                <TextField
                  label={t("Agent name", "نام عامل")}
                  placeholder={t("e.g. Morning network report", "مثلاً گزارش صبحگاهی شبکه")}
                  dir="auto"
                  value={name}
                  onChange={(e) => N(e.currentTarget.value)}
                  maxLength={100}
                />
                <TextArea
                  label={t("Report instructions", "دستور گزارش")}
                  placeholder={t(
                    "What should the agent check and report?",
                    "عامل چه مواردی را بررسی و گزارش کند؟",
                  )}
                  dir="auto"
                  value={input}
                  onChange={(e) => I(e.currentTarget.value)}
                  minRows={3}
                  maxRows={7}
                  maxLength={4000}
                  counter
                />

                <div className="ag-between">
                  <h3>
                    <Router />
                    {t("Routers", "روترها")} · {targets.length}/{devices.length}
                  </h3>
                  {!!devices.length && (
                    <button
                      className="ag-link"
                      onClick={() => Targets(targets.length ? [] : devices.slice(0, 8))}
                    >
                      {targets.length
                        ? t("Clear", "پاک کردن")
                        : devices.length > 8
                          ? t("Select first eight", "انتخاب هشت مورد اول")
                          : t("Select all", "انتخاب همه")}
                    </button>
                  )}
                </div>
                {(servers.length > 1 || !selected) && (
                  <Choice
                    label={t("MCP server", "سرور MCP")}
                    value={server}
                    onChange={(v) => {
                      chooseServer(v);
                      Targets([]);
                    }}
                    options={servers.map((s) => [s.key, s.name])}
                  />
                )}
                <div className="ag-chips">
                  {devices.map((d) => (
                    <FieldCheckbox
                      key={d}
                      variant="card"
                      icon={Router}
                      label={d}
                      checked={targets.includes(d)}
                      disabled={!targets.includes(d) && targets.length >= 8}
                      onChange={(e) =>
                        Targets(e.target.checked ? [...targets, d] : targets.filter((v) => v !== d))
                      }
                    />
                  ))}
                  {!devices.length && (
                    <p>
                      {t(
                        "No routers available. You can still publish a text report.",
                        "روتری در دسترس نیست. همچنان می‌توانید گزارش متنی منتشر کنید.",
                      )}
                    </p>
                  )}
                </div>
                <div className="ag-between">
                  <h3>
                    <ListChecks />
                    {t("Playbook", "برنامهٔ بررسی")}
                  </h3>
                  <small>{ops.length}/4</small>
                </div>
                <FieldSelect
                  label={t("Playbook", "برنامهٔ بررسی")}
                  value=""
                  placeholder={t("Add a check", "افزودن بررسی")}
                  onChange={(v) => Ops(v ? [...ops, ...v.split(",")] : [])}
                  options={[
                    [
                      "",
                      ops.length
                        ? t("Add a check", "افزودن بررسی")
                        : t("Model chooses reviewed reads", "انتخاب ابزارهای مجاز با مدل"),
                    ],
                    ...(!ops.length
                      ? ([
                          [
                            "get_system_resources,list_interfaces",
                            t("CPU and interfaces", "پردازنده و رابط‌ها"),
                          ],
                          ["get_system_resources,get_system_health", t("Health", "سلامت")],
                        ] as [string, string][])
                      : []),
                    ...reads.filter((v) => !ops.includes(v)).map((v) => [v, v] as [string, string]),
                  ]}
                  disabled={ops.length >= 4}
                />
                {ops.length > 0 && (
                  <div className="ag-chips">
                    {ops.map((op) => (
                      <button
                        key={op}
                        dir="ltr"
                        aria-label={t("Remove ", "حذف ") + op}
                        onClick={() => Ops(ops.filter((o) => o !== op))}
                      >
                        {op}
                        <X size={14} />
                      </button>
                    ))}
                  </div>
                )}
                <details className="ag-limits">
                  <summary>
                    <Settings2 />
                    {t("Run limits", "محدودیت‌های اجرا")}{" "}
                    <small>
                      <bdi>
                        {timeout} {t("s", "ثانیه")}
                      </bdi>{" "}
                      {!plan && <bdi>· {tokens} {t("tokens", "توکن")}</bdi>}
                    </small>
                    <ChevronDown />
                  </summary>
                  <div className="ag-pair">
                    <NumberInput
                      label={t("Time limit (seconds)", "مهلت (ثانیه)")}
                      min={5}
                      max={limits.timeout}
                      value={timeout}
                      onValueChange={(v) => Timeout(v ?? 5)}
                    />
                    {!plan && <NumberInput
                      label={t("Output tokens", "توکن خروجی")}
                      min={32}
                      max={limits.tokens}
                      value={tokens}
                      onValueChange={(v) => Tokens(v ?? 32)}
                    />}
                  </div>
                </details>
              </section>
              <div className="ag-side">
                <section className="ag-card ag-preview">
                  <div className="ag-between">
                    <h2>
                      <Radio />
                      {t("Run preview", "پیش‌نمایش اجرا")}
                    </h2>
                    <span className="ag-safe">
                      <ShieldCheck />
                      {t("Read only", "فقط خواندنی")}
                    </span>
                  </div>
                  <RouteDiagram count={targets.length} model={!!model} format={format} />
                  <dl>
                    <div>
                      <dt>{t("Source", "منبع")}</dt>
                      <dd>
                        <bdi>{targets.length ? selected?.name : t("Text only", "فقط متن")}</bdi>
                        {!!targets.length && " · " + targets.length}
                      </dd>
                    </div>
                    <div>
                      <dt>{t("Tool calls", "فراخوانی ابزار")}</dt>
                      <dd>
                        {ops.length ? checks + " / 8" : targets.length ? t("Automatic", "خودکار") : "0"}
                      </dd>
                    </div>
                    <div>
                      <dt>{t("Max. estimate per run", "حداکثر هزینهٔ هر اجرا")}</dt>
                      <dd>
                        {maxCost != null && Number.isFinite(maxCost)
                          ? "$" + Number((maxCost / 1e6).toFixed(6))
                          : t("Unknown", "نامشخص")}
                      </dd>
                    </div>
                  </dl>
                  <Choice
                    label={t("Provider", "ارائه‌دهنده")}
                    value={apiKey}
                    onChange={chooseApi}
                    placeholder={t("Select provider", "انتخاب ارائه‌دهنده")}
                    options={models.map((p) => [p.key, p.name, p.model])}
                  />
                  {plan && catalog ? (
                    <>
                      <Choice
                        label={t("Plan model", "مدل اشتراک")}
                        value={planModel ?? ""}
                        onChange={pick}
                        options={(catalog.models ?? []).map(m => [m.id, m.name || m.id])}
                      />
                      <small>{t(
                        "Uses your ChatGPT Plan quota. Keep the owner connector online for scheduled runs.",
                        "از سهمیهٔ اشتراک ChatGPT استفاده می‌شود. برای اجرای زمان‌بندی‌شده اتصال مالک را روشن نگه دارید.",
                      )}</small>
                    </>
                  ) : model ? (
                    <small dir="auto">{model.model}</small>
                  ) : (
                    <button className="ag-link" onClick={manage}>
                      {t("Manage providers", "مدیریت ارائه‌دهندگان")}
                    </button>
                  )}
                  <Choice
                    label={t("Output", "خروجی")}
                    value={format}
                    onChange={Format}
                    options={formats}
                  />
                  {problem && (
                    <div className="ag-warning" role="status">
                      <CircleAlert size={16} />
                      {problem}
                    </div>
                  )}
                  <B
                    className="ag-submit"
                    disabled={busy || !name.trim() || !input.trim() || !!problem}
                    onClick={() =>
                      act(async () => {
                        const r = await api("reports/publish", {
                          name,
                          input,
                          provider: apiKey,
                          model: plan ? planModel : undefined,
                          mcp: server,
                          devices: targets,
                          timeout,
                          tokens,
                          format,
                          operations: ops.length ? ops : undefined,
                          previous: previous || undefined,
                        });
                        P("");
                        Archive(false);
                        search("");
                        if (previous && byId.get(previous)?.paused) {
                          V("");
                          navigate("versions");
                        }
                        else schedule(r.key);
                        await refresh();
                      })
                    }
                  >
                    <Plus />
                    {previous
                      ? t("Publish new version", "انتشار نسخه جدید")
                      : t("Publish agent", "انتشار عامل")}
                  </B>
                  <small>
                    {t(
                      "Publishing creates a version. Scheduling is optional.",
                      "انتشار یک نسخه می‌سازد. زمان‌بندی اختیاری است.",
                    )}
                  </small>
                </section>
                {!!next && (
                  <button className="ag-card ag-next" onClick={() => navigate("schedules")}>
                    <CalendarClock />
                    {t("Next scheduled report", "گزارش بعدی")}
                    <strong>{byId.get(next.version)?.name}</strong>
                    <bdi>
                      {dateLabel(next.due, next.tz)} · {next.tz}
                    </bdi>
                  </button>
                )}
              </div>
            </div>
          </>
        )}
        {page === "versions" && (
          <>
            <div className="ag-actions">
              <TextField
                aria-label={t("Search versions", "جست‌وجوی نسخه‌ها")}
                placeholder={t("Search agents, routers or tools", "جست‌وجوی عامل، روتر یا ابزار")}
                prefix={<Search size={16} />}
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              <B
                variant="outline"
                aria-pressed={archived}
                onClick={() => {
                  Archive(!archived);
                  search("");
                }}
              >
                {archived
                  ? t("Active agents", "عامل‌های فعال")
                  : t("Archived agents", "عامل‌های بایگانی")}
              </B>
            </div>
            {found.map((a) => {
              const paused = a.archived || a.paused;
              const stale = outdated(a);
              const changeGroup = (options: { paused: boolean; archived?: boolean }) =>
                act(async () => {
                  await api("reports/agent/" + a.group, options);
                  await refresh();
                });
              return (
                <section className="ag-card ag-record" key={a.key}>
                  <div className="ag-between">
                    <h2>
                      <Bot />
                      <bdi>{a.name}</bdi>
                      <small dir="ltr">#{a.key.slice(0, 6)}</small>
                    </h2>
                    <small>
                      {a.archived
                        ? t("Archived", "بایگانی")
                        : a.paused
                          ? t("Paused", "متوقف")
                          : t("Published", "منتشرشده")}
                    </small>
                  </div>
                  <p dir="auto">{a.input}</p>
                  <small>
                    <bdi>{a.devices.join(" · ") || t("Text only", "فقط متن")}</bdi> ·{" "}
                    <bdi>{a.model}</bdi> · {formats.find(([id]) => id === (a.format ?? "brief"))?.[1]} ·{" "}
                    {a.provider !== "local-codex" && <bdi>
                      {a.tokens ?? 1400} {t("tokens", "توکن")} ·{" "}
                    </bdi>}
                    <bdi>
                      {a.timeout ?? 60} {t("s", "ثانیه")}
                    </bdi>
                  </small>
                  {stale && (
                    <p className="ag-warning">
                      {t(
                        "Connection changed. Review and publish a new version.",
                        "اتصال تغییر کرده است. نسخهٔ جدیدی را بررسی و منتشر کنید.",
                      )}
                    </p>
                  )}
                  <div className="ag-actions">
                    {!archived && (
                      <>
                        <B disabled={busy || paused || !!stale} onClick={() => run(a.key)}>
                          <Play />
                          {t("Run", "اجرا")}
                        </B>
                        <B
                          variant="outline"
                          disabled={busy || paused || !!stale}
                          onClick={() => schedule(a.key)}
                        >
                          <CalendarDays />
                          {t("Schedule", "زمان‌بندی")}
                        </B>
                        <B variant="outline" disabled={busy} onClick={() => fill(a, true)}>
                          <Pencil />
                          {t("Revise", "ویرایش")}
                        </B>
                        <B
                          variant="outline"
                          disabled={busy}
                          onClick={() => changeGroup({ paused: !a.paused })}
                        >
                          {a.paused ? <Play /> : <Pause />}
                          {a.paused ? t("Resume", "ادامه") : t("Pause", "مکث")}
                        </B>
                      </>
                    )}
                    <B variant="outline" disabled={busy} onClick={() => fill(a)}>
                      <Copy />
                      {t("Duplicate", "تکثیر")}
                    </B>
                    <B
                      variant="ghost"
                      disabled={busy}
                      onClick={() => {
                        if (
                          archived ||
                          confirm(
                            t(
                              "Archive all versions of this agent?",
                              "همهٔ نسخه‌های این عامل بایگانی شوند؟",
                            ),
                          )
                        )
                          void changeGroup({
                            paused: true,
                            archived: !a.archived,
                          });
                      }}
                    >
                      {a.archived
                        ? t("Restore paused", "بازگردانی در مکث")
                        : t("Archive group", "بایگانی گروه")}
                    </B>
                  </div>
                </section>
              );
            })}
            {!found.length && (
              <Empty
                title={
                  query
                    ? t("No matches", "نتیجه‌ای نیست")
                    : archived
                      ? t("No archived agents", "عاملی بایگانی نشده است")
                      : t("No published versions", "نسخه‌ای منتشر نشده است")
                }
                body={
                  query
                    ? t(
                        "Try a router or part of an agent name.",
                        "نام روتر یا بخشی از نام عامل را جست‌وجو کنید.",
                      )
                    : t(
                        "Each version saves its instructions, model and router selection.",
                        "هر نسخه دستور، مدل و روترهای انتخابی خود را نگه می‌دارد.",
                      )
                }
                action={
                  query ? t("Clear search", "پاک کردن جست‌وجو") : t("Report builder", "ساخت گزارش")
                }
                go={() => (query ? search("") : navigate("build"))}
              />
            )}
          </>
        )}

        {page === "schedules" && (
          <>
            {version && (
              <section className="ag-card ag-form">
                <div className="ag-between">
                  <h2>
                    <CalendarClock />
                    {t("Schedule", "زمان‌بندی")} · <bdi>{active?.name ?? name}</bdi>
                    <small dir="ltr">#{version.slice(0, 6)}</small>
                  </h2>
                  <button
                    aria-label={t("Close schedule", "بستن زمان‌بندی")}
                    disabled={busy}
                    onClick={() => V("")}
                  >
                    <X />
                  </button>
                </div>
                <fieldset disabled={busy} className="ag-form">
                  <div className="ag-actions">
                    {[
                      [t("Mon–Fri at 08:00", "دوشنبه تا جمعه ساعت ۸"), "0 8 * * 1-5"],
                      [t("Daily at 09:00", "روزانه ساعت ۹"), "0 9 * * *"],
                      [t("Every hour", "هر ساعت"), "0 * * * *"],
                      [t("Mondays at 08:00", "دوشنبه‌ها ساعت ۸"), "0 8 * * 1"],
                    ].map(([label, v]) => (
                      <button
                        key={v}
                        aria-pressed={kind === "cron" && when === v}
                        onClick={() => {
                          K("cron");
                          W(v);
                          setPreview([]);
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="ag-timing">
                    <Choice
                      value={kind}
                      label={t("Repeat", "تکرار")}
                      disabled={busy}
                      onChange={(v) => {
                        K(v);
                        setPreview([]);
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
                        ["interval", t("Interval", "بازه")],
                        ["once", t("Once UTC", "یک بار UTC")],
                      ]}
                    />
                    <Input
                      label={
                        kind === "cron"
                          ? t("Expression", "عبارت")
                          : kind === "once"
                            ? t("Date and time (UTC)", "زمان و تاریخ (UTC)")
                            : t("Seconds (min. 60)", "ثانیه (حداقل ۶۰)")
                      }
                      value={when}
                      onChange={(v) => {
                        W(v);
                        setPreview([]);
                      }}
                    />
                    <Input
                      label={t("Timezone", "منطقه زمانی")}
                      value={tz}
                      onChange={(v) => {
                        T(v);
                        setPreview([]);
                      }}
                    />
                  </div>
                  <div className="ag-actions">
                    <B
                      variant="outline"
                      disabled={busy || !when || !tz}
                      onClick={() =>
                        act(async () => {
                          setPreview([]);
                          try {
                            const dates = await api("reports/preview", spec);
                            if (!dates.length) throw Error();
                            setPreview(dates);
                          } catch {
                            fail(
                              t(
                                "Check the expression, timezone and future date.",
                                "عبارت، منطقهٔ زمانی و تاریخ آینده را بررسی کنید.",
                              ),
                            );
                          }
                        })
                      }
                    >
                      {t("Preview", "پیش‌نمایش")}
                    </B>
                    {preview.length > 0 && (
                      <B
                        disabled={busy || unavailable(active)}
                        onClick={() =>
                          act(async () => {
                            await api("reports/schedules", {
                              ...spec,
                              key: editing || undefined,
                            });
                            V("");
                            Edit("");
                            setPreview([]);
                            await refresh();
                          })
                        }
                      >
                        <Check />
                        {t("Activate", "فعال‌سازی")}
                      </B>
                    )}
                  </div>
                </fieldset>
                {!!preview.length && (
                  <ol className="ag-dates">
                    {preview.map((d) => (
                      <li key={d}>
                        <time dateTime={d}>
                          <bdi>
                            {new Date(d).toLocaleDateString(document.documentElement.lang, {
                              timeZone: tz,
                              weekday: "short",
                              day: "numeric",
                              month: "short",
                            })}
                          </bdi>
                          <strong>
                            <bdi>
                              {new Date(d).toLocaleTimeString(document.documentElement.lang, {
                                timeZone: tz,
                                timeStyle: kind === "cron" ? "short" : "medium",
                              })}
                            </bdi>
                          </strong>
                        </time>
                        {jobs.some(
                          (j) => j.active && j.key !== editing && Date.parse(j.due) === Date.parse(d),
                        ) && (
                          <small>
                            {t("Another report is due then", "گزارش دیگری در این زمان اجرا می‌شود")}
                          </small>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            )}
            {!version && (
              <div className="ag-between">
                <h2>{t("Report schedules", "زمان‌بندی گزارش‌ها")}</h2>
                <B variant="outline" onClick={() => navigate("versions")}>
                  <Plus />
                  {t("Choose version", "انتخاب نسخه")}
                </B>
              </div>
            )}
            {jobs.map((j) => {
              const v = byId.get(j.version),
                blocked = unavailable(v);
              const past = j.kind === "once" && Date.parse(j.due) < Date.now();
              return (
                <div key={j.key} className="ag-card ag-record">
                  <div className="ag-between">
                    <h2>
                      <CalendarDays />
                      <bdi>{v?.name}</bdi>
                      <small dir="ltr">#{j.version.slice(0, 6)}</small>
                    </h2>
                    <small>
                      {blocked
                        ? t("Agent unavailable", "عامل در دسترس نیست")
                        : j.active
                          ? t("Active", "فعال")
                          : past
                            ? t("Ended", "پایان‌یافته")
                            : t("Paused", "متوقف")}
                    </small>
                  </div>
                  <bdi>
                    {dateLabel(j.due, j.tz)} · {j.tz}
                  </bdi>
                  <small dir="ltr">
                    {j.kind} · {j.when}
                  </small>
                  <div className="ag-actions">
                    <B
                      variant="outline"
                      disabled={busy || blocked}
                      onClick={() => schedule(j.version, j)}
                    >
                      {t("Edit", "ویرایش")}
                    </B>
                    <B variant="outline" disabled={busy || blocked} onClick={() => run(j.version)}>
                      {t("Run now", "اجرای فوری")}
                    </B>
                    <B
                      variant="outline"
                      disabled={busy || (!j.active && (blocked || past))}
                      onClick={() =>
                        act(async () => {
                          await api("reports/schedules/" + j.key, {
                            active: !j.active,
                          });
                          await refresh();
                        })
                      }
                    >
                      {j.active ? t("Pause", "مکث") : t("Resume", "ادامه")}
                    </B>
                  </div>
                </div>
              );
            })}
            {!jobs.length && !version && (
              <Empty
                title={t("No schedules yet", "هنوز زمان‌بندی ندارید")}
                body={t(
                  "Choose a published version and preview its next runs before activation.",
                  "یک نسخه را انتخاب کنید و پیش از فعال‌سازی، زمان اجراهای بعدی را ببینید.",
                )}
                action={t("Report builder", "ساخت گزارش")}
                go={() => navigate("build")}
              />
            )}
          </>
        )}
        {page === "history" &&
          (data.history.length ? (
            <section className="ag-card ag-form">
              <h2>
                <History />
                {t("Scheduled runs", "اجراهای زمان‌بندی‌شده")}
              </h2>
              {[...data.history]
                .sort((a, b) => Date.parse(b.due) - Date.parse(a.due))
                .map((h) => (
                  <button
                    className="ag-between ag-event"
                    key={h.key}
                    disabled={["denied", "skipped", "claimed"].includes(h.status)}
                    onClick={() => open(h.key)}
                  >
                    <bdi>{byId.get(h.version)?.name ?? h.version?.slice(0, 6)}</bdi>
                    <bdi>{dateLabel(h.due)}</bdi>
                    {h.incomplete && h.status === "done" ? (
                      <span className="ag-warning">
                        <CircleAlert size={14} />
                        {t("Incomplete readings", "داده‌های ناقص")}
                      </span>
                    ) : <strong>{h.status}</strong>}
                  </button>
                ))}
            </section>
          ) : (
            <Empty
              title={t("No scheduled runs yet", "هنوز اجرایی ثبت نشده است")}
              body={t(
                "Open a completed run here to read its report in chat.",
                "گزارش هر اجرای تکمیل‌شده را از اینجا در گفتگو باز کنید.",
              )}
              action={t("View schedules", "نمایش زمان‌بندی‌ها")}
              go={() => navigate("schedules")}
            />
          ))}
      </div>
    </div>
  );
}
