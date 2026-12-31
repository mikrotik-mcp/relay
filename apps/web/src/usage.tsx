import { ScrollArea } from "@/components/ui/scroll-area";
import { useUrlTab } from "./use-url-tab";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  Bot,
  ChevronUp,
  Gauge,
  Database,
  Download,
  RefreshCw,
  SlidersHorizontal,
} from "lucide-react";
import { FieldSelect } from "@/components/ui/field-select";
import { SegmentedControl } from "@/components/affect/segmented-control";
import { DatePicker } from "@/components/affect/date-picker";
import { api, useLang, type State } from "./ui";
import { PlanCard, type Plan } from "./plan";
import { brand, catalog } from "./provider-catalog";
import "../styles/usage.css";

const empty = {
  n: 0,
  cost: 0,
  priced: 0,
  input: 0,
  output: 0,
  measured: 0,
  generated: 0,
  cached: 0,
  cacheReports: 0,
  cacheInput: 0,
  writes: 0,
  writeReports: 0,
  audioMs: 0,
  completed: 0,
};
type Stats = typeof empty;
type Group = "model" | "agent" | "day" | "skill" | "provider" | "month";
type Metric = "cost" | "tokens" | "requests";
type Row = Stats & { _id: string };
type Daily = Stats & { _id: { day: string; provider: string } };
type Report = {
  daily: Daily[];
  model: Row[];
  agent: Row[];
  skill: Row[];
  sessions: number;
  user: number;
  assistant: number;
  agents: [string, string][];
};
type Page = { items: State["usage"]; next: string | null };
const colors = [
  "#d25083",
  "#d4a7ed",
  "#649fe8",
  "#3bc6ae",
  "#e5a152",
  "#9981e4",
];
const compact = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 2,
});
const number = (v: number) => compact.format(v);
const money = (value: number) =>
  (value / 1e6).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: value > 0 && value < 10000 ? 6 : 2,
  });
const percent = (value: number, total: number) =>
  total ? ((100 * value) / total).toFixed(1) + "%" : "—";
const calendar = (s: string) =>
  new Date(s + "T12:00:00Z").toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
const date = (v: number) => new Date(v).toISOString().slice(0, 10);
const dayMs = 86400000;
function add(sum: Stats, row: Stats) {
  for (const key of Object.keys(empty) as (keyof Stats)[]) sum[key] += row[key];
  return sum;
}
function groupBy(rows: Daily[], key: (r: Daily) => string) {
  const groups = new Map<string, Stats>();
  for (const row of rows) {
    const id = key(row);
    groups.set(id, add(groups.get(id) ?? { ...empty }, row));
  }
  return [...groups].map(([_id, values]) => ({ _id, ...values }));
}
function value(r: Stats, m: Metric) {
  return m === "cost"
    ? r.cost
    : m === "requests"
      ? r.n
      : Math.max(0, r.input + r.output - r.cached);
}
function display(r: Stats, m: Metric, exact = false) {
  if (m === "cost")
    return r.priced ? money(r.cost) + (r.priced < r.n ? "*" : "") : "—";
  if (m === "tokens" && !r.measured && !r.generated) return "—";
  return exact ? value(r, m).toLocaleString("en-US") : number(value(r, m));
}
function cache(r: Stats) {
  return percent(r.cached, r.cacheInput);
}
function provider(state: State, key: string) {
  const profile = state.profiles.find((p) => p.key === key);
  const id = profile ? brand(profile) : key === "local-codex" ? "chatgpt" : key;
  const entry = catalog.find(([name]) => name === id);
  return {
    name: profile?.name ?? entry?.[1] ?? (key || "Relay"),
    Icon: entry?.[2] ?? (key === "demo" ? Bot : SlidersHorizontal),
  };
}

function Chart({
  rows,
  metric,
  from,
  to,
  providers,
  state,
}: {
  rows: Daily[];
  metric: Metric;
  from: string;
  to: string;
  providers: Row[];
  state: State;
}) {
  const t = useLang();
  const [details, show] = useState(false);
  const [focus, highlight] = useState("");
  const { daily, bins, unit } = useMemo(() => {
    const sorted = [...rows].sort((a, b) => a._id.day.localeCompare(b._id.day));
    const first = from || sorted[0]._id.day,
      last = to || sorted.at(-1)!._id.day;
    const span = 1 + (Date.parse(last) - Date.parse(first)) / dayMs;
    const unit = span > 120 ? "month" : span > 45 ? "week" : "day";
    function bucket(day: string) {
      if (unit === "month") return day.slice(0, 7) + "-01";
      const time = Date.parse(day);
      return unit === "week"
        ? date(time - ((new Date(time).getUTCDay() + 6) % 7) * dayMs)
        : day;
    }
    const bins = new Map<string, Map<string, Stats>>();
    for (const row of sorted) {
      const id = bucket(row._id.day);
      const group = bins.get(id) ?? new Map<string, Stats>();
      group.set(
        row._id.provider,
        add(group.get(row._id.provider) ?? { ...empty }, row),
      );
      bins.set(id, group);
    }
    const totals: Row[] = [];
    const cursor = new Date(bucket(first));
    // Avoid materializing empty centuries for an open-ended manual date range.
    const keys = new Set(bins.keys());
    if (span <= 366 * 10)
      while (cursor.getTime() <= Date.parse(last)) {
        keys.add(date(cursor.getTime()));
        if (unit === "month") cursor.setUTCMonth(cursor.getUTCMonth() + 1);
        else cursor.setUTCDate(cursor.getUTCDate() + (unit === "week" ? 7 : 1));
      }
    for (const _id of [...keys].sort()) {
      const total = { ...empty };
      for (const stat of bins.get(_id)?.values() ?? []) add(total, stat);
      totals.push({ ...total, _id });
    }
    return { daily: totals, bins, unit };
  }, [rows, from, to]);
  const series = new Map(
    providers.map((r, i) => [
      r._id,
      { ...provider(state, r._id), color: colors[i % colors.length], index: i },
    ]),
  );
  const days = new Map<string, Daily[]>();
  for (const [day, group] of bins) {
    days.set(
      day,
      [...group].map(([provider, r]) => ({ ...r, _id: { day, provider } })),
    );
  }
  const max = daily.reduce(
    (high, row) => Math.max(high, value(row, metric)),
    0,
  );
  const step = 10 ** Math.floor(Math.log10(Math.max(1, max) / 4));
  const top = 4 * Math.ceil(Math.max(1, max) / 4 / step) * step;
  const frequency =
    unit === "month"
      ? t("Monthly", "ماهانه")
      : unit === "week"
        ? t("Weekly", "هفتگی")
        : t("Daily", "روزانه");
  const kind =
    metric === "cost"
      ? t("cost", "هزینه")
      : metric === "tokens"
        ? t("tokens", "توکن")
        : t("requests", "درخواست");
  const label = t(frequency + " " + kind, kind + " " + frequency);
  const selected = daily.find((r) => r._id === focus);
  return (
    <section className="u-chart" aria-label={label}>
      <div className="u-heading">
        <h3>{label}</h3>
        <button
          className="u-link"
          aria-expanded={details}
          onClick={() => show(!details)}
        >
          {details
            ? t("View chart", "نمایش نمودار")
            : t("View daily data", "نمایش داده‌های روزانه")}
        </button>
      </div>
      {details ? (
        <ScrollArea axis="both" className="u-scroll u-daily">
          <table>
            <thead>
              <tr>
                <th>UTC</th>
                <th>{t("Provider", "ارائه‌دهنده")}</th>
                <th>{t("Requests", "درخواست")}</th>
                <th>{t("Tokens", "توکن")}</th>
                <th>USD</th>
              </tr>
            </thead>
            <tbody>
              {[...rows]
                .sort((a, b) => b._id.day.localeCompare(a._id.day))
                .map((r) => (
                  <tr key={r._id.day + r._id.provider}>
                    <td>{r._id.day}</td>
                    <td>{series.get(r._id.provider)?.name}</td>
                    <td>{r.n}</td>
                    <td>{display(r, "tokens", true)}</td>
                    <td>{display(r, "cost")}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </ScrollArea>
      ) : (
        <div className="u-graph" dir="ltr">
          {[4, 3, 2, 1, 0].map((i) => (
            <div
              key={i}
              className="u-gridline"
              style={{ bottom: i * 25 + "%" }}
            >
              <small>
                {i > 0 &&
                  (metric === "cost"
                    ? money((i * top) / 4)
                    : number((i * top) / 4))}
              </small>
            </div>
          ))}
          <div className="usage-plot" onPointerLeave={() => highlight("")}>
            {daily.map((r, i) => {
              const stack = days.get(r._id) ?? [];
              const tick =
                (daily.length - i - 1) %
                  Math.max(1, Math.ceil(daily.length / 7)) ===
                0;
              return (
                <div
                  key={r._id}
                  className="u-column"
                  data-selected={focus === r._id}
                  onPointerEnter={() => highlight(r._id)}
                >
                  {r.n > 0 && (
                    <button
                      aria-label={r._id + " · " + display(r, metric, true)}
                      onFocus={() => highlight(r._id)}
                      onBlur={() => highlight("")}
                      onClick={() => highlight(r._id)}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") highlight("");
                      }}
                    >
                      <i
                        style={{
                          height: (100 * value(r, metric)) / top + "%",
                          animationDelay: Math.min(i * 12, 360) + "ms",
                        }}
                      >
                        {stack
                          .sort(
                            (a, b) =>
                              series.get(a._id.provider)!.index -
                              series.get(b._id.provider)!.index,
                          )
                          .map((part) => (
                            <b
                              key={part._id.provider}
                              style={{
                                flexGrow: value(part, metric),
                                background: series.get(part._id.provider)!
                                  .color,
                              }}
                            />
                          ))}
                      </i>
                    </button>
                  )}
                  {tick && (
                    <time
                      data-narrow={
                        (daily.length - i - 1) %
                          Math.max(1, 2 * Math.ceil(daily.length / 7)) ===
                        0
                      }
                      dateTime={r._id}
                    >
                      {unit === "month" ? r._id.slice(0, 7) : calendar(r._id)}
                    </time>
                  )}
                </div>
              );
            })}
          </div>
          {selected && (
            <div
              className="u-tip"
              style={{
                left:
                  daily.indexOf(selected) < daily.length / 2 ? "auto" : "6px",
                right:
                  daily.indexOf(selected) < daily.length / 2 ? "6px" : "auto",
              }}
            >
              <strong>
                {unit === "week" ? t("Week of ", "هفتهٔ ") : ""}
                {unit === "month" ? selected._id.slice(0, 7) : selected._id} ·
                UTC
              </strong>
              {(days.get(focus) ?? []).map((part) => (
                <div key={part._id.provider}>
                  <i
                    className="u-dot"
                    style={{ background: series.get(part._id.provider)?.color }}
                  />
                  {series.get(part._id.provider)?.name}
                  <bdi>{display(part, metric, true)}</bdi>
                </div>
              ))}
              {!selected.n && t("No requests", "بدون درخواست")}
            </div>
          )}
          {!max && (
            <div className="u-unpriced">
              {metric === "cost"
                ? t(
                    "No priced usage in this period",
                    "مصرف قیمت‌گذاری‌شده‌ای در این بازه نیست",
                  )
                : t("No measured values", "بدون مقدار ثبت‌شده")}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function Summary({
  report,
  state,
  metric,
  from,
  to,
}: {
  report: Report;
  state: State;
  metric: Metric;
  from: string;
  to: string;
}) {
  const t = useLang();
  const rows = report.daily;
  const totals = rows.reduce(add, { ...empty });
  const providers = groupBy(rows, (r) => r._id.provider).sort(
    (a, b) => value(b, metric) - value(a, metric),
  );
  const [group, select] = useUrlTab<Group>("agent", ["model", "agent", "day", "skill", "provider", "month"]);
  const groups: Record<Group, string> = {
    model: t("Model", "مدل"),
    agent: t("Agent", "عامل"),
    day: t("Day", "روز"),
    skill: t("Skill", "مهارت"),
    provider: t("Provider", "سرویس"),
    month: t("Month", "ماه"),
  };
  const data =
    group === "day" || group === "month"
      ? groupBy(rows, (r) =>
          r._id.day.slice(0, group === "month" ? 7 : 10),
        ).sort((a, b) => b._id.localeCompare(a._id))
      : group === "provider"
        ? providers
        : [...report[group]].sort(
            (a, b) => value(b, metric) - value(a, metric),
          );
  function title(key: string) {
    if (group === "agent")
      return key
        ? (report.agents.find(([id]) => id === key)?.[1] ?? key)
        : t("Direct usage", "مصرف مستقیم");
    if (group === "provider") return provider(state, key).name;
    if (group === "skill") {
      const skill = state.skills.find((s) => s.id === key);
      return skill
        ? t(skill.name, skill.fa)
        : key || t("No skill", "بدون مهارت");
    }
    return key || "—";
  }
  const label =
    metric === "cost"
      ? t("Cost", "هزینه")
      : metric === "tokens"
        ? t("Tokens", "توکن")
        : t("Requests", "درخواست");
  const stats = [
    [
      t("Tokens without cache reads", "توکن بدون خواندن کش"),
      totals.cacheReports
        ? number(totals.input + totals.output - totals.cached)
        : "—",
    ],
    [t("Cache hit rate", "نرخ استفاده از کش"), cache(totals)],
    [
      t("Processed tokens with cache reads", "توکن پردازش‌شده با کش"),
      totals.measured || totals.generated
        ? number(totals.input + totals.output)
        : "—",
    ],
    [
      t("Cached input", "ورودی کش‌شده"),
      totals.cacheReports ? number(totals.cached) : "—",
    ],
    [
      t("Uncached input", "ورودی خارج از کش"),
      totals.cacheReports ? number(totals.cacheInput - totals.cached) : "—",
    ],
    [
      t("Cache creation", "نوشتن در کش"),
      totals.writeReports ? number(totals.writes) : "—",
    ],
    [t("User messages", "پیام‌های کاربر"), number(report.user)],
    [
      t("Completed assistant messages", "پاسخ‌های کامل دستیار"),
      number(report.assistant),
    ],
    [t("Output", "خروجی"), totals.generated ? number(totals.output) : "—"],
    [t("Input", "ورودی"), totals.measured ? number(totals.input) : "—"],
    [
      t("Completed requests", "درخواست‌های کامل"),
      totals.completed.toLocaleString("en-US"),
    ],
    [
      t("Audio duration", "مدت صدا"),
      +(totals.audioMs / 1000).toFixed(2) + " s",
    ],
  ];
  const secondary =
    metric !== "tokens" ? "tokens" : totals.priced ? "cost" : "requests";
  const share = (row: Stats) =>
    display(row, metric) === "—"
      ? "—"
      : percent(value(row, metric), value(totals, metric));
  return (
    <>
      <div className="usage-overview">
        <section
          aria-label={t("Usage summary", "خلاصه مصرف")}
          className="u-overview"
        >
          <strong dir="ltr">
            {display(totals, metric) === "—"
              ? t("Unknown", "نامشخص")
              : display(totals, metric)}
          </strong>
          <div className="u-caption">
            <div>
              {report.sessions} {t("sessions", "گفت‌وگو")} ·{" "}
              {metric === "cost"
                ? t("API estimate · USD", "برآورد API · دلار")
                : label}
            </div>
            {totals.cacheInput > 0 && (
              <div>
                {cache(totals)} {t("cache hit rate", "نرخ استفاده از کش")}
              </div>
            )}
            {totals.priced < totals.n && (
              <div>
                {totals.priced > 0 ? "* " : ""}
                {totals.n - totals.priced}{" "}
                {t(
                  "requests have no price and are excluded from cost estimates.",
                  "درخواست قیمت ندارند و در برآورد هزینه لحاظ نشده‌اند.",
                )}
              </div>
            )}
            {(totals.measured < totals.n ||
              totals.generated < totals.n ||
              totals.cacheReports < totals.measured) && (
              <div>
                {t(
                  "Token and cache totals include reported values only.",
                  "آمار توکن و کش فقط شامل مقادیر گزارش‌شده است.",
                )}
              </div>
            )}
          </div>
          <ul>
            {providers.map((row, i) => {
              const { name, Icon } = provider(state, row._id);
              return (
                <li key={row._id}>
                  <div>
                    <i
                      className="u-dot"
                      style={{ background: colors[i % colors.length] }}
                    />
                    <Icon size={16} />
                    <bdi>{name}</bdi>
                    <bdi dir="ltr">{display(row, metric)}</bdi>
                  </div>
                  <small>
                    {share(row) !== "—" && (
                      <>
                        {share(row)}{" "}
                        {metric === "cost"
                          ? t("of known cost", "از هزینهٔ مشخص")
                          : t("of total", "از کل")}{" "}
                        ·{" "}
                      </>
                    )}
                    {display(row, secondary) === "—" ||
                    secondary === "requests" ? (
                      <>
                        {row.n} {t("requests", "درخواست")}
                      </>
                    ) : (
                      <>
                        {display(row, secondary)}{" "}
                        {secondary === "tokens"
                          ? t("tokens", "توکن")
                          : t("estimated", "برآوردی")}
                      </>
                    )}
                  </small>
                </li>
              );
            })}
          </ul>
        </section>
        <Chart {...{ state, providers, metric, from, to, rows }} />
      </div>
      <section className="u-totals">
        <h3>{t("Totals", "مجموع")}</h3>
        <dl>
          {stats.map(([name, v]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>
                <bdi dir="ltr">{v}</bdi>
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <section>
        <div className="u-heading">
          <h3>{t("Breakdown", "تفکیک مصرف")}</h3>
          <SegmentedControl<Group>
            variant="tray"
            size="md"
            kind="tabs"
            aria-label={t("Usage breakdown", "تفکیک مصرف")}
            options={(Object.keys(groups) as Group[]).map((k) => ({
              value: k,
              label: groups[k],
            }))}
            value={group}
            onChange={select}
          />
        </div>
        <ScrollArea axis="both" className="u-scroll">
          <table>
            <thead>
              <tr>
                <th>{groups[group]}</th>
                <th>{label}</th>
                <th>{t("Share", "سهم")}</th>
                <th>
                  {secondary === "cost"
                    ? t("Cost", "هزینه")
                    : secondary === "requests"
                      ? t("Requests", "درخواست")
                      : t("Tokens", "توکن")}
                </th>
                <th>{t("Cache hit rate", "نرخ استفاده از کش")}</th>
              </tr>
            </thead>
            <tbody>
              {data.map((r) => {
                const Icon =
                  group === "provider"
                    ? provider(state, r._id).Icon
                    : group === "agent"
                      ? Bot
                      : null;
                return (
                  <tr key={r._id}>
                    <td title={r._id}>
                      {Icon && <Icon size={16} />}
                      <bdi>{title(r._id)}</bdi>
                    </td>
                    <td>{display(r, metric)}</td>
                    <td>{share(r)}</td>
                    <td>{display(r, secondary)}</td>
                    <td>{cache(r)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </ScrollArea>
      </section>
    </>
  );
}

function Plans({ state, plan }: { state: State; plan: Plan }) {
  const t = useLang();
  const [open, toggle] = useState(true);
  const linked = state.subscription?.online && state.subscription.enabled;
  const { limit, cap } = state.policy;
  return (
    <section className="u-plans">
      <button
        className="u-expand"
        onClick={() => toggle(!open)}
        aria-expanded={open}
      >
        {t("Your plans", "اشتراک‌های شما")}
        <span>
          {!open && (
            <bdi>
              {state.requests.toLocaleString("en-US")} /{" "}
              {limit.toLocaleString("en-US")}
            </bdi>
          )}
          <ChevronUp size={16} />
        </span>
      </button>
      {open && (
        <div className="u-cards">
          {linked && <PlanCard plan={plan} />}
          <div className="u-quota">
            <div>
              <Bot size={17} />
              <strong>Relay</strong>
              <small>{t("Monthly limit", "سقف ماهانه")}</small>
            </div>
            <div>
              {t("Requests this month", "درخواست‌های این ماه")}
              <bdi dir="ltr">
                {state.requests.toLocaleString("en-US")} /{" "}
                {limit.toLocaleString("en-US")}
              </bdi>
            </div>
            <progress
              aria-label={t("Monthly requests", "درخواست‌های ماهانه")}
              value={state.requests}
              max={Math.max(1, limit)}
            />
            <small>
              {t("Monthly estimates and holds", "برآورد و رزرو ماهانه")}
              <bdi>
                {state.unpriced ? t("Unknown", "نامشخص") : money(state.micros)}
                {cap != null && " / " + money(cap)}
              </bdi>
            </small>
            {cap != null && state.micros >= cap * 0.8 && (
              <em role="status">{t("Budget warning", "هشدار بودجه")}</em>
            )}
            {state.requests >= limit * 0.8 && (
              <em role="status">
                {t(
                  "Monthly request limit approaching or reached",
                  "نزدیک سقف ماهانه یا در سقف مجاز",
                )}
              </em>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

export default function Usage({
  state,
  plan,
  reload,
  usageBar,
}: {
  state: State;
  plan: Plan;
  reload: () => Promise<void>;
  usageBar: HTMLDivElement | null;
}) {
  const t = useLang();
  const [period, choose] = useState("30");
  const [start, From] = useState(""),
    [end, To] = useState("");
  const [agent, pick] = useState("");
  const [metric, setMetric] = useState<Metric>();
  const [data, setData] = useState<{ report: Report; history: Page }>();
  const [updated, stampReport] = useState<Date>();
  const [failed, error] = useState(false),
    [busy, loading] = useState(false),
    [more, paging] = useState(false);
  const custom = period === "custom";
  const from = custom
    ? start
    : period === "all"
      ? ""
      : date(Date.now() - (Number(period) - 1) * dayMs);
  const to = custom ? end : period === "all" ? "" : date(Date.now());
  const invalid = !!(from && to && to < from);
  const query = new URLSearchParams({ from, to, agent }).toString();
  useEffect(() => {
    let active = true;
    error(false);
    setData(undefined);
    paging(false);
    if (invalid) return;
    Promise.all([
      api("usage?group=dashboard&" + query),
      api("history?kind=usage&" + query),
    ])
      .then(([report, history]) => {
        if (active) {
          setData({ report, history });
          stampReport(new Date());
        }
      })
      .catch(() => {
        if (active) error(true);
      });
    return () => {
      active = false;
    };
  }, [state, query, invalid]);
  const report = data?.report;
  const history = data?.history;
  const mode =
    metric ??
    (report?.daily.some((r) => r.priced)
      ? "cost"
      : report?.daily.some((r) => r.measured || r.generated)
        ? "tokens"
        : "requests");
  const agents: [string, string][] = [
    ["", t("All agents", "همهٔ عامل‌ها")],
    ["direct", t("Direct usage", "مصرف مستقیم")],
    ...(report?.agents ?? []),
  ];
  if (!agents.some(([key]) => key === agent)) agents.push([agent, agent]);
  const headline = report?.daily.reduce(add, { ...empty });
  const toolbar = (
    <>
      <span className="u-rings">
        {(
          [
            [
              t("Monthly requests", "درخواست‌های ماهانه"),
              state.requests,
              state.policy.limit,
              Gauge,
            ],
            [
              t("Cache hit rate", "نرخ استفاده از کش"),
              headline?.cached ?? 0,
              headline?.cacheInput ?? 0,
              Database,
            ],
          ] as const
        ).map(
          ([label, used, total, Icon]) =>
            total > 0 && (
              <span
                key={label}
                title={label}
                aria-label={label + " " + percent(used, total)}
                role="img"
              >
                <Icon size={14} />
                <i
                  style={{
                    background:
                      "conic-gradient(var(--ink) " +
                      percent(used, total) +
                      ", var(--track) 0)",
                  }}
                />
                {percent(used, total)}
              </span>
            ),
        )}
      </span>
      <FieldSelect
        label={t("Usage agents", "عامل مصرف‌کننده")}
        options={agents}
        value={agent}
        onChange={pick}
      />
      <FieldSelect
        label={t("Usage metric", "معیار مصرف")}
        options={[
          ["cost", t("Cost", "هزینه")],
          ["tokens", t("Tokens", "توکن")],
          ["requests", t("Requests", "درخواست")],
        ]}
        value={mode}
        onChange={(m) => setMetric(m as Metric)}
      />
      <FieldSelect
        label={t("Usage period", "بازه مصرف")}
        options={[
          ["7", t("7 days", "۷ روز")],
          ["30", t("30 days", "۳۰ روز")],
          ["90", t("90 days", "۹۰ روز")],
          ["365", t("1 year", "۱ سال")],
          ["all", t("All time", "همهٔ زمان‌ها")],
          ["custom", t("Custom", "دلخواه")],
        ]}
        value={period}
        onChange={choose}
      />
      <button
        className="u-refresh"
        aria-label={t("Refresh usage", "به‌روزرسانی مصرف")}
        disabled={busy}
        onClick={async () => {
          loading(true);
          try {
            await Promise.all([reload(), plan.refresh()]);
          } catch {
            error(true);
          } finally {
            loading(false);
          }
        }}
      >
        <RefreshCw size={16} />
      </button>
    </>
  );
  const stamp = (d: Date) =>
    date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  return (
    <div className="usage">
      {usageBar && createPortal(toolbar, usageBar)}
      {custom && (
        <div className="u-range">
          <DatePicker
            label={t("From", "از")}
            locale={t("en-US", "fa-IR-u-ca-gregory")}
            placeholder={t("Choose date", "انتخاب تاریخ")}
            value={start ? new Date(start + "T12:00:00") : null}
            onChange={(d) => From(stamp(d))}
          />
          <DatePicker
            label={t("To", "تا")}
            locale={t("en-US", "fa-IR-u-ca-gregory")}
            placeholder={t("Choose date", "انتخاب تاریخ")}
            value={end ? new Date(end + "T12:00:00") : null}
            onChange={(d) => To(stamp(d))}
          />
          <button
            className="u-link"
            onClick={() => {
              From("");
              To("");
              choose("30");
            }}
          >
            {t("Clear dates", "پاک کردن تاریخ‌ها")}
          </button>
        </div>
      )}
      <Plans {...{ state, plan }} />
      {invalid ? (
        <p role="alert">
          {t(
            "End date must be on or after the start date.",
            "تاریخ پایان باید پس از شروع یا هم‌زمان با آن باشد.",
          )}
        </p>
      ) : failed ? (
        <p role="alert">
          {t(
            "Could not load usage. Refresh to retry.",
            "دریافت مصرف ناموفق بود. دوباره به‌روزرسانی کنید.",
          )}
        </p>
      ) : !data ? (
        <p role="status">{t("Loading usage…", "دریافت مصرف…")}</p>
      ) : !data.report.daily.length ? (
        <div className="u-empty">
          <Bot />
          <h3>{t("No usage in this period", "در این بازه مصرفی ثبت نشده")}</h3>
          <button
            className="u-link"
            onClick={() => {
              choose("all");
              pick("");
            }}
          >
            {t("Show all usage", "نمایش همهٔ مصرف")}
          </button>
        </div>
      ) : (
        <>
          <Summary
            state={state}
            report={data.report}
            metric={mode}
            from={from}
            to={to}
          />
          <section>
            <div className="u-heading">
              <h3>
                {t("Request history", "تاریخچهٔ درخواست‌ها")}{" "}
                <small>{history?.items.length} · UTC</small>
              </h3>
              <a className="u-link" href={"/api/usage?csv=1&" + query} download>
                <Download size={15} />
                CSV
              </a>
            </div>
            <ScrollArea axis="both" className="u-scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      t("Model", "مدل"),
                      t("Date", "تاریخ"),
                      t("Latency", "تأخیر"),
                      t("Input / output", "ورودی / خروجی"),
                      t("Audio", "صدا"),
                      "USD",
                    ].map((x) => (
                      <th key={x}>{x}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {history?.items.map((a, i) => (
                    <tr key={i}>
                      <td>
                        <bdi>{a.model || "—"}</bdi>
                      </td>
                      <td>
                        {new Date(a.created)
                          .toISOString()
                          .slice(0, 19)
                          .replace("T", " ")}
                      </td>
                      <td>{a.ms == null ? "—" : a.ms + " ms"}</td>
                      <td>
                        <bdi dir="ltr">
                          {a.input ?? "—"} / {a.output ?? "—"}
                        </bdi>
                      </td>
                      <td>
                        {a.audioMs == null ? "—" : a.audioMs / 1000 + " s"}
                      </td>
                      <td>{a.micros == null ? "—" : money(a.micros)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollArea>
            {history?.next && (
              <button
                className="u-link"
                disabled={more}
                onClick={async () => {
                  paging(true);
                  try {
                    const page: Page = await api(
                      "history?kind=usage&" + query + "&before=" + history.next,
                    );
                    setData((prev) =>
                      prev === data
                        ? {
                            ...prev,
                            history: {
                              items: [...history.items, ...page.items],
                              next: page.next,
                            },
                          }
                        : prev,
                    );
                  } catch {
                    error(true);
                  } finally {
                    paging(false);
                  }
                }}
              >
                {t("Load older usage", "سوابق قدیمی‌تر")}
              </button>
            )}
          </section>
          <footer className="u-foot">
            <details>
              <summary>{t("About usage", "دربارهٔ مصرف")}</summary>
              <p>
                {t(
                  "Tokens exclude reported cache reads. Requests include audio and title generation. Monthly limits are independent of these filters. All dates use UTC.",
                  "توکن‌ها شامل خواندن‌های گزارش‌شده از کش نیستند. درخواست‌ها شامل صدا و تولید عنوان هستند. محدودیت‌های ماهانه مستقل از فیلترها هستند. تاریخ‌ها بر اساس UTC نمایش داده می‌شوند.",
                )}
              </p>
            </details>
            <small>
              {t("Updated", "به‌روز شده")} · {updated?.toLocaleTimeString()}
            </small>
          </footer>
        </>
      )}
    </div>
  );
}
