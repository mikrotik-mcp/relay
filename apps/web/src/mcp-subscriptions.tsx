import { ScrollArea } from "@/components/ui/scroll-area";
import { useLivePause, useLiveState, usePageVisible } from "./live-state";
import { useEffect, useRef, useState } from "react";
import {
  Activity,
  Download,
  FolderOpen,
  Radio,
  RefreshCw,
  Square,
  Router,
} from "lucide-react";
import { FieldSelect } from "@/components/ui/field-select";
import { api, download, Input, useLang } from "./ui";
import { ResourceTimeline } from "./resource-timeline";
import { rate } from "./traffic-plot";
import {
  recording,
  templates,
  type Catalog,
  type Recording,
  type ResourceFrame,
  type Topic,
  type ProxySnapshot,
} from "../../../packages/core/live-resources";
import "../styles/mcp-subscriptions.css";

const labels: Record<Topic, [string, string]> = {
  timeline: ["Timeline", "خط زمانی"],
  incidents: ["Incidents", "رخدادها"],
  device: ["Device", "روتر"],
  devices: ["Inventory", "فهرست روترها"],
  interfaces: ["Interfaces", "رابط‌ها"],
  loss: ["Packet loss", "افت بسته"],
  health: ["Health", "سلامت"],
  wifi: ["Wi-Fi", "وای‌فای"],
  vpn: ["VPN", "وی‌پی‌ان"],
  traffic: ["Traffic", "ترافیک"],
  logs: ["Logs", "لاگ‌ها"],
  alerts: ["Alerts", "هشدارها"],
  drift: ["Configuration drift", "تغییر پیکربندی"],
  attacks: ["Attacks", "حملات"],
  audits: ["Audits", "ممیزی‌ها"],
  tools: ["Tool calls", "فراخوانی ابزارها"],
  tool: ["Single tool", "یک ابزار"],
  module: ["Module", "ماژول"],
  changes: ["Changes", "تغییرات"],
  failures: ["Failures", "خطاها"],
  rollouts: ["Rollouts", "انتشارها"],
  transactions: ["Transactions", "تراکنش‌ها"],
  "safe-mode": ["Safe Mode", "حالت امن"],
  status: ["MCP status", "وضعیت MCP"],
};
type Reading = { device: string; value?: string; proxy?: ProxySnapshot };
const clock = (stamp: number | string) =>
  new Date(stamp).toLocaleTimeString(document.documentElement.lang);
function Result({ reading: { device, value, proxy } }: { reading: Reading }) {
  const t = useLang();
  return (
    <div className="mw-result">
      <bdi>{device}</bdi> {value}
      {proxy && (
        <>
          <strong>
            {t(
              "Proxy upload · cumulative counters",
              "آپلود پروکسی · شمارنده‌های تجمعی",
            )}
          </strong>
          <bdi dir="ltr">Uptime · {proxy.routerUptimeSeconds} s</bdi>
          {!proxy.rules.some((r) => r.matched) && (
            <p>
              {t(
                "No matching counter. Upload is unknown.",
                "شمارندهٔ منطبق موجود نیست. آپلود نامشخص است.",
              )}
            </p>
          )}
          {proxy.rules.map((r) => (
            <div className="pl-line" key={r.id}>
              <bdi dir="ltr">
                {r.id} · {r.protocol || "—"}
              </bdi>
              <span>
                {r.matched
                  ? t("Matched", "منطبق")
                  : r.disabled
                    ? t("Disabled", "غیرفعال")
                    : r.invalid
                      ? t("Invalid", "نامعتبر")
                      : r.passthrough
                        ? "Passthrough"
                        : t("Excluded", "محاسبه نشده")}
              </span>
              <bdi dir="ltr">{r.bytes} B</bdi>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
function Snapshot({ frame: f }: { frame: ResourceFrame }) {
  const t = useLang();
  const flag = (v?: boolean | null) =>
    v == null ? "—" : v ? t("On", "روشن") : t("Off", "خاموش");
  return (
    <>
      {f.readOnly != null && (
        <div className="mw-current">
          <span>
            {t("Read only", "فقط خواندنی")} · {flag(f.readOnly)}
          </span>
          <span>
            {t("Memory", "حافظه")} · {flag(f.memoryEnabled)}
          </span>
          <span>
            {t("Alerts", "هشدارها")} · {flag(f.alertsEnabled)}
          </span>
        </div>
      )}
      {f.safeMode != null && <strong>Safe Mode · {flag(f.safeMode)}</strong>}
      {f.sessions && (
        <div className="mw-current">
          Safe Mode · {f.sessions.length}
          {f.sessions.map((s) => (
            <bdi key={s.device}>
              {s.device} · {flag(s.active)}
            </bdi>
          ))}
        </div>
      )}
      {(f.devices || f.health) && (
        <div className="mw-routers">
          {(f.devices ?? (f.health ? [f.health] : [])).map((d) => (
            <div key={d.device}>
              <strong className="pl-actions">
                <Router size={16} />
                <bdi>{d.device}</bdi>
              </strong>
              {"canSample" in d ? (
                <span>
                  {d.transport} {d.isDefault && t(" · Default", " · پیش‌فرض")}{" "}
                  {d.canSample &&
                    t(" · Sampling available", " · نمونه‌گیری موجود")}
                </span>
              ) : "addresses" in d || "primaryJitterMs" in d ? (
                <>
                  <span>
                    {t("Jitter", "جیتر")} · {d.primaryJitterMs ?? "—"} ms
                  </span>
                  {d.addresses?.map((a, i) => (
                    <bdi dir="ltr" key={i}>
                      #{i + 1} · {a.lost}/{a.sent} · {a.pct ?? "—"}%
                    </bdi>
                  ))}
                </>
              ) : (
                <>
                  <span>
                    {d.reachable == null
                      ? t("Not measured", "اندازه‌گیری نشده")
                      : d.reachable
                        ? t("Online", "در دسترس")
                        : t("Offline", "خارج از دسترس")}{" "}
                    · {d.latencyMs ?? "—"} ms
                  </span>
                  <bdi dir="ltr">
                    CPU {d.cpuLoad ?? "—"}% · RAM {d.memUsedPct ?? "—"}% · HDD{" "}
                    {d.hddUsedPct ?? "—"}%
                  </bdi>
                  <bdi>
                    {d.uptime} {d.checkedAt ? clock(d.checkedAt) : ""}
                  </bdi>
                </>
              )}
            </div>
          ))}
        </div>
      )}
      {f.state && (
        <ScrollArea className="mw-ports-area"><div className="mw-ports">
          <div className="pl-line">
            <strong>
              {f.state === "waiting"
                ? t("Waiting for sample", "در انتظار نمونه")
                : f.state === "ready"
                  ? t("Interface samples", "نمونه‌های رابط‌ها")
                  : t("Sample unavailable", "نمونه در دسترس نیست")}
            </strong>
            {f.sampledAt && clock(f.sampledAt)}
          </div>
          {f.interfaces?.map((p, i) => (
            <div className="pl-line" key={i}>
              <strong>
                <bdi>{p.name}</bdi> ·{" "}
                {p.disabled
                  ? t("Disabled", "غیرفعال")
                  : p.running
                    ? t("Up", "وصل")
                    : t("Down", "قطع")}
              </strong>
              <bdi dir="ltr">
                RX {rate(p.rxBps ?? undefined)} · TX{" "}
                {rate(p.txBps ?? undefined)}
              </bdi>
              <small dir="ltr">
                {t("Drops", "افت")} {p.rxDrops ?? "—"}/{p.txDrops ?? "—"} ·{" "}
                {t("Errors", "خطا")} {p.rxErrors ?? "—"}/{p.txErrors ?? "—"} ·{" "}
                {t("Link downs", "قطعی")} {p.linkDowns ?? "—"}
              </small>
            </div>
          ))}
        </div></ScrollArea>
      )}
    </>
  );
}

export function McpSubscriptions({
  mcp,
  revision,
  view,
}: {
  mcp: string;
  revision: string;
  view: "live" | "devices";
}) {
  const visible = usePageVisible();
  const [stopped, pause] = useLivePause("subscriptions", view, mcp);
  const scope = [view, mcp, revision];
  const t = useLang(),
    [attempt, start] = useState(1),
    [status, mark] = useState(stopped ? "stopped" : "opening");
  const [catalog, setCatalog] = useState<Catalog>(),
    [topic, choose] = useState<Topic>("timeline"),
    [device, pick] = useState(""),
    [slug, setSlug] = useState("");
  const [local, openFile] = useState<Recording>();
  const [latest, save] = useLiveState<Recording | undefined>(
      ["timeline", ...scope],
      undefined,
    ),
    [detail, setDetail] = useLiveState<ResourceFrame | undefined>(
      ["resource", ...scope],
      undefined,
    ),
    [active, setActive] = useLiveState<Topic | undefined>(
      ["topic", ...scope],
      undefined,
    ),
    [target, setTarget] = useLiveState(["target", ...scope], "");
  const timeline = local ?? latest;
  const [reading, show] = useState<Reading>(),
    [error, fail] = useState(""),
    [busy, setBusy] = useState(false);
  const stream = useRef<EventSource | null>(null),
    file = useRef<HTMLInputElement>(null);
  function stop(reason: string) {
    stream.current?.close();
    stream.current = null;
    mark(reason);
    setBusy(false);
  }
  useEffect(() => {
    if (!visible || stopped || local) return;
    const s = new EventSource(
      "/api/subscriptions/" + mcp + "?revision=" + encodeURIComponent(revision),
    );
    stream.current = s;
    let restoring = false;
    mark("opening");
    setCatalog(undefined);
    show(undefined);
    setBusy(false);
    fail("");
    setSlug("");
    s.addEventListener("catalog", (e) => {
      if (stream.current !== s) return;
      const c: Catalog = JSON.parse(e.data);
      setCatalog(c);
      const first = c.topics.find((k) => !Object.hasOwn(templates, k))!;
      const restore =
        active &&
        c.topics.includes(active) &&
        (!Object.hasOwn(templates, active) ||
          (active === "tool" || active === "module"
            ? /^[\w-]{1,128}$/.test(target)
            : c.devices.includes(target)));
      const next = restore ? active! : first;
      pick(c.devices.includes(target) ? target : (c.devices[0] ?? ""));
      choose(next);
      if (next === "tool" || next === "module") setSlug(target);
      if (next !== first) {
        restoring = true;
        void send(
          {
            action: "select",
            topic: next,
            key: target || undefined,
          },
          c,
        );
      } else {
        setActive(first);
        setTarget("");
        if (!restore) setDetail(undefined);
      }
      mark("live");
    });
    s.addEventListener("snapshot", (e) => {
      if (stream.current !== s) return;
      const { topic, data }: { topic: Topic; data: ResourceFrame } = JSON.parse(
        e.data,
      );
      if (topic === "timeline") save(data);
      else setDetail(data);
    });
    s.addEventListener("selected", (e) => {
      if (stream.current !== s) return;
      const { topic, key } = JSON.parse(e.data);
      setActive(topic);
      setTarget(key ?? "");
      if (!restoring || topic !== active || (key ?? "") !== target)
        setDetail(undefined);
      restoring = false;
      setBusy(false);
    });
    s.addEventListener("reading", (e) => {
      if (stream.current !== s) return;
      show(JSON.parse(e.data));
      setBusy(false);
    });
    s.addEventListener("unavailable", () => {
      if (stream.current !== s) return;
      fail("request");
      setBusy(false);
    });
    s.addEventListener("ended", (e) => {
      if (stream.current === s)
        stop(JSON.parse(e.data).unsupported ? "unsupported" : "lost");
    });
    s.onerror = () => {
      if (stream.current === s) stop("lost");
    };
    return () => {
      s.close();
      stream.current = null;
    };
  }, [mcp, revision, attempt, visible, stopped, local]);
  const live = status === "live",
    template = Object.hasOwn(templates, topic),
    text = topic === "tool" || topic === "module";
  async function send(body: object, reconnect?: Catalog) {
    const connection = reconnect ?? catalog;
    const source = stream.current;
    if (!source || !connection || (!reconnect && (!live || busy))) return;
    fail("");
    setBusy(true);
    try {
      await api("subscriptions/" + mcp + "/" + connection.session, body);
    } catch {
      if (stream.current === source) {
        if (reconnect) stop("lost");
        fail("request");
        setBusy(false);
      }
    }
  }
  const current = local ? "timeline" : active;
  const frame = current === "timeline" ? undefined : detail;
  const data = current === "timeline" ? timeline : frame;
  const routerPicker = catalog && (
    <FieldSelect
      label={t("Router", "روتر")}
      value={device}
      onChange={(d) => {
        pick(d);
        show(undefined);
      }}
      options={catalog.devices.map((d) => [d, d])}
    />
  );
  return (
    <section
      className="pl mw"
      aria-label={t("MCP subscriptions", "اشتراک‌های MCP")}
    >
      <div className="pl-line">
        <div className="pl-actions">
          <Radio size={18} />
          <strong>MCP {catalog?.version}</strong>
          <span className="pl-state" data-state={status} role="status">
            {live
              ? t("Connected", "متصل")
              : status === "opening"
                ? t("Connecting…", "در حال اتصال…")
                : status === "file"
                  ? t("Local recording", "فایل محلی")
                  : status === "unsupported"
                    ? t("Subscriptions unavailable", "اشتراک پشتیبانی نمی‌شود")
                    : status === "lost"
                      ? t("Connection lost", "ارتباط قطع شد")
                      : t("Stopped", "متوقف")}
          </span>
        </div>
        <div className="pl-actions">
          <button
            disabled={!timeline}
            onClick={() =>
              download(
                "timeline.json",
                JSON.stringify(recording.parse(timeline), null, 2),
              )
            }
          >
            <Download />
            {t("Save timeline", "ذخیرهٔ خط زمانی")}
          </button>
          <button onClick={() => file.current?.click()}>
            <FolderOpen />
            {t("Open JSON", "باز کردن JSON")}
          </button>
          <input
            hidden
            ref={file}
            type="file"
            accept=".json,application/json"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              try {
                if (f.size > 1000000) throw Error();
                const data = recording.parse(JSON.parse(await f.text()));
                stop("file");
                setCatalog(undefined);
                openFile(data);
                show(undefined);
                fail("");
              } catch {
                fail("file");
              }
            }}
          />
          {live || status === "opening" ? (
            <button
              onClick={() => {
                pause(true);
                stop("stopped");
              }}
            >
              <Square />
              {t("Stop", "توقف")}
            </button>
          ) : (
            <button
              onClick={() => {
                openFile(undefined);
                pause(false);
                start(attempt + 1);
              }}
            >
              <RefreshCw />
              {t("Reconnect", "اتصال مجدد")}
            </button>
          )}
        </div>
      </div>
      {live && catalog && (
        <>
          <div className="mw-select">
            <FieldSelect
              label={t("Resource", "منبع")}
              value={topic}
              options={catalog.topics.map((k) => [k, t(...labels[k])])}
              onChange={(k) => {
                choose(k as Topic);
                setSlug("");
              }}
            />
            {text ? (
              <Input
                label={
                  topic === "tool"
                    ? t("Tool name", "نام ابزار")
                    : t("Module slug", "شناسهٔ ماژول")
                }
                value={slug}
                onChange={setSlug}
              />
            ) : template ? (
              routerPicker
            ) : null}
            <button
              disabled={
                busy ||
                (text ? !/^[\w-]{1,128}$/.test(slug) : template && !device)
              }
              onClick={() =>
                send({
                  action: "select",
                  topic,
                  key: template ? (text ? slug : device) : undefined,
                })
              }
            >
              <Radio />
              {t("Subscribe", "اشتراک")}
            </button>
          </div>
          <p className="pl-meta">
            {catalog.topics.length}{" "}
            {t(
              "resources · Only an Interfaces subscription starts periodic router reads. Switching subscriptions keeps the timeline.",
              "منبع · فقط اشتراک رابط‌ها خواندن دوره‌ای روتر را شروع می‌کند. با عوض کردن اشتراک، خط زمانی حفظ می‌شود.",
            )}
          </p>
        </>
      )}
      {error && (
        <p role="alert">
          {error === "file"
            ? t(
                "Choose a valid timeline JSON under 1 MB.",
                "یک فایل معتبر خط زمانی زیر ۱ مگابایت انتخاب کنید.",
              )
            : t(
                "Request unavailable. Check MCP support and access.",
                "درخواست انجام نشد. پشتیبانی و دسترسی MCP را بررسی کنید.",
              )}
        </p>
      )}
      {current && (
        <div className="pl-line">
          <h2 className="pl-actions">
            <Activity size={17} />
            {t(...labels[current])} <bdi>{!local && target}</bdi>
          </h2>
          {data && (
            <span className="pl-meta">
              {clock(data.timestamp)} · {data.events.length}{" "}
              {t("events", "رویداد")} · {data.dropped} {t("evicted", "حذف‌شده")}
            </span>
          )}
        </div>
      )}
      {frame && <Snapshot frame={frame} />}
      {data &&
        (data.events.length > 0 ||
          !frame ||
          (!frame.devices &&
            !frame.health &&
            !frame.sessions &&
            !frame.state &&
            frame.readOnly == null)) && (
          <ResourceTimeline
            key={attempt + ":" + status + ":" + active + target}
            data={data}
          />
        )}
      {live && catalog?.checks && catalog.devices.length > 0 && (
        <div className="pl-actions">
          {(!template || text) && routerPicker}
          <button
            disabled={busy}
            onClick={() => {
              show(undefined);
              send({ action: "check", check: "resources", device });
            }}
          >
            {t("Check resources", "بررسی منابع")} · <bdi>{device}</bdi>
          </button>
          <button
            disabled={busy}
            onClick={() => {
              show(undefined);
              send({ action: "check", check: "proxy", device });
            }}
          >
            {t("Proxy upload", "آپلود پروکسی")}
          </button>
        </div>
      )}
      {reading && <Result reading={reading} />}
    </section>
  );
}
