import { useState } from "react";
import { Popover } from "radix-ui";
import { useLang } from "./ui";
import {
  parseDuration,
  durationContext,
  durationLabel,
  durationTokens,
} from "./duration";
import "../styles/elapsed.css";

export function Elapsed({
  raw,
  context = false,
}: {
  raw: string;
  context?: boolean;
}) {
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null);
  const value = parseDuration(raw, context);
  const t = useLang(),
    fa = t("en", "fa") === "fa";
  if (!value) return <>{raw}</>;
  const { days, hours, minutes, seconds, time, fraction, progress } = value;
  const fields = [
    [Math.floor(days / 7), t("weeks", "هفته")],
    [days % 7, t("days", "روز")],
    [hours, t("hours", "ساعت")],
    [minutes, t("minutes", "دقیقه")],
    [fraction ? seconds + "." + fraction : seconds, t("seconds", "ثانیه")],
  ] as const;
  const label =
    fields
      .filter(([v]) => v)
      .map(([v, u]) => v + " " + (v === 1 && !fa ? u.slice(0, -1) : u))
      .join(t(", ", "، ")) || t("0 seconds", "۰ ثانیه");
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          type="button"
          className="elapsed"
          ref={(el) => {
            if (el) setDialog(el.closest("dialog"));
          }}
          aria-label={t("Duration", "مدت زمان") + " · " + label}
          dir={fa ? "rtl" : "ltr"}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle className="dial-track" cx="12" cy="12" r="10" />
            <circle
              className="dial-progress"
              cx="12"
              cy="12"
              r="10"
              pathLength="1"
              strokeDasharray={progress + " 1"}
              transform="rotate(-90 12 12)"
            />
            <path d="M12 6.5V12l3.75 2.25" />
          </svg>
          {days > 0 && (
            <span className="elapsed-days">{durationLabel(days, fa)}</span>
          )}
          <time
            dir="ltr"
            dateTime={
              "P" +
              days +
              "DT" +
              hours +
              "H" +
              minutes +
              "M" +
              time.slice(6) +
              "S"
            }
          >
            {time}
          </time>
        </button>
      </Popover.Trigger>
      <Popover.Portal container={dialog}>
        <Popover.Content
          className="elapsed-detail"
          collisionPadding={12}
          sideOffset={7}
          side="top"
          aria-label={label}
          dir={fa ? "rtl" : "ltr"}
        >
          <div>
            {fields.map(([n, unit]) => (
              <span key={unit}>
                <strong dir="ltr">{n}</strong>
                {n === 1 && !fa ? unit.slice(0, -1) : unit}
              </span>
            ))}
          </div>
          <small>
            {t("RouterOS value", "مقدار اصلی")}
            <code dir="ltr">{raw}</code>
          </small>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

export function Reading({ text }: { text: string }) {
  const nodes = [];
  let start = 0;
  for (const match of text.matchAll(durationTokens)) {
    const i = match.index,
      raw = match[0];
    nodes.push(
      text.slice(start, i),
      <Elapsed key={i} raw={raw} context={durationContext(text, i)} />,
    );
    start = i + raw.length;
  }
  return (
    <>
      {nodes}
      {text.slice(start)}
    </>
  );
}
