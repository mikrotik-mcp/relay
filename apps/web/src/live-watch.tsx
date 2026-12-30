import { useEffect, useRef, useState } from "react";
import { FieldSelect } from "@/components/ui/field-select";
import type { PlanOptions } from "../../../packages/core/plan-models";
import {
  breach,
  liveChannel,
  measurement,
  type Frame,
  type Rule,
} from "../../../packages/core/pulse";
import { api, useLang } from "./ui";
export type WatchModel = {
  provider: string;
  monitorRevision: string;
  model: string;
  plan?: PlanOptions;
};
export function Watch({
  menu,
  model,
  mcp,
  revision,
  targets,
  frames,
  paused,
}: {
  menu: React.ReactNode;
  model?: WatchModel;
  mcp: string;
  revision: string;
  targets: string[];
  frames: Record<string, Frame>;
  paused: boolean;
}) {
  const t = useLang(),
    [field, pick] = useState<Rule["field"]>("cpu"),
    [below, lower] = useState(false),
    [value, write] = useState(""),
    [minutes, duration] = useState("5"),
    [end, until] = useState(0),
    [link, open] = useState(""),
    [status, mark] = useState("");
  const limit = Number(value);
  const prev = useRef(new Map<string, Frame>()),
    sent = useRef(false);
  const rate = field === "rx" || field === "tx",
    units = rate ? "bit/s" : "%";
  const valid =
    model &&
    targets.length <= 8 &&
    value.trim() &&
    Number.isFinite(limit) &&
    limit >= 0 &&
    (rate || limit <= 100);
  useEffect(() => {
    if (!end) return;
    const stop = () => prev.current.clear();
    document.addEventListener("visibilitychange", stop);
    const timer = setTimeout(
      () => {
        until(0);
        mark("expired");
      },
      Math.max(0, end - Date.now()),
    );
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", stop);
    };
  }, [end]);
  useEffect(() => {
    if (paused || !end || document.hidden) {
      prev.current.clear();
      return;
    }
    if (!model || sent.current || Date.now() >= end) return;
    for (const device of targets) {
      const f = frames[device + "/" + liveChannel(field)];
      if (!f || f.at < end - Number(minutes) * 60000) continue;
      const old = prev.current.get(device);
      prev.current.set(device, f);
      if (!breach(old, f, { field, limit, below })) continue;
      sent.current = true;
      until(0);
      mark("sending");
      const evidence = [old!, f]
        .map(
          (row) =>
            new Date(row.at).toISOString() +
            " · " +
            measurement(row, field) +
            " " +
            units,
        )
        .join("\n");
      const input =
        t(
          "Read only. Explain the threshold crossing in two sentences. Compare selected routers using current observations. Consult memory_knowledge for uncertain RouterOS behavior. Do not infer the cause.",
          "فقط خواندنی. عبور از آستانه را در دو جمله توضیح بده. روترهای انتخابی را با مشاهدات فعلی مقایسه کن. برای رفتار نامطمئن RouterOS از memory_knowledge استفاده کن. علت را حدس نزن.",
        ) +
        "\n" +
        device +
        " · " +
        field +
        (below ? " < " : " > ") +
        limit +
        " " +
        units +
        "\n" +
        evidence;
      void (async () => {
        const chat = await api("chats", {});
        await api("chats/" + chat.key + "/runs", {
          ...model,
          key: crypto.randomUUID(),
          input,
          change: false,
          mentions: [{ mcp, revision, devices: targets, tools: [] }],
        });
        open(chat.key);
        mark("");
      })().catch(() => mark("error"));
      return;
    }
  }, [
    end,
    paused,
    frames,
    model,
    field,
    limit,
    below,
    targets,
    revision,
    mcp,
    minutes,
    units,
    t,
  ]);
  return (
    <section className="pl-meter pl-watch">
      <div className="pl-line">
        <strong>{t("One-time analysis", "تحلیل یک‌باره")}</strong>
        {menu}
      </div>
      <small>
        {t(
          "Keep this tab visible. Two consecutive readings beyond the limit start one read-only chat with the selected model. Leaving this tab stops the watch.",
          "این زبانه را باز و در دید نگه دارید. دو نمونهٔ متوالی خارج از حد یک چت فقط‌خواندنی با مدل انتخاب‌شده می‌سازد. خروج از زبانه پایش را متوقف می‌کند.",
        )}
      </small>
      <fieldset disabled={!!end || status === "sending"} className="pl-actions">
        <FieldSelect
          label={t("Measurement", "شاخص")}
          value={field}
          onChange={(v) => {
            pick(v as Rule["field"]);
            write("");
          }}
          options={[
            ["cpu", "CPU"],
            ["memory", "RAM"],
            ["rx", "Σ RX"],
            ["tx", "Σ TX"],
          ]}
        />
        <FieldSelect
          label={t("Condition", "شرط")}
          value={below ? "lt" : "gt"}
          onChange={(v) => lower(v === "lt")}
          options={[
            ["gt", t("Above", "بیشتر از")],
            ["lt", t("Below", "کمتر از")],
          ]}
        />
        <input
          dir="ltr"
          type="number"
          step="any"
          min={0}
          max={rate ? undefined : 100}
          value={value}
          onChange={(e) => write(e.target.value)}
          aria-label={t("Threshold", "آستانه")}
          placeholder={units}
        />
        {units}
        <FieldSelect
          label={t("Duration", "مدت")}
          value={minutes}
          onChange={duration}
          options={[5, 15, 30, 60].map((n) => [
            String(n),
            n + t(" min", " دقیقه"),
          ])}
        />
      </fieldset>
      <div className="pl-line">
        <button
          aria-pressed={!!end}
          disabled={!end && (!valid || paused || status === "sending")}
          onClick={() => {
            sent.current = false;
            prev.current.clear();
            open("");
            mark("");
            until(end ? 0 : Date.now() + Number(minutes) * 60000);
          }}
        >
          {end
            ? t("Stop", "توقف") + " · " + new Date(end).toLocaleTimeString()
            : t("Start watch", "شروع پایش")}
        </button>
        {!model &&
          t("Select a model with tools", "مدل مجهز به ابزار انتخاب کنید")}
        {targets.length > 8 &&
          t("Select up to eight routers", "حداکثر هشت روتر انتخاب کنید")}
        {link && (
          <a href={"/chat/" + link}>{t("Open analysis", "مشاهدهٔ تحلیل")}</a>
        )}
        <span role="status">
          {status === "error"
            ? t("Could not start chat", "شروع چت ناموفق بود")
            : status === "expired"
              ? t("Watch ended", "پایش تمام شد")
              : status === "sending"
                ? t("Starting chat…", "در حال شروع چت…")
                : ""}
        </span>
      </div>
    </section>
  );
}
