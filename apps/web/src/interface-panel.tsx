import { useUrlTab } from "./use-url-tab";
import { useLivePause, useLiveState, usePageVisible } from "./live-state";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useEffect, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Pause,
  Play,
  RefreshCw,
  Router,
  Search,
  Activity,
} from "lucide-react";
import { api, useLang } from "./ui";
import { metricValue } from "./metric-value";
import type {
  LinkReport,
  LinkRow,
} from "../../../packages/core/interface-status";
import "../styles/interface-panel.css";

type Result = { device: string; report?: LinkReport; failed?: boolean };
const reasons = {
  running: ["Running", "فعال"],
  disabled: ["Disabled in settings", "غیرفعال در تنظیمات"],
  "no-link": ["No physical link", "بدون لینک فیزیکی"],
  stopped: ["Container stopped", "کانتینر متوقف"],
  down: ["Down · cause unconfirmed", "قطع · علت نامشخص"],
} as const;

export function InterfacePanel({
  mcp,
  revision,
  tile,
}: {
  mcp: string;
  revision: string;
  tile: string;
}) {
  const t = useLang(),
    [data, set] = useLiveState<Result[]>(["interfaces", tile, mcp, revision], []),
    [busy, load] = useState(true),
    [paused, pause] = useLivePause("interfaces", tile, mcp),
    [tick, refresh] = useState(0),
    [filter, select] = useLiveState(["interfaces-filter", tile, mcp, revision], ""),
    [status, restrict] = useUrlTab("all", ["all", "inactive"], "interfaces"),
    [query, search] = useLiveState(["interfaces-query", tile, mcp, revision], ""),
    [error, fail] = useState(false);
  const onlyDown = status === "inactive";
  const hidden = !usePageVisible();
  useEffect(() => {
    if (paused || hidden) {
      load(false);
      return;
    }
    const controller = new AbortController();
    let active = true,
      timer: number;
    async function poll() {
      load(true);
      try {
        const config = await api("metrics/" + mcp, undefined, "GET", controller.signal);
        if (!active) return;
        if (config.revision !== revision) throw Error("stale");
        fail(false);
        const devices: string[] = config.devices;
        select((prev) => (devices.includes(prev) ? prev : ""));
        set((prev) =>
          devices.map(
            (device) => prev.find((p) => p.device === device) ?? { device },
          ),
        );
        const queue = devices.slice();
        async function worker() {
          while (active && queue.length) {
            const device = queue.shift()!;
            let unavailable = false;
            const report: LinkReport | undefined = await api(
              "studio/interfaces",
              { mcp, revision, device },
              "POST",
              controller.signal,
            ).catch((error) => {
              unavailable = error instanceof Error && error.message === "503";
            });
            if (active)
              set((prev) =>
                prev.map((p) =>
                  p.device !== device
                    ? p
                    : report
                      ? { device, report }
                      : {
                          device,
                          failed: true,
                          report: unavailable ? p.report : undefined,
                        },
                ),
              );
          }
        }
        await Promise.all(devices.slice(0, 3).map(worker));
      } catch {
        if (active) {
          fail(true);
          set([]);
        }
      } finally {
        if (active) {
          load(false);
          timer = window.setTimeout(poll, 30000);
        }
      }
    }
    void poll();
    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [mcp, revision, tick, paused, hidden]);
  const chosen = data.filter((p) => !filter || p.device === filter);
  const rows = chosen.flatMap(
    ({ device, report }) =>
      report?.rows.map((row) => ({ ...row, device })) ?? [],
  );
  const missing = data.reduce(
    (n, p) => n + (p.report ? p.report.total - p.report.rows.length : 0),
    0,
  );
  const partial =
    data.some((p) => p.failed || p.report?.rows.some((r) => r.rx == null)) ||
    missing > 0;
  const down = rows.filter((r) => !r.running).length;
  const reason = (r: LinkRow) => t(reasons[r.reason][0], reasons[r.reason][1]);
  const shown = rows
    .filter(
      (r) =>
        (!onlyDown || !r.running) &&
        [r.name, r.type, r.device, r.container, reason(r)]
          .join(" ")
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    )
    .sort((a, b) => Number(a.running) - Number(b.running));
  const toggle = () => pause(!paused);
  return (
    <section className="if-panel" dir={t("ltr", "rtl")}>
      <header>
        <span
          className="if-signal"
          data-active={!paused && !hidden && !partial && !error}
        >
          <Activity size={16} />
          {paused || hidden
            ? t("Paused", "متوقف")
            : busy
              ? t("Reading…", "در حال خواندن…")
              : error
                ? t("Unavailable", "ناموجود")
                : partial
                  ? t("Partial", "ناقص")
                  : t("Live", "زنده")}
        </span>
        <small>{t("Read only · 30s", "فقط خواندنی · ۳۰ ثانیه")}</small>
        <button
          onClick={toggle}
          aria-label={paused ? t("Resume", "ادامه") : t("Pause", "مکث")}
        >
          {paused ? <Play /> : <Pause />}
        </button>
        <button
          onClick={() => refresh(tick + 1)}
          disabled={busy || paused}
          aria-label={t("Refresh interfaces", "تازه‌سازی رابط‌ها")}
        >
          <RefreshCw className={busy ? "if-spin" : ""} />
        </button>
      </header>
      {error && (
        <p role="alert">
          {t(
            "Connection unavailable or changed. Check the widget source.",
            "اتصال در دسترس نیست یا تغییر کرده است. منبع ابزارک را بررسی کنید.",
          )}
        </p>
      )}
      <ScrollArea axis="both" className="if-devices-area"><div className="if-devices">
        {data.map(({ device, report, failed }) => {
          const ports = report?.rows ?? [],
            up = ports.filter((r) => r.running).length;
          return (
            <button
              key={device}
              aria-pressed={filter === device}
              onClick={() => select(filter === device ? "" : device)}
            >
              <strong>
                <Router size={16} />
                <bdi>{device}</bdi>
                {report && (
                  <b dir="ltr">
                    {up} / {report.total}
                  </b>
                )}
              </strong>
              <span className="if-strip" dir="ltr">
                {ports.map((r) => (
                  <i
                    key={r.name}
                    data-status={r.reason}
                    title={r.name + " · " + reason(r)}
                  />
                ))}
              </span>
              <small>
                {report ? (
                  <>
                    {failed ? t("Read failed · Last update", "خطا در خواندن · آخرین دریافت")
                      : <>{t("Running", "فعال")} · {ports.length - up} {t("down", "قطع")}</>}{" "}
                    <time dir="ltr">
                      {new Date(report.at).toLocaleTimeString("en-GB")}
                    </time>
                  </>
                ) : failed ? (
                  t("Read failed", "خطا در خواندن")
                ) : (
                  t("Reading…", "در حال خواندن…")
                )}
              </small>
            </button>
          );
        })}
      </div></ScrollArea>
      {partial && (
        <small role="status">
          {t(
            "Incomplete data · A dash means no reading.",
            "دادهٔ ناقص · خط تیره یعنی مقدار دریافت نشده است.",
          )}{" "}
          {missing > 0 && missing + " " + t("unidentified", "بدون شناسه")}
        </small>
      )}
      <div className="if-filters">
        <button aria-pressed={!onlyDown} onClick={() => restrict("all")}>
          {t("All", "همه")} <b>{rows.length}</b>
        </button>
        <button aria-pressed={onlyDown} onClick={() => restrict("inactive")}>
          {t("Inactive", "غیرفعال")} <b>{down}</b>
        </button>
        {filter && (
          <button onClick={() => select("")}>
            {t("All routers", "همهٔ روترها")} ×
          </button>
        )}
        <label>
          <Search size={15} />
          <input
            aria-label={t("Search interfaces", "جست‌وجوی رابط‌ها")}
            placeholder={t("Find an interface…", "جست‌وجوی رابط…")}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
      </div>
      <ScrollArea axis="both"
        className="if-scroller"
        tabIndex={0}
        role="region"
        aria-label={t("Interface list", "فهرست رابط‌ها")}
      >
        <table>
          <thead>
            <tr>
              <th>{t("Interface", "رابط")}</th>
              <th>{t("Router", "روتر")}</th>
              <th>{t("Status & cause", "وضعیت و علت")}</th>
              <th>
                <ArrowDownLeft /> RX
              </th>
              <th>
                <ArrowUpRight /> TX
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr
                key={JSON.stringify([r.device, r.name])}
                data-status={r.reason}
              >
                <td>
                  <bdi>{r.name}</bdi>
                  <small dir="ltr">{r.type}</small>
                </td>
                <td>
                  <bdi>{r.device}</bdi>
                </td>
                <td>
                  <span>{reason(r)}</span>
                  {r.container && <small dir="ltr">{r.container}</small>}
                </td>
                <td dir="ltr">{metricValue(r.rx, "rx")}</td>
                <td dir="ltr">{metricValue(r.tx, "tx")}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!shown.length && !error && (
          <p role="status">
            {busy
              ? t("Reading interfaces…", "در حال خواندن رابط‌ها…")
              : !data.length
                ? t("No routers", "روتری وجود ندارد")
                : !rows.length
                  ? t("No readings available", "داده‌ای در دسترس نیست")
                  : t("No matching interfaces", "رابطی با این مشخصات نیست")}
          </p>
        )}
      </ScrollArea>
    </section>
  );
}
