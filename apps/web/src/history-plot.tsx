import { useEffect, useId, useRef, useState } from "react";
import {
  hour,
  units,
  type Measure,
  type Point,
} from "../../../packages/core/history";
import { metricValue } from "./metric-value";
import { useLang } from "./ui";

// Round the scale outwards. Constant series still need a non-zero span.
function scale(points: Point[], field: Measure) {
  const low = Math.min(...points.map((p) => p.min));
  const high = Math.max(...points.map((p) => p.max));
  const percent = units[field] === "%";
  const step = Math.max(
    1,
    10 ** Math.floor(Math.log10(Math.max(high - low, 1))),
  );
  const pad = Math.max((high - low) * 0.13, step / 2, percent ? 4 : 1);
  const min = Math.max(0, Math.floor((low - pad) / step) * step);
  const max = Math.min(
    percent && high <= 100 ? 100 : Infinity,
    Math.ceil((high + pad) / step) * step,
  );
  return { min, max };
}

function gapLabel(ms: number, fa: boolean) {
  const total = Math.round(ms / 60000);
  const h = Math.floor(total / 60),
    m = total % 60;
  return fa
    ? h + " ساعت" + (m ? " و " + m + " دقیقه" : "")
    : h + "h" + (m ? " " + m + "m" : "");
}

export function HistoryPlot({
  points,
  field,
  start,
  end,
  bySample,
  index,
  inspect,
}: {
  points: Point[];
  field: Measure;
  start: number;
  end: number;
  bySample: boolean;
  index: number;
  inspect: (index: number) => void;
}) {
  const t = useLang(),
    fa = t("en", "fa") === "fa";
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const [{ width, height }, resize] = useState({ width: 720, height: 240 });
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width && height) resize({ width, height });
    });
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);
  const { min, max } = scale(points, field);
  const current = points[index];
  const format = (value: number) => metricValue(value, field, fa);
  const steps = height < 185 || max - min < 4 ? 2 : 4;
  const labels = Array.from(
    { length: steps + 1 },
    (_, i) => min + ((max - min) * i) / steps,
  );
  const durationUnit =
    max - min >= 86400
      ? 86400
      : max - min >= 3600
        ? 3600
        : max - min >= 60
          ? 60
          : 1;
  const axis = labels.map((v) =>
    field === "uptime"
      ? +(v / durationUnit).toFixed(2) +
        ({ 86400: "d", 3600: "h", 60: "m", 1: "s" } as const)[durationUnit]
      : format(v),
  );
  const left = Math.min(
    width * 0.35,
    Math.max(...axis.map((label) => label.length)) * 6.8 + 14,
  );
  const right = Math.max(left + 1, width - 11);
  const bottom = height - 28,
    top = 14;
  const y = (v: number) => bottom - ((bottom - top) * (v - min)) / (max - min);
  const xs = points.map(
    (p, i) =>
      left +
      (right - left) *
        (bySample
          ? i / (points.length - 1)
          : (p.at - start) / Math.max(1, end - start)),
  );
  const x = xs[index];
  const gap = Math.max(
    hour * 1.1,
    (points[points.length - 1].at - points[0].at) / 120,
  );
  const segments: { first: number; d: string }[] = [];
  const gaps = [];
  for (const [i, p] of points.entries()) {
    const delta = i ? p.at - points[i - 1].at : 0;
    if (i === 0 || delta >= gap) {
      segments.push({ first: xs[i], d: "" });
      if (i) {
        const band = Math.max(1, (xs[i] - xs[i - 1]) * 0.68);
        const duration = gapLabel(delta, fa);
        gaps.push({
          mid: (xs[i] + xs[i - 1]) / 2,
          band,
          duration,
          delta,
          fits: band > duration.length * 6 + 12,
        });
      }
    }
    const segment = segments[segments.length - 1];
    segment.d += (segment.d ? "L" : "M") + xs[i] + " " + y(p.mean);
  }
  const clock = new Intl.DateTimeFormat(fa ? "fa-IR" : "en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const stamp = new Intl.DateTimeFormat(fa ? "fa-IR" : "en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
  const capacity = Math.max(2, Math.floor((right - left) / 145) + 1);
  const ticks = bySample
    ? Math.floor(
        (points.length - 1) / Math.ceil((points.length - 1) / (capacity - 1)),
      ) + 1
    : capacity;
  const selected = clock.format(current.at);
  function pointAt(clientX: number) {
    const bounds = box.current!.getBoundingClientRect();
    const pos = ((clientX - bounds.left) * width) / bounds.width;
    return xs.reduce(
      (best, value, i) =>
        Math.abs(pos - value) < Math.abs(pos - xs[best]) ? i : best,
      0,
    );
  }
  return (
    <div className="nt-plot nodrag nopan" dir="ltr">
      <div
        ref={box}
        className="nt-graph"
        data-axis={bySample ? "samples" : "time"}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          inspect(pointAt(e.clientX));
        }}
        onPointerMove={(e) => {
          if (
            e.isPrimary &&
            (e.pointerType === "mouse" ||
              e.currentTarget.hasPointerCapture(e.pointerId))
          )
            inspect(pointAt(e.clientX));
        }}
      >
        <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
          <defs>
            <linearGradient id={id + "-wash"} x1="0" x2="0" y1="0" y2="1">
              <stop stopColor="currentColor" stopOpacity=".33" />
              <stop offset="1" stopColor="currentColor" stopOpacity=".015" />
            </linearGradient>
            <pattern
              id={id + "-hatch"}
              patternUnits="userSpaceOnUse"
              width="7"
              height="7"
            >
              <path
                d="M-1 1L1 -1M0 7L7 0M6 8L8 6"
                stroke="var(--sub)"
                opacity=".18"
              />
            </pattern>
          </defs>
          {labels.map((v, i) => (
            <g key={i}>
              <path
                d={`M${left} ${y(v)} H${right}`}
                stroke="var(--sub)"
                strokeOpacity=".22"
                strokeDasharray={i ? "3 5" : "none"}
              />
              <text textAnchor="end" x={left - 10} y={y(v) + 4}>
                {axis[i]}
              </text>
            </g>
          ))}
          {gaps.map(({ mid, band, duration, fits }, i) => {
            return (
              <g className="nt-break" key={i}>
                <rect
                  x={mid - band / 2}
                  y={top}
                  width={band}
                  height={bottom - top}
                  fill={`url(#${id}-hatch)`}
                />
                {fits && (
                  <g transform={`translate(${mid} ${(top + bottom) / 2})`}>
                    <rect
                      x={-band / 2}
                      y="-21"
                      width={band}
                      height="42"
                      fill="var(--surface)"
                    />
                    <text textAnchor="middle" y="-3">
                      {duration}
                    </text>
                    <text textAnchor="middle" y="12">
                      {t("Gap", "وقفه")}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
          <g className="nt-signal" key={String(bySample)}>
            <path
              d={points
                .map((p, i) =>
                  p.min === p.max ? "" : `M${xs[i]} ${y(p.min)} V${y(p.max)}`,
                )
                .join("")}
              stroke="currentColor"
              strokeLinecap="round"
              strokeWidth="4"
              opacity=".24"
            />
            {segments.map(({ first, d }, i) => (
              <g key={i}>
                <path
                  d={d + " V" + bottom + " H" + first + " Z"}
                  fill={`url(#${id}-wash)`}
                />
                <path
                  d={d}
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                  fill="none"
                />
              </g>
            ))}
            {points.map((p, i) => (
              <circle
                key={p.at}
                cx={xs[i]}
                cy={y(p.mean)}
                r={points.length * 10 > width ? 1.7 : 3.5}
                fill="currentColor"
                stroke="var(--surface)"
                strokeWidth={points.length * 10 > width ? 0 : 1.5}
              />
            ))}
          </g>
          <g
            className="nt-cursor"
            transform={`translate(${x} ${y(current.mean)})`}
          >
            <path
              d={`M0 ${top - y(current.mean)} V${bottom - y(current.mean)}`}
              stroke="currentColor"
              strokeDasharray="3 4"
            />
            <circle
              key={current.at}
              className="nt-ping"
              r="11"
              fill="currentColor"
              opacity=".2"
            />
            <circle
              r="5"
              fill="var(--surface)"
              stroke="currentColor"
              strokeWidth="3"
            />
          </g>
          {Array.from({ length: ticks }, (_, i) => {
            const fraction = i / (ticks - 1);
            const sample = Math.round(fraction * (points.length - 1));
            const at = bySample
              ? points[sample].at
              : start + fraction * (end - start);
            const first = i === 0,
              last = i === ticks - 1;
            return (
              <text
                key={i}
                x={bySample ? xs[sample] : left + fraction * (right - left)}
                y={height - 4}
                textAnchor={first ? "start" : last ? "end" : "middle"}
              >
                {(!bySample && end - start >= 24 * hour) ||
                ((first || last) && width > 410 && end - start > hour)
                  ? stamp.format(at)
                  : clock.format(at)}
              </text>
            );
          })}
        </svg>
        <div
          className="nt-tooltip"
          aria-hidden="true"
          style={{
            left: x,
            top: y(current.mean),
            transform: `translate(${x > width / 2 ? "calc(-100% - 13px)" : "13px"},${y(current.mean) < height / 2 ? "0" : "-100%"})`,
          }}
        >
          <bdi>{format(current.mean)}</bdi>
          <span>{selected}</span>
        </div>
      </div>
      <div className="nt-scrub">
        <time dateTime={new Date(current.at).toISOString()}>{selected}</time>
        <div className="nt-rail">
          <svg
            preserveAspectRatio="none"
            viewBox="0 0 1000 32"
            aria-hidden="true"
          >
            {points.map((p, i) => (
              <path
                key={p.at}
                d={`M${points.length > 1 ? (i / (points.length - 1)) * 1000 : 500} 29 v-${5 + (21 * (p.mean - min)) / (max - min)}`}
                stroke="currentColor"
                opacity={i <= index ? 0.76 : 0.23}
                strokeWidth={Math.min(5, 600 / points.length)}
              />
            ))}
          </svg>
          <input
            type="range"
            aria-label={t("Inspect sample", "بررسی نمونه")}
            aria-valuetext={
              stamp.format(current.at) + " · " + format(current.mean)
            }
            min={0}
            max={points.length - 1}
            value={index}
            disabled={points.length < 2}
            onChange={(e) => inspect(+e.target.value)}
          />
        </div>
        <span>
          {index + 1} / {points.length}
        </span>
      </div>
      {gaps.length > 0 && (
        <small
          className={
            gaps.length === 1 && gaps[0].fits ? "sr-only" : "nt-gap-info"
          }
          dir={fa ? "rtl" : "ltr"}
        >
          <i />
          {gaps.length === 1
            ? t("Gap between readings", "فاصلهٔ بین قرائت‌ها")
            : t("Longest gap", "بیشترین فاصله")}{" "}
          · {gapLabel(Math.max(...gaps.map((g) => g.delta)), fa)}
        </small>
      )}
    </div>
  );
}
