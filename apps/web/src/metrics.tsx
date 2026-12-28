import { ScrollArea } from "@/components/ui/scroll-area";
import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronDown,
  Waves,
  Network,
  MemoryStick,
  ShieldCheck,
  Activity,
} from "lucide-react";
import { useLang } from "./ui";
import type { Metric, Reading } from "../../../packages/core/telemetry";

const ease = [0.22, 0.84, 0.24, 1] as const;
const format = (n: number, bytes: boolean) => {
  const base = bytes ? 1024 : 1000,
    i = Math.max(0, Math.min(4, Math.floor(Math.log(n || 1) / Math.log(base))));
  return (
    Number((n / base ** i).toFixed(2)) +
    " " +
    (bytes
      ? ["B", "KiB", "MiB", "GiB", "TiB"]
      : ["bit/s", "kbit/s", "Mbit/s", "Gbit/s", "Tbit/s"])[i]
  );
};
export function Stamp({ at }: { at: string }) {
  const locale = useLang()("en-GB", "fa-IR");
  return (
    <time dateTime={at} title={new Date(at).toLocaleString(locale)}>
      {new Date(at).toLocaleTimeString(locale, {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })}
    </time>
  );
}
function FlowPlot({ m }: { m: Extract<Metric, { rows: unknown }> }) {
  const t = useLang(),
    still = useReducedMotion();
  const [picked, pick] = useState(0);
  const bytes = m.kind === "counters";
  const rows = [...m.rows].sort((a, b) => b.rx + b.tx - (a.rx + a.tx));
  const index = Math.min(picked, rows.length - 1);
  const selected = rows[index];
  const max = Math.max(1, ...rows.flatMap((r) => [r.rx, r.tx]));
  return (
    <>
      {selected ? (
        <div className="flowplot">
          <div className="sample" dir="ltr" aria-live="polite">
            <bdi>{selected.name}</bdi>
            <span>
              <ArrowDownLeft /> RX <strong>{format(selected.rx, bytes)}</strong>
            </span>
            <span>
              <ArrowUpRight /> TX <strong>{format(selected.tx, bytes)}</strong>
            </span>
          </div>
          <ScrollArea dir="ltr" axis="horizontal" className="bar-area">
            {" "}
            <div
              className="bars"
              dir="ltr"
              role="group"
              aria-label={t("Interfaces", "رابط‌ها")}
            >
              {rows.map((r, i) => (
                <button
                  type="button"
                  key={r.name + i}
                  data-rank={i + 1}
                  aria-pressed={i === index}
                  title={
                    r.name +
                    " · RX " +
                    format(r.rx, bytes) +
                    " · TX " +
                    format(r.tx, bytes)
                  }
                  aria-label={
                    r.name +
                    " RX " +
                    format(r.rx, bytes) +
                    " TX " +
                    format(r.tx, bytes)
                  }
                  onPointerEnter={(e) => {
                    if (e.pointerType === "mouse") pick(i);
                  }}
                  onClick={() => pick(i)}
                  onFocus={() => pick(i)}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                      e.preventDefault();
                      (
                        e.currentTarget.parentElement?.children[
                          (i +
                            (e.key === "ArrowRight" ? 1 : -1) +
                            rows.length) %
                            rows.length
                        ] as HTMLElement | undefined
                      )?.focus();
                    }
                  }}
                >
                  {(["rx", "tx"] as const).map((key) => (
                    <motion.i
                      key={key}
                      data-direction={key}
                      data-value={r[key]}
                      style={{ height: (100 * r[key]) / max + "%" }}
                      initial={still ? false : { scaleY: 0 }}
                      animate={{ scaleY: 1 }}
                      transition={{
                        duration: 0.54,
                        delay: Math.min(i * 0.024, 0.42),
                        ease,
                      }}
                    />
                  ))}
                </button>
              ))}
            </div>
          </ScrollArea>{" "}
          <div className="axis-note">
            {t("Ranked by RX + TX", "رتبه بر اساس مجموع RX و TX")}{" "}
            <bdi>
              {t("Interface", "رابط")}{" "}
              <bdi dir="ltr">
                {index + 1} / {rows.length}
              </bdi>
            </bdi>
          </div>
          <details>
            <summary>
              <ChevronDown />
              {t("All interfaces", "همهٔ رابط‌ها")} ({rows.length}){" "}
              <small>
                {t("Peak", "بیشینه")}{" "}
                <bdi>
                  {format(
                    max === 1 && !rows.some((r) => r.rx || r.tx) ? 0 : max,
                    bytes,
                  )}
                </bdi>
              </small>
            </summary>
            <ScrollArea className="port-table" dir="ltr" axis="both">
              <table>
                <thead>
                  <tr>
                    <th>{t("Interface", "رابط")}</th>
                    <th>RX {bytes ? "B" : "bit/s"}</th>
                    <th>TX {bytes ? "B" : "bit/s"}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i} data-selected={i === index}>
                      <td>
                        <button type="button" onClick={() => pick(i)}>
                          {r.name}
                        </button>
                      </td>
                      <td>{r.rx}</td>
                      <td>{r.tx}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollArea>
          </details>
        </div>
      ) : (
        <p>
          {t(
            "No eligible running interfaces",
            "رابط فعال قابل اندازه‌گیری وجود ندارد",
          )}
        </p>
      )}
      {!!m.omitted && (
        <small>
          {t(
            "Running interfaces excluded by name restrictions",
            "رابط‌های فعال خارج از نمونه به‌دلیل محدودیت نام",
          )}{" "}
          · {m.omitted}
        </small>
      )}
    </>
  );
}

function Segments({ parts }: { parts: [string, number][] }) {
  const total = parts.reduce((sum, [, n]) => sum + n, 0);
  const still = useReducedMotion();
  return (
    <div className="distribution">
      <div className="segments" aria-hidden="true" dir="ltr">
        {parts.map(([k, n], i) => (
          <motion.i
            key={k}
            data-value={n}
            style={{ width: (total ? (100 * n) / total : 0) + "%" }}
            initial={still ? false : { scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 0.48, delay: i * 0.08, ease }}
          />
        ))}
      </div>
      <div className="keyline">
        {parts.map(([k, n]) => (
          <span key={k}>
            {k} <b>{n}</b>
          </span>
        ))}
      </div>
    </div>
  );
}

export function Chart({
  reading: r,
}: {
  reading: Reading & { source?: string };
}) {
  const t = useLang(),
    still = useReducedMotion();
  const m = r.metric;
  if (!m) return null;
  const titles: Record<string, string> = {
    memory: t("Memory", "حافظهٔ RAM"),
    traffic: t("Interface traffic", "ترافیک رابط‌ها"),
    counters: t("Transferred bytes", "حجم انتقال تاکنون"),
    routes:
      r.tool === "list_ipv6_routes"
        ? t("IPv6 routes", "مسیرهای IPv6")
        : t("IPv4 routes", "مسیرهای IPv4"),
    interfaces: t("Interfaces", "رابط‌ها"),
    leases: t("DHCP leases", "اجاره‌های DHCP"),
    wireguard: "WireGuard",
    sessions:
      r.tool === "get_ppp_active"
        ? t("Active PPP", "نشست فعال PPP")
        : t("Active IPsec", "اتصال فعال IPsec"),
    sensors: t("Sensors", "سنسورها"),
    diff: t("Configuration delta", "تفاوت تنظیمات"),
    snapshots: t("Snapshots", "نسخه‌های تنظیمات"),
    missing: t("Unavailable", "داده موجود نیست"),
  };
  const Icon =
    m.kind === "memory"
      ? MemoryStick
      : m.kind === "traffic" || m.kind === "counters"
        ? Waves
        : m.kind === "wireguard" || m.kind === "sessions"
          ? ShieldCheck
          : m.kind === "routes"
            ? Network
            : Activity;
  const pct = m.kind === "memory" ? m.used / m.total : 0;
  const split =
    m.kind === "routes" || m.kind === "interfaces" || m.kind === "leases";
  return (
    <section
      className={"metric " + m.kind}
      aria-label={titles[m.kind]}
      data-tool={r.tool}
      data-ref={r.ref}
    >
      {r.source && (
        <div className="mention-reading">
          <bdi>{r.source}</bdi> · <bdi>{r.device}</bdi>
        </div>
      )}
      <div className="metric-title">
        <Icon />
        <h3>{titles[m.kind]}</h3>
        <Stamp at={r.at} />
      </div>
      {m.kind === "memory" && (
        <div className="ram-body" dir="ltr">
          <svg
            viewBox="0 0 120 120"
            role="img"
            aria-label={"RAM " + (pct * 100).toFixed(1) + "%"}
          >
            <circle
              cx="60"
              cy="60"
              r="48"
              stroke="var(--track)"
              fill="none"
              strokeWidth="11"
            />
            <motion.circle
              cx="60"
              cy="60"
              r="48"
              transform="rotate(-90 60 60)"
              stroke="var(--rx)"
              fill="none"
              strokeWidth="11"
              initial={still ? false : { pathLength: 0 }}
              animate={{ pathLength: pct }}
              transition={{ duration: 0.8, ease }}
            />
            <circle
              cx="60"
              cy="60"
              r="38"
              stroke="currentColor"
              opacity=".32"
              strokeDasharray="1 3"
              fill="none"
              strokeWidth="3"
            />
            <text
              x="60"
              y="66"
              textAnchor="middle"
              fill="currentColor"
              fontSize="18"
              fontWeight="650"
            >
              {(100 * pct).toFixed(1)}%
            </text>
          </svg>
          <div>
            <small>{t("Used", "مصرف شده")}</small>
            <strong>{format(m.used, true)}</strong>
            <small>
              {t("Free", "آزاد")} · {format(m.total - m.used, true)}
            </small>
            <small>
              {t("Total", "کل")} · {format(m.total, true)}
            </small>
          </div>
        </div>
      )}
      {(m.kind === "traffic" || m.kind === "counters") && <FlowPlot m={m} />}
      {split && (
        <>
          <strong className="headline-num" dir="ltr">
            {m.active} <small>/ {m.total}</small>
          </strong>
          <Segments
            parts={[
              [
                m.kind === "leases"
                  ? t("Bound", "واگذار شده")
                  : t("Active", "فعال"),
                m.active,
              ],
              [t("Inactive", "غیرفعال"), m.total - m.active - m.disabled],
              [t("Disabled", "خاموش"), m.disabled],
            ]}
          />
        </>
      )}
      {m.kind === "interfaces" && m.total > 0 && m.total <= 128 && (
        <div className="port-bank" aria-hidden="true" dir="ltr">
          {Array.from({ length: m.total }, (_, i) => (
            <motion.svg
              viewBox="0 0 24 22"
              key={i}
              data-state={
                i < m.active
                  ? "running"
                  : i < m.total - m.disabled
                    ? "idle"
                    : "off"
              }
              initial={still ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.26, delay: Math.min(0.5, i * 0.016) }}
            >
              <rect
                x="1"
                y="1"
                width="22"
                height="20"
                rx="3"
                fill="currentColor"
                opacity=".14"
              />
              <path
                d="M4 5h16v10h-4v3H8v-3H4Z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <path
                d="M8 5v4m4-4v4m4-4v4"
                stroke="currentColor"
                strokeWidth="1.5"
              />
            </motion.svg>
          ))}
        </div>
      )}
      {m.kind === "wireguard" && (
        <>
          <strong className="headline-num" dir="ltr">
            {m.recent} <small>/ {m.total}</small>
          </strong>
          <p>
            {t("Handshake within 180 seconds", "دست‌دهی در ۱۸۰ ثانیهٔ اخیر")}
          </p>
          <Segments
            parts={[
              [t("Recent", "اخیر"), m.recent],
              [
                t("Older", "قدیمی"),
                m.total - m.recent - m.unknown - m.disabled,
              ],
              [t("Unknown", "نامشخص"), m.unknown],
              [t("Disabled", "خاموش"), m.disabled],
            ]}
          />
        </>
      )}
      {(m.kind === "sessions" || m.kind === "snapshots") && (
        <strong className="headline-num">{m.count}</strong>
      )}
      {m.kind === "sensors" &&
        m.readings.map((s, i) => (
          <p key={i} dir="ltr">
            {s.name}{" "}
            <strong>
              {s.value} {s.unit}
            </strong>
          </p>
        ))}
      {m.kind === "diff" && (
        <Segments
          parts={[
            [t("Added", "افزوده"), m.added],
            [t("Removed", "حذف شده"), m.removed],
            [t("Unchanged", "بدون تغییر"), m.unchanged],
          ]}
        />
      )}
      {m.kind === "missing" && (
        <p>
          {m.reason === "baseline"
            ? t("No golden baseline", "مبنای مقایسه ثبت نشده")
            : m.reason === "sensors"
              ? t("No sensor readings", "سنسور داده‌ای گزارش نکرد")
              : t("No snapshots", "نسخه‌ای موجود نیست")}
        </p>
      )}
    </section>
  );
}
export function EvidenceCharts({
  items,
}: {
  items: (Reading & { source?: string })[];
}) {
  const data = items.filter((r) => r.metric);
  if (!data.length) return null;
  return (
    <div className="evidence-charts">
      {data.map((r) => (
        <Chart key={r.ref} reading={r} />
      ))}
    </div>
  );
}
