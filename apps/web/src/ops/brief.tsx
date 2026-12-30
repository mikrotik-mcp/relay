import { Volume2, Square, Download } from "lucide-react";
import { useEffect, useState } from "react";
import { api, Button as B, useLang, download } from "../ui";
import { FieldSelect } from "@/components/ui/field-select";
import type { DeskProps } from "./desk";
import { Fleet } from "./fleet";
import { brief } from "../../../../packages/core/brief";
type Channel = {
  name: string;
  key: string;
  kind: string;
  mcp: string;
  revision: string;
  devices: string[];
  enabled: boolean;
  brief?: { hour: number; due: number; status?: string };
};
export function Brief(props: DeskProps) {
  const t = useLang(),
    [channels, set] = useState<Channel[]>([]),
    [time, pick] = useState("6"),
    [error, say] = useState(false);
  const fa = t("en", "fa") === "fa";
  const reload = () =>
    api("integrations")
      .then((r) => set(r.channels))
      .catch(() => say(true));
  useEffect(() => {
    if (props.state.role === "admin") void reload();
    return () => speechSynthesisSafe();
  }, []);
  function speechSynthesisSafe() {
    window.speechSynthesis?.cancel();
  }
  function speak(text: string) {
    speechSynthesisSafe();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = fa ? "fa-IR" : "en-US";
    u.onerror = () => say(true);
    speechSynthesis.speak(u);
  }
  return (
    <Fleet {...props}>
      {(s, rows) => {
        const text = brief(rows, fa);
        return (
          <section className="op-panel">
            <h3>
              {t(
                "Last 24 hours · up to 240 samples per device",
                "۲۴ ساعت اخیر · حداکثر ۲۴۰ نمونه برای هر روتر",
              )}
            </h3>
            {text.split("\n\n").map((x, i) => (
              <p className="op-brief" key={i} dir="auto">
                {x}
              </p>
            ))}
            <div className="row flex-wrap">
              <B disabled={!window.speechSynthesis} onClick={() => speak(text)}>
                <Volume2 />
                {t("Listen", "پخش")}
              </B>
              <B variant="outline" onClick={speechSynthesisSafe}>
                <Square />
                {t("Stop", "توقف")}
              </B>
              <B variant="outline" onClick={() => download("brief.txt", text)}>
                <Download />
                {t("Download", "دانلود")}
              </B>
            </div>
            {props.state.role === "admin" && (
              <>
                <FieldSelect
                  label="UTC"
                  value={time}
                  onChange={pick}
                  options={Array.from({ length: 24 }, (_, i) => [
                    String(i),
                    String(i).padStart(2, "0") + ":00",
                  ])}
                />
                <small>
                  {t(
                    "Delivery includes every device on the chosen integration.",
                    "گزارش ارسالی شامل تمام دستگاه‌های اتصال انتخاب‌شده است.",
                  )}
                </small>
                {channels
                  .filter(
                    (c) =>
                      c.enabled &&
                      c.mcp === s.key &&
                      c.revision === s.revision &&
                      [
                        "telegram",
                        "slack",
                        "email",
                        "outgoing",
                        "discord",
                      ].includes(c.kind),
                  )
                  .map((c) => (
                    <div key={c.key}>
                      <p>
                        {c.name} · {c.devices.join(", ")} ·{" "}
                        {c.brief && new Date(c.brief.due).toLocaleString()}{" "}
                        {c.brief?.status}
                      </p>
                      <B
                        onClick={() =>
                          api("ops/brief", {
                            key: c.key,
                            hour: c.brief ? -1 : +time,
                            fa,
                          })
                            .then(reload)
                            .catch(() => say(true))
                        }
                      >
                        {c.brief
                          ? t("Stop delivery", "توقف ارسال")
                          : t("Send daily", "ارسال روزانه")}
                      </B>
                    </div>
                  ))}
                <B
                  variant="ghost"
                  onClick={() => props.go("settings", "integrations")}
                >
                  {t("Integrations", "اتصالات")}
                </B>
              </>
            )}
            {error && (
              <output role="alert">
                {t("Service unavailable", "سرویس در دسترس نیست")}
              </output>
            )}
          </section>
        );
      }}
    </Fleet>
  );
}
