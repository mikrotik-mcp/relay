import { useEffect, useState, type ReactNode } from "react";
import {
  ChevronDown,
  Clock3,
  ScanText,
  Sparkles,
  X,
  Trash2,
} from "lucide-react";
import { FieldCheckbox } from "@/components/ui/field-checkbox";
import { FieldSelect } from "@/components/ui/field-select";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { Evidence, LogReport } from "../../../packages/core/log-report";
import type { WatchModel } from "./live-watch";
import { Answer } from "./answer";
import { api, useLang } from "./ui";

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
  open,
  show,
}: AnalysisProps & {
  initial: string[];
  selected: Evidence[];
  reset: () => void;
  open: boolean;
  show: (v: boolean) => void;
}) {
  const t = useLang();
  const path = "log-reports/" + mcp;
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
  const labels = {
    collecting: t("Collecting", "در حال جمع‌آوری"),
    analyzing: t("Analyzing", "در حال تحلیل"),
    done: t("Report ready", "گزارش آماده"),
    failed: t(
      "Analysis failed. Check access and model availability.",
      "تحلیل ناموفق بود. دسترسی و مدل را بررسی کنید.",
    ),
    empty: t("No events captured", "رخدادی ثبت نشد"),
  };
  useEffect(() => {
    let stopped = false,
      timer: ReturnType<typeof setTimeout>;
    async function read() {
      let delay = 15000;
      try {
        const rows: LogReport[] = await api(path);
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
      clearTimeout(timer);
    };
  }, [path, refresh]);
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
  const time = (at: number) =>
    new Date(at).toLocaleString(t("en", "fa"), {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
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
    <section className="la">
      <div className="la-line">
        <button
          className="la-open"
          aria-expanded={open}
          onClick={() => show(!open)}
        >
          <Sparkles />
          {t("AI analysis", "تحلیل هوش مصنوعی")}
          <ChevronDown />
        </button>
        {selected.length > 0 && (
          <>
            <button onClick={() => show(true)}>
              <bdi>{selected.length}/48</bdi>
              {t("selected", "انتخاب شده")} · {selectedDevices.length}{" "}
              {t(selectedDevices.length === 1 ? "router" : "routers", "روتر")}
            </button>
            <button
              aria-label={t("Clear selection", "پاک کردن انتخاب‌ها")}
              onClick={reset}
            >
              <X />
            </button>
          </>
        )}
        {(active.length ? active : list.slice(0, 1)).map((r) => (
          <button
            key={r.key}
            className="la-state"
            onClick={() => {
              view(r.key);
              show(true);
            }}
          >
            <Clock3 />
            {labels[r.status]} ·{" "}
            {r.status === "collecting" ? time(r.end) : time(r.start)}
          </button>
        ))}
      </div>
      {open && (
        <div className="la-body">
          <div className="la-line">
            {menu}
            <small>
              {t(
                "One model request per report. Redacted messages may still contain IPs and names. Reports expire after 24 hours.",
                "برای هر گزارش یک درخواست به مدل ارسال می‌شود. متن پاک‌سازی‌شده ممکن است شامل IP و نام باشد. گزارش‌ها ۲۴ ساعت می‌مانند.",
              )}
            </small>
          </div>
          {!model && (
            <small>
              {t(
                "Choose a model to analyze logs.",
                "برای تحلیل لاگ‌ها مدل انتخاب کنید.",
              )}
            </small>
          )}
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
          <div className="la-grid">
            <div>
              <strong>
                <ScanText />
                {t("Selected events", "رخدادهای انتخابی")}
              </strong>
              <small>
                {selected.length
                  ? selectedDevices
                      .map(
                        (d) =>
                          d +
                          " × " +
                          selected.filter((e) => e.device === d).length,
                      )
                      .join(" · ")
                  : t(
                      "Check up to 48 events below, across routers and filters.",
                      "از فهرست زیر تا ۴۸ رخداد از روترها و فیلترهای مختلف انتخاب کنید.",
                    )}
              </small>
              {selected.length > 0 && (
                <ScrollArea className="la-selection">
                  {selected.map((e, i) => (
                    <p key={i} dir="auto">
                      <bdi>{e.device}</bdi> · {e.summary}
                    </p>
                  ))}
                </ScrollArea>
              )}
              <button
                className="la-go"
                disabled={
                  busy ||
                  !model ||
                  !selected.length ||
                  active.some((r) => !r.minutes)
                }
                onClick={() => submit(false)}
              >
                <Sparkles />
                {t("Analyze selection", "تحلیل موارد انتخابی")}
              </button>
            </div>
            <div>
              <strong>
                <Clock3 />
                {t("Upcoming window", "پایش از همین لحظه")}
              </strong>
              <ScrollArea className="la-devices">
                <div>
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
                </div>
              </ScrollArea>
              <small>
                {t(
                  "All new events, regardless of filters. Runs on the server after you leave.",
                  "همهٔ رخدادهای جدید، مستقل از فیلترها. پس از خروج از صفحه روی سرور ادامه دارد.",
                )}
              </small>
              <div className="la-line">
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
                  disabled={
                    busy ||
                    !model ||
                    !targets.length ||
                    active.some((r) => r.minutes)
                  }
                  onClick={() => submit(true)}
                >
                  <Clock3 />
                  {t("Start watch", "شروع پایش")}
                </button>
              </div>
            </div>
          </div>
          {(offline || error) && (
            <p role="alert">
              {error ||
                t(
                  "Could not refresh reports. Retrying…",
                  "گزارش‌ها دریافت نشدند. تلاش دوباره…",
                )}
            </p>
          )}
          {list.map((r) => (
            <div className="la-report" key={r.key}>
              <div className="la-line">
                <button
                  aria-expanded={focus === r.key}
                  onClick={() => view(focus === r.key ? "" : r.key)}
                >
                  <ChevronDown />
                  {labels[r.status]} ·{" "}
                  <bdi>
                    {time(r.start)}
                    {r.minutes ? " – " + time(r.end) : ""}
                  </bdi>
                </button>
                <small>
                  <bdi>{r.model}</bdi> ·{" "}
                  {r.minutes ? t("Watch", "پایش") : t("Selection", "انتخابی")}
                </small>
                {r.status !== "analyzing" && (
                  <button
                    disabled={busy}
                    onClick={() => remove(r)}
                    aria-label={t("Remove report", "حذف گزارش")}
                  >
                    <Trash2 />
                    {r.status === "collecting" && t("Cancel", "لغو")}
                  </button>
                )}
              </div>
              {r.status === "collecting" && (
                <progress
                  value={Math.max(0, Date.now() - r.start)}
                  max={r.end - r.start}
                  aria-label={t("Watch progress", "پیشرفت پایش")}
                />
              )}
              <div className="la-line">
                {r.devices.map((d, i) => (
                  <bdi key={d}>
                    {d} · {r.counts[i]}
                  </bdi>
                ))}
              </div>
              {r.gaps.length > 0 && (
                <small className="la-gap">
                  {t("Incomplete coverage", "پوشش ناقص")} · {r.gaps.join(" · ")}
                </small>
              )}
              {focus === r.key && r.text && (
                <ScrollArea className="la-result">
                  <div dir="auto" className="answer">
                    <Answer>{r.text}</Answer>
                  </div>
                </ScrollArea>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
