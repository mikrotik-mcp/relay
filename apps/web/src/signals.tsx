import { usePageVisible } from "./live-state";
import { FieldCheckbox } from "@/components/ui/field-checkbox";
import { useEffect, useState } from "react";
import { FieldSelect } from "@/components/ui/field-select";
import { Answer } from "./answer";
import { api, Button, useLang } from "./ui";
import { metricValue } from "./metric-value";
import type { Provider } from "./provider-choice";
import type {
  Health,
  RuleState,
  Condition,
  AlertEvent,
} from "../../../packages/core/health";
import {
  units,
  type Measure,
  type Sample,
} from "../../../packages/core/history";
import "../styles/signals.css";

type Status = {
  devices: (Health & { device: string })[];
  score: number | null;
  covered: number;
  rules: RuleState[];
  alerts: AlertEvent[];
};
type Diagnosis = {
  model: string;
  text: string;
  sample: string;
  evidence: {
    source: string;
    at: number;
    values: Sample["values"];
    errors: string[];
  }[];
};
const initial: Condition = { field: "cpu", op: "above", value: 85 };
const metrics = Object.keys(units) as Measure[];
export default function Signals({
  base,
  device,
  revision,
  pick,
  providers,
  readonly,
  version,
  inspect,
}: {
  base: string;
  device: string;
  revision: string;
  pick: (d: string) => void;
  providers: Provider[];
  readonly: boolean;
  version: number;
  inspect: (key: Measure) => void;
}) {
  const t = useLang();
  const [status, set] = useState<Status>(),
    [seq, update] = useState(0),
    [busy, lock] = useState(false),
    [error, fail] = useState(false);
  const [conditions, change] = useState([initial]),
    [match, mode] = useState("all"),
    [repeat, setRepeat] = useState(1);
  const [provider, select] = useState(providers[0]?.key ?? ""),
    [diagnosis, show] = useState<Diagnosis>();
  const p = providers.find((p) => p.key === provider);
  const [watcher, watch] = useState(false);
  const visible = usePageVisible();
  useEffect(() => {
    if (!visible) return;
    let active = true;
    const read = () =>
      api(base + "/health?revision=" + revision)
        .then((data) => {
          if (active) set(data);
        })
        .catch(() => {
          if (active) {
            set(undefined);
            fail(true);
          }
        });
    void read();
    const timer = setInterval(() => {
      if (!document.hidden) void read();
    }, 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [base, revision, seq, version, visible]);
  async function act(path: string, body: object, put = false) {
    lock(true);
    fail(false);
    try {
      const data = await api(
        base + "/" + path,
        { revision, device, ...body },
        put ? "PUT" : "POST",
      );
      if (path === "diagnose") show(data);
      else update((v) => v + 1);
    } catch {
      fail(true);
    } finally {
      lock(false);
    }
  }
  const ops: Record<Condition["op"], string> = {
    above: t("Above", "بیشتر از"),
    below: t("Below", "کمتر از"),
    drop: t("Drop by more than", "افت بیشتر از"),
    missing: t("Missing", "ناموجود"),
    unusual: t("Unusual", "غیرعادی"),
  };
  const describe = (c: Condition) =>
    c.field +
    " " +
    ops[c.op] +
    (["missing", "unusual"].includes(c.op)
      ? ""
      : " " + metricValue(c.value, c.field));
  const advice = {
    cpu: t(
      "High CPU. Compare CPU and traffic history before attributing load.",
      "پردازنده پرمصرف است. سابقهٔ ترافیک را با مصرف پردازنده مقایسه کنید.",
    ),
    memory: t(
      "High memory use. Review the trend and uptime.",
      "مصرف حافظه بالاست. روند مصرف و زمان روشن بودن را بررسی کنید.",
    ),
    restart: t(
      "Uptime fell. Check restart records and clock consistency.",
      "زمان روشن بودن کاهش یافته. سابقهٔ راه‌اندازی را بررسی کنید.",
    ),
    ports: t(
      "Fewer running interfaces. Compare interface states on the map.",
      "تعداد رابط‌های فعال کم شده. وضعیت رابط‌ها را روی نقشه مقایسه کنید.",
    ),
    routes: t(
      "Active IPv4 routes fell to zero. Verify upstream status.",
      "مسیر فعال IPv4 به صفر رسید. وضعیت بالادست را بررسی کنید.",
    ),
    coverage: t(
      "Some reads failed. Check MCP connectivity first.",
      "بعضی خواندن‌ها ناموفق بود. ابتدا اتصال MCP را بررسی کنید.",
    ),
    anomaly: t(
      "Outside the recent baseline. Compare adjacent samples.",
      "خارج از محدودهٔ معمول. نمونه‌های مجاور را مقایسه کنید.",
    ),
  };
  const d = status?.devices.find((d) => d.device === device),
    latest = d?.latest;
  if (!status || !d)
    return (
      <p role="status">
        {error
          ? t("Health data unavailable", "دادهٔ سلامت ناموجود است")
          : t("Loading…", "در حال بارگیری…")}
      </p>
    );
  const rules = status.rules.filter((r) => r.device === device);
  const alerts = status.alerts.filter((a) => a.device === device);
  return (
    <section className="nt-signals">
      <div className="nt-row">
        <div>
          <h2>{status.score ?? "—"} / 100</h2>
          <small>
            {t("Mean of scored routers", "میانگین روترهای دارای امتیاز")} ·{" "}
            {status.covered}/{status.devices.length}
          </small>
        </div>
        <small>
          {t("Latest sample per device · 24h", "آخرین نمونهٔ هر روتر · ۲۴ ساعت")}
        </small>
      </div>
      <div className="nt-devices">
        {status.devices.map((r) => (
          <button
            key={r.device}
            aria-pressed={device === r.device}
            disabled={busy}
            onClick={() => {
              pick(r.device);
              show(undefined);
            }}
          >
            <b>
              <bdi>{r.device}</bdi> · {r.score ?? "—"}
            </b>
            {r.score !== null && <meter min={0} max={100} value={r.score} />}
            <small>
              {r.latest
                ? new Date(r.latest.at).toLocaleString()
                : t("No data", "بدون داده")}{" "}
              ·{" "}
              {
                status.alerts.filter((a) => a.device === r.device && !a.seen)
                  .length
              }{" "}
              {t("unread", "خوانده‌نشده")}
            </small>
          </button>
        ))}
      </div>
      {error && (
        <p role="alert">
          {t(
            "Request failed. Verify access, sample freshness and provider limits.",
            "درخواست ناموفق بود. دسترسی، تازگی نمونه و سقف مصرف را بررسی کنید.",
          )}
        </p>
      )}
      <div className="nt-watch">
        <b>
          {device} · {d.samples} {t("samples", "نمونه")}
        </b>
        {latest && (
          <div className="nt-row">
            {metrics
              .filter((k) => latest.values[k] !== undefined)
              .map((k) => (
                <button
                  key={k}
                  className="nt-filter"
                  onClick={() => inspect(k)}
                >
                  <bdi>
                    {k} · {metricValue(latest.values[k], k)}
                  </bdi>
                </button>
              ))}
          </div>
        )}
        {d.score === null && (
          <small>
            {t(
              "CPU, memory and interface data required for a score.",
              "امتیاز به دادهٔ پردازنده، حافظه و رابط‌ها نیاز دارد.",
            )}
          </small>
        )}
        {d.findings.map((f) => (
          <div key={f.reason + f.field}>
            {f.points ? "−" + f.points + " · " : ""}
            {f.field && <bdi>{f.field} · </bdi>}
            {advice[f.reason]}
          </div>
        ))}
        {!!latest && !d.findings.length && (
          <p>
            {t(
              "No flags in the measured checks.",
              "در بررسی‌های انجام‌شده هشداری دیده نشد.",
            )}
          </p>
        )}
        {d.anomalies.map((a) => (
          <bdi key={a.field}>
            {a.field} · {metricValue(a.typical, a.field)} →{" "}
            {metricValue(a.value, a.field)}
          </bdi>
        ))}
        <div>
          <b>{t("Resource outlook", "پیش‌بینی مصرف")}</b>
          {d.forecasts.map((f) => (
            <p key={f.field}>
              <bdi>
                {f.field} · +{f.minutes} min ·{" "}
                {f.forecast === null
                  ? t("Low fit", "برازش ضعیف")
                  : metricValue(f.forecast, f.field)}{" "}
                · R² {f.fit.toFixed(2)} · n={f.count}
              </bdi>
            </p>
          ))}
          {!d.forecasts.length && (
            <p>
              <small>
                {t(
                  "Requires six measurements over at least 30 minutes. Outlier detection needs eight prior measurements.",
                  "حداقل شش اندازه‌گیری در ۳۰ دقیقه لازم است. تشخیص ناهنجاری به هشت نمونهٔ قبلی نیاز دارد.",
                )}
              </small>
            </p>
          )}
        </div>
        {!readonly && latest && p && (
          <>
            <div className="nt-row">
              <FieldSelect
                label={t("Diagnosis model", "مدل تحلیل")}
                options={providers.map((p) => [
                  p.key,
                  p.name + " / " + p.model,
                ])}
                value={provider}
                onChange={select}
              />
              <Button
                disabled={busy}
                onClick={() =>
                  act("diagnose", {
                    provider,
                    priceRevision: p.revision,
                    sample: latest.id,
                    lang: t("en", "fa"),
                  })
                }
              >
                {t("Analyze causes", "تحلیل علت‌ها")}
              </Button>
            </div>
            <small>
              {t(
                "Sends up to eight numeric samples, timestamps, failed tool names and trends to the selected provider.",
                "تا هشت نمونهٔ عددی، زمان، نام ابزار ناموفق و روندها به ارائه‌دهندهٔ منتخب ارسال می‌شود.",
              )}
            </small>
          </>
        )}
        {diagnosis && diagnosis.sample === latest?.id && (
          <div>
            <b>{diagnosis.model}</b>
            <div className="answer">
              <Answer>{diagnosis.text}</Answer>
            </div>
            {diagnosis.evidence.map((e) => (
              <details key={e.source}>
                <summary>
                  {e.source} · {new Date(e.at).toLocaleString()}
                </summary>
                <bdi>
                  {Object.entries(e.values)
                    .map(([k, v]) => k + " " + metricValue(v, k as Measure))
                    .join(" · ")}{" "}
                  {e.errors.join(", ")}
                </bdi>
              </details>
            ))}
          </div>
        )}
      </div>
      <div className="nt-watch">
        <b>
          {t("Watch rules", "قوانین پایش")} · {rules.length}
        </b>
        {rules.map((r) => (
          <div className="nt-row" key={r.key}>
            <div>
              <bdi>
                {r.conditions.map(describe).join(" " + r.match + " ")} ×
                {r.repeat}
              </bdi>
              <small>
                {" "}
                ·{" "}
                {!r.enabled
                  ? t("Paused", "متوقف")
                  : r.active
                    ? t("Open", "باز")
                    : t("Watching", "فعال")}{" "}
                · {r.hits ?? 0}
              </small>
            </div>
            {!readonly && (
              <>
                <Button
                  disabled={busy}
                  onClick={() =>
                    act(
                      "rule",
                      { key: r.key, action: r.enabled ? "pause" : "resume" },
                      true,
                    )
                  }
                >
                  {r.enabled ? t("Pause", "توقف") : t("Resume", "ادامه")}
                </Button>
                <Button
                  disabled={busy}
                  onClick={() =>
                    act("rule", { key: r.key, action: "remove" }, true)
                  }
                >
                  {t("Remove", "حذف")}
                </Button>
              </>
            )}
          </div>
        ))}
        {!readonly && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void act("rule", {
                match,
                repeat,
                conditions,
                watcher:
                  watcher && p
                    ? {
                        provider,
                        priceRevision: p.revision,
                        lang: t("en", "fa"),
                      }
                    : undefined,
              });
            }}
          >
            {p && (
              <FieldCheckbox
                label={
                  <>
                    {t(
                      "On a new alert send numeric samples for analysis to",
                      "برای تحلیل هر هشدار جدید نمونه‌های عددی ارسال شود به",
                    )}{" "}
                    {p.name} / {p.model}
                  </>
                }
                checked={watcher}
                onChange={(e) => watch(e.target.checked)}
              />
            )}
            {conditions.map((c, i) => {
              function patch(value: Partial<Condition>) {
                change(
                  conditions.map((r, j) => (i === j ? { ...r, ...value } : r)),
                );
              }
              return (
                <div key={i} className="nt-row">
                  <FieldSelect
                    label={t("Signal", "متغیر")}
                    value={c.field}
                    options={metrics.map((k) => [k, k + " " + units[k]])}
                    onChange={(v) => patch({ field: v as Measure })}
                  />
                  <FieldSelect
                    label={t("Condition", "شرط")}
                    value={c.op}
                    options={Object.entries(ops).map(([id, label]) => [
                      id,
                      label,
                    ])}
                    onChange={(v) => patch({ op: v as Condition["op"] })}
                  />
                  {!["unusual", "missing"].includes(c.op) && (
                    <input
                      aria-label={t("Threshold", "آستانه")}
                      type="number"
                      step="any"
                      min={0}
                      required
                      value={Number.isNaN(c.value) ? "" : c.value}
                      onChange={(e) => patch({ value: e.target.valueAsNumber })}
                    />
                  )}
                  {conditions.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        change(conditions.filter((_, j) => i !== j))
                      }
                    >
                      {t("Remove condition", "حذف شرط")}
                    </button>
                  )}
                </div>
              );
            })}
            <div className="nt-row">
              <button
                type="button"
                disabled={conditions.length >= 4}
                onClick={() => change([...conditions, initial])}
              >
                + {t("Condition", "شرط")}
              </button>
              <FieldSelect
                value={match}
                label={t("Match", "ترکیب")}
                onChange={mode}
                options={[
                  ["all", t("All conditions", "تمام شروط")],
                  ["any", t("Any condition", "حداقل یک شرط")],
                ]}
              />
              <FieldSelect
                label={t("Consecutive samples", "نمونه‌های متوالی")}
                value={String(repeat)}
                options={Array.from({ length: 12 }, (_, i) => [
                  String(i + 1),
                  i + 1 + " × " + t("samples", "نمونه"),
                ])}
                onChange={(v) => setRepeat(+v)}
              />
              <Button type="submit" disabled={busy}>
                {t("Create rule", "ایجاد قانون")}
              </Button>
            </div>
          </form>
        )}
        <small>
          {t(
            "Evaluated on new samples. Enable automatic sampling below for continuous monitoring.",
            "با هر نمونهٔ جدید بررسی می‌شود. برای پایش مستمر، نمونه‌برداری خودکار را فعال کنید.",
          )}
        </small>
      </div>
      <div className="nt-watch">
        <b>
          {t("Alert history", "تاریخچهٔ هشدار")} · {alerts.length}
        </b>
        {alerts.map((a) => (
          <details key={a.key}>
            <summary>
              {!a.seen ? "● " : ""}
              {a.state === "open"
                ? t("Triggered", "هشدار")
                : t("Recovered", "بازیابی")}{" "}
              · {new Date(a.at).toLocaleString()} ·{" "}
              <bdi>{a.conditions.map(describe).join(" · ")}</bdi>
            </summary>
            {a.analysis && (
              <div>
                {t("AI analysis", "تحلیل مدل")} ·{" "}
                {a.diagnosis?.model ?? a.analysis}
              </div>
            )}
            {a.diagnosis && (
              <div className="answer">
                <Answer>{a.diagnosis.text}</Answer>
                {a.diagnosis.evidence.map((e) => (
                  <p key={e.source}>
                    <bdi>
                      {e.source} · {new Date(e.at).toLocaleString()} ·{" "}
                      {Object.entries(e.values)
                        .map(([k, v]) => k + " " + metricValue(v, k as Measure))
                        .join(" · ")}
                    </bdi>
                  </p>
                ))}
              </div>
            )}
            <p>
              {a.conditions
                .map(
                  (c) =>
                    c.field + " " + metricValue(a.values[c.field], c.field),
                )
                .join(" · ")}
            </p>
            {!a.seen && !readonly && (
              <Button
                disabled={busy}
                onClick={() =>
                  act("rule", { action: "seen", key: a.key }, true)
                }
              >
                {t("Mark read", "خواندم")}
              </Button>
            )}
          </details>
        ))}
      </div>
    </section>
  );
}
