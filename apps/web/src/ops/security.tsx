import { useEffect, useState } from "react";
import { api, Button as B, useLang, Input, download } from "../ui";
import { Passkeys } from "../passkeys";
import { signOut } from "../sign-in";
import type { DeskProps } from "./desk";
type Status = {
  enabled: boolean;
  sessions: {
    key: string;
    method: string;
    agent: string;
    current: boolean;
    active: boolean;
    created: string;
  }[];
};
export function Security({ state, go }: DeskProps) {
  const t = useLang(),
    [data, set] = useState<Status>(),
    [password, passwordSet] = useState(""),
    [code, otp] = useState(""),
    [secret, show] = useState(""),
    [confirmAll, setConfirmAll] = useState(false),
    [logoutFailed, setLogoutFailed] = useState(false),
    [error, fail] = useState(false),
    [busy, lock] = useState(false);
  const reload = () => api("sessions").then(set);
  useEffect(() => {
    void reload().catch(() => fail(true));
  }, []);
  async function run(task: () => Promise<unknown>) {
    fail(false);
    lock(true);
    try {
      await task();
      await reload();
    } catch {
      fail(true);
    } finally {
      lock(false);
    }
  }
  const action = data?.enabled ? "disable" : secret ? "enable" : "start";
  return (
    <div className="op-stack">
      {error && (
        <output role="alert">
          {t(
            "Check credentials and use a fresh code.",
            "اطلاعات ورود و کد جدید را بررسی کنید.",
          )}
        </output>
      )}
      {data && (
        <section className="op-panel">
          <h3>
            <span data-ok={data.enabled}>TOTP</span> ·{" "}
            {data.enabled ? t("Enabled", "فعال") : t("Off", "خاموش")}
          </h3>
          <small>
            {t(
              "Enroll a passkey for recovery first. Changes sign out other devices.",
              "ابتدا برای بازیابی کلید عبور بسازید. با تغییر، بقیهٔ نشست‌ها باطل می‌شوند.",
            )}
          </small>
          <Input
            label={t("Current password", "گذرواژهٔ فعلی")}
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={passwordSet}
          />
          {secret && (
            <p>
              {t(
                "Enter this key in your authenticator within five minutes.",
                "کلید را در پنج دقیقه به برنامهٔ رمزساز اضافه کنید.",
              )}{" "}
              <code dir="ltr">{secret}</code>
            </p>
          )}
          {action !== "start" && (
            <Input
              label={t("New authenticator code", "کد جدید رمزساز")}
              value={code}
              onChange={otp}
              maxLength={6}
            />
          )}
          <B
            disabled={!password || busy}
            onClick={() =>
              run(async () => {
                const r = await api("factor", { action, password, code });
                show(r.secret ?? "");
                otp("");
                if (!r.secret) passwordSet("");
              })
            }
          >
            {action === "start"
              ? t("Set up TOTP", "تنظیم رمزساز")
              : action === "disable"
                ? t("Disable TOTP", "غیرفعال‌سازی")
                : t("Verify and enable", "تأیید و فعال‌سازی")}
          </B>
        </section>
      )}
      <Passkeys login={state.login} />
      <section className="op-panel">
        <h3>{t("Sign-in history", "سوابق ورود")}</h3>
        {confirmAll ? (
          <div className="op-notice">
            <p role="status">
              {t(
                "This will sign you out on every device, including this one.",
                "از حساب خود در همهٔ دستگاه‌ها، از جمله همین دستگاه، خارج می‌شوید.",
              )}
            </p>
            <div className="row">
              <B
                variant="ghost"
                disabled={busy}
                onClick={() => setConfirmAll(false)}
              >
                {t("Cancel", "لغو")}
              </B>
              <B
                disabled={busy}
                onClick={async () => {
                  lock(true);
                  setLogoutFailed(false);
                  try {
                    await signOut("all");
                  } catch {
                    setLogoutFailed(true);
                    lock(false);
                  }
                }}
              >
                {t("Confirm sign out", "تأیید خروج")}
              </B>
            </div>
            {logoutFailed && (
              <output role="alert">
                {t(
                  "Could not sign out. Try again.",
                  "خروج ناموفق بود. دوباره تلاش کنید.",
                )}
              </output>
            )}
          </div>
        ) : (
          <B
            variant="outline"
            disabled={busy}
            onClick={() => setConfirmAll(true)}
          >
            {t("Sign out of all devices", "خروج از همهٔ دستگاه‌ها")}
          </B>
        )}
        {data?.sessions.map((s) => (
          <div key={s.key} className="op-session" data-ok={s.current}>
            <b>
              {s.method} · {new Date(s.created).toLocaleString()}
            </b>
            <p dir="ltr">{s.agent}</p>
            {s.current ? (
              t("This session", "نشست فعلی")
            ) : s.active ? (
              <B
                disabled={busy}
                onClick={() =>
                  run(() => api("sessions/" + s.key, {}, "DELETE"))
                }
              >
                {t("Revoke", "لغو نشست")}
              </B>
            ) : (
              t("Ended", "پایان‌یافته")
            )}
          </div>
        ))}
      </section>
      {state.role !== "viewer" && (
        <div className="row flex-wrap">
          <B onClick={() => go("devices")}>
            {t("Change controls and privacy", "کنترل تغییرات و حریم خصوصی")}
          </B>
          <B
            onClick={() =>
              run(async () =>
                download(
                  "audit.json",
                  JSON.stringify((await api("governance")).audit, null, 2),
                ),
              )
            }
          >
            {t("Export audit", "خروجی ممیزی")}
          </B>
        </div>
      )}
    </div>
  );
}
