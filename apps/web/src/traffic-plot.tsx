import { useId, useState, useLayoutEffect, useRef } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { NumberTicker } from "@/components/affect/number-ticker";
import type { RatePoint } from "../../../packages/core/pulse";
import { useLang } from "./ui";

export function rate(n: number | undefined) {
  if (n === undefined) return "—";
  const i = Math.min(4, Math.max(0, Math.floor(Math.log10(n || 1) / 3)));
  return (
    Number((n / 1000 ** i).toFixed(2)) +
    " " +
    ["bit/s", "Kbit/s", "Mbit/s", "Gbit/s", "Tbit/s"][i]
  );
}
function useStill() {
  const reduced = useReducedMotion();
  return reduced || document.documentElement.dataset.reduce === "true";
}
export function Period({
  value,
  choose,
}: {
  value: number;
  choose: (ms: number) => void;
}) {
  const id = useId(),
    still = useStill(),
    t = useLang();
  return (
    <div
      dir="ltr"
      role="group"
      aria-label={t("Time window", "بازهٔ زمانی")}
      className="pl-period"
    >
      {[1, 5, 15, 60].map((m) => {
        const active = value === m * 60000;
        return (
          <button
            key={m}
            aria-pressed={active}
            onClick={() => choose(m * 60000)}
          >
            {active && (
              <motion.span
                layoutId={still ? undefined : id}
                className="pl-selection"
                transition={{ type: "spring", stiffness: 480, damping: 36 }}
              />
            )}
            <bdi>{m}m</bdi>
          </button>
        );
      })}
    </div>
  );
}

function Speed({
  value,
  rx,
  still,
}: {
  value?: number;
  rx?: boolean;
  still: boolean;
}) {
  const t = useLang(),
    [n, unit] = rate(value).split(" ");
  return (
    <div
      className={rx ? "pl-down" : "pl-up"}
      aria-label={rx ? t("Receive", "دریافت") : t("Transmit", "ارسال")}
    >
      <span>
        {rx ? <ArrowDownLeft /> : <ArrowUpRight />}
        {rx ? "RX" : "TX"}
      </span>
      <strong>
        {still || value === undefined ? (
          n
        ) : (
          <>
            <span aria-hidden>
              <NumberTicker
                value={Number(n)}
                locale="en-US"
                format={{ maximumFractionDigits: 2, useGrouping: false }}
                duration={390}
              />
            </span>
            <span className="sr-only">{n}</span>
          </>
        )}
      </strong>
      <small>{unit}</small>
    </div>
  );
}

export function TrafficPlot({
  points,
  current,
  paused,
}: {
  points: RatePoint[];
  current?: RatePoint;
  paused: boolean;
}) {
  const t = useLang(),
    still = useStill(),
    id = useId();
  const [stamp, inspect] = useState<number>();
  const start = points[0]?.at ?? 0,
    end = points.at(-1)?.at ?? start;
  const selected =
    stamp !== undefined ? points.find((p) => p.at === stamp) : undefined;
  const sample = selected ?? current;
  const high = Math.max(1, ...points.map((p) => Math.max(p.rx, p.tx)));
  const x = (p: RatePoint) =>
    end === start ? 590 : 10 + (580 * (p.at - start)) / (end - start);
  const y = (n: number) => 116 - (102 * n) / high;
  const time = (at: number) =>
    new Date(at).toLocaleTimeString([], { hour12: false });
  const trace = points.at(-1);
  return (
    <div className="pl-display" data-inspect={!!selected}>
      <div className="pl-rates" dir="ltr">
        <Speed value={sample?.rx} rx still={!!still || !!selected || paused} />
        <Speed value={sample?.tx} still={!!still || !!selected || paused} />
      </div>
      <div className="pl-scope" dir="ltr">
        <svg
          className="pl-spark"
          viewBox="0 0 600 126"
          preserveAspectRatio="none"
          aria-hidden
        >
          <defs>
            <pattern
              id={id + "grid"}
              width="24"
              height="22"
              patternUnits="userSpaceOnUse"
            >
              <circle cx="10" cy="6" r="1" fill="currentColor" opacity=".14" />
            </pattern>
          </defs>
          <rect width="600" height="126" fill={"url(#" + id + "grid)"} />
          {[14, 65, 116].map((v) => (
            <path
              key={v}
              d={"M10 " + v + "H590"}
              stroke="currentColor"
              strokeOpacity=".095"
              strokeDasharray="3 5"
            />
          ))}
          {(["rx", "tx"] as const).map((k) => {
            if (!trace) return null;
            const color = "var(--" + k + ")";
            const coords = points.map(
              (p) => x(p).toFixed(2) + "," + y(p[k]).toFixed(2),
            );

            const point = selected ?? trace;
            return (
              <g key={k}>
                <defs>
                  <linearGradient id={id + k} x1="0" x2="0" y1="0" y2="1">
                    <stop stopColor={color} stopOpacity=".31" />
                    <stop offset="1" stopColor={color} stopOpacity=".015" />
                  </linearGradient>
                </defs>
                <Signal
                  points={points}
                  coords={coords}
                  color={color}
                  fill={"url(#" + id + k + ")"}
                  still={still || paused || !!selected}
                />
                {selected && k === "rx" && (
                  <path
                    d={"M" + x(point) + " 0V124"}
                    stroke="currentColor"
                    strokeOpacity=".5"
                    strokeDasharray="3 3"
                  />
                )}
              </g>
            );
          })}
        </svg>
        {trace ? (
          <>
            {(["rx", "tx"] as const).map((k) => (
              <i
                key={k}
                className="pl-head"
                data-moving={!!current && !selected && !paused}
                style={{
                  color: "var(--" + k + ")",
                  left: x(selected ?? trace) / 6 + "%",
                  top: y((selected ?? trace)[k]) / 1.26 + "%",
                }}
              />
            ))}
            <input
              type="range"
              min={0}
              max={points.length - 1}
              value={points.indexOf(selected ?? trace)}
              aria-label={t(
                "Inspect traffic samples",
                "بررسی نمونه‌های ترافیک",
              )}
              aria-valuetext={
                time((selected ?? trace).at) +
                " · RX " +
                rate((selected ?? trace).rx) +
                " · TX " +
                rate((selected ?? trace).tx)
              }
              onChange={(e) => inspect(points[e.target.valueAsNumber]?.at)}
              onPointerMove={(e) => {
                if (e.pointerType !== "mouse") return;
                const b = e.currentTarget.getBoundingClientRect();
                const at =
                  start +
                  ((end - start) *
                    (((e.clientX - b.left) / b.width) * 600 - 10)) /
                    580;
                inspect(
                  points.reduce((a, p) =>
                    Math.abs(p.at - at) < Math.abs(a.at - at) ? p : a,
                  ).at,
                );
              }}
              onPointerLeave={() => inspect(undefined)}
              onBlur={() => inspect(undefined)}
              onKeyDown={(e) => {
                if (e.key === "Escape") inspect(undefined);
              }}
            />
            <div className="pl-times">
              <span>{trace.at !== start && time(start)}</span>
              <bdi>{time((selected ?? trace).at)}</bdi>
            </div>
          </>
        ) : (
          <span className="pl-cold" aria-hidden />
        )}
      </div>
    </div>
  );
}

// Match samples by timestamp as the window slides. A new segment grows
// from the previous endpoint, including when the vertical scale changes.
function Signal({
  points,
  coords,
  color,
  fill,
  still,
}: {
  points: RatePoint[];
  coords: string[];
  color: string;
  fill: string;
  still: boolean;
}) {
  const stroke = useRef<SVGPathElement>(null),
    area = useRef<SVGPathElement>(null);
  const last = useRef<{ at: number; coords: Map<number, string> } | undefined>(
    undefined,
  );
  const at = points.at(-1)!.at;
  const line = "M" + coords.join(" L");
  const close = " V116 H" + coords[0].split(",")[0] + " Z";
  useLayoutEffect(() => {
    const prior = last.current;
    const animations: Animation[] = [];
    if (
      !still &&
      prior &&
      prior.at < at &&
      CSS.supports("d", 'path("M0 0 L1 1")')
    ) {
      const tail = prior.coords.get(prior.at)!;
      const old = points.map(
        (p, i) =>
          prior.coords.get(p.at) ?? (p.at > prior.at ? tail : coords[i]),
      );
      const from = "M" + old.join(" L");
      const tween = (el: SVGPathElement, a: string, b: string) =>
        el.animate(
          [a, b].map((path) => ({ d: 'path("' + path + '")' })),
          { duration: 420, easing: "cubic-bezier(.22,.8,.2,1)" },
        );
      animations.push(
        tween(stroke.current!, from, line),
        tween(
          area.current!,
          from + " V116 H" + old[0].split(",")[0] + " Z",
          line + close,
        ),
      );
    }
    last.current = {
      at,
      coords: new Map(points.map((p, i) => [p.at, coords[i]])),
    };
    return () => animations.forEach((a) => a.cancel());
  }, [at, line, still]);
  return (
    <>
      <path ref={area} d={line + close} fill={fill} />
      <path
        ref={stroke}
        d={line}
        className="pl-signal"
        pathLength={1}
        stroke={color}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
      />
    </>
  );
}
