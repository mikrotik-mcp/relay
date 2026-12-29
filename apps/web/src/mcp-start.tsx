import { useState } from "react";
import {
  ChevronRight,
  Globe,
  Laptop,
  Network,
  Plus,
  Power,
  Router,
  Server,
  Terminal,
} from "lucide-react";
import { api, Button, useLang, type State } from "./ui";
import { AppIcon } from "./app-icon";
import "../styles/mcp-start.css";

function NetworkSketch() {
  const links =
    "M200 84H128Q112 84 112 68V55Q112 39 96 39H52 M200 84H128Q112 84 112 100V113Q112 129 96 129H52 M200 84H272Q288 84 288 68V55Q288 39 304 39H348 M200 84H272Q288 84 288 100V113Q288 129 304 129H348";
  return (
    <div className="ms-sketch" aria-hidden="true">
      <svg viewBox="0 0 400 168" fill="none">
        <path d={links} stroke="var(--track)" strokeWidth="2" />
        <path
          className="ms-packets"
          d={links}
          stroke="var(--rx)"
          strokeWidth="2"
          strokeDasharray="5 13"
          strokeLinecap="round"
        />
        {[Router, Laptop, Server, Network].map((Icon, i) => (
          <g
            key={i}
            transform={`translate(${i < 2 ? 52 : 348} ${i % 2 ? 129 : 39})`}
          >
            <rect
              x="-23"
              y="-23"
              width="46"
              height="46"
              rx="14"
              fill="var(--surface)"
              stroke="var(--edge)"
            />
            <Icon x="-11" y="-11" size="22" strokeWidth="1.6" />
          </g>
        ))}
        <rect
          x="157"
          y="41"
          width="86"
          height="86"
          rx="26"
          fill="var(--tint)"
          stroke="var(--edge)"
        />
        <image href="/relay-icon.svg" x="166" y="50" width="68" height="68" />
      </svg>
    </div>
  );
}

export function McpStart({
  state,
  reload,
  go,
}: {
  state: State;
  reload: () => Promise<void>;
  go: (section: string, id?: string, branch?: string) => void;
}) {
  const t = useLang();
  const [busy, setBusy] = useState("");
  const [failed, setFailed] = useState("");
  const admin = state.role === "admin";
  const saved = state.apps.length > 0;
  const paused = saved && state.apps.every((app) => app.disabled);
  async function enable(key: string) {
    if (busy) return;
    setBusy(key);
    setFailed("");
    try {
      await api("apps/" + key, { disabled: false }, "PATCH");
      await reload();
    } catch {
      setFailed(key);
    } finally {
      setBusy("");
    }
  }
  return (
    <section className="mcp-start" aria-labelledby="ms-title">
      <NetworkSketch />
      <h1 id="ms-title">
        {!admin
          ? t("No routers available", "روتری در دسترس نیست")
          : paused
            ? t("Your MCP servers are off", "سرورهای MCP غیرفعال‌اند")
            : saved
              ? t(
                  "Add routers to your overview",
                  "روترها را به نمای شبکه اضافه کنید",
                )
              : t(
                  "Connect your first MCP server",
                  "اولین سرور MCP را متصل کنید",
                )}
      </h1>
      <p>
        {!admin
          ? t(
              "Ask your administrator to enable a server and grant you access to its routers.",
              "از مدیر بخواهید سرور را فعال کند و دسترسی روترها را به شما بدهد.",
            )
          : paused
            ? t(
                "Enable a saved server to see its routers again. Your settings are still here.",
                "برای دیدن دوبارهٔ روترها، یک سرور را فعال کنید. تنظیمات قبلی شما محفوظ است.",
              )
            : saved
              ? t(
                  "Choose a server and add the router names it uses under Allowed aliases.",
                  "یک سرور را انتخاب کنید و نام روترها را مطابق نام آن‌ها در MCP، در بخش «نام روترهای مجاز» وارد کنید.",
                )
              : t(
                  "Connect Relay to MikroTik MCP and add your router names to see traffic, resource usage and routes here.",
                  "Relay را به میکروتیک MCP وصل کنید و نام روترها را وارد کنید تا ترافیک، مصرف منابع و مسیرها را اینجا ببینید.",
                )}
      </p>
      {admin &&
        (saved ? (
          <div className="ms-list">
            {state.apps.map((app) => (
              <div className="ms-entry" key={app.key}>
                <div className="ms-row">
                  <span className="ms-icon">
                    <AppIcon server={app} />
                  </span>
                  <div>
                    <bdi>{app.name}</bdi>
                    <small>
                      {app.disabled
                        ? t("Disabled", "غیرفعال")
                        : t("No routers added", "بدون روتر")}{" "}
                      · {app.launch ? "STDIO" : "HTTP"}
                    </small>
                  </div>
                  {app.disabled ? (
                    <Button
                      disabled={!!busy}
                      aria-label={t("Enable ", "فعال‌سازی ") + app.name}
                      onClick={() => enable(app.key)}
                    >
                      <Power />
                      {busy === app.key
                        ? t("Enabling…", "در حال فعال‌سازی…")
                        : t("Enable", "فعال‌سازی")}
                    </Button>
                  ) : (
                    <Button onClick={() => go("apps", app.key, "edit")}>
                      <Plus />
                      {t("Add routers", "افزودن روتر")}
                    </Button>
                  )}
                </div>
                {failed === app.key && (
                  <p role="alert">
                    {t(
                      "Couldn’t enable this server. Try again or check its settings in Apps.",
                      "فعال‌سازی انجام نشد. دوباره تلاش کنید یا تنظیمات سرور را در برنامه‌ها بررسی کنید.",
                    )}
                  </p>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="ms-list">
            {(["http", "stdio"] as const).map((type) => (
              <button
                type="button"
                className="ms-row"
                key={type}
                onClick={() => go("apps", "new", type)}
              >
                <span className="ms-icon">
                  {type === "http" ? <Globe /> : <Terminal />}
                </span>
                <span>
                  {type === "http"
                    ? t("Connect by URL", "اتصال با آدرس سرور")
                    : t("Run a local program", "اجرای برنامهٔ محلی")}
                  <small>
                    {type === "http"
                      ? t(
                          "Streamable HTTP · Enter an HTTP or HTTPS address",
                          "آدرس HTTP یا HTTPS برای اتصال به سرور",
                        )
                      : t(
                          "STDIO · Choose a program approved on the Relay host",
                          "انتخاب برنامهٔ مجاز روی میزبان Relay با STDIO",
                        )}
                  </small>
                </span>
                <ChevronRight className="ms-next" />
              </button>
            ))}
          </div>
        ))}
      <div className="ms-actions">
        {admin && saved && (
          <Button variant="outline" onClick={() => go("apps", "new", "http")}>
            <Plus />
            {t("Add server", "افزودن سرور")}
          </Button>
        )}
        <Button variant="ghost" onClick={() => go("apps")}>
          {t("Open Apps", "مشاهدهٔ برنامه‌ها")}
        </Button>
      </div>
    </section>
  );
}
