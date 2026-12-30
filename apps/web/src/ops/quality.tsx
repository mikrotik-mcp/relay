import { ToolNotice } from "./visuals";
import { RadioTower } from "lucide-react";
import { useEffect, useState } from "react";
import { api, Button as B, useLang } from "../ui";
import { FieldSelect } from "@/components/ui/field-select";
import type { DeskProps } from "./desk";
import { Fleet, type Frame } from "./fleet";
import { series, quality, type Probe } from "../../../../packages/core/quality";
export function Quality(props: DeskProps) {
  return (
    <Fleet {...props} interval={30000} single hours={720}>
      {(s, [row]) => (
        <Summary
          frame={row}
          server={s.key}
          revision={s.revision}
          canEdit={props.state.role !== "viewer"}
        />
      )}
    </Fleet>
  );
}
function Summary({
  frame,
  server,
  revision,
  canEdit,
}: {
  frame: Frame;
  server: string;
  revision: string;
  canEdit: boolean;
}) {
  const t = useLang(),
    [rows, set] = useState<Probe[]>([]),
    [error, fail] = useState(false),
    [busy, lock] = useState(false),
    [slo, target] = useState("99");
  async function load(file?: File | null) {
    lock(true);
    fail(false);
    try {
      if (file && file.size > 400000) throw Error();
      const rows = file
        ? (await file.text())
            .trim()
            .split(/\r?\n/)
            .map((x) => JSON.parse(x))
        : undefined;
      set(
        await api("ops/quality", {
          key: server,
          revision,
          device: frame.device,
          rows,
        }),
      );
    } catch {
      fail(true);
    } finally {
      lock(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  const data = series(frame.frames, rows);
  return (
    <div className="op-stack">
      <section className="op-panel">
        <small>
          {t(
            "30 days · up to 240 samples. Imported results measure the probe host’s path.",
            "۳۰ روز · حداکثر ۲۴۰ نمونه. دادهٔ واردشده مسیر میزبان سنجش را نشان می‌دهد.",
          )}
        </small>
        <FieldSelect
          label="SLO"
          value={slo}
          onChange={target}
          options={["95", "99", "99.9", "99.99"].map((x) => [x, x + "%"])}
        />
        {canEdit && (
          <label>
            {t(
              "Replace probe history with NDJSON",
              "جایگزینی سابقهٔ سنجش با NDJSON",
            )}
            <input
              type="file"
              disabled={busy}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void load(f);
                e.target.value = "";
              }}
            />
          </label>
        )}
        {error && (
          <output role="alert">
            {t(
              "Cannot read data. Check file size, dates and format.",
              "اندازه، تاریخ و فرمت فایل را بررسی کنید.",
            )}
            <B onClick={() => load()}>↻</B>
          </output>
        )}
        {!data.size && !busy && (
          <ToolNotice
            icon={RadioTower}
            title={t(
              "No measured RTT or probe results.",
              "زمان پاسخ یا سنجشی ثبت نشده است.",
            )}
          >
            {canEdit
              ? t(
                  "Import probe results above to chart the last 24 hours.",
                  "برای رسم نمودار ۲۴ ساعت اخیر، نتایج سنجش را وارد کنید.",
                )
              : null}
          </ToolNotice>
        )}
      </section>
      {Array.from(data, ([name, items]) => {
        const q = quality(items),
          active = !name.startsWith("RTT /"),
          a = q.availability!;
        return (
          <section className="op-panel" key={name}>
            <h3 dir="ltr">
              {name} · {items.length}
            </h3>
            <div dir="ltr" className="row flex-wrap">
              {active && (
                <strong>
                  {a.toFixed(2)}% {a >= +slo ? "✓" : "↓"} SLO ·{" "}
                  {name.startsWith("icmp /") ? "Loss" : "Failed"}{" "}
                  {(100 - a).toFixed(2)}% · ↕ {q.flips}
                </strong>
              )}{" "}
              <span>
                P95 {q.p95 ?? "—"} ms · Jitter {q.jitter?.toFixed(2) ?? "—"} ms
                · {t("Projected median", "میانهٔ پیش‌بینی‌شده")}{" "}
                {q.estimate?.toFixed(2) ?? "—"} ms
              </span>
            </div>
            <div className="op-bars" dir="ltr">
              {Array.from({ length: 24 }, (_, i) => {
                const h = Math.floor(Date.now() / 3600000) - 23 + i,
                  pts = items.filter((x) => Math.floor(x.at / 3600000) === h),
                  stat = quality(pts);
                return (
                  <i
                    key={i}
                    title={
                      new Date(h * 3600000).toLocaleString() +
                      " · " +
                      pts.length +
                      " · P95 " +
                      (stat.p95 ?? "—")
                    }
                    style={{
                      height: pts.length
                        ? (stat.p95 == null
                            ? 100
                            : 10 +
                              (90 * stat.p95) /
                                Math.max(1, ...items.map((x) => x.ms ?? 0))) +
                          "%"
                        : "2px",
                      background: !pts.length
                        ? "var(--edge)"
                        : stat.availability! < 100
                          ? "#dc7757"
                          : "var(--accent)",
                    }}
                  />
                );
              })}
            </div>
            <small>
              {t(
                "Last 24 hours · orange includes failures",
                "۲۴ ساعت اخیر · نارنجی شامل خطا",
              )}
            </small>
          </section>
        );
      })}
    </div>
  );
}
