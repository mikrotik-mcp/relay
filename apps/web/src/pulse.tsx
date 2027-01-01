import { ScrollArea } from "@/components/ui/scroll-area";
import { useLivePause, useLiveState, usePageVisible } from "./live-state";
import { Period, TrafficPlot, rate } from "./traffic-plot";
export { rate } from "./traffic-plot";
import { useEffect, useState } from "react";
import {
  Radio,
  Play,
  Pause,
  Maximize2,
  Minimize2,
  Camera,
  Download,
  PanelTop,
  Router,
  Search,
  Activity,
  Square,
  X,
} from "lucide-react";
import { api, download, useLang, type Row, type State } from "./ui";
import { FieldSelect } from "@/components/ui/field-select";
import {
  ratePoint,
  stats,
  type Channel,
  type Frame,
  type Port,
  type RatePoint,
} from "../../../packages/core/pulse";
import "../styles/pulse.css";

export function useFeed(
  mcp: string,
  devices: string[],
  channels: Channel[],
  enabled = true,
  revision?: string,
  view = "canvas",
) {
  const visible = usePageVisible();
  const [status, mark] = useState("connecting"),
    [attempt, retry] = useState(0);
  const q = new URLSearchParams();
  devices.forEach((device) => q.append("device", device));
  channels.forEach((channel) => q.append("channel", channel));
  if (revision) q.set("revision", revision);
  const url = "pulse/" + mcp,
    query = q.toString();
  const [frames, set] = useLiveState<Record<string, Frame>>(
    ["feed", view, url, query], {},
  );
  const running = enabled && visible;
  useEffect(() => {
    if (!running) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined,
      failures = 0;
    let source: EventSource | undefined,
      disposed = false;
    function close() {
      clearTimeout(timer);
      source?.close();
      source = undefined;
    }
    async function open() {
      close();
      if (disposed || document.hidden) return;
      mark("connecting");
      try {
        const cfg = await api(url, undefined, "GET", controller.signal);
        if (disposed || document.hidden || source) return;
        if (!cfg.enabled) {
          set({});
          mark("disabled");
          return;
        }
        source = new EventSource("/api/" + url + "/feed?" + query);
        source.onerror = () => {
          if (disposed || document.hidden) return;
          set({});
          mark("offline");
          // EventSource does not reconnect on a failed initial HTTP handshake.
          if (
            !disposed &&
            source?.readyState === EventSource.CLOSED &&
            ++failures <= 2
          )
            timer = setTimeout(open, cfg.retry * 1000);
        };
        source.onmessage = (e) => {
          if (disposed || document.hidden) return;
          const fresh = JSON.parse(e.data) as Frame[];
          if (fresh.length) {
            failures = 0;
            mark("live");
            set((prev) => {
              const next = { ...prev };
              for (const f of fresh) {
                const key = f.device + "/" + f.channel;
                const last = next[key];
                // A per-router fault is not an empty inventory or a new sample.
                next[key] = f.fault && last ? { ...last, fault: true } : f;
              }
              return next;
            });
          }
        };
      } catch {
        if (!disposed) mark("offline");
      }
    }
    void open();
    return () => {
      disposed = true;
      controller.abort();
      close();
    };
  }, [url, query, view, running, attempt]);
  return {
    frames,
    status: !running ? "paused"
      : status === "live" && Object.values(frames).some((f) => f.fault)
        ? "retrying" : status,
    reconnect: () => retry((a) => a + 1),
  };
}
export function FeedFailure({ frame }: { frame: Frame }) {
  const t = useLang();
  if (!(frame.ports || frame.logs || frame.clients || frame.values || frame.events))
    return t("Unavailable · retrying", "در دسترس نیست، تلاش دوباره");
  return (
    <>
      {t("Feed interrupted · Last update", "ارتباط قطع شد · آخرین دریافت")}{" "}
      <bdi>{new Date(frame.at).toLocaleTimeString()}</bdi>
    </>
  );
}

export function FeedStatus({
  status,
  reconnect,
}: {
  status: string;
  reconnect: () => void;
}) {
  const t = useLang();
  return (
    <span className="pl-state" data-state={status}>
      <Radio size={14} />
      {status === "disabled" ? (
        t("Enable streaming in Apps", "پخش زنده را در برنامه‌ها فعال کنید")
      ) : status === "offline" ? (
        <button onClick={reconnect}>
          {t("Disconnected · Retry", "قطع شد · تلاش دوباره")}
        </button>
      ) : status === "retrying" ? (
        t("Retrying…", "تلاش دوباره…")
      ) : status === "paused" ? (
        t("Paused", "متوقف")
      ) : status === "connecting" ? (
        t("Connecting…", "در حال اتصال…")
      ) : (
        t("Live", "زنده")
      )}
    </span>
  );
}
export function strongest(f?: Frame) {
  return (
    f?.ports
      ?.filter((p) => p.running)
      .sort(
        (a, b) =>
          (b.rxRate ?? 0) + (b.txRate ?? 0) - (a.rxRate ?? 0) - (a.txRate ?? 0),
      )[0]?.name ??
    f?.ports?.[0]?.name ??
    ""
  );
}
function PortList({
  scope,
  ports,
  port,
  choose,
}: {
  scope: unknown[];
  ports: Port[];
  port: string;
  choose: (name: string) => void;
}) {
  const t = useLang();
  const [filter, show] = useLiveState(["ports-filter", ...scope], "all");
  const [query, search] = useLiveState(["ports-query", ...scope], "");
  const active = (p: Port) => p.running && !p.disabled;
  const up = ports.filter(active).length;
  const peak = ports.reduce(
    (max, p) => Math.max(max, p.rxRate ?? 0, p.txRate ?? 0),
    0,
  );
  const match = query.trim().toLowerCase();
  const visible = ports.filter(
    (p) =>
      (filter === "all" || active(p) === (filter === "up")) &&
      p.name.toLowerCase().includes(match),
  );
  return (
    <div className="pl-ports">
      <div className="pl-filters">
        {[
          ["all", t("All", "همه"), ports.length],
          ["up", t("Up", "فعال"), up],
          ["down", t("Inactive", "غیرفعال"), ports.length - up],
        ].map(([key, label, count]) => (
          <button
            key={key}
            aria-pressed={filter === key}
            onClick={() => show(String(key))}
          >
            {label} <b>{count}</b>
          </button>
        ))}
      </div>
      <label className="pl-find">
        <Search size={15} />
        <input
          type="search"
          value={query}
          onChange={(e) => search(e.target.value)}
          placeholder={t("Find an interface", "جست‌وجوی رابط")}
          aria-label={t("Find an interface", "جست‌وجوی رابط")}
        />
      </label>
      <ScrollArea className="pl-rows-area"><div className="pl-rows" dir="ltr">
        {!visible.length && (
          <small dir="auto">
            {t("No matching interfaces", "رابطی پیدا نشد")}
          </small>
        )}
        {visible.map((p) => (
          <button
            key={p.name}
            className="pl-link"
            aria-pressed={port === p.name}
            data-state={p.disabled ? "disabled" : active(p) ? "up" : "down"}
            onClick={() => choose(p.name)}
          >
            <span className="pl-identity">
              <bdi>{p.name}</bdi>
              {port === p.name && <Activity aria-hidden />}
              <small>
                {p.disabled
                  ? t("Disabled", "غیرفعال")
                  : active(p)
                    ? t("Up", "فعال")
                    : t("Down", "قطع")}
              </small>
            </span>
            {[p.rxRate, p.txRate].map((value, i) => (
              <span className="pl-lane" key={i}>
                <span>{i ? "↗ TX" : "↙ RX"}</span>
                <b>{rate(value ?? undefined)}</b>
                <i aria-hidden>
                  <i
                    style={{
                      transform: `scaleX(${peak && value ? value / peak : 0})`,
                    }}
                  />
                </i>
              </span>
            ))}
          </button>
        ))}
      </div></ScrollArea>
    </div>
  );
}

export function Meter({
  device,
  frame,
  mcp,
  revision,
  run,
  initial = "",
  compact = false,
  showPorts = false,
  period,
  paused = false,
}: {
  device: string;
  frame?: Frame;
  mcp: string;
  revision: string;
  run?: string;
  initial?: string;
  compact?: boolean;
  showPorts?: boolean;
  period?: number;
  paused?: boolean;
}) {
  const scope = [run, mcp, revision, device];
  const t = useLang(),
    [selected, select] = useLiveState(["port", ...scope], initial),
    [windowMs, range] = useLiveState(["range", ...scope], 60000),
    [history, set] = useLiveState<RatePoint[]>(["rates", ...scope], []),
    [message, say] = useState("");
  const port = selected || strongest(frame);
  function choose(name: string) {
    if (name === port) return;
    select(name);
    set([]);
    say("");
  }
  const saveKey = "pulse:" + JSON.stringify([run, mcp, revision, device]);
  const [snap, snapshot] = useState(() =>
    run ? localStorage.getItem(saveKey) : null,
  );
  useEffect(() => {
    if (!frame || frame.fault) return;
    if (!selected && frame.ports?.some((p) => p.rxRate !== null)) select(port);
    const next = ratePoint(frame, port);
    if (next)
      set((prev) =>
        prev.at(-1)?.at === next.at
          ? prev
          : [...prev.filter((p) => p.at > next.at - 3600000), next].slice(
              -2000,
            ),
      );
  }, [frame, port, selected]);
  const last = history.at(-1),
    points = history.filter(
      (p) => p.at >= (last?.at ?? 0) - (period ?? windowMs),
    ),
    summary = stats(points);
  const current = frame && !frame.fault ? ratePoint(frame, port) : undefined;
  async function pin() {
    try {
      const board = await api("studio/board");
      const tile = {
        id: crypto.randomUUID(),
        title: device + " · " + port,
        kind: "chart",
        x: 0,
        y: Math.max(
          0,
          ...board.tiles.map((a: { y: number; h: number }) => a.y + a.h + 24),
        ),
        w: 520,
        h: 390,
        field: "rx",
        live: true,
        hours: 1,
        port,
        mcp,
        device,
        revision,
      };
      await api(
        "studio/board",
        { ...board, tiles: [...board.tiles, tile] },
        "PUT",
      );
      say(t("Added to Canvas", "به بوم افزوده شد"));
    } catch {
      say(t("Could not save. Retry.", "ذخیره نشد، دوباره تلاش کنید."));
    }
  }
  return (
    <div className="pl-meter pl-traffic" data-paused={paused}>
      <div className="pl-instrument">
        <div className="pl-port">
          <Router size={16} />
          <bdi title={device}>{device}</bdi>
          <FieldSelect
            label={t("Interface", "رابط")}
            value={port}
            options={(frame?.ports ?? []).map((p) => [p.name, p.name])}
            onChange={choose}
          />
        </div>
        <div className="pl-actions pl-tools">
          <button
            title="CSV"
            aria-label="CSV"
            disabled={!points.length}
            onClick={() =>
              download(
                "interface.csv",
                [
                  "UTC,rx_bps,tx_bps",
                  ...points.map((p) =>
                    [new Date(p.at).toISOString(), p.rx, p.tx].join(","),
                  ),
                ].join("\n"),
              )
            }
          >
            <Download />
          </button>
          {!compact && (
            <button
              disabled={!current}
              onClick={pin}
              title={t("Pin to Canvas", "سنجاق به بوم")}
              aria-label={t("Pin to Canvas", "سنجاق به بوم")}
            >
              <PanelTop />
            </button>
          )}
          {run && (
            <button
              aria-label={t("Snapshot", "ثبت لحظه")}
              title={t("Snapshot", "ثبت لحظه")}
              disabled={!current}
              onClick={() => {
                if (current) {
                  const value = [
                    port,
                    new Date(current.at).toLocaleString(),
                    "↓ " + rate(current.rx),
                    "↑ " + rate(current.tx),
                  ].join(" · ");
                  localStorage.setItem(saveKey, value);
                  snapshot(value);
                }
              }}
            >
              <Camera />
            </button>
          )}
        </div>
      </div>
      <TrafficPlot key={port} {...{ points, current, paused }} />
      <div className="pl-summary">
        <div className="pl-meta">
          {!current ? (
            <span role="status">
              {frame?.fault
                ? <FeedFailure frame={frame} />
                : t("Waiting for rate samples", "در انتظار نمونه‌های ترافیک")}
            </span>
          ) : (
            summary && (
              <>
                <span>
                  {t("Peak", "اوج")} <bdi>{rate(summary.peak)}</bdi>
                </span>
                <span>
                  {t("Avg", "میانگین")} <bdi>{rate(summary.mean)}</bdi>
                </span>
              </>
            )
          )}
        </div>
        {!period && <Period value={windowMs} choose={range} />}
      </div>
      {message && <small role="status">{message}</small>}
      {showPorts && frame?.ports && (
        <PortList scope={scope} ports={frame.ports} port={port} choose={choose} />
      )}
      {snap && (
        <small className="pl-snap" dir="ltr">
          {snap}
          <button
            aria-label={t("Remove snapshot", "حذف تصویر لحظه‌ای")}
            onClick={() => {
              snapshot(null);
              localStorage.removeItem(saveKey);
            }}
          >
            <X size={14} />
          </button>
        </small>
      )}
    </div>
  );
}
export function LiveGroup({
  name,
  stop,
  mcp,
  revision,
  devices,
  run,
}: {
  mcp: string;
  revision: string;
  devices: string[];
  run?: string;
  name: string;
  stop: () => void;
}) {
  const t = useLang(),
    [paused, pause] = useLivePause("chat", run, mcp),
    [wide, expand] = useState(false),
    [period, range] = useLiveState(["period", run, mcp], 60000);
  const { frames, status, reconnect } = useFeed(
    mcp,
    devices,
    ["interfaces"],
    !paused,
    revision,
    "chat:" + run,
  );
  return (
    <section
      className={"pl pl-rack" + (wide ? " pl-wide" : "")}
      onKeyDown={(e) => {
        if (e.key === "Escape") expand(false);
      }}
    >
      <ScrollArea className="pl-console-area">
      <div className="pl-console">
        <div className="pl-source">
          <FeedStatus {...{ status, reconnect }} />
          <bdi title={name}>{name}</bdi>
        </div>
        <Period value={period} choose={range} />
        <div className="pl-actions">
          <button
            aria-label={paused ? t("Resume", "ادامه") : t("Pause", "مکث")}
            onClick={() => pause(!paused)}
          >
            {paused ? <Play /> : <Pause />}
            <span>{paused ? t("Resume", "ادامه") : t("Pause", "مکث")}</span>
          </button>
          <button
            aria-label={
              wide ? t("Collapse", "کوچک‌نمایی") : t("Expand", "بزرگ‌نمایی")
            }
            onClick={() => expand(!wide)}
          >
            {wide ? <Minimize2 /> : <Maximize2 />}
          </button>
          <button
            className="pl-stop"
            onClick={stop}
            aria-label={t("Stop live traffic", "توقف ترافیک زنده")}
            title={t("Stop live traffic", "توقف ترافیک زنده")}
          >
            <Square fill="currentColor" />
          </button>
        </div>
      </div>
      <div className="pl-grid">
        {devices.map((device) => (
          <Meter
            key={device}
            {...{ device, mcp, revision, run, period }}
            paused={status === "paused"}
            frame={frames[device + "/interfaces"]}
          />
        ))}
      </div>
      </ScrollArea>
    </section>
  );
}
export function ChatPulse({
  row,
  servers,
}: {
  row: Row;
  servers: State["profiles"];
}) {
  const t = useLang(),
    [open, show] = useLiveState(["chat-live", row.key, servers.map(s=>[s.key, s.revision])], false);
  const groups = servers
    .map((s) => ({
      mcp: s.key,
      name: s.name,
      revision: s.revision,
      devices: [
        ...new Set(
          row.evidence
            .filter(
              (e) =>
                (e.mcp ?? row.config.mcp) === s.key &&
                s.devices.includes(e.device) &&
                [
                  "monitor_interface_traffic",
                  "list_interfaces",
                  "get_interface_stats",
                ].includes(e.tool),
            )
            .map((e) => e.device),
        ),
      ],
    }))
    .filter((x) => x.devices.length);
  return groups.length ? (
    <div className="pl pl-chat">
      {!open ? (
        <button
          className="pl-start"
          aria-expanded={false}
          onClick={() => show(true)}
        >
          <Radio />
          {t("Watch live traffic", "نمایش ترافیک زنده")}
        </button>
      ) : (
        groups.map((g) => (
          <LiveGroup
            key={g.mcp}
            {...g}
            name={groups.length > 1 ? g.name : t("Live traffic", "ترافیک زنده")}
            run={row.key}
            stop={() => show(false)}
          />
        ))
      )}
    </div>
  ) : null;
}
