import { useEffect, useState } from "react";
import { FieldSelect } from "@/components/ui/field-select";
import { api, useLang } from "./ui";
import { HistoryPlot } from "./history-plot";
import { names } from "./history";
import { metricValue } from "./metric-value";
import { units, hour, type Measure } from "../../../packages/core/history";
import {
  replayPoints,
  liveChannel,
  type Clip,
} from "../../../packages/core/pulse";
type Batch = {
  days: number;
  start: number;
  until: number;
  data: Record<string, Clip[]>;
};
export function Replay({
  mcp,
  revision,
  targets,
  draft,
  setup,
}: {
  mcp: string;
  revision: string;
  targets: string[];
  draft: (value: string) => void;
  setup: () => void;
}) {
  const t = useLang(),
    [batch, load] = useState<Batch>(),
    [err, fail] = useState(false),
    [end, set] = useState<number>(),
    [refresh, retry] = useState(0),
    [field, pick] = useState<Measure>("cpu"),
    [stamp, inspect] = useState<number>(),
    [speed, rate] = useState(1),
    [running, play] = useState(false);
  const q = new URLSearchParams({ revision });
  targets.forEach((d) => q.append("device", d));
  if (end) q.set("end", String(end));
  const url = "pulse/" + mcp + "/history?" + q;
  useEffect(() => {
    let active = true;
    fail(false);
    load(undefined);
    play(false);
    inspect(undefined);
    api(url)
      .then((data) => {
        if (active) load(data);
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [url, refresh]);
  const rows = targets.map((device) => ({
    device,
    points: replayPoints(batch?.data?.[device] ?? [], field),
  }));
  const times = [
    ...new Set(rows.flatMap((r) => r.points.map((p) => p.at))),
  ].sort((a, b) => a - b);
  const at = stamp ?? times.at(-1),
    first = times[0],
    last = times.at(-1),
    next = times.find((n) => at !== undefined && n > at);
  useEffect(() => {
    if (!running || !at) return;
    if (!next) {
      play(false);
      return;
    }
    const timer = setTimeout(
      () => inspect(next),
      Math.max(30, (next - at) / speed),
    );
    return () => clearTimeout(timer);
  }, [running, speed, at, next]);
  const now = Date.now(),
    date = (n: number) => new Date(n).toLocaleString();
  const show = (v?: number) => metricValue(v, field, t("en", "fa") === "fa");
  const move = (n?: number) => {
    inspect(n);
    play(false);
  };
  const description = rows
    .map(({ device, points }) => {
      const before = points[0],
        after = points.findLast((p) => at !== undefined && p.at <= at);
      return before && after
        ? [
            device,
            date(before.at),
            show(before.mean),
            "→",
            date(after.at),
            show(after.mean),
          ].join(" ")
        : "";
    })
    .filter(Boolean)
    .join("\n");
  if (err)
    return (
      <button onClick={() => retry(refresh + 1)}>
        {t(
          "History unavailable · Retry",
          "تاریخچه در دسترس نیست · تلاش دوباره",
        )}
      </button>
    );
  if (!batch)
    return (
      <small role="status">{t("Reading history…", "دریافت تاریخچه…")}</small>
    );
  if (!batch.days)
    return (
      <div className="pl-meter">
        <strong>{t("Recording is off", "ذخیرهٔ داده خاموش است")}</strong>
        <p>
          {t(
            "Set history days in Apps to record metrics while viewing a stream.",
            "برای ثبت شاخص‌ها هنگام مشاهدهٔ جریان زنده، تعداد روزهای تاریخچه را در برنامه‌ها تنظیم کنید.",
          )}
        </p>
        <button onClick={setup}>
          {t("Streaming settings", "تنظیمات پخش زنده")}
        </button>
      </div>
    );
  return (
    <div className="pl-meter">
      <div className="pl-line">
        <strong>
          {date(batch.start)} – {date(batch.until)}
        </strong>
        <div className="pl-actions">
          <button
            disabled={batch.start <= now - batch.days * 24 * hour}
            onClick={() => set(batch.start)}
          >
            {t("Previous hour", "ساعت قبل")}
          </button>
          <button
            disabled={!end}
            onClick={() =>
              set(end && end + hour < now ? end + hour : undefined)
            }
          >
            {t("Next hour", "ساعت بعد")}
          </button>
          <button
            onClick={() => {
              set(undefined);
              retry(refresh + 1);
            }}
          >
            {t("Latest", "آخرین")}
          </button>
        </div>
      </div>
      <div className="pl-actions">
        <FieldSelect
          label={t("Metric", "شاخص")}
          options={(Object.keys(units) as Measure[])
            .filter((f) => liveChannel(f))
            .map((f) => [f, t(...names[f])])}
          value={field}
          onChange={(v) => {
            move();
            pick(v as Measure);
          }}
        />
        <FieldSelect
          label={t("Speed", "سرعت")}
          options={[1, 5, 10, 60].map((n) => [String(n), n + "×"])}
          value={String(speed)}
          onChange={(v) => rate(Number(v))}
        />
        <button
          disabled={times.length < 2}
          onClick={() => {
            if (!next) inspect(first);
            play(!running);
          }}
        >
          {running ? t("Pause", "مکث") : t("Play", "پخش")}
        </button>
        {at && <small>{date(at)}</small>}
        <button
          disabled={!description}
          onClick={() =>
            draft(
              t(
                "Compare these recorded measurements. Do not infer missing data.",
                "این مقادیر ثبت‌شده را مقایسه کن و اطلاعات ناقص را حدس نزن.",
              ) +
                "\n" +
                field +
                "\n" +
                description,
            )
          }
        >
          {t("Compare in chat", "مقایسه در چت")}
        </button>
      </div>
      {at && last ? (
        <>
          <input
            aria-label={t("Playhead", "موقعیت پخش")}
            type="range"
            dir="ltr"
            min={0}
            max={times.length - 1}
            value={times.indexOf(at)}
            onChange={(e) => move(times[+e.target.value])}
          />
          <div className="pl-grid">
            {rows.map(({ device, points }) => {
              const index = points.findLastIndex((p) => p.at <= at);
              const current = points[index];
              return (
                <section className="nt pl-meter" key={device}>
                  <bdi>{device}</bdi>
                  {current ? (
                    <>
                      <div className="pl-line">
                        <small>{show(points[0].mean)} →</small>
                        <strong>{show(current.mean)}</strong>
                      </div>
                      <small>{date(current.at)}</small>
                    </>
                  ) : (
                    <small>—</small>
                  )}
                  {points.length > 0 && (
                    <HistoryPlot
                      points={points}
                      field={field}
                      start={first}
                      end={Math.max(first + 1, last)}
                      bySample={false}
                      index={Math.max(0, index)}
                      inspect={(i) => move(points[i].at)}
                    />
                  )}
                </section>
              );
            })}
          </div>
        </>
      ) : (
        <p>
          {t(
            "No samples here. View the relevant live tab to record observations.",
            "نمونه‌ای در این بازه نیست. برای ثبت داده تب زندهٔ مربوط را باز کنید.",
          )}
        </p>
      )}
    </div>
  );
}
