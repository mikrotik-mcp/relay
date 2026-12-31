import { ScrollArea } from "@/components/ui/scroll-area";
import { PulseSettings } from "./pulse-settings";
import { FieldCheckbox } from "@/components/ui/field-checkbox";
import { FieldSelect } from "@/components/ui/field-select";
import { useEffect, useState } from "react";
import {
  LayoutGrid,
  Bot,
  BookOpen,
  Plus,
  Search,
  Check,
  ChevronRight,
  Pencil,
  Plug,
  Users,
  Trash2,
  ArrowUpRight,
  RotateCcw,
  LoaderCircle,
} from "lucide-react";
import { api, useLang, type State } from "./ui";
import { AppIcon } from "./app-icon";
import { AppEditor } from "./app-editor";
import "../styles/apps.css";

export type Server = State["apps"][number];
type Props = { state: State; reload: () => Promise<void> };
type Open = (id?: string, branch?: string) => void;

export function Apps({
  state,
  reload,
  id,
  branch,
  go,
}: Props & {
  id: string;
  branch: string;
  go: (section: string, id?: string, branch?: string) => void;
}) {
  const t = useLang(),
    open: Open = (id, branch) => go("apps", id, branch);
  const app = state.apps.find((a) => a.key === id);
  return (
    <div className="market" data-detail={!!id}>
      <ScrollArea axis="both" className="market-nav"><nav aria-label={t("Marketplace", "بازار")}>
        <h2>{t("Marketplace", "بازار")}</h2>
        <button aria-current={!app ? "page" : undefined} onClick={() => open()}>
          <LayoutGrid />
          {t("Apps", "برنامه‌ها")}
        </button>
        <button onClick={() => go("agents")}>
          <Bot />
          {t("Agents", "عامل‌ها")}
        </button>
        <button onClick={() => go("skills")}>
          <BookOpen />
          {t("Skills", "مهارت‌ها")}
        </button>
        <h3>{t("Your apps", "برنامه‌های شما")}</h3>
        {state.apps.map((a) => (
          <button
            key={a.key}
            aria-current={a.key === id ? "page" : undefined}
            onClick={() => open(a.key)}
          >
            <AppIcon server={a} />
            <bdi>{a.name}</bdi>
            {a.disabled && <small>{t("Off", "خاموش")}</small>}
          </button>
        ))}
      </nav></ScrollArea>
      <ScrollArea className="market-scroll" key={id + branch}>
        <div className="app-content">
          {state.role === "admin" &&
          (id === "new" ||
            (app &&
              app.key !== "lab" &&
              (branch === "edit" || branch === "oauth"))) ? (
            <AppEditor {...{ state, reload, open, app, branch }} />
          ) : app ? (
            <Details {...{ app, state, reload, open }} />
          ) : (
            <ServerList {...{ state, reload, open }} />
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

export function ServerList({
  state,
  reload,
  open,
  settings = false,
}: Props & { open: Open; settings?: boolean }) {
  const t = useLang(),
    [q, search] = useState("");
  const admin = state.role === "admin";
  const apps = state.apps.filter((a) =>
    [a.name, a.launch?.command ?? a.url, ...a.devices]
      .join(" ")
      .toLowerCase()
      .includes(q.trim().toLowerCase()),
  );
  return (
    <div className="app-list">
      {!settings && <h1>{t("Apps", "برنامه‌ها")}</h1>}
      <p>
        {t(
          "Connect the tools and services that your agents work with.",
          "ابزارها و سرویس‌های مورد استفادهٔ عامل‌ها را متصل کنید.",
        )}
      </p>
      <div className="app-actions">
        <label>
          <Search />
          <input
            type="search"
            aria-label={t("Search apps", "جست‌وجوی برنامه‌ها")}
            value={q}
            placeholder={t("Search", "جست‌وجو")}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        {admin && (
          <button className="app-primary" onClick={() => open("new")}>
            <Plus />
            {t("Add custom", "افزودن سفارشی")}
          </button>
        )}
      </div>
      <div className="app-section">
        <h3>
          {settings
            ? t("Your apps", "برنامه‌های شما")
            : t("MCP servers", "سرورهای MCP")}{" "}
          <small>{apps.length}</small>
        </h3>
        {settings && (
          <button onClick={() => open()}>
            {t("Open Apps", "برنامه‌ها")}
            <ArrowUpRight />
          </button>
        )}
      </div>
      <div className="app-grid">
        {apps.map((a) => (
          <button className="app-tile" key={a.key} onClick={() => open(a.key)}>
            <span className="app-mark">
              <AppIcon server={a} />
            </span>
            <span>
              <bdi>{a.name}</bdi>
              <small dir="auto">
                {a.devices.join(" · ") || a.launch?.command || a.url}
              </small>
            </span>
            <small>
              {a.disabled ? (
                t("Disabled", "غیرفعال")
              ) : (
                <>
                  <Check />
                  {t("Enabled", "فعال")}
                </>
              )}
              <ChevronRight />
            </small>
          </button>
        ))}
      </div>
      {!apps.length && (
        <p>
          {q
            ? t("No matching apps", "برنامه‌ای پیدا نشد")
            : t("No servers added yet.", "هنوز سروری اضافه نشده است.")}
        </p>
      )}
      {admin && !q && (
        <>
          <div className="app-section">
            <h3>{t("Connect a custom MCP", "اتصال به MCP سفارشی")}</h3>
          </div>
          <div className="app-grid">
            {["http", "stdio"].map((type) => (
              <button
                key={type}
                className="app-tile"
                onClick={() => open("new", type)}
              >
                <span className="app-mark">
                  <Plug />
                </span>
                <span>
                  {type === "http" ? "Streamable HTTP" : "STDIO"}
                  <small>
                    {type === "http"
                      ? t("Connect by server URL", "اتصال با آدرس سرور")
                      : t("Launch an approved program", "اجرای برنامهٔ مجاز")}
                  </small>
                </span>
                <span className="app-connect">
                  <Plus />
                  {t("Connect", "اتصال")}
                </span>
              </button>
            ))}
            {state.labRemoved && (
              <button
                className="app-tile"
                onClick={async () => {
                  await api("apps/lab", { restore: true }, "PATCH");
                  await reload();
                }}
              >
                <RotateCcw />
                {t("Restore Lab MCP", "بازگردانی Lab MCP")}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export type Probe = {
  version?: string;
  name?: string;
  ms: number;
  tools: string[];
};
export function TestResult({ probe }: { probe?: Probe }) {
  const t = useLang();
  return probe ? (
    <details className="app-result">
      <summary>
        <Check />
        {probe.name} {probe.version} · {probe.ms} ms · {probe.tools.length}{" "}
        {t("tools", "ابزار")}
      </summary>
      <div dir="ltr">
        {probe.tools.map((tool) => (
          <code key={tool}>{tool}</code>
        ))}
      </div>
    </details>
  ) : null;
}

type Access = {
  agents: { name: string; key: string }[];
  allowed: string[] | null;
  members: { login: string; role: string; devices: string[] | null }[];
};
function Details({
  app,
  state,
  reload,
  open,
}: Props & { app: Server; open: Open }) {
  const t = useLang(),
    admin = state.role === "admin",
    lab = app.key === "lab",
    base = "apps/" + app.key;
  const [access, setAccess] = useState<Access>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [probe, test] = useState<Probe>(),
    [remove, ask] = useState(false);
  const status = app.disabled ? t("Disabled", "غیرفعال") : t("Enabled", "فعال");
  useEffect(() => {
    if (admin)
      void api(base + "/access")
        .then(setAccess)
        .catch(() =>
          fail(t("Cannot load access.", "دریافت دسترسی‌ها ناموفق بود.")),
        );
  }, [base, admin]);
  async function perform(task: () => Promise<void>) {
    fail("");
    wait(true);
    try {
      await task();
    } catch {
      fail(
        t(
          "Request failed. Check this server and your access.",
          "درخواست ناموفق بود. اتصال و دسترسی را بررسی کنید.",
        ),
      );
    } finally {
      wait(false);
    }
  }
  async function patch(body: object) {
    await api(base, body, "PATCH");
    await reload();
    setAccess(await api(base + "/access"));
  }
  return (
    <div className="app-details">
      <div className="app-head">
        <div className="app-mark">
          <AppIcon server={app} refresh={probe?.ms} />
        </div>
        <div>
          <h2>
            <bdi>{app.name}</bdi>
            <span>● {status}</span>
          </h2>
          <small>MCP server</small>
        </div>
        {admin && !lab && (
          <button onClick={() => open(app.key, "edit")}>
            <Pencil />
            {t("Edit", "ویرایش")}
          </button>
        )}
      </div>
      <h3>{t("Server", "سرور")}</h3>
      <div className="app-panel">
        <div>
          {app.launch
            ? t("Command to launch", "فرمان اجرا")
            : lab
              ? t("Local demo", "دموی محلی")
              : t("Address", "آدرس")}
          <code dir="ltr">
            {app.launch?.command ?? (lab ? "Lab MCP" : app.url)}
          </code>
          {!!app.devices.length && (
            <small dir="ltr">{app.devices.join(" · ")}</small>
          )}
        </div>
      </div>
      <h3>{t("Connection", "اتصال")}</h3>
      <div className="app-panel">
        <div>
          <bdi>{app.name}</bdi> · {status}
          {admin && !lab && !app.launch && (
            <div>
              <button onClick={() => open(app.key, "oauth")}>
                {app.clientId
                  ? t("Edit sign-in app", "ویرایش ورود")
                  : t("Add a sign-in app", "افزودن ورود OAuth")}
              </button>
            </div>
          )}
        </div>
        <div className="app-tools">
          <button
            disabled={busy || app.disabled}
            onClick={() =>
              perform(async () => {
                test(undefined);
                test(await api(base + "/test", {}));
              })
            }
          >
            {busy ? <LoaderCircle /> : <Plug />}
            {t("Test connection", "تست اتصال")}
          </button>
          {admin && (
            <button
              role="switch"
              aria-label={t("Enable ", "فعال کردن ") + app.name}
              aria-checked={!app.disabled}
              disabled={busy}
              onClick={() =>
                perform(async () => {
                  await patch({ disabled: !app.disabled });
                  test(undefined);
                })
              }
            >
              <i />
            </button>
          )}
        </div>
      </div>
      <TestResult probe={probe} />
      {admin && !lab && !app.disabled && <PulseSettings key={app.key} server={app.key} />}
      {error && <p role="alert">{error}</p>}
      {access && (
        <>
          <h3>{t("Agents", "عامل‌ها")}</h3>
          <div className="app-panel">
            <span>
              {t("Agents that can use ", "عامل‌های مجاز برای ")}
              <bdi>{app.name}</bdi>
            </span>
            <FieldSelect
              label={t("Choose agents", "انتخاب عامل‌ها")}
              disabled={busy}
              value={access.allowed ? "selected" : "all"}
              onChange={(v) =>
                perform(() => patch({ agents: v === "all" ? null : [] }))
              }
              options={[
                ["all", t("All agents", "تمام عامل‌ها")],
                ["selected", t("Selected agents", "عامل‌های منتخب")],
              ]}
            />
            {access.allowed && (
              <div className="app-checks">
                {!access.agents.length &&
                  t("No agents available", "عاملی وجود ندارد")}
                {access.agents.map((a) => (
                  <FieldCheckbox
                    key={a.key}
                    variant="card"
                    label={a.name}
                    checked={access.allowed!.includes(a.key)}
                    disabled={busy}
                    onChange={(e) =>
                      perform(() =>
                        patch({
                          agents: e.target.checked
                            ? [...access.allowed!, a.key]
                            : access.allowed!.filter((k) => k !== a.key),
                        }),
                      )
                    }
                  />
                ))}
              </div>
            )}
          </div>
          <h3>{t("Roles", "نقش‌ها")}</h3>
          <div className="app-panel">
            <span>
              <Users />
              {lab
                ? t("Workspace members", "اعضای فضای کاری")
                : t("Administrators", "مدیران")}
            </span>
            <small>{t("Can use", "مجاز")}</small>
          </div>
          {!lab &&
            access.members.map((m) => (
              <div className="app-panel" key={m.login}>
                <span>
                  <Users />
                  {m.login} · {m.role}
                </span>
                <FieldSelect
                  label={t("Access for ", "دسترسی ") + m.login}
                  disabled={busy}
                  value={m.devices ? "yes" : "no"}
                  onChange={(v) =>
                    perform(async () => {
                      const grant = v === "yes";
                      await api("admin/members/" + m.login, {
                        action: grant ? "grant" : "revoke",
                        profile: app.key,
                        ...(grant && { devices: app.devices }),
                      });
                      setAccess(await api(base + "/access"));
                    })
                  }
                  options={[
                    ["no", t("No access", "بدون دسترسی")],
                    [
                      "yes",
                      m.devices && m.devices.length < app.devices.length
                        ? t("Limited access", "محدود")
                        : t("Can use", "مجاز"),
                    ],
                  ]}
                />
              </div>
            ))}
        </>
      )}
      {admin && (
        <>
          <h3>{t("Danger zone", "ناحیهٔ خطر")}</h3>
          <div className="app-panel">
            <div>
              {t("Remove server", "حذف سرور")}
              <small>
                {lab
                  ? t(
                      "Remove the demo for this workspace. Restore it from Apps.",
                      "دمو از این فضای کاری حذف می‌شود. از برنامه‌ها قابل بازگردانی است.",
                    )
                  : t(
                      "Your agents lose access. Server settings and grants are deleted.",
                      "تنظیمات اتصال و دسترسی اعضا و عامل‌ها حذف می‌شود.",
                    )}
              </small>
            </div>
            <div className="app-tools">
              {remove && (
                <button disabled={busy} onClick={() => ask(false)}>
                  {t("Cancel", "لغو")}
                </button>
              )}
              <button
                className="app-danger"
                disabled={busy}
                onClick={() =>
                  remove
                    ? perform(async () => {
                        await api("profiles/" + app.key, undefined, "DELETE");
                        await reload();
                        open();
                      })
                    : ask(true)
                }
              >
                {remove ? (
                  <>
                    <Trash2 />
                    {t("Confirm removal", "تأیید حذف")}
                  </>
                ) : (
                  t("Remove", "حذف")
                )}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
