import { ScrollArea } from "@/components/ui/scroll-area";
import { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Cable,
  Clock3,
  Radio,
  UsersRound,
  ChevronLeft,
  ChevronRight,
  Search,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import type { Metric } from "../../../packages/core/telemetry";
import type { VpnPage, VpnSnapshot } from "../../../packages/core/openvpn";
import { api, useLang } from "./ui";
import "../styles/openvpn.css";

type Usage = Extract<Metric, { kind: "openvpn" }>;

type Format = (n: number, bytes: boolean) => string;
type Account = VpnSnapshot["users"][number];

export function OpenVpnUsage({
  report,
  format,
  path,
  ready,
  live,
}: {
  report: Usage;
  format: Format;
  path?: string;
  ready?: boolean;
  live?: VpnSnapshot;
}) {
  const t = useLang(),
    still = useReducedMotion();
  const [stored, save] = useState<VpnSnapshot>();
  const snapshot = live ?? stored;
  const [busy, wait] = useState(!!ready);
  const [error, fail] = useState(false);
  const [selected, select] = useState<string>();
  const [query, filter] = useState("");
  const [picked, pick] = useState<string>();
  const card = useRef<HTMLDivElement>(null);
  const users = snapshot?.users ?? [];
  const match = users.findIndex((u) => u.user === selected);
  const index = match < 0 ? undefined : match;
  const account = index === undefined ? undefined : users[index];
  const matches = users
    .map((u, i) => ({ u, i }))
    .filter(({ u }) =>
      u.user.toLowerCase().includes(query.trim().toLowerCase()),
    );
  const locale = t("en-GB", "fa-IR");
  const sum = users.reduce((n, u) => n + u.total.totalBytes, 0);
  const volume = account ?? report;
  const current = volume.daily.find((d) => d.day === picked) ?? volume.total;
  useEffect(() => {
    if (!path || !ready) return;
    let live = true;
    api(path, { action: "snapshot" })
      .then((data) => {
        if (live) save(data);
      })
      .catch(() => {
        if (live) fail(true);
      })
      .finally(() => {
        if (live) wait(false);
      });
    return () => {
      live = false;
    };
  }, [path, ready]);
  function show(next?: number) {
    const previous = index;
    if (next === undefined && !matches.some(({ i }) => i === previous))
      filter("");
    select(next === undefined ? undefined : users[next]?.user);
    pick(undefined);
    requestAnimationFrame(() => {
      const target = card.current?.querySelector<HTMLElement>(
        next === undefined ? '[data-user="' + previous + '"]' : ".ov-back",
      );
      target?.focus({ preventScroll: true });
      (next === undefined ? target : card.current)?.scrollIntoView({
        block: "nearest",
        behavior: still ? "instant" : "smooth",
      });
    });
  }
  return (
    <div ref={card} className="ov-report">
      {account && index !== undefined && (
        <div className="ov-person">
          <button type="button" className="ov-back" onClick={() => show()}>
            <UsersRound size={15} />
            {t("All users", "همهٔ کاربران")}
          </button>
          <bdi>{account.user}</bdi>
          <button
            type="button"
            className="ov-step"
            disabled={!index}
            aria-label={t("Previous user", "کاربر قبلی")}
            onClick={() => show(index - 1)}
          >
            <ChevronLeft size={17} />
          </button>
          <button
            type="button"
            className="ov-step"
            disabled={index >= users.length - 1}
            aria-label={t("Next user", "کاربر بعدی")}
            onClick={() => show(index + 1)}
          >
            <ChevronRight size={17} />
          </button>
        </div>
      )}
      <UsageChart
        report={report}
        format={format}
        account={account}
        picked={picked}
        setPicked={pick}
      />
      {(path || live) && report.total.connections > 0 && (
        <div className="ov-private">
          {account && index !== undefined && snapshot ? (
            <Sessions
              key={index + ":" + picked}
              path={path}
              index={index}
              day={picked}
              total={current.connections}
              snapshot={snapshot}
              format={format}
            />
          ) : (
            <>
              <div className="ov-user-head">
                <strong>{t("Usage by user", "مصرف به تفکیک کاربر")}</strong>
                {users.length > 5 && (
                  <label>
                    <Search size={14} />
                    <input
                      type="search"
                      dir="auto"
                      aria-label={t("Search users", "جست‌وجوی کاربران")}
                      placeholder={t("Search users", "جست‌وجوی کاربران")}
                      value={query}
                      onChange={(e) => filter(e.target.value)}
                    />
                  </label>
                )}
              </div>
              {snapshot ? (
                <>
                  <div className="ov-hint">
                    {t("Full report · ", "کل گزارش · ")}
                    <bdi dir="ltr">{snapshot.asOf}</bdi>
                  </div>
                  <ScrollArea className="ov-users-area"><div className="ov-users">
                    {matches.map(({ u, i }) => {
                      const s = u.total,
                        pct = sum ? (s.totalBytes / sum) * 100 : 0;
                      return (
                        <button
                          type="button"
                          key={u.user}
                          data-user={i}
                          onClick={() => show(i)}
                        >
                          <span
                            className="ov-avatar"
                            data-live={!!s.activeConnections}
                            aria-hidden="true"
                          >
                            {Array.from(u.user)[0].toUpperCase()}
                          </span>
                          <span className="ov-user-line">
                            <bdi>{u.user}</bdi>
                            <span>
                              {s.connections.toLocaleString(locale)}{" "}
                              {t("sessions", "نشست")}
                            </span>
                          </span>
                          <span className="ov-share">
                            <bdi dir="ltr">{format(s.totalBytes, true)}</bdi>
                            <small>
                              {sum
                                ? Intl.NumberFormat(locale, {
                                    style: "percent",
                                    maximumFractionDigits: 1,
                                  }).format(pct / 100)
                                : "—"}
                            </small>
                          </span>
                          <span className="ov-meter" aria-hidden="true">
                            <motion.span
                              initial={still ? false : { scaleX: 0 }}
                              animate={{ scaleX: 1 }}
                              transition={{ duration: 0.36 }}
                              style={{ width: pct + "%" }}
                            >
                              <span style={{ flex: s.downloadBytes }} />
                              <span style={{ flex: s.uploadBytes }} />
                            </motion.span>
                          </span>
                          <ChevronRight className="ov-go" size={16} />
                        </button>
                      );
                    })}
                    {!matches.length && (
                      <p>{t("No matching users", "کاربری پیدا نشد")}</p>
                    )}
                  </div></ScrollArea>
                </>
              ) : path ? (
                <button
                  className="ov-fetch"
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    wait(true);
                    fail(false);
                    try {
                      save(
                        await api(path, {
                          action: ready ? "snapshot" : "load",
                        }),
                      );
                    } catch {
                      fail(true);
                    } finally {
                      wait(false);
                    }
                  }}
                >
                  {busy
                    ? t("Loading users…", "در حال دریافت کاربران…")
                    : ready
                      ? t("Retry", "تلاش دوباره")
                      : t(
                          "Load user details from MCP",
                          "دریافت جزئیات کاربران از MCP",
                        )}
                </button>
              ) : null}
              {error && (
                <p role="alert">
                  {t(
                    "User breakdown unavailable.",
                    "جزئیات کاربران در دسترس نیست.",
                  )}
                </p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function Sessions({
  path,
  index,
  day,
  total,
  snapshot,
  format,
}: {
  path?: string;
  index: number;
  day?: string;
  total: number;
  snapshot: VpnSnapshot;
  format: Format;
}) {
  const t = useLang(),
    locale = t("en-GB", "fa-IR");
  const [page, setPage] = useState<VpnPage>();
  const [busy, wait] = useState(false),
    [error, fail] = useState(false);
  const items =
    page?.items ??
    snapshot.recent.filter(
      (s) =>
        s.user === snapshot.users[index].user &&
        (!day || s.started.slice(0, 10) === day),
    );
  const offset = page?.offset ?? 0;
  async function load(offset: number) {
    if (!path) return;
    wait(true);
    fail(false);
    try {
      setPage(await api(path, { action: "sessions", index, day, offset }));
    } catch {
      fail(true);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <div className="ov-user-head">
        <strong>{t("Sessions", "نشست‌ها")}</strong>
        <span dir="ltr">
          {items.length > 0 &&
            `${(offset + 1).toLocaleString(locale)}–${(offset + items.length).toLocaleString(locale)} / `}
          {(page?.totalMatching ?? total).toLocaleString(locale)}
        </span>
      </div>
      <div className="ov-hint">
        {page
          ? t("Updated from MCP", "به‌روزشده از MCP")
          : t("Report snapshot", "زمان گزارش")}{" "}
        · <bdi dir="ltr">{page?.asOf ?? snapshot.asOf}</bdi>
      </div>
      {items.length > 0 && (
        <ScrollArea className="ov-session-list-area" key={page?.offset ?? "recent"}><div className="ov-session-list" >
          <header>
            <span>{t("Start / End", "شروع و پایان")}</span>
            <span>{t("Download / Upload", "دانلود و آپلود")}</span>
            <span>{t("Total / Duration", "حجم و مدت")}</span>
          </header>
          {items.map((s, i) => (
            <div key={i}>
              <span>
                <bdi dir="ltr">{s.started}</bdi>
                <small>
                  {s.active ? (
                    <strong>{t("Active", "فعال")}</strong>
                  ) : s.ended ? (
                    <bdi dir="ltr">{s.ended}</bdi>
                  ) : (
                    t("Closed", "پایان‌یافته")
                  )}
                </small>
              </span>
              <span>
                <bdi dir="ltr">
                  <ArrowDown size={13} aria-label={t("Download", "دانلود")} />
                  {format(s.downloadBytes, true)}
                </bdi>
                <bdi dir="ltr">
                  <ArrowUp size={13} aria-label={t("Upload", "آپلود")} />
                  {format(s.uploadBytes, true)}
                </bdi>
              </span>
              <span>
                <bdi dir="ltr">{format(s.totalBytes, true)}</bdi>
                <small>
                  <bdi dir="ltr">
                    {[
                      Math.floor(s.durationSeconds / 3600),
                      Math.floor(s.durationSeconds / 60) % 60,
                      s.durationSeconds % 60,
                    ]
                      .map((n) => String(n).padStart(2, "0"))
                      .join(":")}
                  </bdi>
                </small>
              </span>
            </div>
          ))}
        </div></ScrollArea>
      )}
      {!items.length && (
        <p>
          {page
            ? t("No sessions returned.", "نشستی برنگشت.")
            : t(
                "No matching rows in the recent sample.",
                "در نمونهٔ اخیر، ردیفی برای این انتخاب نیست.",
              )}
        </p>
      )}
      {error && (
        <p role="alert">
          {t(
            "Could not read sessions. Try again.",
            "خواندن نشست‌ها ناموفق بود. دوباره تلاش کنید.",
          )}
        </p>
      )}
      {busy ? (
        <div role="status" className="ov-hint">
          {t("Reading sessions from MCP…", "در حال خواندن نشست‌ها از MCP…")}
        </div>
      ) : path && !page && items.length < total ? (
        <button type="button" className="ov-fetch" onClick={() => load(0)}>
          {t("Browse sessions from MCP", "مشاهدهٔ نشست‌ها از MCP")}
        </button>
      ) : (
        page && (
          <div className="ov-pages">
            {offset > 0 && (
              <button
                type="button"
                onClick={() => load(Math.max(0, offset - 50))}
              >
                {t("Previous", "قبلی")}
              </button>
            )}
            {page.hasMore && page.items.length > 0 && (
              <button type="button" onClick={() => load(offset + items.length)}>
                {t("Next", "بعدی")}
              </button>
            )}
          </div>
        )
      )}
    </>
  );
}

function UsageChart({
  report,
  format,
  account,
  picked,
  setPicked,
}: {
  report: Usage;
  format: Format;
  account?: Account;
  picked?: string;
  setPicked: (day?: string) => void;
}) {
  const t = useLang(),
    still = useReducedMotion();
  const { source, from, to } = report;
  const { total, daily } = account ?? report;
  const selected = daily.find((d) => d.day === picked);
  const current: Account["total"] & { uniqueUsers?: number } =
    selected ?? total;
  const peak = Math.max(1, ...daily.map((d) => d.totalBytes));
  const locale = t("en-GB", "fa-IR-u-ca-gregory");
  const number = (n: number) => n.toLocaleString(locale);
  const date = (day: string) =>
    new Date(day + "T00:00:00Z").toLocaleDateString(locale, {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  const [amount, unit] = format(current.totalBytes, true).split(" ");
  const share = current.totalBytes
    ? (100 * current.downloadBytes) / current.totalBytes
    : null;
  const singleMonth = daily.every((d) => d.day.slice(0, 7) === to.slice(0, 7));
  const scale = Math.min(4, Math.floor(Math.log(peak) / Math.log(1024)));
  const axisUnit = format(1024 ** scale, true).split(" ")[1];
  const seconds = current.totalDurationSeconds;
  const duration =
    seconds >= 86400
      ? number(Math.floor(seconds / 86400)) +
        t("d ", " روز ") +
        number(Math.floor((seconds % 86400) / 3600)) +
        t("h", " س")
      : seconds >= 3600
        ? number(Math.floor(seconds / 3600)) +
          t("h ", " س ") +
          number(Math.floor((seconds % 3600) / 60)) +
          t("m", " د")
        : number(Math.floor(seconds / 60)) +
          t("m ", " د ") +
          number(seconds % 60) +
          t("s", " ث");
  const stats = [
    [Cable, t("Sessions", "نشست‌ها"), number(current.connections)],
    [Radio, t("Active", "فعال"), number(current.activeConnections)],
    [
      UsersRound,
      current.uniqueUsers !== undefined
        ? t("Unique users", "کاربران یکتا")
        : t("Closed", "پایان‌یافته"),
      number(
        current.uniqueUsers !== undefined
          ? current.uniqueUsers
          : current.connections - current.activeConnections,
      ),
    ],
    [Clock3, t("Total time", "جمع زمان"), duration],
  ] as const;
  return (
    <div className="ov-chart">
      <div className="ov-range">
        <bdi dir="ltr">
          {from && from !== to ? from + " – " : ""}
          {to}
        </bdi>
        <span>
          {source === "user-manager"
            ? "User Manager"
            : source === "local-history"
              ? t("Local history", "تاریخچهٔ محلی")
              : t("Live sessions only", "فقط نشست‌های زنده")}
        </span>
      </div>
      <div className="ov-summary" aria-live="polite" aria-atomic="true">
        <div className="ov-volume">
          <div
            className="ov-mix"
            role="img"
            aria-label={
              t("Download share", "سهم دانلود") +
              " " +
              (share === null ? "—" : number(Math.round(share)) + "%")
            }
          >
            <svg viewBox="0 0 100 100" aria-hidden="true">
              <circle
                cx="50"
                cy="50"
                r="44"
                stroke={share === null ? "var(--track)" : "var(--ov-out)"}
              />
              <motion.circle
                cx="50"
                cy="50"
                r="44"
                pathLength="100"
                stroke="var(--ov-in)"
                strokeDasharray="100 100"
                transform="rotate(-90 50 50)"
                initial={false}
                animate={{ strokeDashoffset: 100 - (share ?? 0) }}
                transition={{ duration: still ? 0 : 0.4 }}
              />
              <circle
                cx="50"
                cy="50"
                r="35"
                stroke="var(--sub)"
                strokeWidth="3"
                pathLength="60"
                strokeDasharray=".22 .78"
              />
            </svg>
            <bdi dir="ltr">
              <ArrowDown size={13} />
              {share === null ? "—" : number(Math.round(share)) + "%"}
            </bdi>
          </div>
          <div>
            <span>
              {selected
                ? t("Started on ", "شروع در ") + date(selected.day)
                : t("Total transfer", "کل ترافیک")}
            </span>
            <strong dir="ltr" title={number(current.totalBytes) + " B"}>
              {amount} <small>{unit}</small>
            </strong>
          </div>
        </div>
        <div className="ov-directions">
          <div>
            <ArrowDown size={16} />
            {t("Download", "دانلود")}{" "}
            <bdi dir="ltr">{format(current.downloadBytes, true)}</bdi>
          </div>
          <div>
            <ArrowUp size={16} />
            {t("Upload", "آپلود")}{" "}
            <bdi dir="ltr">{format(current.uploadBytes, true)}</bdi>
          </div>
        </div>
      </div>
      {daily.length ? (
        <>
          <div className="ov-controls">
            <span>
              {t("By session start date", "بر اساس تاریخ شروع نشست")} ·{" "}
              <bdi>{axisUnit}</bdi>
            </span>
            <button
              type="button"
              aria-pressed={!selected}
              onClick={() => setPicked(undefined)}
            >
              {t("All days", "همهٔ روزها")}
            </button>
          </div>
          <ScrollArea axis="horizontal" className="ov-days-area"><div
            className="ov-days"
            dir="ltr"
            role="group"
            aria-label={t("Select a start date", "انتخاب تاریخ شروع")}
          >
            {daily.map((d, i) => (
              <button
                type="button"
                key={d.day}
                aria-pressed={selected === d}
                onClick={() => setPicked(selected === d ? undefined : d.day)}
                title={d.day + " · " + format(d.totalBytes, true)}
                aria-label={d.day + " · " + format(d.totalBytes, true)}
              >
                <span className="ov-track">
                  <span
                    className="ov-value"
                    style={{ bottom: (100 * d.totalBytes) / peak + "%" }}
                  >
                    {d.totalBytes && d.totalBytes / 1024 ** scale < 0.01
                      ? "<0.01"
                      : number(
                          Number((d.totalBytes / 1024 ** scale).toFixed(2)),
                        )}
                  </span>
                  <motion.span
                    className="ov-stack"
                    initial={still ? false : { scaleY: 0 }}
                    animate={{ scaleY: 1 }}
                    transition={{
                      duration: 0.44,
                      delay: Math.min(i, 8) * 0.04,
                      ease: [0.22, 0.84, 0.24, 1],
                    }}
                    style={{ height: (100 * d.totalBytes) / peak + "%" }}
                  >
                    <span style={{ flex: d.uploadBytes }} />
                    <span style={{ flex: d.downloadBytes }} />
                  </motion.span>
                </span>
                <span dir="auto">
                  {singleMonth ? number(Number(d.day.slice(-2))) : date(d.day)}
                </span>
              </button>
            ))}
          </div></ScrollArea>
        </>
      ) : (
        <p className="ov-empty">
          {total.connections
            ? t("Daily breakdown unavailable", "تفکیک روزانه در دسترس نیست")
            : t(
                "No sessions in this report",
                "در این گزارش نشستی ثبت نشده است",
              )}
        </p>
      )}
      <dl className="ov-stats">
        {stats.map(([Icon, label, value]) => (
          <div key={label}>
            <dt>
              <Icon size={14} />
              {label}
            </dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
