import { useEffect, useId, useState } from "react";
import {
  Radio,
  Play,
  Pause,
  Maximize2,
  Minimize2,
  Camera,
  Download,
  PanelTop,
  ArrowDownLeft,
  ArrowUpRight,
  X,
} from "lucide-react";
import { api, download, useLang, type Row, type State } from "./ui";
import { FieldSelect } from "@/components/ui/field-select";
import {
  ratePoint,
  stats,
  type Channel,
  type Frame,
  type RatePoint,
} from "../../../packages/core/pulse";
import "../styles/pulse.css";

export function useFeed(
  mcp: string,
  devices: string[],
  channels: Channel[],
  enabled = true,
  revision?: string,
) {
  const [frames, set] = useState<Record<string, Frame>>({}),
    [status, mark] = useState("connecting"),
    [attempt, retry] = useState(0);
  const q = new URLSearchParams();
  devices.forEach((device) => q.append("device", device));
  channels.forEach((channel) => q.append("channel", channel));
  if (revision) q.set("revision", revision);
  const url = "pulse/" + mcp,
    query = q.toString();
  useEffect(() => {
    set({});
  }, [url, query]);
  useEffect(() => {
    if (!enabled) return;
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
        const cfg = await api(url);
        if (disposed || document.hidden || source) return;
        if (!cfg.enabled) {
          set({});
          mark("disabled");
          return;
        }
        source = new EventSource("/api/" + url + "/feed?" + query);
        source.onerror = () => {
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
          const fresh = JSON.parse(e.data) as Frame[];
          if (fresh.length) {
            failures = 0;
            mark(fresh.every((f) => f.fault) ? "retrying" : "live");
            set((prev) => {
              const next = { ...prev };
              for (const f of fresh) next[f.device + "/" + f.channel] = f;
              return next;
            });
          }
        };
      } catch {
        if (!disposed) mark("offline");
      }
    }
    document.addEventListener("visibilitychange", open);
    void open();
    return () => {
      disposed = true;
      close();
      document.removeEventListener("visibilitychange", open);
    };
  }, [url, query, enabled, attempt]);
  return {
    frames,
    status: enabled ? status : "paused",
    reconnect: () => retry((a) => a + 1),
  };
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
export function rate(n: number | undefined) {
  if (n === undefined) return "—";
  const i = Math.min(4, Math.max(0, Math.floor(Math.log10(n || 1) / 3)));
  return (
    Number((n / 1000 ** i).toFixed(2)) +
    " " +
    ["bit/s", "Kbit/s", "Mbit/s", "Gbit/s", "Tbit/s"][i]
  );
}
export function Spark({ points }: { points: RatePoint[] }) {
  const id = useId(),
    end = points.at(-1)?.at ?? 0,
    start = points[0]?.at ?? end;
  const high = Math.max(1, ...points.flatMap((d) => [d.rx, d.tx]));
  return (
    <svg
      className="pl-spark"
      viewBox="0 0 600 132"
      preserveAspectRatio="none"
      aria-hidden
    >
      {[12, 48, 84, 120].map((y) => (
        <path
          key={y}
          d={"M0 " + y + "H600"}
          stroke="var(--edge)"
          strokeDasharray="3 5"
        />
      ))}
      {(["rx", "tx"] as const).map((k) => {
        const coords = points.map((p) => [
          4 + (592 * (p.at - start)) / Math.max(1, end - start),
          120 - (106 * p[k]) / high,
        ]);
        if (!coords.length) return null;
        const [x, y] = coords.at(-1)!,
          color = k === "rx" ? "var(--rx)" : "var(--pl-amber)";
        const line = "M" + coords.join(" L");
        return (
          <g key={k}>
            <defs>
              <linearGradient id={id + k} x1="0" x2="0" y1="0" y2="1">
                <stop stopColor={color} stopOpacity=".24" />
                <stop offset="1" stopColor={color} stopOpacity=".01" />
              </linearGradient>
            </defs>
            <path d={line + " V120 H4 Z"} fill={"url(#" + id + k + ")"} />
            <path
              d={line}
              fill="none"
              stroke={color}
              strokeLinejoin="round"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />
            <circle key={end} cx={x} cy={y} r={4} fill={color} />
          </g>
        );
      })}
    </svg>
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
export function Meter({
  device,
  frame,
  mcp,
  revision,
  run,
  initial = "",
  compact = false,
}: {
  device: string;
  frame?: Frame;
  mcp: string;
  revision: string;
  run?: string;
  initial?: string;
  compact?: boolean;
}) {
  const t = useLang(),
    [selected, select] = useState(initial),
    [windowMs, range] = useState(60000),
    [history, set] = useState<RatePoint[]>([]),
    [message, say] = useState("");
  const port = selected || strongest(frame);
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
    points = history.filter((p) => p.at >= (last?.at ?? 0) - windowMs),
    summary = stats(points);
  const current = frame && ratePoint(frame, port);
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
    <div className="pl-meter">
      <div className="pl-line">
        <bdi>{device}</bdi>
        <FieldSelect
          label={t("Interface", "رابط")}
          value={port}
          options={(frame?.ports ?? []).map((p) => [p.name, p.name])}
          onChange={(v) => {
            select(v);
            set([]);
            say("");
          }}
        />
      </div>
      <div dir="ltr" className="pl-rates">
        <strong>
          <ArrowDownLeft />
          {rate(current?.rx)}
        </strong>
        <strong>
          <ArrowUpRight />
          {rate(current?.tx)}
        </strong>
      </div>
      <Spark points={points} />
      <div className="pl-line pl-meta">
        {frame?.fault
          ? t("Feed interrupted", "اتصال قطع شد")
          : !current
            ? t("Waiting for rate samples", "در انتظار نمونه‌های ترافیک")
            : new Date(current.at).toLocaleTimeString()}
        {summary && (
          <>
            <span>
              {t("Peak", "اوج")} <bdi>{rate(summary.peak)}</bdi>
            </span>
            <span>
              {t("Avg", "میانگین")} <bdi>{rate(summary.mean)}</bdi>
            </span>
          </>
        )}
      </div>
      <div className="pl-actions">
        {[1, 5, 15, 60].map((m) => (
          <button
            key={m}
            aria-pressed={windowMs === m * 60000}
            onClick={() => range(m * 60000)}
          >
            {m}m
          </button>
        ))}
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
          <button disabled={!current} onClick={pin}>
            <PanelTop /> {t("Canvas", "بوم")}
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
      {message && <small role="status">{message}</small>}
      {snap && (
        <small dir="ltr">
          {snap}
          <button
            aria-label="Remove snapshot"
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
  mcp,
  revision,
  devices,
  run,
}: {
  mcp: string;
  revision: string;
  devices: string[];
  run?: string;
}) {
  const t = useLang(),
    [paused, pause] = useState(false),
    [wide, expand] = useState(false);
  const { frames, status, reconnect } = useFeed(
    mcp,
    devices,
    ["interfaces"],
    !paused,
    revision,
  );
  return (
    <section
      className={"pl" + (wide ? " pl-wide" : "")}
      onKeyDown={(e) => {
        if (e.key === "Escape") expand(false);
      }}
    >
      <div className="pl-line">
        <FeedStatus {...{ status, reconnect }} />
        <div className="pl-actions">
          <button onClick={() => pause(!paused)}>
            {paused ? <Play /> : <Pause />}
            {paused ? t("Resume", "ادامه") : t("Pause", "مکث")}
          </button>
          <button
            aria-label={t("Expand", "بزرگ‌نمایی")}
            onClick={() => expand(!wide)}
          >
            {wide ? <Minimize2 /> : <Maximize2 />}
          </button>
        </div>
      </div>
      <div className="pl-grid">
        {devices.map((device) => (
          <Meter
            key={device}
            {...{ device, mcp, revision, run }}
            frame={frames[device + "/interfaces"]}
          />
        ))}
      </div>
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
    [open, show] = useState(false);
  const groups = servers
    .map((s) => ({
      mcp: s.key,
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
    <div className="pl">
      <button aria-expanded={open} onClick={() => show(!open)}>
        <Radio />
        {open
          ? t("Stop live traffic", "توقف ترافیک زنده")
          : t("Watch live traffic", "نمایش ترافیک زنده")}
      </button>
      {open &&
        groups.map((g) => <LiveGroup key={g.mcp} {...g} run={row.key} />)}
    </div>
  ) : null;
}
