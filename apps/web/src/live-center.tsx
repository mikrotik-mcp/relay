import { McpSubscriptions } from "./mcp-subscriptions";
import { Replay } from "./live-replay";
import { Watch, type WatchModel } from "./live-watch";
import { LiveVpn } from "./live-vpn";
import { useEffect, useState } from "react";
import { Radio, Pause, Play } from "lucide-react";
import { FieldSelect } from "@/components/ui/field-select";
import { api, useLang } from "./ui";
import { Meter, FeedStatus, useFeed, rate } from "./pulse";
import type { Channel, Frame } from "../../../packages/core/pulse";
import { units, type Measure } from "../../../packages/core/history";
export function LiveCenter({
  mcp,
  devices,
  model,
  menu,
  draft,
  initial,
  setup,
  revision,
}: {
  mcp: string;
  revision: string;
  devices: string[];
  menu: React.ReactNode;
  model?: WatchModel;
  draft: (text: string) => void;
  initial: string;
  setup: () => void;
}) {
  const t = useLang(),
    [selection, select] = useState(
      devices.length <= 16 ? "" : initial || devices[0],
    ),
    [tab, show] = useState("overview"),
    [paused, pause] = useState(false);
  const tabs = [
    ["overview", t("Overview", "نمای کلی")],
    ["subscriptions", t("MCP subscriptions", "اشتراک‌های MCP")],
    ["interfaces", t("Interfaces", "رابط‌ها")],
    ["clients", t("Clients", "کلاینت‌ها")],
    ["vpn", t("VPN", "وی‌پی‌ان")],
    ["monitor", t("AI watch", "پایش هوشمند")],
    ["logs", t("Logs", "لاگ‌ها")],
    ["events", t("Events", "رویدادها")],
    ["replay", t("Replay", "بازپخش")],
    ["activity", t("Activity", "فعالیت ابزارها")],
    ["connections", t("Connections", "اتصال‌ها")],
  ];
  const targets = selection ? [selection] : devices.slice(0, 16);
  const channels: Channel[] =
    tab === "subscriptions"
      ? []
      : tab === "monitor"
        ? ["overview", "interfaces"]
        : tab === "overview"
          ? ["overview", "interfaces"]
          : tab === "events"
            ? ["interfaces"]
            : [tab as Channel];
  const { frames, status, reconnect } = useFeed(
    mcp,
    targets,
    channels,
    !paused && tab !== "replay" && tab !== "subscriptions",
    revision,
  );
  return (
    <main className="pl pl-center">
      <div className="pl-line">
        <h1>
          <Radio />
          {t("Live network", "شبکهٔ زنده")}
        </h1>
        {tab !== "subscriptions" && (
          <div className="pl-actions">
            {tab !== "replay" && <FeedStatus {...{ status, reconnect }} />}
            <FieldSelect
              label={t("Routers", "روترها")}
              value={selection}
              onChange={select}
              options={[
                ...(devices.length <= 16
                  ? [["", t("All routers", "همه روترها")] as [string, string]]
                  : []),
                ...devices.map((d) => [d, d] as [string, string]),
              ]}
            />
            {tab !== "replay" && (
              <button onClick={() => pause(!paused)}>
                {paused ? <Play /> : <Pause />}
                {paused ? t("Resume", "ادامه") : t("Pause", "مکث")}
              </button>
            )}
            <button onClick={setup}>{t("Settings", "تنظیمات")}</button>
          </div>
        )}
      </div>
      <nav className="pl-actions">
        {tabs.map(([id, label]) => (
          <button key={id} aria-pressed={tab === id} onClick={() => show(id)}>
            {label}
          </button>
        ))}
      </nav>
      {Object.values(frames).some((f) => f.recordError) && (
        <p role="alert">
          {t("Could not save live history", "ذخیرهٔ تاریخچه ناموفق بود")}
        </p>
      )}
      {tab === "monitor" && status !== "disabled" && (
        <Watch
          key={JSON.stringify([mcp, revision, targets, model])}
          {...{ menu, model, mcp, revision, targets, frames, paused }}
        />
      )}
      {tab === "subscriptions" ? (
        <McpSubscriptions key={mcp + revision} {...{ mcp, revision }} />
      ) : tab === "replay" ? (
        <Replay
          key={JSON.stringify([mcp, revision, targets])}
          {...{ mcp, revision, targets, draft, setup }}
        />
      ) : (
        status !== "disabled" && (
          <div className="pl-grid">
            {targets.map((device) => {
              const frame = frames[device + "/" + channels[0]],
                traffic = frames[device + "/interfaces"];
              return (
                <section className="pl" key={device}>
                  {tab !== "interfaces" && (
                    <div className="pl-meter">
                      <div className="pl-line">
                        <bdi>{device}</bdi>
                        <small>
                          {frame?.fault
                            ? t(
                                "Unavailable · retrying",
                                "در دسترس نیست، تلاش دوباره",
                              )
                            : frame
                              ? new Date(frame.at).toLocaleTimeString()
                              : t("Waiting for data", "منتظر داده")}
                        </small>
                      </div>
                      {tab === "logs" && frame?.logs && (
                        <LiveLogs {...{ device, draft }} logs={frame.logs} />
                      )}
                      {frame?.values && <Values values={frame.values} />}
                      {tab === "vpn" && (
                        <LiveVpn {...{ device, mcp, revision, paused }} />
                      )}
                      {tab === "events" && <LinkChanges frame={traffic} />}
                      {tab === "clients" && frame?.clients && (
                        <Clients
                          {...{ device, mcp, paused }}
                          clients={frame.clients}
                        />
                      )}
                      {frame?.events && (
                        <div className="pl-list">
                          {!frame.events.length &&
                            t(
                              "Waiting for scoped tool activity",
                              "در انتظار فعالیت ابزار روی این روتر",
                            )}
                          {frame.events.map((e, i) => (
                            <div className="pl-line" key={i}>
                              <small>
                                {new Date(e.at).toLocaleTimeString()}
                              </small>
                              <bdi>{e.tool}</bdi>
                              <span>
                                {e.failed ? "×" : "✓"} {e.ms} ms
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  {["interfaces", "overview", "monitor"].includes(tab) && (
                    <Meter
                      {...{ mcp, device }}
                      revision={revision}
                      frame={traffic}
                    />
                  )}
                  {tab === "interfaces" && traffic?.ports && (
                    <div className="pl-list">
                      {traffic.ports.map((p) => (
                        <div key={p.name} className="pl-line" dir="ltr">
                          <span>
                            {p.running ? "●" : "○"} {p.name}
                          </span>
                          <small>
                            ↓ {rate(p.rxRate ?? undefined)} ↑{" "}
                            {rate(p.txRate ?? undefined)}
                          </small>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )
      )}
    </main>
  );
}
export function Values({ values }: { values: NonNullable<Frame["values"]> }) {
  const t = useLang();
  const labels: Record<string, string> = {
    cpu: "CPU",
    memory: "RAM",
    uptime: t("Uptime", "زمان روشن"),
    recent: t("Recent handshakes", "دست‌دهی اخیر"),
    peers: "WireGuard",
    ppp: "PPP",
    ipsec: "IPsec",
    unknown: t("Unknown", "نامشخص"),
    disabled: t("Disabled", "غیرفعال"),
    ipv4: "IPv4",
    ipv6: "IPv6",
  };
  return (
    <div className="pl-values">
      {Object.entries(values).map(([field, v]) => (
        <div key={field}>
          <small>{labels[field] ?? field}</small>
          <strong dir="ltr">
            {field === "uptime"
              ? Math.floor(v / 86400) +
                "d " +
                new Date(v * 1000).toISOString().slice(11, 19)
              : Number(v.toFixed(1)) + (units[field as Measure] ?? "")}
          </strong>
          {units[field as Measure] === "%" && <progress value={v} max={100} />}
        </div>
      ))}
    </div>
  );
}
function LinkChanges({ frame }: { frame?: Frame }) {
  const t = useLang(),
    [prev, set] = useState<Frame>(),
    [items, write] = useState<string[]>([]);
  useEffect(() => {
    if (!frame?.ports) return;
    const updates = frame.ports.flatMap((p) => {
      const old = prev?.ports?.find((v) => v.name === p.name);
      return old && old.running !== p.running
        ? [
            new Date(frame.at).toLocaleTimeString() +
              " · " +
              p.name +
              " " +
              (p.running ? "↑" : "↓"),
          ]
        : [];
    });
    if (updates.length) write((a) => [...updates, ...a].slice(0, 100));
    set(frame);
  }, [frame]);
  return (
    <div className="pl-list">
      {items.length
        ? items.map((e, i) => <div key={i}>{e}</div>)
        : t("Watching for link changes", "در انتظار تغییر وضعیت لینک‌ها")}
    </div>
  );
}
function Clients({
  clients,
  mcp,
  device,
  paused,
}: {
  clients: NonNullable<Frame["clients"]>;
  mcp: string;
  device: string;
  paused: boolean;
}) {
  const t = useLang(),
    [ip, choose] = useState(""),
    [text, say] = useState("");
  useEffect(() => {
    if (!ip || paused) return;
    let done = false,
      timer: ReturnType<typeof setTimeout>;
    async function read() {
      if (document.hidden) {
        timer = setTimeout(read, 5000);
        return;
      }
      try {
        const r = await api(
          "pulse/" + mcp + "/client?" + new URLSearchParams({ device, ip }),
        );
        if (!done)
          say(
            r.source === "queue"
              ? "↓ " + rate(r.rxBitsPerSec) + " ↑ " + rate(r.txBitsPerSec)
              : t("No existing queue rate", "نرخ صف موجود نیست"),
          );
      } catch {
        if (!done) say(t("Unavailable", "ناموجود"));
      }
      if (!done) timer = setTimeout(read, 5000);
    }
    void read();
    return () => {
      done = true;
      clearTimeout(timer);
    };
  }, [mcp, ip, device, paused]);
  return (
    <>
      <small>
        {clients.length} ·{" "}
        {t(
          "Select a client to read its queue",
          "برای مشاهدهٔ نرخ صف یک دستگاه انتخاب کنید",
        )}
      </small>
      {ip && (
        <bdi>
          {ip} · {text}
        </bdi>
      )}
      <div className="pl-list">
        {clients.map((row, i) => (
          <button
            aria-pressed={ip === row.ip}
            disabled={!row.ip}
            key={i}
            onClick={() => {
              choose(row.ip === ip ? "" : row.ip);
              say("");
            }}
          >
            <bdi>{row.host || row.ip}</bdi>{" "}
            <small>
              {row.host && row.ip} {row.status}
            </small>
          </button>
        ))}
      </div>
    </>
  );
}
import type { LogEvent } from "../../../packages/core/pulse";
function LiveLogs({
  logs,
  device,
  draft,
}: {
  logs: LogEvent[];
  device: string;
  draft: (text: string) => void;
}) {
  const t = useLang(),
    [q, search] = useState(""),
    [level, filter] = useState(""),
    [frozen, freeze] = useState<LogEvent[]>();
  const list = frozen ?? logs;
  const rows = list
    .filter(
      (e) =>
        (!level || level === e.level) &&
        (e.topic + " " + e.summary)
          .toLowerCase()
          .includes(q.trim().toLowerCase()),
    )
    .reverse();
  const counts = new Map<string, number>();
  for (const e of rows) {
    const key = e.level + " · " + e.topic;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const brief = [...counts]
    .sort((a, b) => b[1] - a[1])
    .map(([k, n]) => k + " × " + n)
    .join("\n");
  return (
    <div className="pl-logs" data-count={list.length}>
      <div className="pl-actions">
        <input
          type="search"
          aria-label={t("Search logs", "جست‌وجوی لاگ")}
          placeholder={t("Search logs", "جست‌وجوی لاگ")}
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <FieldSelect
          label={t("Severity", "شدت")}
          value={level}
          onChange={filter}
          options={[
            ["", t("All levels", "همه سطوح")],
            ...[
              ...new Set([
                ...list.map((e) => e.level),
                ...(level ? [level] : []),
              ]),
            ].map((l) => [l, l] as [string, string]),
          ]}
        />
      </div>
      <div className="pl-actions">
        <button onClick={() => freeze(frozen ? undefined : logs)}>
          {frozen ? t("Follow", "دنبال کردن") : t("Freeze", "توقف نمایش")} ·{" "}
          {rows.length}
        </button>
        <button
          disabled={!rows.length}
          onClick={() =>
            draft(
              t(
                "Explain these log counts. Read only.",
                "این تعداد رخداد را فقط به‌صورت خواندنی تحلیل کن.",
              ) +
                "\n" +
                device +
                "\n" +
                brief,
            )
          }
        >
          {t("Draft analysis", "پیش‌نویس تحلیل")}
        </button>
      </div>
      <ol className="pl-list">
        {rows.map((e) => (
          <li key={e.key} data-level={e.level}>
            <small>
              {e.at ? new Date(e.at).toLocaleTimeString() : "—"} · {e.level} ·{" "}
              {e.topic}
            </small>
            <div dir="auto">{e.summary}</div>
          </li>
        ))}
      </ol>
      {!rows.length && (
        <small>{t("No matching events", "رخداد منطبق وجود ندارد")}</small>
      )}
    </div>
  );
}
