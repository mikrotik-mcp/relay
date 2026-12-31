import { ScrollArea } from "@/components/ui/scroll-area";
import { useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  History,
  CircleDot,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import type {
  Recording,
  LiveEvent,
} from "../../../packages/core/live-resources";
import { useLang } from "./ui";
import { rate } from "./traffic-plot";

const time = (at: number) =>
  new Date(at).toLocaleTimeString(document.documentElement.lang);
const duration = (ms: number) =>
  ms < 1000
    ? ms + " ms"
    : (ms / 1000).toLocaleString("en", { maximumFractionDigits: 2 }) + " s";

function Summary({ event: e }: { event: LiveEvent }) {
  const t = useLang();
  return (
    <>
      <bdi>{e.tool ?? e.kind}</bdi>
      {(e.name || e.ruleId || e.action) && (
        <bdi>{e.name ?? e.ruleId ?? e.action}</bdi>
      )}
      {e.state && <bdi>{e.state}</bdi>}
      {e.module && <bdi>{e.module}</bdi>}
      {e.risk && <bdi>{e.risk}</bdi>}
      {e.phase && <bdi>{e.phase}</bdi>}
      {e.id && <bdi>{e.id}</bdi>}
      {e.severity && <bdi>{e.severity}</bdi>}
      {e.durationMs != null && <bdi>{duration(e.durationMs)}</bdi>}
      {e.flagged != null && (
        <span>
          {e.flagged
            ? t("Flagged", "علامت‌گذاری شد")
            : t("Clear", "بدون هشدار")}
        </span>
      )}
      {e.kind === "wifi" && (
        <span>
          {e.radios} {t("radios", "رادیو")} · {e.clients}{" "}
          {t("clients", "کاربر")}
        </span>
      )}
      {e.kind === "vpn" && (
        <span>
          {e.sessions} {t("sessions", "نشست")}
        </span>
      )}
      {e.kind === "traffic" && (
        <bdi dir="ltr">
          {e.hosts ?? "—"} hosts · RX {rate(e.rxBps ?? undefined)} · TX{" "}
          {rate(e.txBps ?? undefined)}
        </bdi>
      )}
      {e.kind === "logs" && (
        <span>
          {e.total} {t("entries", "رکورد")} · {e.warnings}{" "}
          {t("warnings", "هشدار")} · {e.errors} {t("errors", "خطا")} ·{" "}
          {e.critical} {t("critical", "بحرانی")}
        </span>
      )}
    </>
  );
}

export function ResourceTimeline({ data }: { data: Recording }) {
  const t = useLang(),
    [cursor, seek] = useState<number>(),
    [playing, play] = useState(false);
  const { events, incidents = [] } = data;
  const index =
    cursor === undefined
      ? events.length - 1
      : Math.max(
          0,
          events.findIndex((e) => e.sequence === cursor),
        );
  const current = events[index],
    next = events[index + 1],
    at = current?.at,
    nextAt = next?.at,
    nextId = next?.sequence,
    final = index + 2 === events.length;
  useEffect(() => {
    if (!playing || at == null || nextAt == null || nextId == null) return;
    const timer = setTimeout(
      () => {
        seek(nextId);
        if (final) play(false);
      },
      Math.max(300, Math.min(2200, nextAt - at)),
    );
    return () => clearTimeout(timer);
  }, [playing, at, nextAt, nextId, final]);
  const move = (sequence?: number) => {
    play(false);
    seek(sequence);
  };
  if (!current)
    return (
      <div className="mw-empty">
        <History />
        <strong>{t("No matching events yet", "هنوز رویدادی ثبت نشده")}</strong>
        <span>
          {t(
            "This watch only sees new events. An idle feed does not confirm availability.",
            "فقط رویدادهای جدید این اشتراک نمایش داده می‌شوند. سکوت جریان نشانهٔ سلامت روتر نیست.",
          )}
        </span>
      </div>
    );
  const observed = incidents.filter((i) => i.openedBy <= current.sequence);
  return (
    <>
      <div className="mw-player">
        <div className="pl-line">
          <div className="pl-actions" dir="ltr">
            <button
              aria-label={t("Previous event", "رویداد قبلی")}
              disabled={!index}
              onClick={() => move(events[index - 1].sequence)}
            >
              <ChevronLeft />
            </button>
            <button
              disabled={events.length < 2}
              onClick={() => {
                if (!next && !playing) seek(events[0].sequence);
                play(!playing);
              }}
            >
              {playing ? <Pause /> : <Play />}
              {playing ? t("Pause", "مکث") : t("Replay", "بازپخش")}
            </button>
            <button
              aria-label={t("Next event", "رویداد بعدی")}
              disabled={!next}
              onClick={() => move(next.sequence)}
            >
              <ChevronRight />
            </button>
            <span>
              {index + 1} / {events.length}
            </span>
          </div>
          <button aria-pressed={cursor === undefined} onClick={() => move()}>
            {t("Latest", "تازه‌ترین")} · {time(events.at(-1)!.at)}
          </button>
        </div>
        <input
          dir="ltr"
          type="range"
          min={0}
          max={events.length - 1}
          aria-label={t("Event position", "موقعیت رویداد")}
          value={index}
          onChange={(e) => move(events[Number(e.target.value)].sequence)}
        />
        <div className="mw-current">
          <bdi>
            #{current.sequence} · {time(current.at)}
          </bdi>
          <strong>{current.device ?? "MCP"}</strong>
          <Summary event={current} />
        </div>
      </div>
      {observed.length > 0 && (
        <ScrollArea className="mw-incidents">
          <strong>
            {t("Incidents", "رخدادها")} · {observed.length}
          </strong>
          {observed
            .slice()
            .reverse()
            .map((i) => {
              const closed =
                i.closedBy != null && i.closedBy <= current.sequence;
              return (
                <article key={i.openedBy}>
                  <div className="pl-actions">
                    {closed ? <CheckCircle2 /> : <AlertTriangle />}
                    <bdi>
                      {i.device ?? "MCP"} · {i.signal} {i.name}
                    </bdi>
                    <button onClick={() => move(i.openedBy)}>
                      #{i.openedBy}
                    </button>
                    {closed ? (
                      <button onClick={() => move(i.closedBy)}>
                        → #{i.closedBy}{" "}
                        {i.durationMs != null && duration(i.durationMs)}
                      </button>
                    ) : (
                      <span>{t("No close observed", "پایان ثبت نشده")}</span>
                    )}
                  </div>
                  {i.precedingChange && (
                    <button onClick={() => move(i.precedingChange!.sequence)}>
                      {t("Earlier change", "تغییر قبلی")} ·{" "}
                      <bdi>
                        {i.precedingChange.tool} ·{" "}
                        {duration(i.precedingChange.elapsedMs)}
                      </bdi>{" "}
                      · {t("Cause unconfirmed", "علت تأیید نشده")}
                    </button>
                  )}
                </article>
              );
            })}
        </ScrollArea>
      )}
      <ScrollArea className="mw-events">
        {events
          .slice()
          .reverse()
          .map((e) => (
            <button
              key={e.sequence}
              aria-current={current.sequence === e.sequence}
              onClick={() => move(e.sequence)}
              data-failed={
                e.ok === false ||
                ["offline", "down", "fire", "failed"].includes(e.state ?? "")
              }
            >
              <span>
                {e.ok === false ? (
                  <AlertTriangle />
                ) : e.ok ? (
                  <CheckCircle2 />
                ) : (
                  <CircleDot />
                )}{" "}
                #{e.sequence}
              </span>
              <bdi>{time(e.at)}</bdi>
              <b>{e.device ?? "MCP"}</b>
              <span>
                <Summary event={e} />
              </span>
            </button>
          ))}
      </ScrollArea>
    </>
  );
}
