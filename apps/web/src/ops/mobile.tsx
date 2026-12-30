import { Bell, Fingerprint, AudioLines } from "lucide-react";
import { useState } from "react";
import { Button as B, useLang } from "../ui";
import { Fleet, metric, stamp } from "./fleet";
import { frameTime } from "../../../../packages/core/history";
import type { DeskProps } from "./desk";
export function Mobile(props: DeskProps) {
  const t = useLang(),
    [status, say] = useState("");
  return (
    <div className="op-stack">
      <div className="op-controls">
        <B onClick={() => props.go("settings", "integrations")}>
          <Bell />
          {t("Web push", "اعلان‌ها")}
        </B>
        <B onClick={() => props.go("settings", "profile")}>
          <Fingerprint />
          {t("Passkeys", "کلیدهای عبور")}
        </B>
        <B onClick={() => props.go("chat")}>
          <AudioLines />
          {t("Chat & voice", "چت و صدا")}
        </B>
      </div>
      <Fleet {...props}>
        {(_, data) => {
          const rows = data.flatMap(({ frames }, i) => {
            const s = frames.at(-1);
            return s
              ? [
                  {
                    n: i + 1,
                    at: frameTime(s),
                    cpu: s.values.cpu,
                    memory: s.values.memory,
                  },
                ]
              : [];
          });
          return (
            <section className="op-panel">
              <h3>{t("Offline snapshot", "نسخه آفلاین")}</h3>
              {data.map(({ device, frames }, i) => (
                <div className="op-offline" key={device}>
                  <b>
                    {i + 1} · {device}
                  </b>
                  <span>{stamp(frames.at(-1))}</span>
                  <span>
                    CPU {metric(frames.at(-1), "cpu")} · RAM{" "}
                    {metric(frames.at(-1), "memory")}
                  </span>
                </div>
              ))}
              <p>
                {t(
                  "Add Relay to your home screen. Saving replaces this browser’s copy. Anyone using it can see these numbered CPU and RAM readings for 24 hours after sampling.",
                  "Relay را به صفحه خانه اضافه کنید. ذخیره، نسخه قبلی این مرورگر را جایگزین می‌کند. همه کاربران مرورگر تا ۲۴ ساعت پس از نمونه‌گیری اعداد پردازنده و حافظه را بدون نام دستگاه می‌بینند.",
                )}
              </p>
              <div className="op-controls">
                <B
                  disabled={!rows.length}
                  onClick={async () => {
                    try {
                      await navigator.serviceWorker.register("/relay-sw.js");
                      await navigator.serviceWorker.ready;
                      localStorage.setItem(
                        "relay.mobile",
                        JSON.stringify({ rows, fa: t("en", "fa") === "fa" }),
                      );
                      say(t("Saved on this device", "ذخیره شد"));
                    } catch {
                      say(
                        t(
                          "Offline storage unavailable",
                          "ذخیره آفلاین در دسترس نیست",
                        ),
                      );
                    }
                  }}
                >
                  {t("Save offline", "ذخیره آفلاین")}
                </B>
                <B
                  onClick={() => {
                    localStorage.removeItem("relay.mobile");
                    say(t("Erased", "پاک شد"));
                  }}
                >
                  {t("Erase copy", "پاک کردن")}
                </B>
                <span role="status">{status}</span>
              </div>
            </section>
          );
        }}
      </Fleet>
    </div>
  );
}
