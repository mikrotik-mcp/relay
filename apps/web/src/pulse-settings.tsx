import { useEffect, useState } from "react";
import { api, useLang, Input } from "./ui";
import { FieldCheckbox } from "@/components/ui/field-checkbox";
import { defaults, type StreamSettings } from "../../../packages/core/pulse";
export function PulseSettings({ server }: { server: string }) {
  const t = useLang(),
    base = "pulse/" + server;
  const [savedDays, remember] = useState(0),
    [confirm, approve] = useState(false);
  const [form, set] = useState<StreamSettings>(),
    [status, say] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => {
    let on = true;
    api(base)
      .then(({ url, keep, days, retry, enabled }) => {
        if (on) {
          set({ url, keep, days, retry, enabled });
          remember(days);
        }
      })
      .catch(() => {
        if (on)
          say(t("Cannot load streaming settings", "تنظیمات در دسترس نیست"));
      });
    return () => {
      on = false;
    };
  }, [base]);
  if (!form) return <p>{status}</p>;
  const change = (x: Partial<StreamSettings>) => {
    approve(false);
    set({ ...form, ...x });
    say("");
  };
  async function submit(action: string) {
    if (!form) return;
    wait(true);
    say("");
    try {
      const r = await api(base + "/" + action, form);
      if (action === "test")
        say(
          r.devices.join(" · ") +
            " — " +
            r.interfaces +
            t(" interfaces in the first sample", " رابط در نمونهٔ اول"),
        );
      else {
        set((f) => ({ ...(f ?? defaults), token: "", keep: r.keep }));
        remember(form.days);
        approve(false);
        say(t("Saved", "ذخیره شد"));
      }
    } catch {
      say(
        t(
          "Check the dashboard address, access and allowed routers.",
          "آدرس داشبورد، دسترسی و روترهای مجاز را بررسی کنید.",
        ),
      );
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <h3>{t("Live streaming", "پخش زنده")}</h3>
      <fieldset disabled={busy} className="app-panel stack">
        <FieldCheckbox
          checked={form.enabled}
          onChange={(e) => change({ enabled: e.target.checked })}
          label={t("Enable live data", "دادهٔ زنده فعال باشد")}
        />
        <Input
          label={t("MCP dashboard URL", "آدرس داشبورد MCP")}
          dir="ltr"
          value={form.url}
          onChange={(e) => change({ url: e, keep: false, token: "" })}
        />
        <Input
          label={t(
            "Dashboard bearer token (optional)",
            "توکن داشبورد (اختیاری)",
          )}
          type="password"
          autoComplete="new-password"
          value={form.token ?? ""}
          onChange={(e) => change({ token: e })}
        />
        {form.keep && (
          <FieldCheckbox
            label={t("Keep saved token", "حفظ توکن قبلی")}
            checked={form.keep}
            onChange={(e) => change({ keep: e.target.checked })}
          />
        )}
        <div className="row flex-wrap">
          {(["days", "retry"] as const).map((k) => (
            <Input
              key={k}
              type="number"
              label={
                k === "days"
                  ? t(
                      "History days (0–30, 0 disables)",
                      "روزهای تاریخچه (۰ تا ۳۰، صفر برای توقف)",
                    )
                  : t("Reconnect delay (1–60 s)", "تلاش مجدد (۱ تا ۶۰ ثانیه)")
              }
              value={String(form[k])}
              onChange={(e) => change({ [k]: Number(e) })}
            />
          ))}
        </div>
        <div className="row flex-wrap">
          <button
            type="button"
            disabled={!form.url || busy}
            onClick={() => submit("test")}
          >
            {t("Test live stream", "آزمون پخش زنده")}
          </button>
          {form.days < savedDays && (
            <FieldCheckbox
              checked={confirm}
              onChange={(e) => approve(e.target.checked)}
              label={
                form.days === 0
                  ? t(
                      "Clear recorded live history for this server",
                      "تاریخچهٔ زندهٔ این سرور پاک شود",
                    )
                  : t(
                      "Expire older recordings sooner",
                      "مدت نگهداری داده‌های قبلی کمتر شود",
                    )
              }
            />
          )}
          <button
            type="button"
            disabled={busy || (form.days < savedDays && !confirm)}
            onClick={() => submit("save")}
          >
            {t("Save streaming settings", "ذخیره تنظیمات پخش")}
          </button>
        </div>
        <small role="status">
          {busy ? t("Connecting…", "در حال اتصال…") : status}
        </small>
      </fieldset>
    </>
  );
}
