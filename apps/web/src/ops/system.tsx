import { useEffect, useState } from "react";
import { Button as B, api, download, useLang } from "../ui";
import type { DeskProps } from "./desk";
type Snapshot = {
  at: number;
  version: string;
  workerAt: number | null;
  web: boolean;
  mongo: boolean;
  redis: boolean;
  cpu: number;
  rss: number;
  free: number | null;
  waiting: number;
  failed: number;
  active: number;
  ms: number | null;
  calls: number;
  evidence: number;
  unavailable: number;
  requests: number;
};
export function SystemHealth({ state }: DeskProps) {
  const t = useLang(),
    [s, set] = useState<Snapshot>(),
    [busy, lock] = useState(false),
    [error, say] = useState(""),
    [release, show] = useState("");
  const admin = state.role === "admin";
  async function refresh() {
    lock(true);
    say("");
    try {
      set(await api("ops/health"));
    } catch {
      say(
        t(
          "Health check failed. Check the web service and database.",
          "ارتباط وب و پایگاه داده را بررسی کنید.",
        ),
      );
    } finally {
      lock(false);
    }
  }
  useEffect(() => {
    if (admin) void refresh();
  }, [admin]);
  if (!admin)
    return (
      <p>{t("Administrator access required", "فقط مدیران دسترسی دارند")}</p>
    );
  const worker = s && s.workerAt && s.at - s.workerAt < 45000;
  const fmt = (n: number | null, unit: string) =>
    n === null ? "—" : n + " " + unit;
  return (
    <div className="op-stack">
      <div className="row flex-wrap">
        <B disabled={busy} onClick={refresh}>
          {t("Refresh", "تازه‌سازی")}
        </B>
        <B
          variant="outline"
          disabled={!s}
          onClick={() =>
            download("relay-health.json", JSON.stringify(s, null, 2))
          }
        >
          {t("Download diagnostics", "دریافت گزارش فنی")}
        </B>
        <B
          variant="ghost"
          onClick={() =>
            api("ops/release")
              .then((r) => show(r.tag))
              .catch(() => show(t("Unavailable", "ناموجود")))
          }
        >
          {t("Check latest release", "بررسی نسخهٔ جدید")}
        </B>
        {release}
      </div>
      {error && <p role="alert">{error}</p>}
      {s && (
        <section className="op-panel">
          <h3>
            Relay {s.version} · {new Date(s.at).toLocaleString()}
          </h3>
          <div className="op-kpis">
            {[
              ["Web", s.web],
              ["MongoDB", s.mongo],
              ["Redis", s.redis],
              ["Worker", worker],
            ].map(([label, ok]) => (
              <div key={String(label)} data-ok={ok}>
                <small>{label}</small>
                <strong>
                  {ok
                    ? t("Healthy", "سالم")
                    : t("Check worker", "نیاز به بررسی")}
                </strong>
              </div>
            ))}
          </div>
          {!worker && (
            <p>
              {t(
                "No recent worker heartbeat. Check Redis and worker logs.",
                "ضربان پردازشگر دریافت نشد. لاگ پردازشگر و Redis را بررسی کنید.",
              )}
            </p>
          )}
          <dl className="op-facts">
            {[
              [t("Web CPU · one core", "پردازندهٔ وب · یک هسته"), s.cpu + "%"],
              ["Web RSS", fmt(Math.round(s.rss / 1048576), "MiB")],
              [
                t("Free on uploads volume", "فضای آزاد فایل‌ها"),
                fmt(
                  s.free === null ? null : Math.round(s.free / 1073741824),
                  "GiB",
                ),
              ],
              [
                t(
                  "Report queue · waiting / active / retained failures",
                  "صف گزارش · منتظر / فعال / شکست‌های ثبت‌شده",
                ),
                [s.waiting, s.active, s.failed].join(" / "),
              ],
              [
                t(
                  "My requests · 24h / mean latency",
                  "درخواست‌های من · ۲۴ ساعت / میانگین زمان",
                ),
                s.requests + " / " + fmt(s.ms, "ms"),
              ],
              [
                t(
                  "Tool calls / evidence / unavailable · 24h",
                  "فراخوانی / شواهد / ناموجود · ۲۴ ساعت",
                ),
                [s.calls, s.evidence, s.unavailable].join(" / "),
              ],
            ].map(([label, v]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd dir="ltr">{v}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      <section className="op-panel">
        <h3>{t("Connection checks", "بررسی اتصال")}</h3>
        {state.profiles.map((p) => (
          <Probe key={p.key + p.revision} id={p.key} name={p.name} />
        ))}
      </section>
    </div>
  );
}
function Probe({ id, name }: { id: string; name: string }) {
  const t = useLang(),
    [result, set] = useState(""),
    [busy, lock] = useState(false);
  return (
    <div className="row flex-wrap op-probe">
      <bdi>{name}</bdi>
      <B
        variant="outline"
        disabled={busy}
        onClick={async () => {
          lock(true);
          try {
            const r = await api("profiles/" + id + "/test", {});
            set(
              r.ms +
                " ms · " +
                (r.devices?.length ?? r.models?.length) +
                (r.devices ? t(" routers", " روتر") : t(" models", " مدل")),
            );
          } catch {
            set(t("Check URL and credentials", "نشانی و دسترسی را بررسی کنید"));
          } finally {
            lock(false);
          }
        }}
      >
        {t("Test", "تست")}
      </B>
      <output>{busy ? "…" : result}</output>
    </div>
  );
}
