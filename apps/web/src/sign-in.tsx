import { ScrollArea } from "@/components/ui/scroll-area";
import {
  browserSupportsWebAuthnAutofill,
  startAuthentication,
  WebAuthnAbortService,
} from "@simplewebauthn/browser";
import { canUsePasskeys, readPicker, rememberPicker } from "./webauthn";
import { useEffect, useEffectEvent, useState } from "react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  Globe,
  Fingerprint,
  UserRound,
  LoaderCircle,
  LockKeyhole,
  Monitor,
  Moon,
  Sun,
} from "lucide-react";
import { api, Button, Input, useLang } from "./ui";
import type { Preferences } from "./preferences";
import { Landscape } from "./landscape";
import { clearLiveSession } from "./live-state";
import "../styles/sign-in.css";

export async function signOut(scope: "current" | "all") {
  rememberPicker(await api(scope === "all" ? "logout-all" : "logout", {}));
  clearLiveSession();
  try {
    localStorage.removeItem("relay.mobile");
  } catch {
    // Storage may be disabled even after the session has ended.
  }
  location.replace("/");
}

export function SignIn({
  preferences,
  onSignedIn,
}: {
  preferences: Preferences;
  onSignedIn: () => Promise<void>;
}) {
  const { theme, setTheme, fa, setFa } = preferences;
  const t = useLang();
  const [login, setLogin] = useState("owner");
  const [code, otp] = useState<string>();
  const [password, setPassword] = useState("");
  const [visible, reveal] = useState(false);
  const [busy, setBusy] = useState<"" | "password" | "passkey" | "another">("");
  const [hint] = useState(readPicker);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState(
    new URLSearchParams(location.search).get("sso") === "failed" ? "sso" : "",
  );
  const [domain, setDomain] = useState("");
  const choices = [
    ["light", Sun, t("Light", "روشن")],
    ["system", Monitor, t("System", "سیستم")],
    ["dark", Moon, t("Dark", "تیره")],
  ] as const;

  const finish = useEffectEvent(onSignedIn);
  useEffect(() => {
    if (!canUsePasskeys || busy === "password") return;
    const automatic = busy === "";
    if (automatic && error) return;
    let closed = false;
    let timer: ReturnType<typeof setTimeout>;
    async function listen() {
      let selected = false;
      try {
        if (automatic && !(await browserSupportsWebAuthnAutofill())) return;
        if (closed) return;
        const { ticket, options } = await api(
          "login/passkey/options",
          busy === "passkey" && hint ? { hint } : {},
        );
        if (closed) return;
        // A conditional request can outlive the server challenge on an idle tab.
        if (automatic)
          timer = setTimeout(() => {
            WebAuthnAbortService.cancelCeremony();
            void listen();
          }, 8 * 60_000);
        const response = await startAuthentication({
          optionsJSON: options,
          useBrowserAutofill: automatic,
        });
        if (closed) return;
        selected = true;
        setVerifying(true);
        clearTimeout(timer);
        const result = await api("login/passkey", { ticket, response });
        if (!closed && result.ok) {
          rememberPicker(result);
          await finish();
        }
      } catch (e) {
        if (closed || (automatic && !selected)) return;
        const status = e instanceof Error ? e.message : "";
        setError(
          status === "429"
            ? "429"
            : selected && status === "401"
              ? "rejected"
              : "passkey",
        );
        setBusy("");
      } finally {
        if (selected && !closed) setVerifying(false);
      }
    }
    void listen();
    return () => {
      closed = true;
      clearTimeout(timer);
      WebAuthnAbortService.cancelCeremony();
    };
  }, [busy, hint, error]);

  async function submit() {
    if (busy || verifying || !login.trim() || !password) return;
    setBusy("password");
    setError("");
    try {
      const result = await api("login", {
        login: login.trim(),
        password,
        code,
      });
      if (result.needsCode) {
        otp("");
        return;
      }
      rememberPicker(result);
      setPassword("");
      await onSignedIn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "offline");
    } finally {
      setBusy("");
    }
  }

  return (
    <ScrollArea className="h-dvh" dir={fa ? "rtl" : "ltr"}><main className="signin" dir={fa ? "rtl" : "ltr"}>
      <Landscape />
      <div className="sign-tools">
        <strong dir="ltr">
          <img src="/relay-icon.svg" alt="" width="34" height="34" />
          Relay
        </strong>
        <button type="button" className="sign-lang" onClick={() => setFa(!fa)}>
          <Globe />
          {t("فارسی", "English")}
        </button>
        <div
          className="sign-modes"
          role="group"
          aria-label={t("Theme", "پوسته")}
          dir="ltr"
          data-mode={theme}
        >
          {choices.map(([id, Icon, label]) => (
            <button
              type="button"
              key={id}
              title={label}
              aria-label={label}
              aria-pressed={id === theme}
              onClick={() => setTheme(id)}
            >
              <Icon />
            </button>
          ))}
        </div>
      </div>
      <div className="sign-stage">
        <form
          className="sign-card"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
          onChange={() => setError("")}
          aria-busy={!!busy || verifying}
        >
          <div>
            <h1>{t("Welcome back", "خوش آمدید")}</h1>
            <p>
              {t(
                "Sign in to your MikroTik workspace.",
                "وارد فضای کاری میکروتیک خود شوید.",
              )}
            </p>
          </div>
          <Input
            autoComplete="username webauthn"
            leadingIcon={UserRound}
            name="username"
            label={t("Username", "نام کاربری")}
            value={login}
            onChange={setLogin}
            fieldClassName="sign-control"
          />
          <div className="sign-password">
            <Input
              name="password"
              autoComplete="current-password"
              leadingIcon={LockKeyhole}
              type={visible ? "text" : "password"}
              label={t("Password", "گذرواژه")}
              value={password}
              onChange={setPassword}
              fieldClassName="sign-control"
            />
            <button
              type="button"
              aria-label={
                visible
                  ? t("Hide password", "پنهان کردن گذرواژه")
                  : t("Show password", "نمایش گذرواژه")
              }
              onClick={() => reveal(!visible)}
            >
              {visible ? <EyeOff /> : <Eye />}
            </button>
          </div>
          {code !== undefined && (
            <Input
              label={t("Authenticator code", "کد ورود دومرحله‌ای")}
              autoComplete="one-time-code"
              value={code}
              onChange={otp}
              maxLength={6}
              isRequired
            />
          )}
          {error && (
            <div role="alert">
              {error === "sso"
                ? t(
                    "Organization sign-in failed. Check your account mapping or use your password.",
                    "ورود سازمانی انجام نشد. اتصال حساب را بررسی کنید یا با رمز وارد شوید.",
                  )
                : error === "rejected"
                  ? t(
                      "Passkey sign-in failed. Choose the key saved for this Relay. If several keys appear, sign in with your password once, then sign out and use the passkey button.",
                      "ورود با این کلید انجام نشد. کلید همین Relay را انتخاب کنید. اگر چند کلید می‌بینید، یک‌بار با گذرواژه وارد شوید، خارج شوید و دکمهٔ ورود با کلید عبور را بزنید.",
                    )
                  : error === "passkey"
                    ? t(
                        "Passkey sign-in didn’t finish. Try again or use your password.",
                        "ورود با کلید عبور کامل نشد. دوباره تلاش کنید یا از گذرواژه استفاده کنید.",
                      )
                    : error === "401" || error === "400"
                      ? t(
                          "Check your username and password and try again.",
                          "نام کاربری و گذرواژه را بررسی و دوباره تلاش کنید.",
                        )
                      : error === "429"
                        ? t(
                            "Too many attempts. Try again later.",
                            "تعداد تلاش‌ها زیاد است. کمی بعد دوباره امتحان کنید.",
                          )
                        : t(
                            "Couldn’t sign in. Check your connection and try again.",
                            "ورود انجام نشد. اتصال را بررسی و دوباره تلاش کنید.",
                          )}
            </div>
          )}
          <Button
            type="submit"
            className="sign-action"
            disabled={!!busy || verifying || !login.trim() || !password}
          >
            {busy === "password"
              ? t("Signing in…", "در حال ورود…")
              : t("Sign in", "ورود")}
            {busy === "password" ? (
              <LoaderCircle className="animate-spin" />
            ) : (
              <ArrowRight />
            )}
          </Button>
          {canUsePasskeys && (
            <Button
              className="sign-passkey"
              type="button"
              disabled={!!busy || verifying}
              onClick={() => {
                setError("");
                setBusy("passkey");
              }}
            >
              {busy === "passkey" || verifying ? (
                <LoaderCircle className="animate-spin" />
              ) : (
                <Fingerprint />
              )}
              {t("Sign in with a passkey", "ورود با کلید عبور")}
            </Button>
          )}
          {canUsePasskeys && hint && (
            <button
              type="button"
              className="sign-another"
              disabled={!!busy || verifying}
              onClick={() => {
                setError("");
                setBusy("another");
              }}
            >
              {t("Use another account’s passkey", "ورود با کلید حساب دیگر")}
            </button>
          )}
        </form>
        <details>
          <summary>{t("Organization sign-in", "ورود سازمانی")}</summary>
          <form action="/sso/start" method="get">
            <Input
              label={t("Organization domain", "دامنه سازمان")}
              name="domain"
              value={domain}
              onChange={setDomain}
              isRequired
            />
            <Button type="submit" disabled={!domain}>
              {t("Continue with SSO", "ادامه با ورود سازمانی")}
            </Button>
          </form>
        </details>
      </div>
    </main></ScrollArea>
  );
}
