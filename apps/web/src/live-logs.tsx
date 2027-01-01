import { FeedFailure } from "./pulse";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useLiveState } from "./live-state";
import { useRef, useState } from "react";
import {
  Activity,
  ChevronDown,
  ChevronsUp,
  CircleAlert,
  CircleHelp,
  Info,
  Bug,
  LockKeyhole,
  Router,
  Search,
  Snowflake,
  Sparkles,
  TriangleAlert,
  X,
} from "lucide-react";
import { FieldSelect } from "@/components/ui/field-select";
import { FieldCheckbox } from "@/components/ui/field-checkbox";
import { LogAnalysis, type AnalysisProps } from "./log-analysis";
import type { Frame, LogEvent } from "../../../packages/core/pulse";
import { useLang } from "./ui";
import "../styles/live-logs.css";

const clock = new Intl.DateTimeFormat("en-GB", { timeStyle: "medium" });
const stamp = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
}).format;
const bins = 60;
const colors = [
  "var(--rx)",
  "var(--log-mint)",
  "var(--log-purple)",
  "var(--tx)",
  "var(--log-red)",
];
const levels = new Map([
  ["info", Info],
  ["debug", Bug],
  ["warning", TriangleAlert],
  ["warn", TriangleAlert],
  ["critical", CircleAlert],
  ["error", CircleAlert],
]);

type Entry = LogEvent & { device: string; color: string };
const eventId = (e: Entry) => JSON.stringify([e.device, e.key]);

function draftCounts(rows: Entry[]) {
  const sources = new Map<string, Map<string, number>>();
  for (const { device, level, topic } of rows) {
    const counts = sources.get(device) ?? new Map<string, number>();
    const key = level + " · " + topic;
    counts.set(key, (counts.get(key) ?? 0) + 1);
    sources.set(device, counts);
  }
  return [...sources]
    .map(([device, counts]) =>
      [
        device,
        ...[...counts]
          .sort((a, b) => b[1] - a[1])
          .map(([k, n]) => k + " × " + n),
      ].join("\n"),
    )
    .join("\n\n");
}

export function LiveLogs({
  targets,
  frames,
  draft,
  canAnalyzeLogs,
  ...analysis
}: {
  targets: string[];
  frames: Record<string, Frame>;
  draft: (text: string) => void;
  canAnalyzeLogs: boolean;
} & AnalysisProps) {
  const t = useLang();
  const view = [analysis.mcp, analysis.revision, targets, canAnalyzeLogs];
  const [query, search] = useLiveState(["log-query", ...view], "");
  const [level, severity] = useLiveState(["log-level", ...view], "");
  const [source, select] = useLiveState(["log-source", ...view], "");
  const [snapshot, freeze] = useLiveState<typeof frames | undefined>(["log-hold", ...view], undefined);
  const [detail, inspect] = useState("");
  const [entries, save] = useLiveState<[string, Entry][]>(["log-picks", ...view], []);
  const picked = new Map(entries);
  const anchor = useRef("");
  const [overLimit, setOverLimit] = useState(false);
  function pick(items: Map<string, Entry>) {
    setOverLimit(items.size > 48);
    if (items.size <= 48) save([...items]);
  }
  const [open, show] = useLiveState(["log-analysis", ...view], false);
  const feed = useRef<HTMLDivElement>(null);
  const scope = snapshot ?? frames;
  const needle = query.trim().toLowerCase();
  const options = new Set<string>();
  if (level) options.add(level);
  const time: number[] = [];
  const tracks = targets.map((device, i) => {
    const frame = scope[device + "/logs"];
    const color = colors[i % colors.length];
    const events = (frame?.logs ?? []).filter((e) => {
      options.add(e.level);
      if (e.at !== null) time.push(e.at);
      return (
        (!level || level === e.level) &&
        (!needle ||
          [device, e.level, e.topic, e.summary].some((v) =>
            v.toLowerCase().includes(needle),
          ))
      );
    });
    return { device, frame, color, events };
  });
  const start = Math.min(...time),
    end = Math.max(...time);
  const width = (end - start) / bins || 1;
  const bucket = (at: number) =>
    Math.min(bins - 1, Math.floor((at - start) / width));
  const series = tracks.map(({ events }) => {
    const values = Array<number>(bins).fill(0);
    for (const { at } of events) if (at !== null) values[bucket(at)]++;
    return values;
  });
  const peak = Math.max(1, ...series.flat());
  const rows = tracks
    .flatMap(({ device, color, events }) =>
      source && source !== device
        ? []
        : [...events].reverse().map((e) => ({ ...e, device, color })),
    )
    .sort((a, b) => (b.at ?? -Infinity) - (a.at ?? -Infinity));
  const at = detail ? rows.find((e) => eventId(e) === detail)?.at : null;
  const cursor = at == null ? -1 : bucket(at);
  const ready = tracks.some(
    ({ device, frame }) => (!source || source === device) && frame?.logs,
  );
  const filtered = !!(source || level || query);
  function toggle(index: number, checked: boolean, shift: boolean) {
    if (!snapshot) freeze(frames);
    const start = shift ? rows.findIndex((row) => eventId(row) === anchor.current) : -1;
    if (start < 0) anchor.current = eventId(rows[index]);
    const from = start < 0 ? index : start;
    const next = new Map(picked);
    for (const row of rows.slice(Math.min(from, index), Math.max(from, index) + 1)) {
      if (!row.summary) continue;
      if (checked) next.set(eventId(row), row);
      else next.delete(eventId(row));
    }
    pick(next);
  }
  function top() {
    inspect("");
    if (feed.current) feed.current.scrollTop = 0;
  }
  function follow() {
    top();
    freeze(undefined);
  }
  function clear() {
    top();
    search("");
    severity("");
    select("");
  }
  return (
    <section className="logbook" aria-label={t("Log stream", "جریان لاگ‌ها")}>
      <div className="log-head">
        <h2>
          <Activity />
          {t("Log stream", "جریان لاگ‌ها")}{" "}
          <bdi>{ready ? rows.length : "—"}</bdi>
        </h2>
        <button
          className="log-hold"
          disabled={!snapshot && !ready}
          aria-pressed={!!snapshot}
          onClick={() => (snapshot ? follow() : freeze(frames))}
        >
          {snapshot ? <ChevronsUp /> : <Snowflake />}
          {snapshot ? t("Follow", "دنبال کردن") : t("Freeze", "توقف نمایش")}
        </button>
        <button
          className="log-draft"
          disabled={!rows.length}
          onClick={() =>
            draft(
              t(
                "Explain these log counts. Read only.",
                "این تعداد رخداد را فقط به‌صورت خواندنی تحلیل کن.",
              ) +
                "\n" +
                draftCounts(rows),
            )
          }
        >
          <Sparkles />
          {t("Draft analysis", "پیش‌نویس تحلیل")}
        </button>
      </div>
      <ScrollArea className="log-tracks">
        {tracks.map(({ device, frame, color, events }, i) => (
          <button
            key={device}
            aria-pressed={source === device}
            onClick={() => {
              top();
              select(source === device ? "" : device);
            }}
            title={frame ? stamp(frame.at) : undefined}
          >
            <span className="log-source">
              <Router style={{ color }} />
              <bdi>{device}</bdi>
            </span>
            {!frame?.logs || frame.fault ? (
              <small>
                {frame?.fault
                  ? <FeedFailure frame={frame} />
                  : t("Waiting for data", "منتظر داده")}
              </small>
            ) : (
              <span
                className="log-strip"
                dir="ltr"
                style={{ color }}
                aria-hidden
              >
                {series[i].map((n, j) => (
                  <i
                    key={j}
                    title={
                      time.length && start + j * width <= end
                        ? clock.format(start + j * width) + " · " + n
                        : undefined
                    }
                    data-cursor={cursor === j || undefined}
                    style={
                      n
                        ? {
                            height: Math.max(4, (n / peak) * 100) + "%",
                            background: "currentColor",
                          }
                        : undefined
                    }
                  />
                ))}
              </span>
            )}
            <b>{frame?.logs ? events.length : "—"}</b>
          </button>
        ))}
        {!!time.length && (
          <div className="log-axis" dir="ltr">
            <span>{stamp(start)}</span>
            <span>{stamp(end)}</span>
          </div>
        )}
      </ScrollArea>
      <div className="log-tools">
        <label>
          <Search />
          <input
            type="search"
            dir="auto"
            aria-label={t("Search logs", "جست‌وجوی لاگ")}
            placeholder={t(
              "Search messages, topics or routers",
              "جست‌وجوی پیام، موضوع یا روتر",
            )}
            value={query}
            onChange={(e) => {
              top();
              search(e.target.value);
            }}
          />
        </label>
        <FieldSelect
          label={t("Severity", "شدت")}
          value={level}
          onChange={(v) => {
            top();
            severity(v);
          }}
          options={[
            ["", t("All levels", "همه سطوح")],
            ...[...options].sort().map((v) => [v, v] as [string, string]),
          ]}
        />
        {filtered && (
          <button onClick={clear}>
            <X />
            {t("Clear", "پاک کردن")}
          </button>
        )}
      </div>
      {canAnalyzeLogs && (
        <LogAnalysis
          {...analysis}
          initial={source ? [source] : targets}
          open={open}
          show={show}
          selected={[...picked.values()].map(
            ({ device, at, level, topic, summary }) => ({
              device,
              at,
              level,
              topic,
              summary,
            }),
          )}
          reset={() => {
            anchor.current = "";
            pick(new Map());
          }}
          unpick={(index) => {
            const next = new Map(picked);
            const key = [...next.keys()][index];
            if (anchor.current === key) anchor.current = "";
            next.delete(key);
            pick(next);
          }}
        />
      )}
      {overLimit && (
        <p role="alert" className="px-4 py-2 text-sm">
          {t("Select a smaller range. You can analyze up to 48 events at once.",
            "بازهٔ کوچک‌تری انتخاب کنید. هر بار می‌توانید حداکثر ۴۸ رخداد را تحلیل کنید.")}
        </p>
      )}
      <ScrollArea
        className="log-feed"
        viewport={{
          ref: feed,
          onScroll: (e) => {
            if (!snapshot && ready && e.currentTarget.scrollTop > 32)
              freeze(frames);
          },
        }}
      >
        <ol>
          {rows.map((e, index) => {
            const key = eventId(e),
              expanded = key === detail,
              Icon = levels.get(e.level) ?? CircleHelp;
            return (
              <li key={key} data-picked={picked.has(key)}>
                {canAnalyzeLogs && (
                  <FieldCheckbox
                    aria-label={
                      t("Select log", "انتخاب لاگ") +
                      " · " +
                      e.device +
                      " · " +
                      (e.at === null ? e.topic : clock.format(e.at))
                    }
                    checked={picked.has(key)}
                    disabled={
                      !e.summary || (!picked.has(key) && picked.size >= 48)
                    }
                    onChange={({ currentTarget, nativeEvent }) =>
                      toggle(index, currentTarget.checked, nativeEvent instanceof MouseEvent && nativeEvent.shiftKey)
                    }
                  />
                )}
                <button
                  aria-expanded={expanded}
                  onClick={() => {
                    if (!snapshot) freeze(frames);
                    inspect(expanded ? "" : key);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") inspect("");
                  }}
                >
                  <time dir="ltr">
                    {e.at === null ? "—" : clock.format(e.at)}
                  </time>
                  <bdi className="log-device" style={{ color: e.color }}>
                    {e.device}
                  </bdi>
                  <span className="log-level" data-level={e.level}>
                    <Icon />
                    {e.level}
                  </span>
                  <span className="log-text">
                    {(e.topic !== "other" || expanded) && (
                      <small>{e.topic}</small>
                    )}
                    {e.summary ? (
                      <bdi>{e.summary}</bdi>
                    ) : (
                      <span className="log-hidden">
                        <LockKeyhole />
                        {t("Message unavailable", "متن در دسترس نیست")}
                      </span>
                    )}
                    {expanded && e.at !== null && <small>{stamp(e.at)}</small>}
                  </span>
                  <ChevronDown />
                </button>
              </li>
            );
          })}
        </ol>
      </ScrollArea>
      {!rows.length && (
        <p role="status">
          {!ready
            ? t("Waiting for log data", "در انتظار دریافت لاگ")
            : filtered
              ? t("No matching events", "رخداد منطبق وجود ندارد")
              : t("No events reported", "رخدادی گزارش نشده است")}
        </p>
      )}
    </section>
  );
}
