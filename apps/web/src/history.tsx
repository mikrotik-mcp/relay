import { FieldCheckbox } from "@/components/ui/field-checkbox";
import { useEffect, useState } from "react";
import { Activity, Router, Download, RefreshCw, Clock3 } from "lucide-react";
import { FieldSelect } from "@/components/ui/field-select";
import { api, Button, useLang, download } from "./ui";
import {
  units,
  trend,
  hour,
  type Measure,
  type Sample,
  type Point,
} from "../../../packages/core/history";
import { metricValue } from "./metric-value";
import "../styles/history.css";
import MapPanel from "./twin";
import Signals from "./signals";
import type { Provider } from "./provider-choice";

type Config = {
  revision: string;
  devices: string[];
  minutes: number;
  selected: string[];
  stopped: boolean;
};
export type Series = {
  start: number;
  end: number;
  points: Point[];
  latest?: Sample;
  count: number;
  failed: number;
  ports: string[];
};
export const names: Record<Measure, [string, string]> = {
  cpu: ["CPU", "پردازنده"],
  memory: ["Memory", "حافظه"],
  uptime: ["Uptime", "زمان روشن بودن"],
  rx: ["Receive", "دریافت"],
  tx: ["Transmit", "ارسال"],
  interfaces: ["Interfaces", "رابط‌ها"],
  portsUp: ["Running interfaces", "رابط‌های فعال"],
  peers: ["WireGuard peers", "همتاهای وایرگارد"],
  recent: ["Recent handshakes", "اتصال‌های اخیر"],
  unknown: ["Unknown handshakes", "اتصال‌های نامشخص"],
  disabled: ["Disabled peers", "همتاهای غیرفعال"],
  ppp: ["PPP sessions", "نشست‌های PPP"],
  ipsec: ["IPsec sessions", "نشست‌های IPsec"],
  routes4: ["Active IPv4 routes", "مسیرهای فعال IPv4"],
  routes6: ["Active IPv6 routes", "مسیرهای فعال IPv6"],
};
export function Trace({ series, field }: { series: Series; field: Measure }) {
  const t = useLang(),
    fa = t("en", "fa") === "fa";
  const { points, count, failed, latest } = series;
  const [fit, zoom] = useState(true);
  const start = fit && points.length > 1 ? points[0].at : series.start;
  const end =
    fit && points.length > 1 ? points[points.length - 1].at : series.end;
  const [stamp, select] = useState<number>();
  const current = points.find((p) => p.at === stamp) ?? points.at(-1);
  const show = (v?: number) => metricValue(v, field, fa);
  const date = (at: number) =>
    new Date(at).toLocaleString(fa ? "fa-IR" : "en-GB", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  const high = Math.max(
    1,
    ...points.map((p) => p.max),
    units[field] === "%" ? 100 : 0,
  );
  const x = (p: Point) => 8 + ((p.at - start) / (end - start)) * 784,
    y = (v: number) => 204 - (v / high) * 192;
  const gap = Math.max(hour * 1.1, (end - start) / 120);
  const path = points
    .map(
      (p, i) =>
        (i && p.at - points[i - 1].at < gap ? "L" : "M") +
        x(p) +
        " " +
        y(p.mean),
    )
    .join(" ");
  return (
    <section className="nt-trace">
      <div className="nt-row">
        <div>
          <small>
            {t(...names[field])} ·{" "}
            {current && current.count > 1
              ? t("Bin average", "میانگین این بخش")
              : current && current !== points.at(-1)
                ? t("Selected sample", "نمونهٔ انتخابی")
                : t("Latest value", "آخرین مقدار")}
          </small>
          <h2>
            <bdi dir="ltr">{show(current?.mean)}</bdi>
          </h2>
        </div>
        <div>
          <small>
            {t("Samples", "نمونه‌ها")} · {count}
          </small>
          <div>
            {t("With errors", "دارای خطا")} · {failed}
          </div>
        </div>
        {points.length > 1 && (
          <Button aria-pressed={fit} onClick={() => zoom(!fit)}>
            {t("Fit samples", "بزرگ‌نمایی نمونه‌ها")}
          </Button>
        )}
        <Button
          disabled={!points.length}
          onClick={() =>
            download(
              field + ".csv",
              "time_utc,count,min,mean,max\n" +
                points
                  .map((p) =>
                    [
                      new Date(p.at).toISOString(),
                      p.count,
                      p.min,
                      p.mean,
                      p.max,
                    ].join(","),
                  )
                  .join("\n"),
            )
          }
        >
          <Download size={15} />
          CSV
        </Button>
      </div>
      {current ? (
        <>
          <div className="nt-plot" dir="ltr">
            <svg
              viewBox="0 0 800 216"
              preserveAspectRatio="none"
              aria-hidden="true"
              onPointerMove={(e) => {
                const r = e.currentTarget.getBoundingClientRect(),
                  at = ((e.clientX - r.left) * 800) / r.width;
                select(
                  points.reduce((best, p) =>
                    Math.abs(x(p) - at) < Math.abs(x(best) - at) ? p : best,
                  ).at,
                );
              }}
            >
              {[0, 1, 2, 3, 4].map((i) => (
                <path
                  key={i}
                  d={"M8 " + (12 + i * 48) + " h784"}
                  stroke="var(--edge)"
                  strokeDasharray="4 4"
                />
              ))}
              <path
                d={path}
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
              />
              {points.map((p) => (
                <g key={p.at}>
                  <path
                    d={"M" + x(p) + " " + y(p.min) + "V" + y(p.max)}
                    stroke="currentColor"
                    strokeWidth="4"
                    opacity=".55"
                  />
                  <circle cx={x(p)} cy={y(p.mean)} r="2" fill="currentColor" />
                </g>
              ))}
              <path
                d={"M" + x(current) + " 6V210"}
                stroke="currentColor"
                strokeDasharray="3 4"
              />
              <circle
                cx={x(current)}
                cy={y(current.mean)}
                r="6"
                fill="var(--surface)"
                stroke="currentColor"
                strokeWidth="3"
              />
            </svg>
            <input
              type="range"
              aria-label={t("Inspect sample", "بررسی نمونه")}
              aria-valuetext={date(current.at) + " " + show(current.mean)}
              min={0}
              max={points.length - 1}
              value={points.indexOf(current)}
              onChange={(e) => select(points[+e.target.value]?.at)}
            />
            <div className="nt-row">
              <small>{date(start)}</small>
              <small>{date(end)}</small>
            </div>
          </div>
          <div className="nt-detail">
            <time>
              <Clock3 size={14} />
              {date(current.at)}
            </time>
            <span>
              {t("Min", "کمینه")} <bdi>{show(current.min)}</bdi>
            </span>
            <span>
              {t("Max", "بیشینه")} <bdi>{show(current.max)}</bdi>
            </span>
            <span dir="ltr">× {current.count}</span>
          </div>
        </>
      ) : (
        <p className="nt-empty">
          {count
            ? t(
                "No measurement for this metric",
                "این شاخص اندازه‌گیری نشده است",
              )
            : t(
                "No samples in this interval",
                "در این بازه نمونه‌ای ثبت نشده است",
              )}
        </p>
      )}
      {latest && (
        <footer>
          {t("Last sample", "آخرین نمونه")} · {date(latest.at)}{" "}
          {points.length > 0 && points.at(-1)!.at < latest.at && (
            <div role="status">
              {t(
                "Metric missing from the last sample. Showing earlier readings.",
                "آخرین نمونه این شاخص را ندارد. مقادیر مربوط به نمونه‌های قبلی است.",
              )}
            </div>
          )}
          {latest.errors.length > 0 && (
            <div role="status">
              {t("Unavailable", "ناموجود")} ·{" "}
              <bdi>{latest.errors.join(", ")}</bdi>
            </div>
          )}
        </footer>
      )}
    </section>
  );
}

export default function Network({
  mcp,
  role,
  providers,
  initial,
}: {
  mcp: string;
  providers: Provider[];
  role: string;
  initial: string;
}) {
  const t = useLang(),
    base = "metrics/" + mcp;
  const [config, configure] = useState<Config>(),
    [device, pick] = useState(initial),
    [field, choose] = useState<Measure>("cpu"),
    [hours, range] = useState(24),
    [port, onPort] = useState("");
  const [series, show] = useState<Series>(),
    [error, fail] = useState(""),
    [busy, lock] = useState(false),
    [version, reload] = useState(0);
  const [minutes, setMinutes] = useState(0),
    [selected, setSelected] = useState<string[]>([]);
  const [view, setView] = useState("history");
  useEffect(() => {
    let active = true;
    api(base)
      .then((c: Config) => {
        if (active) {
          configure(c);
          pick((prev) =>
            c.devices.includes(prev) ? prev : (c.devices[0] ?? ""),
          );
          setMinutes(c.minutes);
          setSelected(c.selected);
        }
      })
      .catch(() => {
        if (active) fail("load");
      });
    return () => {
      active = false;
    };
  }, [base]);
  const revision = config?.revision;
  const query =
    base +
    "/series?" +
    new URLSearchParams({
      device,
      field,
      hours: String(hours),
      revision: revision ?? "",
      port,
    });
  useEffect(() => {
    if (!revision || !device) return;
    let active = true;
    show(undefined);
    api(query)
      .then((s) => {
        if (active) show(s);
      })
      .catch(() => {
        if (active) fail("load");
      });
    return () => {
      active = false;
    };
  }, [query, version, revision, device]);
  useEffect(() => {
    if (!config?.minutes) return;
    const timer = setInterval(() => {
      if (!document.hidden) reload((v) => v + 1);
    }, 60000);
    return () => clearInterval(timer);
  }, [config?.minutes]);
  async function sample() {
    lock(true);
    fail("");
    try {
      await api(base + "/sample", { device, revision });
    } catch (e) {
      fail(e instanceof Error && e.message === "409" ? "busy" : "load");
    } finally {
      lock(false);
      reload((v) => v + 1);
    }
  }
  async function save() {
    lock(true);
    fail("");
    try {
      await api(
        base + "/watch",
        { minutes, devices: selected, revision },
        "PUT",
      );
      configure(await api(base));
      fail("ok");
    } catch {
      fail("load");
    } finally {
      lock(false);
    }
  }
  const traffic = field === "rx" || field === "tx";
  return (
    <div className="nt">
      <div className="nt-row">
        <div>
          <h1>
            {view === "replay"
              ? t("Network replay", "بازپخش شبکه")
              : view === "health"
                ? t("Health & alerts", "سلامت و هشدارها")
                : view === "map"
                  ? t("Network map", "نقشهٔ شبکه")
                  : t("Network history", "تاریخچهٔ شبکه")}
          </h1>
          <small>
            {t(
              "Read only · 30 days of history",
              "فقط خواندنی · نگهداری ۳۰ روزه",
            )}
          </small>
        </div>
        <Button
          disabled={busy}
          onClick={() => {
            fail("");
            if (config) reload((v) => v + 1);
            else location.reload();
          }}
          aria-label={t("Refresh history", "تازه‌سازی تاریخچه")}
        >
          <RefreshCw size={15} />
        </Button>
        {view !== "replay" && role !== "viewer" && (
          <Button disabled={busy || !device || !config} onClick={sample}>
            <Activity size={16} />
            {busy
              ? t("Working…", "در حال اجرا…")
              : t("Sample now", "نمونه‌گیری")}
          </Button>
        )}
      </div>
      {error && (
        <p role="status">
          {error === "ok"
            ? t("Schedule saved", "برنامه ذخیره شد")
            : error === "busy"
              ? t(
                  "Sample in progress or taken in the last 20 seconds",
                  "نمونه‌برداری در حال اجراست یا کمتر از ۲۰ ثانیه گذشته",
                )
              : t(
                  "Request failed. Refresh to reload access.",
                  "درخواست ناموفق بود. صفحه را دوباره بارگیری کنید.",
                )}
        </p>
      )}
      {config && !config.devices.length && (
        <p>{t("No routers on this connection", "این اتصال روتر ندارد")}</p>
      )}
      {config && device && (
        <>
          <nav className="nt-range nt-nav">
            <button
              aria-pressed={view === "history"}
              onClick={() => setView("history")}
            >
              {t("History", "تاریخچه")}
            </button>
            <button
              aria-pressed={view === "map"}
              onClick={() => setView("map")}
            >
              {t("Network map", "نقشهٔ شبکه")}
            </button>
            <button
              aria-pressed={view === "health"}
              onClick={() => setView("health")}
            >
              {t("Health & alerts", "سلامت و هشدارها")}
            </button>
            <button
              aria-pressed={view === "replay"}
              onClick={() => setView("replay")}
            >
              {t("Replay", "بازپخش")}
            </button>
          </nav>
          {view === "replay" ? (
            <Replay
              key={[base, config.revision, device, version].join("/")}
              {...{ base, device, version }}
              revision={config.revision}
              devices={config.devices}
              pick={(d) => {
                pick(d);
                onPort("");
              }}
              inspect={(name) => {
                choose("rx");
                onPort(name);
                setView("history");
              }}
            />
          ) : view === "health" ? (
            <Signals
              {...{ base, device, pick, version, providers }}
              revision={config.revision}
              readonly={role === "viewer"}
              inspect={(key) => {
                choose(key);
                onPort("");
                setView("history");
              }}
            />
          ) : view === "map" ? (
            <MapPanel
              base={base}
              revision={config.revision}
              version={version}
              device={device}
              pick={pick}
              readonly={role === "viewer"}
              inspect={(name) => {
                choose("rx");
                onPort(name);
                setView("history");
              }}
            />
          ) : (
            <>
              <div className="nt-filters">
                <FieldSelect
                  label={t("Router", "روتر")}
                  value={device}
                  options={config.devices.map((d) => [d, d])}
                  onChange={(v) => {
                    pick(v);
                    onPort("");
                  }}
                />
                <FieldSelect
                  label={t("Metric", "شاخص")}
                  value={field}
                  options={Object.entries(names).map(([v, label]) => [
                    v,
                    t(...label),
                  ])}
                  onChange={(v) => {
                    choose(v as Measure);
                    onPort("");
                  }}
                />
                {traffic && (
                  <FieldSelect
                    label={t("Interface", "رابط")}
                    value={port}
                    options={[
                      ["", t("All interfaces", "همهٔ رابط‌ها")],
                      ...[...new Set([port, ...(series?.ports ?? [])])]
                        .filter(Boolean)
                        .map((v): [string, string] => [v, v]),
                    ]}
                    onChange={onPort}
                  />
                )}
                <div className="nt-range" dir="ltr">
                  {[1, 24, 168, 720].map((n, i) => (
                    <button
                      key={n}
                      aria-pressed={hours === n}
                      onClick={() => range(n)}
                    >
                      {["1h", "24h", "7d", "30d"][i]}
                    </button>
                  ))}
                </div>
              </div>
              {traffic && !port && (
                <small>
                  {t(
                    "Interface totals may count both tunnel and transport traffic.",
                    "مجموع رابط‌ها ممکن است ترافیک تونل و مسیر زیرین را هم‌زمان بشمارد.",
                  )}
                </small>
              )}
              {series ? (
                <Trace key={query} series={series} field={field} />
              ) : (
                !error && (
                  <p role="status">{t("Loading…", "در حال بارگیری…")}</p>
                )
              )}
            </>
          )}
          <details className="nt-watch">
            <summary>
              {t("Automatic sampling", "نمونه‌برداری خودکار")} ·{" "}
              {config.stopped
                ? t("Stopped", "متوقف")
                : config.minutes
                  ? config.minutes + " min · " + config.selected.length
                  : t("Off", "خاموش")}
            </summary>
            <div className="nt-row">
              <FieldSelect
                disabled={role !== "admin" || busy}
                label={t("Interval", "فاصله")}
                value={String(minutes)}
                onChange={(v) => setMinutes(+v)}
                options={[
                  ["0", t("Off", "خاموش")],
                  ["5", "5 min"],
                  ["15", "15 min"],
                  ["60", "60 min"],
                ]}
              />
              {config.devices.map((d) => (
                <FieldCheckbox
                  key={d}
                  variant="card"
                  icon={Router}
                  label={d}
                  checked={selected.includes(d)}
                  disabled={
                    role !== "admin" ||
                    busy ||
                    (!selected.includes(d) && selected.length >= 8)
                  }
                  onChange={(e) =>
                    setSelected(
                      e.target.checked
                        ? [...selected, d]
                        : selected.filter((v) => v !== d),
                    )
                  }
                />
              ))}
              {role === "admin" && (
                <Button
                  disabled={busy || (!!minutes && !selected.length)}
                  onClick={save}
                >
                  {t("Save schedule", "ذخیرهٔ برنامه")}
                </Button>
              )}
            </div>
          </details>
        </>
      )}
    </div>
  );
}

function Replay({
  devices,
  ...props
}: Omit<React.ComponentProps<typeof MapPanel>, "readonly" | "until"> & {
  devices: string[];
}) {
  const t = useLang(),
    fa = t("en", "fa") === "fa";
  const { device, revision, base, pick } = props;
  const [hours, windowSize] = useState("24"),
    [frames, load] = useState<Sample[]>(),
    [cursor, seek] = useState(0),
    [speed, rate] = useState("1"),
    [playing, play] = useState(false),
    [pin, save] = useState<Sample>(),
    [field, choose] = useState<Measure>("cpu"),
    [older, more] = useState<number>(),
    [before, page] = useState<number>(),
    [error, fail] = useState(false);
  const length = frames?.length ?? 0;
  useEffect(() => {
    let active = true;
    play(false);
    load(undefined);
    fail(false);
    more(undefined);
    const query = new URLSearchParams({ device, revision, hours });
    if (before) query.set("before", String(before));
    api(base + "/frames?" + query)
      .then((r: { frames: Sample[]; older?: number }) => {
        if (active) {
          load(r.frames);
          seek(Math.max(0, r.frames.length - 1));
          more(r.older);
          save((prev) => prev ?? r.frames[0]);
        }
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [device, revision, hours, before, base]);
  useEffect(() => {
    if (!playing) return;
    if (cursor >= length - 1) {
      play(false);
      return;
    }
    const timer = setTimeout(() => seek(cursor + 1), 1800 / Number(speed));
    return () => clearTimeout(timer);
  }, [playing, speed, cursor, length]);
  const current = frames?.[cursor];
  const stamp = (s: Sample) =>
    new Date(s.at).toLocaleString(fa ? "fa-IR" : "en-GB");
  function move(n: number) {
    play(false);
    seek(n);
  }
  const visible = frames?.slice(0, cursor + 1) ?? [];
  return (
    <>
      <div className="nt-filters">
        <FieldSelect
          label={t("Replay router", "روتر بازپخش")}
          options={devices.map((d) => [d, d])}
          value={device}
          onChange={pick}
        />
        <FieldSelect
          label={t("Time window", "بازهٔ زمانی")}
          options={[
            ["1", "1h"],
            ["24", "24h"],
            ["168", "7d"],
            ["720", "30d"],
          ]}
          value={hours}
          onChange={(n) => {
            page(undefined);
            save(undefined);
            windowSize(n);
          }}
        />
        <FieldSelect
          label={t("Playback speed", "سرعت پخش")}
          options={["0.5", "1", "2", "4"].map((v) => [v, v + "×"])}
          value={speed}
          onChange={rate}
        />
        {older && (
          <Button onClick={() => page(older)}>
            {t("Earlier", "قدیمی‌تر")}
          </Button>
        )}
        {before && (
          <Button onClick={() => page(undefined)}>
            {t("Latest", "جدیدترین")}
          </Button>
        )}
      </div>
      {!current || !frames || !pin ? (
        <p role="status">
          {error
            ? t("Replay unavailable", "بازپخش در دسترس نیست")
            : frames
              ? t("No samples in this window", "نمونه‌ای در این بازه ثبت نشده")
              : t("Loading…", "در حال بارگیری…")}
        </p>
      ) : (
        <>
          <section className="nt-watch">
            <div className="nt-detail">
              <time dateTime={new Date(current.at).toISOString()}>
                <Clock3 size={15} />
                {stamp(current)}
              </time>
              <b dir="ltr">
                {cursor + 1} / {length}
              </b>
              {current.errors.length > 0 && (
                <small>
                  {t("Missing", "دادهٔ ناموجود")} · {current.errors.join(", ")}
                </small>
              )}
            </div>
            <input
              type="range"
              dir="ltr"
              style={{ width: "100%", accentColor: "var(--accent)" }}
              min={0}
              max={length - 1}
              aria-label={t("Recorded frame", "لحظهٔ ثبت")}
              aria-valuetext={stamp(current)}
              value={cursor}
              onChange={(e) => move(Number(e.currentTarget.value))}
            />
            <div className="nt-filters">
              <Button disabled={!cursor} onClick={() => move(cursor - 1)}>
                {t("Previous", "قبلی")}
              </Button>
              <Button
                disabled={length < 2}
                onClick={() => {
                  if (!playing && cursor === length - 1) seek(0);
                  play(!playing);
                }}
              >
                {playing ? t("Pause", "مکث") : t("Play", "پخش")}
              </Button>
              <Button
                disabled={cursor === length - 1}
                onClick={() => move(cursor + 1)}
              >
                {t("Next", "بعدی")}
              </Button>
              <Button
                onClick={() => {
                  save(current);
                  play(false);
                }}
              >
                {t("Pin baseline", "ثبت مبنای مقایسه")}
              </Button>
              <FieldSelect
                label={t("Replay metric", "شاخص بازپخش")}
                options={Object.entries(names).map(([v, label]) => [
                  v,
                  t(...label),
                ])}
                value={field}
                onChange={(v) => choose(v as Measure)}
              />
            </div>
            <small>
              {t(
                "One step per recorded sample. Gaps are not interpolated.",
                "هر گام یک نمونهٔ ثبت‌شده است. فاصله‌های زمانی با دادهٔ تخمینی پر نمی‌شوند.",
              )}
            </small>
          </section>
          <div className="nt-row">
            <b>
              {t(...names[field])} · {t("At frame", "در این لحظه")}
            </b>
            <output dir="ltr">
              {metricValue(current.values[field], field, fa)}
            </output>
          </div>
          <Trace
            key={current.id + field}
            field={field}
            series={{
              start: Math.min(frames[0].at, current.at - 1),
              end: current.at,
              count: visible.length,
              failed: visible.filter((s) => s.errors.length).length,
              latest: current,
              ports: [],
              points: trend(visible, field, frames[0].at, current.at),
            }}
          />
          <MapPanel {...props} readonly until={current.at} />
          <div className="nt-table" dir="ltr">
            <table>
              <thead>
                <tr>
                  <th>{device}</th>
                  <th>
                    {t("Baseline", "مبنا")} · {stamp(pin)}
                  </th>
                  <th>{stamp(current)}</th>
                  <th>Δ</th>
                </tr>
              </thead>
              <tbody>
                {(Object.keys(names) as Measure[]).map((k) => {
                  const a = pin.values[k],
                    b = current.values[k],
                    diff =
                      a === undefined || b === undefined ? undefined : b - a;
                  return (
                    <tr key={k} data-current={field === k}>
                      <td>
                        <button onClick={() => choose(k)}>
                          {t(...names[k])}
                        </button>
                      </td>
                      <td>{metricValue(a, k, fa)}</td>
                      <td>{metricValue(b, k, fa)}</td>
                      <td>
                        {diff === undefined
                          ? "—"
                          : (diff > 0 ? "+" : diff < 0 ? "−" : "") +
                            (units[k] === "%"
                              ? +Math.abs(diff).toFixed(2) + " pp"
                              : metricValue(Math.abs(diff), k, fa))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
