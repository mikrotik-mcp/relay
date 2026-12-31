import { useUrlTab } from "./use-url-tab";
import { Elapsed } from "./elapsed";
import { peerImage } from "./peers";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  RefreshCw,
  Router,
  MessageSquare,
  Cable,
  Clock3,
  Unplug,
  ArrowUpRight,
  Activity,
  ChartNoAxesCombined,
  RadioTower,
} from "lucide-react";
import { api, Button as B, useLang } from "./ui";
import { Chart } from "./metrics";
import type { Reading } from "../../../packages/core/telemetry";
import { CpuReading } from "./visuals";
const core = [
  "monitor_interface_traffic",
  "get_system_resources",
  "list_wireguard_peers",
  "list_routes",
  "list_ipv6_routes",
  "get_ppp_active",
  "get_ipsec_active_peers",
  "list_interfaces",
  "get_interface_stats",
];
function useReadings(mcp: string) {
  const [values, set] = useState<Reading[]>([]);
  const [busy, work] = useState(true);
  const [errors, fail] = useState<string[]>([]);
  const alive = useRef(false);
  useEffect(() => {
    let current = true;
    alive.current = true;
    api("devices/" + mcp + "/readings")
      .then((rs) => {
        if (current) set(rs);
      })
      .catch(() => {
        if (current) fail(["MCP"]);
      })
      .finally(() => {
        if (current) work(false);
      });
    return () => {
      current = false;
      alive.current = false;
    };
  }, [mcp]);
  async function refresh(device: string) {
    if (busy || !device) return;
    work(true);
    fail([]);
    const queue = [...core];
    async function read() {
      while (queue.length && alive.current) {
        const operation = queue.shift()!;
        try {
          const [r] = await api("devices/" + mcp + "/check", {
            operation,
            devices: [device],
          });
          if (!r?.ref || r.tool !== operation || r.device !== device)
            throw Error("reading");
          if (alive.current)
            set((prev) => [
              r,
              ...prev.filter(
                (x) => x.tool !== operation || x.device !== device,
              ),
            ]);
        } catch {
          if (alive.current) fail((prev) => [...prev, operation]);
        }
      }
    }
    await read();
    if (alive.current) work(false);
  }
  return { values, busy, refresh, errors };
}

type Scope = {
  devices: string[];
  device: string;
  mcp: string;
  select: (d: string) => void;
};
export function Dashboard({
  devices,
  mcp,
  device,
  select,
  chat,
  createChart,
  inspect,
}: Scope & { chat: () => void; createChart: () => void; inspect: () => void }) {
  const t = useLang(),
    still = useReducedMotion();
  const { values, busy, refresh, errors } = useReadings(mcp);
  const [flow, setFlow] = useUrlTab("rates", ["rates", "counters"]);
  const bytes = flow === "counters";
  const active = devices.includes(device) ? device : devices[0];
  const current = values.filter((x) => x.device === active);
  const lookup = (tool: string) => current.find((x) => x.tool === tool);
  const resources = lookup("get_system_resources");
  const dates = current
    .filter((x) => core.includes(x.tool))
    .map((x) => x.at)
    .sort();
  function slot(tool: string) {
    const r = lookup(tool);
    return r?.metric ? (
      <Chart key={r.ref} reading={r} />
    ) : (
      <div className="pending" data-wait={busy}>
        <Unplug />
        <span>
          {busy
            ? t("Reading…", "در حال خواندن…")
            : t("No reading", "بدون نمونه")}
        </span>
        <small>{tool}</small>
      </div>
    );
  }
  return (
    <div className="desk">
      <div className="desk-head">
        <div>
          <h1>{t("Network overview", "نمای شبکه")}</h1>
          <p>
            <Clock3 />
            {dates.length
              ? t("Samples since ", "نمونه‌ها از ") +
                new Date(dates[0]).toLocaleString(t("en-GB", "fa-IR"))
              : t(
                  "Refresh to take a read-only sample",
                  "برای دریافت نمونه، به‌روزرسانی کنید",
                )}
          </p>
        </div>
        <div className="desk-actions">
          <B
            variant="outline"
            disabled={!active}
            onClick={() => {
              select(active);
              createChart();
            }}
          >
            <ChartNoAxesCombined />
            {t("Create chart", "ساخت نمودار")}
          </B>
          <B
            variant="outline"
            disabled={!active}
            onClick={() => {
              select(active);
              chat();
            }}
          >
            <MessageSquare />
            {t("Ask Relay", "گفت‌وگو با Relay")}
          </B>
          <B
            className="refresh"
            disabled={busy || !active}
            aria-busy={busy}
            onClick={() => void refresh(active)}
          >
            <RefreshCw />
            {busy
              ? t("Reading…", "در حال خواندن…")
              : t("Refresh sample", "به‌روزرسانی")}
          </B>
        </div>
      </div>
      <ScrollArea axis="horizontal" className="selector-area">
        {" "}
        <div
          className="selectors"
          aria-label={t("Select router", "انتخاب روتر")}
        >
          {devices.map((d) => (
            <button
              type="button"
              key={d}
              disabled={busy}
              aria-pressed={d === active}
              onClick={() => {
                select(d);
                setFlow("rates");
              }}
            >
              {d === active && (
                <motion.span
                  className="cursor-line"
                  layoutId="selector"
                  transition={{ duration: still ? 0 : 0.32 }}
                />
              )}
              <Router />
              <bdi>{d}</bdi>
            </button>
          ))}
        </div>
      </ScrollArea>
      {!!errors.length && (
        <p role="alert">
          {t(
            "Update failed. Previous samples retained.",
            "به‌روزرسانی ناموفق بود. نمونه‌های قبلی حفظ شدند.",
          )}{" "}
          <bdi>{errors.join(", ")}</bdi>
        </p>
      )}
      {active && (
        <motion.div
          key={active}
          initial={still ? false : { opacity: 0.4, y: 9 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32 }}
          className="instruments"
        >
          <div className="main-panel">
            <div className="flow-mode">
              <Cable />
              <button aria-pressed={!bytes} onClick={() => setFlow("rates")}>
                {t("Rates", "سرعت")}
              </button>
              <button aria-pressed={bytes} onClick={() => setFlow("counters")}>
                {t("Counters", "حجم")}
              </button>
            </div>
            {slot(bytes ? "get_interface_stats" : "monitor_interface_traffic")}
          </div>
          <div className="resource-panel">
            {resources && (
              <div className="cpu">
                <CpuReading value={resources.value} />
                <div>
                  <small>{t("Uptime", "زمان کارکرد")}</small>
                  <Elapsed
                    context
                    raw={resources.value.match(/uptime ([\w:.-]+)/)?.[1] ?? "—"}
                  />
                </div>
              </div>
            )}
            {slot("get_system_resources")}
          </div>
          <div className="vpn-panel">
            {slot("list_wireguard_peers")}
            <div className="sessions-grid">
              {slot("get_ppp_active")}
              {slot("get_ipsec_active_peers")}
            </div>
          </div>
          <div className="routing">
            {slot("list_routes")}
            {slot("list_ipv6_routes")}
          </div>
          <div className="ports">
            {slot("list_interfaces")}
            <button className="more-checks" onClick={inspect}>
              <RadioTower />
              {t("More diagnostics", "بررسی‌های بیشتر")}
              <ArrowUpRight />
            </button>
          </div>
        </motion.div>
      )}
      {!active && (
        <B onClick={inspect}>{t("Connect a router", "اتصال روتر")}</B>
      )}
    </div>
  );
}

export function Welcome({
  device,
  devices,
  mcp,
  select,
  open,
  prompt,
}: { open: () => void; prompt: (q: string) => void } & Scope) {
  const t = useLang();
  const [values, set] = useState<Reading[]>([]);
  useEffect(() => {
    let on = true;
    if (mcp)
      api("devices/" + mcp + "/readings")
        .then((v) => {
          if (on) set(v);
        })
        .catch(() => {});
    return () => {
      on = false;
    };
  }, [mcp]);
  return (
    <div className="welcome network-start">
      <div className="team" aria-hidden>
        {[1, 0, 3].map((n) => (
          <img key={n} alt="" src={peerImage(n)} />
        ))}
      </div>
      <button className="open-desk" onClick={open}>
        <Activity />
        {t("Network overview", "نمای شبکه")}
        <ArrowUpRight />
      </button>
      <h1>
        {device ? (
          <bdi>{device}</bdi>
        ) : (
          t("Choose your router", "روتر را انتخاب کنید")
        )}
      </h1>
      <div className="brief-list">
        {devices.map((d) => {
          const r = values.find(
              (x) => x.device === d && x.tool === "get_system_resources",
            ),
            m = r?.metric;
          return (
            <button
              key={d}
              onClick={() => select(d)}
              aria-pressed={d === device}
            >
              <Router />
              <bdi>{d}</bdi>
              {r ? (
                <span dir="ltr">
                  CPU {r.value.match(/CPU (\d+%)/)?.[1]}{" "}
                  {m?.kind === "memory" &&
                    " · RAM " + ((100 * m.used) / m.total).toFixed(1) + "%"}
                  <small>
                    {new Date(r.at).toLocaleString(t("en-GB", "fa-IR"))}
                  </small>
                </span>
              ) : (
                <ArrowUpRight />
              )}
            </button>
          );
        })}
      </div>
      {device ? (
        <div className="suggest">
          {[
            [
              t("Traffic by interface", "ترافیک رابط‌ها"),
              "monitor_interface_traffic",
            ],
            [t("CPU & memory", "پردازنده و حافظه"), "get_system_resources"],
            [
              t("VPN activity", "فعالیت VPN"),
              "list_wireguard_peers, get_ppp_active, get_ipsec_active_peers",
            ],
            [
              t("Active routes", "مسیرهای فعال"),
              "list_routes, list_ipv6_routes",
            ],
          ].map(([label, ops]) => (
            <B
              key={ops}
              variant="outline"
              onClick={() =>
                prompt(
                  t("Read only. Report ", "فقط خواندن. گزارش ") +
                    label +
                    " (" +
                    ops +
                    ")",
                )
              }
            >
              {label}
              <ArrowUpRight />
            </B>
          ))}
        </div>
      ) : (
        !devices.length && (
          <p>{t("Chat without a router", "گفت‌وگو بدون روتر")}</p>
        )
      )}
    </div>
  );
}
