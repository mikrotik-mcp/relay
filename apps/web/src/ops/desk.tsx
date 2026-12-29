import { Organizations } from "./organizations";
import { Building2 } from "lucide-react";
import { Simulator } from "./twin";
import { Route } from "lucide-react";
import { Mobile } from "./mobile";
import { Smartphone } from "lucide-react";
import { Learning } from "./learning";
import { GraduationCap } from "lucide-react";
import { Team } from "./team";
import { UsersRound } from "lucide-react";
import { Timeline } from "./timeline";
import { History } from "lucide-react";
import { Brief } from "./brief";
import { Sunrise } from "lucide-react";
import { Inspector } from "./inspector";
import { Braces } from "lucide-react";
import { Memory } from "./memory";
import { BrainCircuit } from "lucide-react";
import { Security } from "./security";
import { ShieldEllipsis } from "lucide-react";
import { Inbox } from "./inbox";
import { BellRing } from "lucide-react";
import { Logs } from "./logs";
import { ScrollText } from "lucide-react";
import { Incident } from "./incident";
import { ScanLine } from "lucide-react";
import { Quality } from "./quality";
import { RadioTower } from "lucide-react";
import { Topology } from "./topology";
import { Waypoints } from "lucide-react";
import { Explorer } from "./explorer";
import { MonitorDot } from "lucide-react";
import { SystemHealth } from "./system";
import { HeartPulse } from "lucide-react";
import { useState } from "react";
import {
  Check,
  Play,
  ArchiveRestore,
  ArrowUpRight,
  Blocks,
  Cable,
  Command,
  LayoutGrid,
  PanelsRightBottom,
  Send,
  Workflow,
  KeyRound,
  Cloud,
  Router,
  ChartSpline,
  ScanSearch,
  Fingerprint,
  ListChecks,
} from "lucide-react";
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
export function useOperationPages() {
  const t = useLang();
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
export function OperationsDesk(
  props: DeskProps & { tab: string; first?: boolean; search?: () => void },
) {
  const t = useLang();
  const pages = useOperationPages();
  const selected = pages.find(([name]) => name === props.tab);
  if (!selected) return <Directory {...props} pages={pages} />;
  const [id, Icon, label, Page] = selected;
  return (
    <div className="ops">
      {!props.first && (
        <nav aria-label={t("Operations", "عملیات")}>
          <B variant="ghost" onClick={() => props.go("operations")}>
            <LayoutGrid />
            {t("All tools", "همهٔ ابزارها")}
          </B>
          {pages.map(([name, Symbol, text]) => (
            <B
              key={name}
              aria-current={id === name ? "page" : undefined}
              variant="ghost"
              onClick={() => props.go("operations", name)}
            >
              <Symbol />
              {text}
            </B>
          ))}
        </nav>
      )}
      <div className="op-title">
        <Icon />
        <h2>{label}</h2>
      </div>
      <Page {...props} key={id} />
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
        <small>
          {step + 1} / {steps.length}
        </small>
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

function Directory({
  pages,
  go,
  search,
  state,
}: DeskProps & {
  pages: ReturnType<typeof useOperationPages>;
  search?: () => void;
}) {
  const t = useLang();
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
  const groups = [
    [
      t("Network", "شبکه"),
      ["explorer", "topology", "quality", "timeline", "twin"],
    ],
    [
      t("Investigation", "عیب‌یابی"),
      ["incident", "logs", "inspector", "team", "memory"],
    ],
    [
      t("Workspace", "فضای کار"),
      ["canvas", "workflows", "skills", "learning", "search"],
    ],
    [
      t("Reports & connections", "گزارش‌ها و ارتباطات"),
      ["brief", "inbox", "telegram", "api", "mobile"],
    ],
    [
      t("Administration", "مدیریت"),
      ["setup", "system", "security", "vault", "organizations"],
    ],
  ] as const;
  return (
    <div className="ops">
      <div className="op-directory">
        {groups.map(([group, ids]) => (
          <section key={group}>
            <h2>{group}</h2>
            {ids.map((id) => {
              const [, Icon, label, open] = tools.find(([key]) => key === id)!;
              const unavailable =
                (state.role !== "admin" &&
                  ["api", "telegram", "system", "memory", "inspector"].includes(
                    id,
                  )) ||
                (state.role === "viewer" && id === "workflows");
              return (
                <B
                  key={id}
                  variant="ghost"
                  data-tool={id}
                  disabled={unavailable}
                  onClick={open}
                >
                  <Icon />
                  <span>{label}</span>
                  {unavailable ? (
                    <small>
                      {id === "workflows"
                        ? t("Operator", "اپراتور")
                        : t("Admin", "مدیر")}
                    </small>
                  ) : (
                    <ArrowUpRight aria-hidden />
                  )}
                </B>
              );
            })}
          </section>
        ))}
      </div>
    </div>
  );
}

function Recovery() {
  const t = useLang();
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
        <div key={cmd}>
          <p>{label}</p>
          <code dir="ltr">scripts/vault.sh {cmd}</code>
        </div>
      ))}
    </section>
  );
}
