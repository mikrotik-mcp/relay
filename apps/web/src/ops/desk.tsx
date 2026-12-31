import { useUrlTab } from "../use-url-tab";
import {
  ArchiveRestore,
  ArrowUpRight,
  BellRing,
  Blocks,
  Braces,
  BrainCircuit,
  Building2,
  Cable,
  ChartSpline,
  Check,
  ChevronRight,
  Cloud,
  Command,
  Copy,
  Fingerprint,
  GraduationCap,
  HeartPulse,
  History,
  KeyRound,
  LayoutGrid,
  List,
  ListChecks,
  LockKeyhole,
  MonitorDot,
  PanelsRightBottom,
  Pin,
  Play,
  RadioTower,
  Route,
  Router,
  ScanLine,
  ScanSearch,
  ScrollText,
  Search,
  SearchX,
  Send,
  ShieldEllipsis,
  Smartphone,
  Sunrise,
  UsersRound,
  Waypoints,
  Workflow,
  X,
} from "lucide-react";
import { Organizations } from "./organizations";
import { Simulator } from "./twin";
import { Mobile } from "./mobile";
import { Learning } from "./learning";
import { Team } from "./team";
import { Timeline } from "./timeline";
import { Brief } from "./brief";
import { Inspector } from "./inspector";
import { Memory } from "./memory";
import { Security } from "./security";
import { Inbox } from "./inbox";
import { Logs } from "./logs";
import { Incident } from "./incident";
import { Quality } from "./quality";
import { Topology } from "./topology";
import { Explorer } from "./explorer";
import { SystemHealth } from "./system";
import { ToolArt } from "./visuals";
import { SwitchArt } from "./switch";
import { normalized } from "../../../../packages/core/search";
import { useRef, useState } from "react";
import { Button as B, Input, api, useLang, type State } from "../ui";
import { FieldSelect } from "@/components/ui/field-select";
import { Passkeys } from "../passkeys";
import "../../styles/ops.css";

export type DeskProps = {
  device?: string;
  target: (id: string, device: string) => void;
  state: State;
  mcp: string;
  reload: () => Promise<void>;
  go: (page?: string, key?: string, detail?: string) => void;
};
function operationPages(t: ReturnType<typeof useLang>) {
  const pages = [
    ["setup", ListChecks, t("Setup", "راه‌اندازی"), Setup],
    ["system", HeartPulse, t("System health", "سلامت سامانه"), SystemHealth],
    ["explorer", MonitorDot, t("Device explorer", "مرور دستگاه‌ها"), Explorer],
    ["topology", Waypoints, t("Live topology", "نقشهٔ زنده"), Topology],
    ["quality", RadioTower, t("Connection quality", "کیفیت اتصال"), Quality],
    ["incident", ScanLine, t("Incident investigator", "بررسی رخداد"), Incident],
    ["logs", ScrollText, t("Log explorer", "مرور لاگ‌ها"), Logs],
    ["inbox", BellRing, t("Notification center", "مرکز اعلان‌ها"), Inbox],
    [
      "security",
      ShieldEllipsis,
      t("Security and privacy", "امنیت و حریم خصوصی"),
      Security,
    ],
    ["memory", BrainCircuit, t("Network memory", "حافظهٔ شبکه"), Memory],
    ["inspector", Braces, t("MCP inspector", "بازرس MCP"), Inspector],
    ["brief", Sunrise, t("Morning briefing", "گزارش صبحگاهی"), Brief],
    ["timeline", History, t("Time machine", "سفر در زمان"), Timeline],
    ["team", UsersRound, t("Investigation team", "تیم بررسی"), Team],
    [
      "learning",
      GraduationCap,
      t("Review and learning", "بازبینی و یادگیری"),
      Learning,
    ],
    [
      "vault",
      ArchiveRestore,
      t("Backup & recovery", "پشتیبان‌گیری و بازیابی"),
      Recovery,
    ],
    ["mobile", Smartphone, t("Mobile", "موبایل"), Mobile],
    ["twin", Route, t("Digital twin", "شبیه‌ساز شبکه"), Simulator],
    [
      "organizations",
      Building2,
      t("Organizations", "سازمان‌ها"),
      Organizations,
    ],
  ] as const;
  return pages;
}
type Desk = DeskProps & { tab: string; first?: boolean; search?: () => void };
export function operationCatalog(
  t: ReturnType<typeof useLang>,
  { go, search, state }: Pick<Desk, "go" | "search" | "state">,
  pages = operationPages(t),
) {
  const external = [
    [
      "canvas",
      PanelsRightBottom,
      t("Dashboard builder", "ساخت داشبورد"),
      () => go("board"),
    ],
    [
      "workflows",
      Workflow,
      t("Visual workflows", "گردش‌کارهای بصری"),
      () => go("agents", "workflows"),
    ],
    ["skills", Blocks, t("Skills", "مهارت‌ها"), () => go("skills")],
    ["search", Command, t("Universal search", "جست‌وجوی سراسری"), search],
    [
      "telegram",
      Send,
      t("Telegram assistant", "دستیار تلگرام"),
      () => go("settings", "integrations", "telegram"),
    ],
    [
      "api",
      Cable,
      t("API & SDKs", "رابط برنامه‌نویسی و SDK"),
      () => go("settings", "integrations", "api"),
    ],
  ] as const;
  const tools = [
    ...pages.map(
      ([id, Icon, label]) =>
        [id, Icon, label, () => go("operations", id)] as const,
    ),
    ...external,
  ];
  function tool(id: (typeof tools)[number][0], en: string, fa: string) {
    const [, Icon, label, open] = tools.find(([key]) => key === id)!;
    const restricted =
      (state.role !== "admin" &&
        ["api", "telegram", "system", "memory", "inspector"].includes(id)) ||
      (state.role === "viewer" && id === "workflows");
    return {
      id,
      Icon,
      label,
      open,
      restricted,
      description: t(en, fa),
      keywords: normalized([id, label, en, fa].join(" ")),
    };
  }
  return [
    {
      key: "network",
      label: t("Network", "شبکه"),
      items: [
        tool(
          "explorer",
          "Inspect interfaces, routes, VPNs and system resources.",
          "رابط‌ها، مسیرها، VPN و منابع روتر را بررسی کنید.",
        ),
        tool(
          "topology",
          "Trace connections between routers on the network map.",
          "ارتباط روترها را روی نقشهٔ شبکه دنبال کنید.",
        ),
        tool(
          "quality",
          "Track latency, packet loss and availability against your target.",
          "تأخیر، افت بسته و دسترس‌پذیری را با هدف خود مقایسه کنید.",
        ),
        tool(
          "timeline",
          "Replay a sample alongside alerts and configuration checks.",
          "هشدارها و تغییرات پیکربندی را در زمان نمونه‌گیری ببینید.",
        ),
        tool(
          "twin",
          "Simulate a port failure with local routes and rules.",
          "قطع یک پورت را با مسیرها و قوانین محلی شبیه‌سازی کنید.",
        ),
      ],
    },
    {
      key: "investigate",
      label: t("Investigation", "عیب‌یابی"),
      items: [
        tool(
          "incident",
          "Compare recorded evidence and ask a model what changed.",
          "شواهد ثبت‌شده را مقایسه کنید و از مدل دربارهٔ تغییرات بپرسید.",
        ),
        tool(
          "logs",
          "Search a local log file and correlate events with samples.",
          "در لاگ‌های محلی جست‌وجو کنید و رخدادها را با نمونه‌ها بسنجید.",
        ),
        tool(
          "inspector",
          "Inspect the MCP catalog, tool inputs and schema changes.",
          "فهرست ابزارهای MCP، ورودی‌ها و تغییرات ساختار را ببینید.",
        ),
        tool(
          "team",
          "Compare independent model reviews of the same evidence.",
          "تحلیل چند مدل از شواهد یکسان را مقایسه کنید.",
        ),
        tool(
          "memory",
          "Review device notes and resolve conflicting entries.",
          "یادداشت‌های دستگاه‌ها را مرور و موارد متناقض را برطرف کنید.",
        ),
      ],
    },
    {
      key: "workspace",
      label: t("Workspace", "فضای کار"),
      items: [
        tool(
          "canvas",
          "Build dashboards from router data with AI.",
          "با داده‌های روتر و هوش مصنوعی داشبورد بسازید.",
        ),
        tool(
          "workflows",
          "Connect triggers, checks and actions on a canvas.",
          "محرک‌ها، بررسی‌ها و عملیات را روی بوم وصل کنید.",
        ),
        tool(
          "skills",
          "Install a skill or write custom instructions for chat.",
          "برای گفت‌وگو مهارت نصب کنید یا دستورالعمل بنویسید.",
        ),
        tool(
          "learning",
          "Check rated answers and turn feedback into skill drafts.",
          "پاسخ‌های ارزیابی‌شده را به پیش‌نویس مهارت تبدیل کنید.",
        ),
        tool(
          "search",
          "Find chats, routers and pages across Relay.",
          "در گفت‌وگوها، روترها و صفحه‌های Relay جست‌وجو کنید.",
        ),
      ],
    },
    {
      key: "reports",
      label: t("Reports & connections", "گزارش‌ها و ارتباطات"),
      items: [
        tool(
          "brief",
          "Listen to or download a summary of the last 24 hours.",
          "خلاصهٔ ۲۴ ساعت اخیر را بشنوید یا دریافت کنید.",
        ),
        tool(
          "inbox",
          "Review alerts, mute repeats and follow up in chat.",
          "هشدارها را مرور و در گفت‌وگو پیگیری کنید.",
        ),
        tool(
          "telegram",
          "Connect a Telegram bot to selected routers.",
          "ربات تلگرام را به روترهای منتخب وصل کنید.",
        ),
        tool(
          "api",
          "Give applications access to selected observations.",
          "دسترسی برنامه‌ها به داده‌های منتخب را تنظیم کنید.",
        ),
        tool(
          "mobile",
          "Manage push alerts and keep a local snapshot for offline use.",
          "اعلان‌ها را مدیریت و یک نسخه برای استفادهٔ آفلاین ذخیره کنید.",
        ),
      ],
    },
    {
      key: "admin",
      label: t("Administration", "مدیریت"),
      items: [
        tool(
          "setup",
          "Connect a model, discover routers and verify access.",
          "مدل را وصل کنید، روترها را بیابید و دسترسی را بسنجید.",
        ),
        tool(
          "system",
          "Check service health, storage and background jobs.",
          "سلامت سرویس‌ها، فضای ذخیره‌سازی و کارهای پس‌زمینه را بررسی کنید.",
        ),
        tool(
          "security",
          "Manage two-step verification and review recent sign-ins.",
          "ورود دومرحله‌ای را تنظیم و ورودهای اخیر را مرور کنید.",
        ),
        tool(
          "vault",
          "Create, verify and restore encrypted backups on the host.",
          "روی میزبان پشتیبان رمزگذاری‌شده بسازید و بازیابی را بیازمایید.",
        ),
        tool(
          "organizations",
          "Manage workspaces, member roles and monthly limits.",
          "فضاهای کار، نقش اعضا و محدودیت‌های ماهانه را مدیریت کنید.",
        ),
      ],
    },
  ];
}
type Catalog = ReturnType<typeof operationCatalog>;

export function OperationsDesk(props: Desk) {
  const t = useLang(),
    pages = operationPages(t),
    groups = operationCatalog(t, props, pages);
  const selected = pages.find(([name]) => name === props.tab);
  if (!selected)
    return (
      <Directory
        groups={groups}
        account={JSON.stringify([
          props.state.organization?.domain,
          props.state.login,
        ])}
      />
    );
  const [id, Icon, label, Page] = selected;
  const group = groups.find((g) => g.items.some((tool) => tool.id === id))!;
  return (
    <div className="ops op-detail" data-group={group.key} data-op={id}>
      {!props.first && (
        <div className="op-path">
          <B variant="ghost" onClick={() => props.go("operations")}>
            <LayoutGrid />
            {t("All tools", "همهٔ ابزارها")}
          </B>
          <ChevronRight size={14} />
          {group.label}
        </div>
      )}
      <div key={id} className="op-intro">
        <div>
          <h1>{label}</h1>
          <p>{group.items.find((x) => x.id === id)?.description}</p>
        </div>
        <ToolArt icon={Icon} />
      </div>
      {!props.first && (
        <nav aria-label={group.label}>
          {group.items.map(
            ({ id: name, Icon: Symbol, label: text, restricted, open }) => (
              <B
                key={name}
                disabled={restricted}
                aria-current={id === name ? "page" : undefined}
                variant="ghost"
                onClick={open}
              >
                <Symbol />
                {text}
              </B>
            ),
          )}
        </nav>
      )}
      <div className="op-content" key={"content-" + id}>
        <Page {...props} />
      </div>
    </div>
  );
}
function Directory({ groups, account }: { groups: Catalog; account: string }) {
  const pinKey = "relay.ops.pins:" + account;
  const t = useLang(),
    input = useRef<HTMLInputElement>(null);
  const [query, type] = useState(""),
    [scope, filter] = useUrlTab("all", ["all", "pinned"]);
  const onlyPinned = scope === "pinned";
  const [pins, setPins] = useState(
    () =>
      new Set((localStorage.getItem(pinKey) || "").split(",").filter(Boolean)),
  );
  const [display, layout] = useUrlTab(
    localStorage.getItem("relay.ops.view") === "list" ? "list" : "grid",
    ["list", "grid"], "layout",
  );
  const list = display === "list";
  const terms = normalized(query.trim()).split(/\s+/);
  const filtered = groups.map((g) => ({
    ...g,
    items: g.items.filter((x) =>
      terms.every(
        (word) =>
          x.keywords.includes(word) || normalized(g.label).includes(word),
      ),
    ),
  }));
  const results = filtered.flatMap((g) => g.items);
  const visible = filtered
    .map((g) => ({
      ...g,
      items: g.items.filter((x) => !onlyPinned || pins.has(x.id)),
    }))
    .filter((g) => g.items.length);
  const matches = visible.flatMap((g) => g.items);
  const fmt = (n: number) => n.toLocaleString(t("en", "fa"));
  function reset() {
    type("");
    filter("all");
    input.current?.focus();
  }
  return (
    <div className="ops op-home">
      <div className="op-banner">
        <SwitchArt />
        <h1>{t("Operations", "عملیات")}</h1>
        <p>
          {t(
            "Monitor your network, investigate issues and manage Relay.",
            "شبکه را پایش کنید، رخدادها را بررسی کنید و Relay را مدیریت کنید.",
          )}
        </p>
        <div className="op-find">
          <Search size={18} />
          <input
            ref={input}
            value={query}
            onChange={(e) => type(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") reset();
              if (
                e.key === "Enter" &&
                !e.nativeEvent.isComposing &&
                matches.length === 1 &&
                !matches[0].restricted
              )
                matches[0].open?.();
            }}
            aria-label={t("Search tools", "جست‌وجوی ابزارها")}
            placeholder={t("Search tools…", "جست‌وجوی ابزارها…")}
          />
          {query ? (
            <button
              aria-label={t("Clear search", "پاک کردن جست‌وجو")}
              onClick={() => {
                type("");
                input.current?.focus();
              }}
            >
              <X size={15} />
            </button>
          ) : (
            <kbd>/</kbd>
          )}
        </div>
      </div>
      <div className="op-filter">
        <div className="op-modes">
          <button aria-pressed={!onlyPinned} onClick={() => filter("all")}>
            {t("All tools", "همهٔ ابزارها")} <span>{fmt(results.length)}</span>
          </button>
          <button aria-pressed={onlyPinned} onClick={() => filter("pinned")}>
            <Pin />
            {t("Pinned", "سنجاق‌شده")}{" "}
            {pins.size > 0 && (
              <span>{fmt(results.filter((x) => pins.has(x.id)).length)}</span>
            )}
          </button>
        </div>
        <div className="op-views">
          {([LayoutGrid, List] as const).map((Icon, i) => {
            const label = i
              ? t("List view", "نمای فهرست")
              : t("Grid view", "نمای شبکه‌ای");
            return (
              <button
                key={i}
                title={label}
                aria-label={label}
                aria-pressed={list === !!i}
                onClick={() => {
                  layout(i ? "list" : "grid");
                  localStorage.setItem("relay.ops.view", i ? "list" : "grid");
                }}
              >
                <Icon />
              </button>
            );
          })}
        </div>
      </div>
      <div className="op-directory" data-view={list ? "list" : "grid"}>
        <span className="sr-only" role="status">
          {t("Results", "نتایج")} {fmt(matches.length)}
        </span>
        {visible.map(({ key, label, items }) => (
          <section key={key} data-group={key}>
            <h2>{label}</h2>
            <div className="op-tiles">
              {items.map(
                ({ id, Icon, label, open, description, restricted }) => {
                  const pinned = pins.has(id);
                  const action = pinned
                    ? t("Unpin", "برداشتن سنجاق")
                    : t("Pin", "سنجاق کردن");
                  return (
                    <div className="op-tile" key={id}>
                      <button
                        data-tool={id}
                        disabled={restricted}
                        onClick={open}
                        aria-label={restricted ? undefined : label}
                        title={description}
                      >
                        <span className="op-symbol">
                          <Icon />
                        </span>
                        <span className="op-name">
                          {label}
                          {restricted && (
                            <small>
                              <LockKeyhole />
                              {id === "workflows"
                                ? t("Operator", "اپراتور")
                                : t("Admin", "مدیر")}
                            </small>
                          )}
                          {list && <small>{description}</small>}
                        </span>
                        {!restricted && <ArrowUpRight className="op-launch" />}
                      </button>
                      {!restricted && (
                        <button
                          className="op-pin"
                          aria-label={action + " " + label}
                          title={action}
                          aria-pressed={pinned}
                          onClick={() => {
                            const next = new Set(pins);
                            if (pinned) next.delete(id);
                            else next.add(id);
                            localStorage.setItem(pinKey, [...next].join(","));
                            setPins(next);
                          }}
                        >
                          <Pin />
                        </button>
                      )}
                    </div>
                  );
                },
              )}
            </div>
          </section>
        ))}
        {!matches.length && (
          <div className="op-empty">
            {onlyPinned && !pins.size ? <Pin /> : <SearchX />}
            <h2>
              {onlyPinned && !pins.size
                ? t(
                    "Pin your most used tools here",
                    "ابزارهای پرکاربرد را اینجا سنجاق کنید",
                  )
                : t("No matching tools", "ابزاری پیدا نشد")}
            </h2>
            <B variant="outline" onClick={reset}>
              {t("Show all tools", "نمایش همهٔ ابزارها")}
            </B>
          </div>
        )}
      </div>
    </div>
  );
}
function Setup({ state, go, reload }: DeskProps) {
  const t = useLang();
  const [step, move] = useState(state.setup?.step ?? 0),
    [busy, lock] = useState(false),
    [message, say] = useState("");
  const providers = state.profiles.filter((p) => p.adapter !== "mcp");
  const servers = state.profiles.filter((p) => p.adapter === "mcp");
  const [server, choose] = useState(servers[0]?.key ?? "");
  const [provider, select] = useState(providers[0]?.key ?? "");
  const steps = [
    [KeyRound, t("Secure account", "امنیت حساب")],
    [Fingerprint, t("Passkey", "کلید عبور")],
    [Cloud, t("AI provider", "سرویس مدل")],
    [Router, t("MCP server", "سرور MCP")],
    [ScanSearch, t("Discover routers & tools", "شناسایی روتر و ابزار")],
    [ChartSpline, t("First dashboard", "اولین داشبورد")],
  ] as const;
  async function act(fn: () => Promise<void>) {
    if (busy) return;
    lock(true);
    say("");
    try {
      await fn();
    } catch {
      say(
        t(
          "Step failed. Check credentials and connection, then retry.",
          "مرحله انجام نشد. اطلاعات ورود و اتصال را بررسی کنید.",
        ),
      );
    } finally {
      lock(false);
    }
  }
  function progress(
    index: number,
    dismissed = false,
    page?: string,
    key?: string,
  ) {
    void act(async () => {
      await api("setup", { step: index, dismissed }, "PUT");
      move(index);
      await reload();
      if (page) go(page, key);
    });
  }
  return (
    <div className="op-split">
      <div className="op-list">
        {steps.map(([Icon, name], i) => (
          <B
            key={i}
            variant="ghost"
            disabled={busy}
            aria-current={step === i ? "step" : undefined}
            onClick={() => progress(i)}
          >
            <Icon />
            {name}
          </B>
        ))}
      </div>
      <section className="op-panel">
        <div className="op-steps">
          <progress
            aria-label={steps[step][1]}
            value={step + 1}
            max={steps.length}
          />
          <small>
            {step + 1} / {steps.length}
          </small>
        </div>
        <h3>{steps[step][1]}</h3>
        {step === 0 && (
          <form
            className="op-stack"
            onSubmit={(e) => {
              e.preventDefault();
              const f = e.currentTarget,
                d = new FormData(f);
              if (d.get("password") !== d.get("repeat"))
                return say(t("Passwords do not match", "رمزها یکسان نیستند"));
              void act(async () => {
                await api("setup/password", {
                  current: d.get("current"),
                  password: d.get("password"),
                });
                f.reset();
                say(
                  t(
                    "Password updated. Other sessions signed out.",
                    "رمز تغییر کرد و نشست‌های دیگر بسته شد.",
                  ),
                );
              });
            }}
          >
            <p>
              {t(
                "Choose at least 14 characters. This signs out other sessions.",
                "حداقل ۱۴ نویسه انتخاب کنید. نشست‌های دیگر بسته می‌شوند.",
              )}
            </p>
            <Input
              name="current"
              type="password"
              autoComplete="current-password"
              isRequired
              label={t("Current password", "رمز فعلی")}
            />
            <Input
              name="password"
              type="password"
              minLength={14}
              autoComplete="new-password"
              isRequired
              label={t("New password", "رمز جدید")}
            />
            <Input
              name="repeat"
              type="password"
              autoComplete="new-password"
              isRequired
              label={t("Repeat password", "تکرار رمز")}
            />
            <B disabled={busy} type="submit">
              {t("Change password", "تغییر رمز")}
            </B>
          </form>
        )}
        {step === 1 && <Passkeys login={state.login} />}
        {step === 2 && (
          <>
            <FieldSelect
              label={t("Provider", "سرویس")}
              options={providers.map((p) => [p.key, p.name])}
              value={provider}
              onChange={(v) => {
                select(v);
                say("");
              }}
            />
            <B
              disabled={!provider || busy}
              onClick={() =>
                act(async () => {
                  const r = await api("profiles/" + provider + "/test", {});
                  say(r.models.length + t(" models found", " مدل پیدا شد"));
                })
              }
            >
              {t("Test provider", "بررسی سرویس")}
            </B>
            <B
              variant="outline"
              onClick={() => progress(2, false, "settings", "providers")}
            >
              {t("Manage providers", "مدیریت سرویس‌ها")}
            </B>
          </>
        )}
        {(step === 3 || step === 4) && (
          <>
            <FieldSelect
              label="MCP"
              options={servers.map((p) => [p.key, p.name])}
              value={server}
              onChange={(v) => {
                choose(v);
                say("");
              }}
            />
            <B
              disabled={!server || busy}
              onClick={() =>
                act(async () => {
                  const r =
                    step === 3
                      ? await api("profiles/" + server + "/test", {})
                      : await api("devices/" + server + "/mentions");
                  say(
                    [r.version, ...r.devices, ...(r.tools ?? [])]
                      .filter(Boolean)
                      .join(" · ") ||
                      t("No accessible routers", "روتر در دسترس نیست"),
                  );
                })
              }
            >
              <Play />
              {step === 3
                ? t("Test MCP", "بررسی اتصال")
                : t("Discover", "شناسایی")}
            </B>
            {state.role === "admin" && (
              <B
                variant="outline"
                onClick={() => progress(step, false, "apps")}
              >
                {t("Manage servers", "مدیریت سرورها")}
              </B>
            )}
          </>
        )}
        {step === 5 && (
          <>
            <p>
              {t(
                "Describe the measurements you want to compare. Review the selected model and scope before generating.",
                "معیارهای مقایسه را توضیح دهید. پیش از ساخت، مدل و محدوده را بررسی کنید.",
              )}
            </p>
            <B
              disabled={busy || !servers.length || !providers.length}
              onClick={() => progress(5, true, "board", "create")}
            >
              <ChartSpline />
              {t("Create dashboard", "ساخت داشبورد")}
            </B>
          </>
        )}
        <output aria-live="polite">
          {busy ? t("Working…", "در حال انجام…") : message}
        </output>
        <div className="row flex-wrap">
          <B
            disabled={busy}
            variant="ghost"
            onClick={() => progress(step, true, "chat")}
          >
            {t("Set up later", "بعداً")}
          </B>
          <B
            disabled={busy}
            onClick={() =>
              step === 5 ? progress(5, true, "dashboard") : progress(step + 1)
            }
          >
            <Check />
            {step === 5 ? t("Finish", "پایان") : t("Continue", "ادامه")}
          </B>
        </div>
      </section>
    </div>
  );
}

function Recovery() {
  const t = useLang();
  const [copied, mark] = useState("");
  return (
    <section className="op-panel">
      <h3>{t("On the installation host", "روی میزبان نصب")}</h3>
      <p>
        {t(
          "Use the Relay checkout on the host that owns the installed instance. These commands require Restic, Bun, an initialized repository and a password file. Set RESTIC_REPOSITORY, RESTIC_PASSWORD_FILE and the correct RELAY_INSTANCE first.",
          "این دستورها را در پوشهٔ سورس Relay روی میزبان نصب اجرا کنید. ابتدا Restic و Bun را نصب و مخزن را آماده کنید. مقادیر RESTIC_REPOSITORY، RESTIC_PASSWORD_FILE و RELAY_INSTANCE را برای همان نصب تنظیم کنید.",
        )}
      </p>
      <p>
        {t(
          "The script works with controller-managed installations. A standalone Compose checkout uses separate volumes. Snapshot stops the managed instance temporarily. Schedule it during maintenance.",
          "این اسکریپت برای نصب با ابزار مدیریت Relay است. نصب مستقیم با Compose فضای ذخیره‌سازی جداگانه دارد. گرفتن نسخهٔ پشتیبان سرویس مدیریت‌شده را موقتاً متوقف می‌کند. آن را در بازهٔ نگهداری اجرا کنید.",
        )}
      </p>
      {(
        [
          ["status", t("Check freshness", "وضعیت آخرین نسخه")],
          ["snapshot", t("Create encrypted backup", "ساخت نسخهٔ رمزگذاری‌شده")],
          [
            "verify",
            t(
              "Verify and restore to a temporary directory",
              "بررسی و بازیابی در پوشهٔ موقت",
            ),
          ],
        ] as const
      ).map(([cmd, label]) => (
        <div key={cmd} className="op-command">
          <strong>{label}</strong>
          <code dir="ltr">scripts/vault.sh {cmd}</code>
          <B
            variant="outline"
            aria-label={t("Copy", "کپی") + " " + cmd}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText("scripts/vault.sh " + cmd);
                mark(cmd);
              } catch {
                mark("error");
              }
            }}
          >
            {copied === cmd ? <Check /> : <Copy />}
            {copied === cmd ? t("Copied", "کپی شد") : t("Copy", "کپی")}
          </B>
        </div>
      ))}
      {copied === "error" && (
        <output role="alert">
          {t(
            "Select the command and copy it manually.",
            "دستور را انتخاب و دستی کپی کنید.",
          )}
        </output>
      )}
    </section>
  );
}
