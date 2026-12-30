import { ScrollArea } from "@/components/ui/scroll-area";
import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronDown,
  Thermometer,
  Fan,
  Zap,
  History,
  RadioTower,
  Radio,
  CircleDashed,
  Waves,
  Network,
  MemoryStick,
  ShieldCheck,
  Activity,
  Router,
  Cpu,
} from "lucide-react";
import { OpenVpnUsage } from "./openvpn-usage";
import { useLang } from "./ui";
import { CpuReading } from "./visuals";
import { systemResources } from "./chart-table";
import { Elapsed } from "./elapsed";
import { reads } from "../../../packages/core/catalog";
import type { Metric, Reading } from "../../../packages/core/telemetry";

const ease = [0.22, 0.84, 0.24, 1] as const;
export const format = (n: number, bytes: boolean) => {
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

function Segments({
  parts,
  radial = false,
}: {
  parts: [string, number][];
  radial?: boolean;
}) {
  const total = parts.reduce((sum, [, n]) => sum + n, 0);
  const still = useReducedMotion();
  return (
    <div className="distribution" data-radial={radial}>
      {radial ? (
        <svg
          className="read-ring"
          viewBox="0 0 120 120"
          aria-hidden="true"
          direction="ltr"
        >
          <circle cx="60" cy="60" r="48" stroke="var(--track)" />
          {total > 0 &&
            parts.map(([key, n], i) => {
              const start = parts
                .slice(0, i)
                .reduce((sum, [, count]) => sum + count, 0);
              const length = (96 * Math.PI * n) / total;
              return (
                n > 0 && (
                  <motion.circle
                    key={key}
                    cx="60"
                    cy="60"
                    r="48"
                    stroke={
                      ["var(--rx)", "var(--tx)", "var(--quiet)", "var(--ink)"][
                        i
                      ]
                    }
                    transform="rotate(-90 60 60)"
                    strokeDashoffset={(-96 * Math.PI * start) / total}
                    initial={still ? false : { strokeDasharray: "0 302" }}
                    animate={{ strokeDasharray: length + " 302" }}
                    transition={{ duration: 0.48, delay: i * 0.06, ease }}
                  />
                )
              );
            })}
          <text x="60" y="58">
            {parts[0][1]}
          </text>
          <text x="60" y="78">
            / {total}
          </text>
        </svg>
      ) : (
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
      )}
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

type ReadTool = (typeof reads)[number];

export function useReadTitles() {
  const t = useLang();
  return {
    get_system_resources: t("System resources", "منابع سیستم"),
    get_system_identity: t("Router identity", "نام روتر"),
    get_system_health: t("Sensors", "سنسورها"),
    get_device_capabilities: t("Device capabilities", "قابلیت‌های دستگاه"),
    list_interfaces: t("Interfaces", "رابط‌ها"),
    monitor_interface_traffic: t("Interface traffic", "ترافیک رابط‌ها"),
    get_interface_stats: t("Transferred bytes", "حجم انتقال تاکنون"),
    list_routes: t("IPv4 routes", "مسیرهای IPv4"),
    list_ipv6_routes: t("IPv6 routes", "مسیرهای IPv6"),
    analyze_ovpn_usage: t("OpenVPN usage", "مصرف OpenVPN"),
    get_ppp_active: t("Active PPP", "نشست فعال PPP"),
    get_ipsec_active_peers: t("Active IPsec", "اتصال فعال IPsec"),
    list_dhcp_leases: t("DHCP leases", "اجاره‌های DHCP"),
    list_wireguard_peers: "WireGuard",
    config_check_drift: t("Configuration drift", "انحراف از تنظیمات مبنا"),
    list_config_snapshots: t("Snapshots", "نسخه‌های تنظیمات"),
    diff_config_snapshots: t("Snapshot changes", "تفاوت نسخه‌ها"),
    safe_mode_status: t("Safe Mode", "حالت امن"),
  } satisfies Record<ReadTool, string>;
}

function Summary({ reading: { tool, value } }: { reading: Reading }) {
  const t = useLang();
  if (tool === "get_system_identity")
    return (
      <strong className="router-name">
        <Router />
        <bdi>{value}</bdi>
      </strong>
    );
  if (tool === "safe_mode_status") {
    const active = /^Safe mode is ACTIVE\b/i.test(value);
    const inactive =
      /^(inactive\b|safe mode is NOT active\b|no active safe mode\b)/i.test(
        value,
      );
    return (
      <strong className="mode-status" data-active={active}>
        {active
          ? t("Active", "فعال")
          : inactive
            ? t("Inactive", "غیرفعال")
            : t("Unknown", "نامشخص")}
      </strong>
    );
  }
  if (tool === "get_device_capabilities") {
    if (/probe returned nothing usable/i.test(value))
      return (
        <p className="read-missing">
          <CircleDashed aria-hidden="true" />
          {t(
            "Capabilities unknown. The probe returned no usable data.",
            "قابلیت‌ها نامشخص است. بررسی دستگاه دادهٔ قابل استفاده‌ای برنگرداند.",
          )}
        </p>
      );
    const fields = [
      ...value.matchAll(
        /^[ \t]*(RouterOS|Board|RouterBOARD|Wireless|container|scheduler|fetch):[ \t]*(.+)$/gm,
      ),
    ];
    if (fields.length)
      return (
        <dl className="router-fields">
          {fields.map(([, label, detail], i) => (
            <div key={i}>
              <dt>{label}</dt>
              <dd dir="auto" data-state={detail}>
                {detail}
              </dd>
            </div>
          ))}
        </dl>
      );
  }
  return (
    <p>
      {t(
        "No structured reading available. See run details.",
        "داده‌ای برای نمودار موجود نیست. جزئیات اجرا را ببینید.",
      )}
    </p>
  );
}

export function Chart({
  reading: r,
  detail = false,
  run,
}: {
  run?: string;
  reading: Reading & { source?: string; vpnReady?: boolean };
  detail?: boolean;
}) {
  const t = useLang(),
    still = useReducedMotion();
  const titles = useReadTitles();
  const m = r.metric ?? (detail ? { kind: "summary" as const } : undefined);
  if (!m) return null;
  const resources =
    detail &&
    r.tool === "get_system_resources" &&
    r.value.match(systemResources);
  const title =
    !detail && m.kind === "memory"
      ? t("Memory", "حافظهٔ RAM")
      : (titles[r.tool as ReadTool] ?? r.tool);
  const Icon = resources
    ? Cpu
    : r.tool === "safe_mode_status"
      ? ShieldCheck
      : m.kind === "memory"
        ? MemoryStick
        : m.kind === "traffic" || m.kind === "counters"
          ? Waves
          : m.kind === "wireguard" ||
              m.kind === "sessions" ||
              m.kind === "openvpn"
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
      aria-label={title}
      data-tool={r.tool}
      data-ref={r.ref}
    >
      {(r.source || detail) && (
        <div className="mention-reading">
          {r.source && (
            <>
              <bdi>{r.source}</bdi> ·{" "}
            </>
          )}
          <bdi>{r.device}</bdi>
        </div>
      )}
      <div className="metric-title">
        <Icon />
        <h3>{title}</h3>
        <Stamp at={r.at} />
      </div>
      {resources && (
        <div className="read-cpu">
          <div role="img" aria-label={"CPU " + resources[1]}>
            <CpuReading value={r.value} />
          </div>
          <div>
            <small>{t("Uptime", "مدت روشن‌بودن")}</small>
            <Elapsed raw={resources[2]} context />
          </div>
        </div>
      )}
      {m.kind === "openvpn" && (
        <OpenVpnUsage
          report={m}
          format={format}
          path={
            run && r.vpnReady !== false
              ? "runs/" + run + "/openvpn/" + r.ref
              : undefined
          }
          ready={r.vpnReady}
        />
      )}
      {m.kind === "summary" && !resources && <Summary reading={r} />}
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
          <div dir={t("ltr", "rtl")}>
            <small>
              {resources ? t("RAM used", "حافظهٔ مصرفی") : t("Used", "مصرف شده")}
            </small>
            <strong>
              <bdi dir="ltr">{format(m.used, true)}</bdi>
            </strong>
            <small>
              {t("Free", "آزاد")} ·{" "}
              <bdi dir="ltr">{format(m.total - m.used, true)}</bdi>
            </small>
            <small>
              {t("Total", "کل")} · <bdi dir="ltr">{format(m.total, true)}</bdi>
            </small>
          </div>
        </div>
      )}
      {(m.kind === "traffic" || m.kind === "counters") && <FlowPlot m={m} />}
      {split && (
        <>
          {!detail && (
            <strong className="headline-num" dir="ltr">
              {m.active} <small>/ {m.total}</small>
            </strong>
          )}
          <Segments
            radial={detail}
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
          {!detail && (
            <strong className="headline-num" dir="ltr">
              {m.recent} <small>/ {m.total}</small>
            </strong>
          )}
          <p>
            {t("Handshake within 180 seconds", "دست‌دهی در ۱۸۰ ثانیهٔ اخیر")}
          </p>
          <Segments
            radial={detail}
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
      {(m.kind === "sessions" || m.kind === "snapshots") &&
        (detail ? (
          <div className="read-count" data-empty={!m.count}>
            {m.kind === "snapshots" ? (
              <History />
            ) : m.count ? (
              <RadioTower />
            ) : (
              <Radio />
            )}
            <strong className="headline-num">{m.count}</strong>
            <span>
              {m.kind === "snapshots"
                ? t("Stored snapshots", "نسخهٔ ذخیره‌شده")
                : m.count
                  ? t("Active sessions", "نشست فعال")
                  : t("No active sessions", "نشست فعالی وجود ندارد")}
            </span>
          </div>
        ) : (
          <strong className="headline-num">{m.count}</strong>
        ))}
      {m.kind === "sensors" && (
        <div className="sensor-list">
          {m.readings.map((s, i) => {
            const unit = s.unit.toLowerCase(),
              Sensor = unit === "c" ? Thermometer : unit === "rpm" ? Fan : Zap;
            return (
              <div key={i} dir="ltr">
                <Sensor aria-hidden="true" />
                <div>
                  <small>{s.name.replaceAll("-", " ")}</small>
                  <strong>
                    {s.value} <span>{unit === "c" ? "°C" : s.unit}</span>
                  </strong>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {m.kind === "diff" && (
        <>
          {detail && (
            <div className="diff-count" dir="ltr">
              <b>+{m.added}</b>
              <b>−{m.removed}</b>
              <span>{t("changes", "تغییر")}</span>
            </div>
          )}
          <Segments
            parts={[
              [t("Added", "افزوده"), m.added],
              [t("Removed", "حذف شده"), m.removed],
              [t("Unchanged", "بدون تغییر"), m.unchanged],
            ]}
          />
        </>
      )}
      {m.kind === "missing" && (
        <p className="read-missing">
          <CircleDashed aria-hidden="true" />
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
  items, run,
}: {
  run?:string;
  items: (Reading & { source?: string; vpnReady?:boolean })[];
}) {
  const data = items.filter((r) => reads.some((tool) => tool === r.tool));
  if (!data.length) return null;
  const pairedHealth =
    data.length >= 4 &&
    data.length % 2 === 0 &&
    data.every((r, i) =>
      i % 2 === 0
        ? r.tool === "get_system_resources"
        : r.tool === "get_system_health" &&
          r.device === data[i - 1].device &&
          r.source === data[i - 1].source,
    );
  const cards = data.map((r) => <Chart key={r.ref} reading={r} run={run} detail />);
  return (
    <div className="evidence-charts" data-paired-health={pairedHealth}>
      {pairedHealth
        ? data.map(
            (r, i) =>
              i % 2 === 0 && (
                <div key={r.ref} className="health-pair">
                  {cards[i]}
                  {cards[i + 1]}
                </div>
              ),
          )
        : cards}
    </div>
  );
}
