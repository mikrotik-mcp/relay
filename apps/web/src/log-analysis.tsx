import { useEffect, useState, type ReactNode } from "react";
import { usePageVisible } from "./live-state";
import {
  ChevronDown,
  Check,
  CircleAlert,
  Clock3,
  Copy,
  Download,
  FileText,
  ListChecks,
  LoaderCircle,
  Maximize2,
  Minimize2,
  Radio,
  Router,
  ScanText,
  ShieldCheck,
  Sparkles,
  SquarePen,
  X,
  Trash2,
} from "lucide-react";
import { FieldCheckbox } from "@/components/ui/field-checkbox";
import { FieldSelect } from "@/components/ui/field-select";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { Evidence, LogReport } from "../../../packages/core/log-report";
import type { WatchModel } from "./live-watch";
import { Answer } from "./answer";
import { api, download, useLang } from "./ui";
import "../styles/log-analysis.css";

export type AnalysisProps = {
  devices: string[];
  menu: ReactNode;
  mcp: string;
  revision: string;
  model?: WatchModel;
};

export function LogAnalysis({
  devices,
  initial,
  mcp,
  revision,
  menu,
  model,
  selected,
  reset,
  unpick,
  open,
  show,
}: AnalysisProps & {
  initial: string[];
  selected: Evidence[];
  reset: () => void;
  unpick: (index: number) => void;
  open: boolean;
  show: (v: boolean) => void;
}) {
  const t = useLang();
  const path = "log-reports/" + mcp;
  const visible = usePageVisible();
  const [list, set] = useState<LogReport[]>([]);
  const [restricted, deny] = useState(false);
  const [chosen, choose] = useState<string[]>();
  const [duration, minutes] = useState("60");
  const [question, ask] = useState("");
  const [busy, lock] = useState(false);
  const [error, warn] = useState("");
  const [refresh, update] = useState(0);
  const [focus, view] = useState("");
  const [offline, fail] = useState(false);
  const targets = chosen ?? initial;
  const selectedDevices = [...new Set(selected.map((r) => r.device))];
  const running = (r: LogReport) =>
    r.status === "collecting" || r.status === "analyzing";
  const active = list.filter(running);
  const watch = active.find((r) => r.minutes);
  const analysis = active.find((r) => !r.minutes);
  const reports = list.filter((r) => !running(r));
  const labels = {
    collecting: t("Collecting", "در حال جمع‌آوری"),
    analyzing: t("Analyzing", "در حال تحلیل"),
    done: t("Report ready", "گزارش آماده"),
    failed: t("Analysis failed", "تحلیل ناموفق"),
    empty: t("No events captured", "رخدادی ثبت نشد"),
  };
  useEffect(() => {
    if (!visible) return;
    const controller = new AbortController();
    let stopped = false,
      timer: ReturnType<typeof setTimeout>;
    async function read() {
      let delay = 15000;
      try {
        const rows: LogReport[] = await api(
          path,
          undefined,
          "GET",
          controller.signal,
        );
        if (stopped) return;
        set(rows);
        deny(false);
        fail(false);
        if (rows.some(running))
          delay = rows.some((r) => r.status === "analyzing") ? 2500 : 8000;
      } catch (e) {
        if (stopped) return;
        set([]);
        const hidden = e instanceof Error && e.message === "403";
        deny(hidden);
        fail(!hidden);
      }
      timer = setTimeout(read, delay);
    }
    void read();
    return () => {
      stopped = true;
      controller.abort();
      clearTimeout(timer);
    };
  }, [path, refresh, visible]);
  async function submit(watch: boolean) {
    if (!model || busy) return;
    warn("");
    lock(true);
    try {
      const { key } = await api(path, {
        ...model,
        revision,
        lang: t("en", "fa"),
        question,
        minutes: watch ? Number(duration) : 0,
        devices: watch ? targets : selectedDevices,
        selected: watch ? [] : selected,
      });
      view(key);
      if (!watch) reset();
      update((n) => n + 1);
    } catch (e) {
      warn(
        e instanceof Error && e.message === "409"
          ? t(
              "An analysis is already running.",
              "یک تحلیل از همین نوع در حال اجراست.",
            )
          : t(
              "Could not start. Check live access, model and privacy settings.",
              "تحلیل شروع نشد. دسترسی زنده، مدل و تنظیمات حریم خصوصی را بررسی کنید.",
            ),
      );
    } finally {
      lock(false);
    }
  }
  async function remove(r: LogReport) {
    if (
      !window.confirm(
        r.status === "collecting"
          ? t(
              "Cancel collection and discard its events?",
              "جمع‌آوری متوقف و رخدادهای این گزارش پاک شوند؟",
            )
          : t("Delete this report?", "این گزارش پاک شود؟"),
      )
    )
      return;
    lock(true);
    try {
      await api(path + "/" + r.key, undefined, "DELETE");
      update((n) => n + 1);
    } catch {
      warn(t("Could not remove report", "حذف گزارش ناموفق بود"));
    } finally {
      lock(false);
    }
  }
  const time = new Intl.DateTimeFormat(t("en", "fa"), {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  if (restricted)
    return (
      <div className="la-note">
        {t(
          "Log analysis is unavailable in privacy mode.",
          "در حالت حریم خصوصی تحلیل لاگ غیرفعال است.",
        )}
      </div>
    );
  return (
    <section className="la" data-open={open}>
      <div className="la-bar">
        <button
          className="la-open"
          aria-expanded={open}
          onClick={() => show(!open)}
        >
          <Sparkles />
          {t("AI analysis", "تحلیل هوش مصنوعی")}
          <ChevronDown />
        </button>
        {!open && selected.length > 0 && (
          <button onClick={() => show(true)}>
            <bdi>{selected.length}/48</bdi>
            {t("selected", "انتخاب شده")}
          </button>
        )}
        {!open &&
          (active.length ? active : list.slice(0, 1)).map((r) => (
            <button
              key={r.key}
              className="la-state"
              data-status={r.status}
              onClick={() => {
                view(r.key);
                show(true);
              }}
            >
              {running(r) ? <Radio /> : <FileText />}
              {labels[r.status]} ·{" "}
              {time.format(r.status === "collecting" ? r.end : r.start)}
            </button>
          ))}
        {open && menu}
      </div>
      {open && (
        <div className="la-body">
          {!model && (
            <p role="alert">
              {t(
                "Choose a model to analyze logs.",
                "برای تحلیل لاگ‌ها مدل انتخاب کنید.",
              )}
            </p>
          )}
          <div className="la-input">
            <SquarePen aria-hidden />
            <input
              maxLength={800}
              dir="auto"
              value={question}
              onChange={(e) => ask(e.target.value)}
              aria-label={t("Analysis focus", "موضوع تحلیل")}
              placeholder={t(
                "Optional focus, e.g. What happened just before the disconnect?",
                "موضوع دلخواه، مثلاً قبل از قطع ارتباط چه اتفاقی افتاده؟",
              )}
            />
            {question && (
              <button
                aria-label={t("Clear focus", "پاک کردن موضوع")}
                onClick={() => ask("")}
              >
                <X />
              </button>
            )}
          </div>
          <div className="la-grid">
            <section className="la-source">
              <div className="la-line">
                <h3>
                  <ScanText />
                  {t("Selected events", "رخدادهای انتخابی")}
                </h3>
                <bdi className="la-count">{selected.length}/48</bdi>
                {!!selected.length && (
                  <button
                    className="la-clear"
                    aria-label={t("Clear selection", "پاک کردن انتخاب‌ها")}
                    onClick={reset}
                  >
                    {t("Clear", "پاک کردن")}
                  </button>
                )}
              </div>
              {selected.length ? (
                <ScrollArea className="la-selection">
                  {selected.map((e, i) => (
                    <div className="la-event" key={i}>
                      <div>
                        <div className="la-meta">
                          <i data-level={e.level} title={e.level} />
                          <bdi>{e.device}</bdi>
                          <time dir="ltr">
                            {e.at == null ? "—" : clock(e.at)}
                          </time>
                        </div>
                        <p dir="auto">{e.summary}</p>
                      </div>
                      <button
                        aria-label={
                          t("Deselect event", "حذف از انتخاب") + " " + (i + 1)
                        }
                        onClick={() => unpick(i)}
                      >
                        <X />
                      </button>
                    </div>
                  ))}
                </ScrollArea>
              ) : (
                <div className="la-empty">
                  {analysis ? (
                    <>
                      <LoaderCircle className="la-spin" />
                      {t(
                        "Analyzing selected events",
                        "در حال تحلیل رخدادهای انتخابی",
                      )}
                      <bdi>{analysis.model}</bdi>
                    </>
                  ) : (
                    <>
                      <ListChecks />
                      {t(
                        "Check events in the log below. Your selection stays when you filter.",
                        "رخدادها را از فهرست پایین انتخاب کنید. با تغییر فیلتر، انتخاب‌ها باقی می‌مانند.",
                      )}
                    </>
                  )}
                </div>
              )}
              <div className="la-line la-actions">
                <button
                  className="la-go"
                  disabled={
                    offline || busy || !model || !selected.length || !!analysis
                  }
                  onClick={() => submit(false)}
                >
                  {analysis ? (
                    <LoaderCircle className="la-spin" />
                  ) : (
                    <Sparkles />
                  )}
                  {t("Analyze selection", "تحلیل موارد انتخابی")}
                </button>
                {!!selected.length && (
                  <small>
                    {selectedDevices.length}{" "}
                    {t(
                      selectedDevices.length === 1 ? "router" : "routers",
                      "روتر",
                    )}
                  </small>
                )}
              </div>
            </section>
            {watch ? (
              <section className="la-source la-watch">
                <div className="la-line">
                  <h3>
                    <Radio />
                    {labels[watch.status]}
                  </h3>
                  <small>
                    <bdi>{watch.model}</bdi>
                  </small>
                  {watch.status === "collecting" && (
                    <button
                      className="la-clear"
                      disabled={busy}
                      onClick={() => remove(watch)}
                    >
                      {t("Cancel", "لغو")}
                    </button>
                  )}
                </div>
                <WatchClock report={watch} />
                <ScrollArea className="la-sources">
                  <Distribution report={watch} />
                </ScrollArea>
                {!!watch.gaps.length && <Gap report={watch} />}
              </section>
            ) : (
              <section className="la-source la-watch">
                <div className="la-line">
                  <h3>
                    <Clock3 />
                    {t("Upcoming window", "پایش از همین لحظه")}
                  </h3>
                  <bdi className="la-count">
                    {targets.length}/{devices.length}
                  </bdi>
                  {devices.length > 1 && devices.length <= 16 && (
                    <button
                      className="la-clear"
                      onClick={() =>
                        choose(targets.length === devices.length ? [] : devices)
                      }
                    >
                      {targets.length === devices.length
                        ? t("Clear all", "لغو همه")
                        : t("Select all", "انتخاب همه")}
                    </button>
                  )}
                </div>
                <ScrollArea className="la-devices">
                  {devices.map((d) => (
                    <FieldCheckbox
                      key={d}
                      label={<bdi>{d}</bdi>}
                      checked={targets.includes(d)}
                      disabled={!targets.includes(d) && targets.length >= 16}
                      onChange={() =>
                        choose(
                          targets.includes(d)
                            ? targets.filter((v) => v !== d)
                            : [...targets, d],
                        )
                      }
                    />
                  ))}
                </ScrollArea>
                <small>
                  {t(
                    "Watches all new events, even after you leave. Filters do not apply.",
                    "همهٔ رخدادهای جدید، بدون فیلتر و حتی پس از خروج از صفحه پایش می‌شوند.",
                  )}
                </small>
                <div className="la-line la-actions">
                  <FieldSelect
                    label={t("Watch duration", "مدت پایش")}
                    value={duration}
                    onChange={minutes}
                    options={["1", "5", "15", "30", "60", "120"].map((v) => [
                      v,
                      t("Next " + v + " min", v + " دقیقهٔ آینده"),
                    ])}
                  />
                  <button
                    className="la-go"
                    disabled={offline || busy || !model || !targets.length}
                    onClick={() => submit(true)}
                  >
                    <Radio />
                    {t("Start watch", "شروع پایش")}
                  </button>
                </div>
              </section>
            )}
          </div>
          <small className="la-privacy">
            <ShieldCheck />
            {t(
              "One model request per report. Redacted logs may still contain IPs and names. Reports expire after 24 hours.",
              "هر گزارش یک درخواست به مدل می‌فرستد. نام‌ها و IPها ممکن است در لاگ بمانند. گزارش‌ها پس از ۲۴ ساعت پاک می‌شوند.",
            )}
          </small>
          {(offline || error) && (
            <p role="alert">
              {error ||
                t(
                  "Could not refresh reports. Retrying…",
                  "به‌روزرسانی گزارش‌ها ناموفق بود. تلاش دوباره…",
                )}
            </p>
          )}
          {reports.length > 0 && (
            <section className="la-archive">
              <h3>
                <FileText />
                {t("Reports", "گزارش‌ها")}
                <span>{reports.length}</span>
              </h3>
              {reports.map((r) => (
                <article
                  className="la-report"
                  key={r.key}
                  data-status={r.status}
                >
                  <div className="la-line">
                    <button
                      className="la-toggle"
                      aria-expanded={focus === r.key}
                      onClick={() => view(focus === r.key ? "" : r.key)}
                    >
                      {r.status === "done" ? <Check /> : <CircleAlert />}
                      <span>
                        <span className="la-title">
                          {r.minutes
                            ? r.minutes + t(" min watch", " دقیقه پایش")
                            : t("Selection", "انتخابی")}
                          <span>{labels[r.status]}</span>
                        </span>
                        <small>
                          <bdi>{time.formatRange(r.start, r.end)}</bdi> ·{" "}
                          <bdi>{r.model}</bdi>
                        </small>
                      </span>
                      <span className="la-total">
                        <bdi>{total(r).toLocaleString()}</bdi>
                        <small>{t("events", "رخداد")}</small>
                      </span>
                      <ChevronDown />
                    </button>
                    <button
                      className="la-delete"
                      aria-label={t("Remove report", "حذف گزارش")}
                      disabled={busy}
                      onClick={() => remove(r)}
                    >
                      <Trash2 />
                    </button>
                  </div>
                  {!!r.gaps.length && <Gap report={r} />}
                  {focus === r.key && (
                    <div className="la-detail">
                      <Distribution report={r} />
                      {r.text && <ReportText report={r} />}
                      {r.status === "failed" && (
                        <p role="alert">
                          {t(
                            "Check MCP access and model availability before trying again.",
                            "پیش از تلاش دوباره، دسترسی MCP و مدل را بررسی کنید.",
                          )}
                        </p>
                      )}
                      {r.status === "empty" && (
                        <p>
                          {t(
                            "No events were received during this window.",
                            "در این بازه رخدادی دریافت نشد.",
                          )}
                        </p>
                      )}
                    </div>
                  )}
                </article>
              ))}
            </section>
          )}
        </div>
      )}
    </section>
  );
}

const clock = (at: number) => new Date(at).toLocaleTimeString("en-GB");
const total = (report: LogReport) =>
  report.counts.reduce((sum, n) => sum + n, 0);

function WatchClock({ report }: { report: LogReport }) {
  const t = useLang();
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const { start, end } = report;
  const seconds = Math.max(0, Math.ceil((end - now) / 1000));
  const progress = Math.max(0, Math.min(1, (now - start) / (end - start)));
  return (
    <div className="la-clock">
      <div
        className="la-dial"
        role="progressbar"
        aria-label={t("Watch progress", "پیشرفت پایش")}
        aria-valuenow={Math.floor(progress * 100)}
      >
        <svg viewBox="0 0 80 80" aria-hidden>
          <circle cx="40" cy="40" r="36" opacity=".16" />
          <circle
            cx="40"
            cy="40"
            r="36"
            pathLength="100"
            strokeDasharray="100"
            strokeDashoffset={100 * (1 - progress)}
            strokeLinecap="round"
          />
          <circle
            cx="40"
            cy="40"
            r="29"
            pathLength="120"
            strokeDasharray="1 3"
            opacity=".47"
          />
        </svg>
        <bdi>{Math.floor(progress * 100)}%</bdi>
      </div>
      <div>
        <div className="la-line">
          <bdi>{total(report).toLocaleString()}</bdi>
          {t("events", "رخداد")}
        </div>
        <small dir="ltr">
          {clock(start)} – {clock(end)}
        </small>
        <span>
          {seconds > 0 ? (
            <>
              <bdi dir="ltr">
                {Math.floor(seconds / 60)}:
                {String(seconds % 60).padStart(2, "0")}
              </bdi>{" "}
              {t("remaining", "باقی‌مانده")}
            </>
          ) : (
            t("Preparing report…", "در حال تهیهٔ گزارش…")
          )}
        </span>
      </div>
    </div>
  );
}

function Distribution({ report }: { report: LogReport }) {
  const sum = total(report);
  return (
    <div className="la-distribution">
      {report.devices.map((d, i) => {
        const n = report.counts[i];
        return (
          <div key={d} data-gap={report.gaps.includes(d)}>
            <Router aria-hidden />
            <bdi>{d}</bdi>
            <span aria-hidden>
              <i style={{ width: (sum ? (n * 100) / sum : 0) + "%" }} />
            </span>
            <bdi>{n.toLocaleString()}</bdi>
          </div>
        );
      })}
    </div>
  );
}

function Gap({ report }: { report: LogReport }) {
  const t = useLang();
  return (
    <p className="la-gap">
      <CircleAlert />
      {t("Incomplete coverage", "پوشش ناقص")} ·{" "}
      <bdi>{report.gaps.join(" · ")}</bdi>
    </p>
  );
}

function ReportText({ report }: { report: LogReport }) {
  const t = useLang();
  const [full, expand] = useState(false);
  const [copied, mark] = useState<boolean>();
  useEffect(() => {
    if (copied === undefined) return;
    const timeout = setTimeout(() => mark(undefined), 2500);
    return () => clearTimeout(timeout);
  }, [copied]);
  const text = report.text!;
  return (
    <div className="la-paper">
      <div className="la-line">
        <button aria-expanded={full} onClick={() => expand(!full)}>
          {full ? <Minimize2 /> : <Maximize2 />}
          {full ? t("Collapse", "جمع کردن") : t("Full report", "گزارش کامل")}
        </button>
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              mark(true);
            } catch {
              mark(false);
            }
          }}
        >
          {copied ? <Check /> : <Copy />}
          <span aria-live="polite">
            {copied === undefined
              ? t("Copy", "کپی")
              : copied
                ? t("Copied", "کپی شد")
                : t("Copy failed", "کپی نشد")}
          </span>
        </button>
        <button
          onClick={() => download("relay-logs-" + report.start + ".md", text)}
        >
          <Download />
          Markdown
        </button>
      </div>
      <ScrollArea className="la-result" data-full={full}>
        <div dir="auto" className="answer">
          <Answer>{text}</Answer>
        </div>
      </ScrollArea>
    </div>
  );
}
