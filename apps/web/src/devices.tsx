import { McpSubscriptions } from "./mcp-subscriptions";
import { useLiveState, usePageVisible } from "./live-state";
import { useEffect, useId, useState } from "react";
import {
  Activity,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  LoaderCircle,
  Plug,
  Radio,
  ShieldCheck,
  SlidersHorizontal,
  Square,
  Columns3,
} from "lucide-react";
import { reads } from "../../../packages/core/catalog";
import type { Reading as Observation } from "../../../packages/core/telemetry";
import { AppIcon } from "./app-icon";
import { Reading } from "./elapsed";
import { Chart, useReadTitles } from "./metrics";
import { Operations } from "./operations";
import { api, Button, Pick, useLang, type State } from "./ui";
import "../styles/devices.css";

type Result = Observation | { device: string; tool: string; error: true };
type Monitor = {
  at: string;
  subscribed: boolean;
  devices: { device: string; value: string | null }[];
};
type Access = { devices: string[]; version?: string; ms: number };

// An illustration, independent of the router's hardware model and port states.
function RouterArt() {
  const id = useId();
  return (
    <svg
      className="dv-art"
      aria-hidden="true"
      viewBox="0 0 196 102"
      fill="none"
    >
      <defs>
        <linearGradient id={id} x1="0" x2=".95" y1="0" y2="1">
          <stop stopColor="#758099" />
          <stop offset=".5" stopColor="#475263" />
          <stop offset="1" stopColor="#273141" />
        </linearGradient>
        <linearGradient id={id + "face"} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="#374150" />
          <stop offset="1" stopColor="#151d2b" />
        </linearGradient>
      </defs>
      <path d="M12 46h144v38H16q-4 0-4-4z" fill="#121925" />
      <path d="M151 49l32-32v34q0 3-3 6l-24 25-5 2z" fill="#141b25" />
      <path
        d="M15 46l27-30q2-2 6-2h130q8 0 3 6l-26 29q-2 2-6 2H17q-7 0-2-5Z"
        fill={`url(#${id})`}
        stroke="#94a3b8"
        strokeWidth=".9"
      />
      <path d="M13 51h141v27q0 4-5 4H17q-4 0-4-4Z" fill={`url(#${id}face)`} />
      <path d="M14 51h139" stroke="#adb9cd" strokeOpacity=".7" />
      {Array.from({ length: 11 }, (_, i) => (
        <path
          key={i}
          d={`M${91 + i * 5} 39l15-17`}
          stroke="#19212d"
          strokeWidth="2"
          strokeLinecap="round"
        />
      ))}
      <path
        d="M42 37h23m-12-5h19m-12-5h15"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M157 54l23-25m-23 31 23-25m-23 31 23-25"
        stroke="#38404b"
        strokeWidth="2"
      />
      <rect
        x="21"
        y="58"
        width="21"
        height="16"
        rx="3"
        fill="#101620"
        stroke="#556071"
      />
      <path
        d="M26 66h3l2-4 3 8 2-4h2"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {[53, 72, 91, 110, 129].map((x) => (
        <g key={x} transform={`translate(${x} 60)`}>
          <rect x="-1" y="-1" width="17" height="15" rx="2" fill="#697181" />
          <path d="M0 0h15v10h-4v3H4v-3H0Z" fill="#0c121c" />
          <path d="M3 1v3m3-3v3m3-3v3m3-3v3" stroke="#afb7c5" />
        </g>
      ))}
      <path
        d="M53 77h15m4 0h15m4 0h15m4 0h15m4 0h15"
        stroke="currentColor"
        opacity=".82"
        strokeWidth="1.5"
      />
    </svg>
  );
}

function SafeMonitor({ mcp, revision }: { mcp: string; revision:string }) {
  const t = useLang();
  const visible = usePageVisible();
  const [live, setLive] = useLiveState<Monitor | undefined>(["safe", mcp, revision], undefined);
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    if (!visible) return;
    const source = new EventSource("/api/devices/" + mcp + "/live");
    source.onmessage = (e) => {
      setLive(JSON.parse(e.data));
      setOffline(false);
    };
    source.onerror = () => {
      setLive(undefined);
      setOffline(true);
    };
    return () => {
      source.onmessage = source.onerror = null;
      source.close();
    };
  }, [mcp, revision, visible]);
  return (
    <section className="dv-notice" role="status">
      <Radio size={17} />
      {live ? (
        <div>
          <strong>
            Safe Mode ·{" "}
            {live.subscribed
              ? t("Subscribed", "اشتراک فعال")
              : t("Periodic checks", "بررسی دوره‌ای")}
          </strong>{" "}
          ·{" "}
          {new Date(live.at).toLocaleTimeString(document.documentElement.lang)}
          <div className="dv-stream">
            {live.devices.map((d) => (
              <span key={d.device}>
                <bdi>{d.device}</bdi> · {d.value ?? t("Unavailable", "نامشخص")}
              </span>
            ))}
          </div>
        </div>
      ) : offline ? (
        t(
          "Monitor unavailable. Reconnecting…",
          "پایش در دسترس نیست. اتصال مجدد…",
        )
      ) : (
        t("Connecting…", "در حال اتصال…")
      )}
    </section>
  );
}

export function Devices({
  mcp,
  state,
  reload,
  changes,
  setChanges,
  connect,
  switchServer,
}: {
  mcp: string;
  state: State;
  reload: () => Promise<void>;
  changes: boolean;
  setChanges: (changes: boolean) => void;
  connect: () => void;
  switchServer: (key: string) => void;
}) {
  const t = useLang(),
    titles = useReadTitles();
  const servers = state.profiles.filter((p) => p.adapter === "mcp");
  const server = servers.find((p) => p.key === mcp);
  const devices = server?.devices ?? [];
  const [subscriptions, toggleSubscriptions] = useLiveState(["subscriptions", mcp, server?.revision], false);
  const [offset, setOffset] = useState(0);
  const start = offset < devices.length ? offset : 0;
  const visible = devices.slice(start, start + 8);
  const [operation, choose] = useState<(typeof reads)[number]>(
    "get_system_resources",
  );
  const [results, setResults] = useState<Result[]>([]);
  const [running, run] = useState<string[]>([]);
  const [watch, setWatch] = useLiveState(["safe-watch", mcp, server?.revision], false);
  const [access, setAccess] = useState<Access>();
  const [testing, test] = useState(false);
  const [error, setError] = useState("");
  const busy = !!running.length || testing;

  async function check(targets: string[]) {
    setError("");
    run(targets);
    setResults([]);
    try {
      setResults(
        await api("devices/" + mcp + "/check", { operation, devices: targets }),
      );
    } catch {
      setError(
        t(
          "Check failed. Verify the MCP connection and retry.",
          "بررسی ناموفق بود. اتصال MCP را بررسی و دوباره تلاش کنید.",
        ),
      );
    } finally {
      run([]);
    }
  }
  async function checkAccess() {
    setError("");
    setAccess(undefined);
    test(true);
    try {
      setAccess(await api("profiles/" + mcp + "/test", {}));
    } catch {
      setError(
        t(
          "Access check failed. Verify the MCP connection.",
          "بررسی دسترسی ناموفق بود. اتصال MCP را بررسی کنید.",
        ),
      );
    } finally {
      test(false);
    }
  }
  return (
    <div className="dv">
      <div className="dv-top">
        <h1>{t("Devices", "روترها")}</h1>
        {server && (
          <>
            <Button
              variant="outline"
              aria-pressed={watch}
              onClick={() => setWatch(!watch)}
            >
              {watch ? <Square /> : <Radio />}
              {watch
                ? t("Stop monitoring", "توقف پایش")
                : t("Monitor Safe Mode", "پایش Safe Mode")}
            </Button>
            <Button
              variant="outline"
              aria-pressed={subscriptions}
              onClick={() => toggleSubscriptions(!subscriptions)}
            >
              <Radio />
              {t("MCP subscriptions", "اشتراک‌های MCP")}
            </Button>
            <Button variant="outline" disabled={busy} onClick={checkAccess}>
              {testing ? <LoaderCircle className="dv-spin" /> : <Plug />}
              {t("Check access", "بررسی دسترسی")}
            </Button>
          </>
        )}
      </div>
      {servers.length === 0 ? (
        <section className="dv-notice">
          <Plug />
          {t(
            "Connect an MCP server to see its routers.",
            "برای دیدن روترها، یک سرور MCP متصل کنید.",
          )}
          <Button onClick={connect}>{t("Apps", "برنامه‌ها")}</Button>
        </section>
      ) : (
        <>
          {access && (
            <div role="status" className="dv-notice">
              <Check size={18} />
              <span>
                {t("Access confirmed", "دسترسی تأیید شد")} · {access.version} ·{" "}
                <bdi dir="ltr">{access.ms} ms</bdi>
              </span>
              {access.devices.map((d) => (
                <bdi key={d}>{d}</bdi>
              ))}
            </div>
          )}
          {subscriptions && server && (
            <McpSubscriptions
              view="devices"
              key={mcp + server.revision}
              mcp={mcp}
              revision={server.revision}
            />
          )}
          {watch && server && <SafeMonitor mcp={mcp} revision={server.revision} />}
          {error && (
            <div role="alert" className="dv-notice">
              <CircleAlert size={18} />
              {error}
            </div>
          )}
          <div className="dv-nav">
            {server && state.role !== "viewer" && (
              <>
                <Button
                  variant="ghost"
                  aria-pressed={!changes}
                  onClick={() => setChanges(false)}
                >
                  <Activity />
                  {t("Diagnostics", "عیب‌یابی")}
                </Button>
                <Button
                  variant="ghost"
                  aria-pressed={changes}
                  onClick={() => setChanges(true)}
                >
                  <SlidersHorizontal />
                  {t("Changes", "تغییرات")}
                </Button>
              </>
            )}
            {!changes && (
              <span>
                <ShieldCheck size={15} />
                {t("Read only", "فقط خواندنی")}
              </span>
            )}
          </div>
          <section className="dv-panel">
            <div className="dv-plane">
              <div className="dv-source">
                <AppIcon server={server} />
                <Pick
                  label="MCP"
                  value={mcp}
                  set={switchServer}
                  options={servers.map((s) => [s.key, s.name])}
                />
              </div>
              {!changes &&
                server &&
                (visible.length ? (
                  <div
                    className="dv-nodes"
                    data-count={visible.length}
                    data-rack={visible.length > 4}
                  >
                    {visible.map((device, i) => {
                      const pending = running.includes(device);
                      const result = results.find((r) => r.device === device);
                      return (
                        <button
                          key={device}
                          aria-label={device}
                          title={titles[operation] + " · " + device}
                          disabled={busy}
                          onClick={() => check([device])}
                          data-pending={pending}
                          className="dv-node"
                          style={{ animationDelay: i * 40 + "ms" }}
                        >
                          <RouterArt />
                          <bdi>{device}</bdi>
                          <span>
                            {pending ? (
                              <>
                                <LoaderCircle className="dv-spin" />
                                {t("Checking…", "در حال بررسی…")}
                              </>
                            ) : result &&
                              ("error" in result || !result.value) ? (
                              <>
                                <CircleAlert />
                                {t("Retry", "تلاش مجدد")}
                              </>
                            ) : (
                              <>
                                {result
                                  ? t("Run again", "بررسی دوباره")
                                  : t("Run check", "اجرای بررسی")}
                                <ArrowRight />
                              </>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p>
                    {t(
                      "No routers are available on this server.",
                      "روی این سرور روتری در دسترس نیست.",
                    )}
                  </p>
                ))}
            </div>
            {!changes && visible.length > 0 && (
              <div className="dv-bar">
                <div>
                  <h2>{titles[operation]}</h2>
                  <fieldset disabled={busy}>
                    <Pick
                      value={operation}
                      label={t("Read", "بررسی")}
                      options={reads.map((k) => [k, k])}
                      set={(k) => {
                        choose(k as typeof operation);
                        setResults([]);
                        setError("");
                      }}
                    />
                  </fieldset>
                </div>
                {devices.length > 8 && (
                  <div className="dv-pages">
                    <Button
                      size="icon"
                      variant="ghost"
                      disabled={busy || !start}
                      aria-label={t("Previous routers", "روترهای قبلی")}
                      onClick={() => {
                        setOffset(start - 8);
                        setResults([]);
                      }}
                    >
                      <ChevronLeft />
                    </Button>
                    <bdi dir="ltr">
                      {start + 1}–{start + visible.length} / {devices.length}
                    </bdi>
                    <Button
                      size="icon"
                      variant="ghost"
                      disabled={busy || start + 8 >= devices.length}
                      aria-label={t("Next routers", "روترهای بعدی")}
                      onClick={() => {
                        setOffset(start + 8);
                        setResults([]);
                      }}
                    >
                      <ChevronRight />
                    </Button>
                  </div>
                )}
                {visible.length > 1 && (
                  <Button disabled={busy} onClick={() => check(visible)}>
                    <Columns3 />
                    {t(
                      "Compare " + visible.length + " routers",
                      "مقایسهٔ " + visible.length + " روتر",
                    )}
                  </Button>
                )}
              </div>
            )}
            {server && state.role !== "viewer" && (
              <div hidden={!changes} className="dv-changes">
                <Operations {...{ mcp, state, reload, devices }} />
              </div>
            )}
          </section>
          {!changes && (
            <div aria-live="polite">
              {!!running.length && (
                <div className="dv-progress" role="status">
                  <Activity size={18} />
                  {titles[operation]} · {running.join(" · ")}
                </div>
              )}
              {results.length > 0 && (
                <>
                  <div className="dv-title">
                    <h2>{t("Results", "نتایج")}</h2>
                    <code>{operation}</code>
                  </div>
                  <div className="dv-results">
                    {results.map((r) => (
                      <article key={r.device}>
                        {"error" in r || !r.value ? (
                          <div className="dv-unavailable">
                            <CircleAlert />
                            <strong>
                              <bdi>{r.device}</bdi>
                            </strong>
                            <p>
                              {t(
                                "Unavailable or denied",
                                "در دسترس نیست یا مجاز نیست",
                              )}
                            </p>
                          </div>
                        ) : (
                          <>
                            <Chart reading={r} detail />
                            <div className="dv-reading">
                              <div dir="auto">
                                <Reading text={r.value} />
                              </div>
                              <small>
                                {new Date(r.at).toLocaleString(
                                  document.documentElement.lang,
                                )}{" "}
                                · <bdi>{r.ref}</bdi>
                              </small>
                            </div>
                          </>
                        )}
                      </article>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
