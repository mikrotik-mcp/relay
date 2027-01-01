import { FeedFailure } from "./pulse";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useEffect, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronDown,
  Network,
  Router,
  Search,
  X,
} from "lucide-react";
import { z } from "zod";
import type { Frame } from "../../../packages/core/pulse";
import { api, useLang } from "./ui";
import { rate } from "./traffic-plot";
import { useLiveState } from "./live-state";
import "../styles/live-clients.css";

const address = z.ipv4();
const tones = new Map([
  ["bound", "var(--rx)"],
  ["reachable", "var(--lc-mint)"],
  ["stale", "var(--tx)"],
  ["failed", "var(--lc-red)"],
  ["waiting", "var(--lc-violet)"],
]);
const tone = (status: string) => tones.get(status) ?? "var(--quiet)";

function Queue({
  revision,
  device,
  ip,
  mcp,
  paused,
}: {
  device: string;
  ip: string;
  revision: string;
  mcp: string;
  paused: boolean;
}) {
  const t = useLang();
  const [sample, setSample] = useLiveState<
    | { source: "queue" | "none"; rxBitsPerSec: number; txBitsPerSec: number }
    | "error"
    | undefined
  >(["queue", mcp, revision, device, ip], undefined);
  useEffect(() => {
    if (paused) return;
    const controller = new AbortController();
    let done = false,
      timer: ReturnType<typeof setTimeout>;
    async function read() {
      if (!document.hidden) {
        try {
          const result = await api(
            "pulse/" + mcp + "/client?" + new URLSearchParams({ device, ip }),
            undefined, "GET", controller.signal,
          );
          if (!done) setSample(result);
        } catch {
          if (!done) setSample("error");
        }
      }
      if (!done) timer = setTimeout(read, 5000);
    }
    void read();
    return () => {
      done = true;
      controller.abort();
      clearTimeout(timer);
    };
  }, [mcp, ip, device, paused]);
  return (
    <div className="lc-queue">
      <strong>
        {paused
          ? t("Queue paused", "پایش صف متوقف است")
          : t("Queue rates", "نرخ صف")}
      </strong>
      {sample === "error" ? (
        t("Unavailable", "در دسترس نیست")
      ) : !sample ? (
        !paused && t("Reading…", "در حال دریافت…")
      ) : sample.source === "none" ? (
        t("No existing queue rate", "نرخ صف موجود نیست")
      ) : (
        <span dir="ltr">
          <ArrowDownLeft /> RX {rate(sample.rxBitsPerSec)} <ArrowUpRight /> TX{" "}
          {rate(sample.txBitsPerSec)}
        </span>
      )}
    </div>
  );
}

export function LiveClients({
  revision,
  targets,
  frames,
  mcp,
  paused,
}: {
  targets: string[];
  frames: Record<string, Frame>;
  revision: string;
  mcp: string;
  paused: boolean;
}) {
  const t = useLang();
  const scope = [mcp, revision, targets];
  const [query, search] = useLiveState(["client-query", ...scope], "");
  const [status, filter] = useLiveState<string | null>(["client-status", ...scope], null);
  const [router, focus] = useLiveState(["client-router", ...scope], "");
  const [expandedClients, select] = useLiveState<[string, string][]>(["clients", mcp, revision, targets], []);
  const open = new Map(expandedClients);
  const [limit, show] = useState(50);
  const match = query.trim().toLowerCase();
  const routers = targets.map((device) => {
    const frame = frames[device + "/clients"];
    const clients =
      frame?.clients?.filter(
        (c) =>
          !match ||
          [device, c.ip, c.host].some((s) => s.toLowerCase().includes(match)),
      ) ?? [];
    return { device, frame, clients };
  });
  const rows = routers.flatMap(({ device, clients }) =>
    router && router !== device
      ? []
      : clients.map((client) => ({ ...client, device })),
  );
  const counts = new Map<string, number>();
  for (const row of rows)
    counts.set(row.status, (counts.get(row.status) ?? 0) + 1);
  // Keep the controls in place when counts change between samples.
  const parts = [...counts].sort(([a], [b]) => a.localeCompare(b));
  const visible =
    status === null ? rows : rows.filter((r) => r.status === status);
  const ready = routers.some(
    (r) => (!router || router === r.device) && r.frame?.clients,
  );
  let offset = 0;
  const stops = parts.map(([key, count]) => {
    offset += count;
    return tone(key) + " 0 " + (100 * offset) / rows.length + "%";
  });
  const filtered = query || router || status !== null;
  const label = (key: string) => key || t("Unknown", "نامشخص");
  function reset() {
    search("");
    focus("");
    filter(null);
    show(50);
  }
  return (
    <section className="lc" aria-label={t("Clients", "کلاینت‌ها")}>
      <div className="lc-side">
        <div className="lc-summary">
          <button
            className="lc-wheel"
            style={{
              background:
                stops.length > 1
                  ? "conic-gradient(" + stops.join(",") + ")"
                  : parts.length
                    ? tone(parts[0][0])
                    : "var(--track)",
            }}
            aria-label={t("Show all statuses", "نمایش همهٔ وضعیت‌ها")}
            onClick={() => filter(null)}
          >
            <span>
              <b>{ready ? rows.length : "—"}</b>
              {t("Clients", "کلاینت‌ها")}
            </span>
          </button>
          <ScrollArea className="lc-key">
            {parts.map(([key, count]) => (
              <button
                key={key}
                aria-pressed={status === key}
                onClick={() => {
                  filter(status === key ? null : key);
                  show(50);
                }}
              >
                <i style={{ background: tone(key) }} />
                <bdi>{label(key)}</bdi>
                <b>{count}</b>
              </button>
            ))}
            {!parts.length && (
              <small>
                {ready
                  ? t("No clients", "بدون کلاینت")
                  : t("No readings yet", "هنوز داده‌ای نرسیده")}
              </small>
            )}
          </ScrollArea>
        </div>
        <ScrollArea className="lc-sources">
          {routers.map(({ device, frame, clients }) => {
            const group =
              status === null
                ? clients
                : clients.filter((c) => c.status === status);
            return (
              <button
                key={device}
                aria-pressed={router === device}
                onClick={() => {
                  focus(router === device ? "" : device);
                  show(50);
                }}
              >
                <Router />
                <bdi>{device}</bdi>
                <b>{frame?.clients ? group.length : "—"}</b>
                <small>
                  {frame?.fault ? (
                    <FeedFailure frame={frame} />
                  ) : frame ? (
                    <bdi dir="ltr">
                      {new Date(frame.at).toLocaleTimeString()}
                    </bdi>
                  ) : (
                    t("Waiting for data", "منتظر داده")
                  )}
                </small>
                {!!group.length && (
                  <span className="lc-matrix" aria-hidden>
                    {group.slice(0, 60).map((c, i) => (
                      <i key={i} style={{ background: tone(c.status) }} />
                    ))}
                    {group.length > 60 && <small>+{group.length - 60}</small>}
                  </span>
                )}
              </button>
            );
          })}
        </ScrollArea>
      </div>
      <div className="lc-directory">
        <div className="lc-tools">
          <label>
            <Search />
            <input
              type="search"
              aria-label={t("Find a client", "جست‌وجوی کلاینت")}
              placeholder={t(
                "Search name, IP or router",
                "جست‌وجوی نام، IP یا روتر",
              )}
              value={query}
              onChange={(e) => {
                search(e.target.value);
                show(50);
              }}
            />
          </label>
          {filtered && (
            <button onClick={reset}>
              <X />
              {t("Clear", "پاک کردن")}
            </button>
          )}
        </div>
        <div className="lc-caption">
          <strong>
            {t("Clients", "کلاینت‌ها")} · {ready ? visible.length : "—"}
          </strong>
          {router && (
            <button onClick={() => focus("")}>
              <bdi>{router}</bdi>
              <X />
            </button>
          )}
          {status !== null && (
            <button onClick={() => filter(null)}>
              <bdi>{label(status)}</bdi>
              <X />
            </button>
          )}
          {!router && status === null && (
            <small>
              {t(
                "Select a client to read its queue",
                "برای مشاهدهٔ نرخ صف یک دستگاه انتخاب کنید",
              )}
            </small>
          )}
        </div>
        <ScrollArea className="lc-list">
          {visible.slice(0, limit).map(({ device, ip, host, status }) => {
            const expanded = !!ip && open.get(device) === ip;
            const valid = address.safeParse(ip).success;
            return (
              <div className="lc-item" key={JSON.stringify([device, ip, host])}>
                <button
                  disabled={!valid}
                  aria-expanded={expanded}
                  onClick={() => {
                    const next = new Map(open);
                    if (expanded) next.delete(device);
                    else next.set(device, ip);
                    select([...next]);
                  }}
                >
                  <span
                    className="lc-avatar"
                    aria-hidden
                    style={{ color: tone(status) }}
                  >
                    {host ? (
                      Array.from(host).slice(0, 2).join("").toUpperCase()
                    ) : (
                      <Network />
                    )}
                  </span>
                  <span className="lc-id">
                    <bdi>{host || ip || "—"}</bdi>
                    {host && ip && host !== ip && <small dir="ltr">{ip}</small>}
                  </span>
                  <bdi className="lc-router">{device}</bdi>
                  <bdi className="lc-state" style={{ color: tone(status) }}>
                    {label(status)}
                  </bdi>
                  {valid && <ChevronDown />}
                </button>
                {valid && expanded && (
                  <Queue {...{ device, ip, mcp, revision, paused }} />
                )}
              </div>
            );
          })}
          {visible.length > limit && (
            <button className="lc-more" onClick={() => show(limit + 50)}>
              {t("Show more", "نمایش بیشتر")} · {visible.length - limit}
            </button>
          )}
          {!visible.length && (
            <p role="status">
              {!ready &&
              routers.some(
                (r) => (!router || router === r.device) && r.frame?.fault,
              )
                ? t("Unavailable · retrying", "در دسترس نیست، تلاش دوباره")
                : !ready
                  ? t("Waiting for client data", "در انتظار داده‌های کلاینت‌ها")
                  : filtered
                    ? t("No matching clients", "کلاینتی با این مشخصات پیدا نشد")
                    : t("No clients reported", "کلاینتی گزارش نشده است")}
            </p>
          )}
        </ScrollArea>
      </div>
    </section>
  );
}
