import {
  startRegistration,
  WebAuthnAbortService,
} from "@simplewebauthn/browser";
import {
  Check,
  CloudCheck,
  Fingerprint,
  KeyRound,
  LaptopMinimal,
  LoaderCircle,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api, Button, Input, useLang } from "./ui";
import { canUsePasskeys, rememberPicker } from "./webauthn";
import "../styles/passkeys.css";

type Passkey = {
  id: string;
  name: string;
  created: string;
  lastUsed?: string;
  backedUp: boolean;
  multiDevice: boolean;
  aaguid?: string;
  provider?: { name: string; icon?: string; iconDark?: string };
};
type Edit = { mode: "add" } | { mode: "rename" | "remove"; key: Passkey };

export function Passkeys({ login }: { login: string }) {
  const t = useLang();
  const [keys, setKeys] = useState<Passkey[]>();
  const [edit, setEdit] = useState<Edit>();
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const mounted = useRef(false);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const add = useRef<HTMLButtonElement>(null);
  const dates = new Intl.DateTimeFormat(t("en-GB", "fa-IR"), {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const refresh = async () => {
    setError("");
    try {
      setKeys(await api("passkeys"));
    } catch {
      setError(
        t("Couldn’t load your passkeys.", "دریافت کلیدهای عبور ممکن نشد."),
      );
    }
  };
  useEffect(() => {
    mounted.current = true;
    void refresh();
    return () => {
      mounted.current = false;
      WebAuthnAbortService.cancelCeremony();
    };
  }, []);
  function open(next: Edit, button: HTMLButtonElement) {
    trigger.current = button;
    setError("");
    setNotice("");
    setPassword("");
    setName(next.mode === "add" ? "" : next.key.name);
    setEdit(next);
  }
  function close() {
    setEdit(undefined);
    setError("");
    setPassword("");
    requestAnimationFrame(() =>
      (trigger.current?.isConnected ? trigger.current : add.current)?.focus(),
    );
  }
  async function submit() {
    if (!edit || busy) return;
    setBusy(true);
    setError("");
    try {
      if (edit.mode === "add") {
        const { ticket, options } = await api("passkeys/options", { password });
        if (!mounted.current) return;
        setPassword("");
        const response = await startRegistration({ optionsJSON: options });
        if (!mounted.current) return;
        rememberPicker(await api("passkeys", { name, ticket, response }));
        setNotice(
          t(
            "Passkey added. You can use it at your next sign-in.",
            "کلید اضافه شد. از ورود بعدی می‌توانید از آن استفاده کنید.",
          ),
        );
      } else if (edit.mode === "rename") {
        await api("passkeys/" + edit.key.id, { name }, "PATCH");
        setNotice(t("Passkey renamed.", "نام کلید تغییر کرد."));
      } else {
        await api("passkeys/" + edit.key.id, { password }, "DELETE");
        trigger.current = add.current;
        setNotice(t("Passkey removed from Relay.", "کلید از Relay حذف شد."));
      }
      close();
      await refresh();
    } catch (e) {
      setError(
        e instanceof Error && e.message === "429"
          ? t(
              "Too many attempts. Try again in a minute.",
              "تعداد تلاش‌ها زیاد است. یک دقیقه دیگر دوباره امتحان کنید.",
            )
          : e instanceof Error && e.message === "403"
            ? t("Check your current password.", "گذرواژهٔ فعلی را بررسی کنید.")
            : e instanceof Error && e.name === "InvalidStateError"
              ? t(
                  "A passkey already exists here. Choose another device or password manager.",
                  "اینجا یک کلید دارید. دستگاه یا مدیر گذرواژهٔ دیگری انتخاب کنید.",
                )
              : t(
                  "Change not confirmed. Try again or cancel.",
                  "تغییر تأیید نشد. دوباره تلاش کنید یا انصراف دهید.",
                ),
      );
    } finally {
      setBusy(false);
    }
  }

  const create = t("Add passkey", "افزودن کلید عبور");
  const rename = t("Rename", "تغییر نام");
  const remove = t("Remove", "حذف");
  function editor() {
    if (!edit) return null;
    const deleting = edit.mode === "remove";
    return (
      <form
        className="pk-editor"
        onKeyDown={(e) => {
          if (e.key === "Escape" && !busy) close();
        }}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {deleting ? (
          <p>
            {t(
              "This key will stop working in Relay. Remove its saved copy from your password manager separately. You can still use your password.",
              "این کلید دیگر در Relay کار نمی‌کند. نسخهٔ ذخیره‌شده را جداگانه از مدیر گذرواژه پاک کنید. ورود با گذرواژه همچنان ممکن است.",
            )}
          </p>
        ) : (
          <Input
            autoFocus
            label={t("Passkey name", "نام کلید عبور")}
            placeholder={t("Work laptop", "لپ‌تاپ کاری")}
            autoComplete="off"
            maxLength={60}
            value={name}
            onChange={setName}
            isDisabled={busy}
          />
        )}
        {edit.mode !== "rename" && (
          <>
            <input
              hidden
              readOnly
              name="username"
              autoComplete="username"
              value={login}
            />
            <Input
              autoFocus={deleting}
              label={t("Current password", "گذرواژهٔ فعلی")}
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={setPassword}
              isDisabled={busy}
            />
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="pk-actions">
          <Button variant="ghost" disabled={busy} onClick={close}>
            {t("Cancel", "انصراف")}
          </Button>
          <Button
            className={deleting ? "pk-danger" : ""}
            type="submit"
            disabled={
              busy ||
              (!deleting && !name.trim()) ||
              (edit.mode !== "rename" && !password)
            }
          >
            {busy ? (
              <LoaderCircle className="animate-spin" />
            ) : deleting ? (
              <Trash2 />
            ) : (
              <Check />
            )}
            {deleting
              ? remove
              : edit.mode === "add"
                ? t("Continue", "ادامه")
                : t("Save", "ذخیره")}
          </Button>
        </div>
      </form>
    );
  }
  return (
    <section className="pk">
      <div className="pk-hero">
        <div className="pk-art" aria-hidden="true">
          <i />
          <i />
          <i />
          <Fingerprint />
        </div>
        <div>
          <h3>{t("Sign in with your device", "ورود با دستگاه شما")}</h3>
          <p>
            {canUsePasskeys
              ? t(
                  "Use your fingerprint, face or device PIN. Your biometric data stays on your device.",
                  "با اثر انگشت، تشخیص چهره یا پین وارد شوید. اطلاعات زیستی شما روی دستگاه می‌ماند.",
                )
              : t(
                  "To add a passkey, open Relay over HTTPS or localhost in a supported browser.",
                  "برای افزودن کلید، Relay را با HTTPS یا localhost در مرورگر سازگار باز کنید.",
                )}
          </p>
          {canUsePasskeys && (
            <Button
              ref={add}
              disabled={!!edit || !keys}
              onClick={(e) => open({ mode: "add" }, e.currentTarget)}
            >
              <Plus />
              {create}
            </Button>
          )}
        </div>
      </div>
      {edit?.mode === "add" && editor()}
      {notice && (
        <div className="pk-notice" role="status">
          <Check />
          {notice}
        </div>
      )}
      <div className="pk-title">
        <h3>
          {t("Your passkeys", "کلیدهای شما")}{" "}
          {keys && <span>{keys.length}</span>}
        </h3>
        <bdi>
          {login} · {location.hostname}
        </bdi>
      </div>
      {!edit && error && (
        <div role="alert">
          {error}{" "}
          <Button variant="outline" onClick={refresh}>
            {t("Retry", "تلاش مجدد")}
          </Button>
        </div>
      )}
      {!keys && !error && <LoaderCircle className="animate-spin" />}
      {keys?.length === 0 && (
        <div className="pk-empty">
          <KeyRound />
          {t(
            "No passkeys yet. Your password still works.",
            "هنوز کلیدی ندارید. ورود با گذرواژه فعال است.",
          )}
        </div>
      )}
      {keys?.map((key) => {
        const Icon = key.backedUp
          ? CloudCheck
          : key.multiDevice
            ? KeyRound
            : LaptopMinimal;
        return (
          <article key={key.id}>
            <div className="pk-row">
              <div className="pk-icon">
                {key.provider?.icon ? (
                  <>
                    <img
                      alt=""
                      className={key.provider.iconDark ? "pk-light" : undefined}
                      src={key.provider.icon}
                      width="30"
                      height="30"
                    />
                    {key.provider.iconDark && (
                      <img
                        alt=""
                        className="pk-dark"
                        src={key.provider.iconDark}
                        width="30"
                        height="30"
                      />
                    )}
                  </>
                ) : (
                  <Icon />
                )}
              </div>
              <div className="pk-details">
                <strong>
                  <bdi>{key.name}</bdi>
                </strong>
                <div className="pk-provider">
                  <bdi>
                    {key.provider?.name ??
                      (key.aaguid
                        ? t("Unknown provider", "سرویس ناشناس")
                        : t("Provider not recorded", "سرویس ثبت نشده است"))}
                  </bdi>
                  {key.aaguid && (
                    <details>
                      <summary>AAGUID</summary>
                      <code>
                        <bdi dir="ltr">{key.aaguid}</bdi>
                      </code>
                    </details>
                  )}
                </div>
                <small>
                  {key.backedUp
                    ? t("Backed up", "دارای نسخهٔ پشتیبان")
                    : key.multiDevice
                      ? t("Sync capable", "قابل همگام‌سازی")
                      : t("Device bound", "وابسته به دستگاه")}
                </small>
                <small>
                  {t("Added", "ثبت")}{" "}
                  <bdi>{dates.format(new Date(key.created))}</bdi>
                </small>
                <small>
                  {key.lastUsed ? (
                    <>
                      {t("Last used", "آخرین استفاده")}{" "}
                      <bdi>{dates.format(new Date(key.lastUsed))}</bdi>
                    </>
                  ) : (
                    t("Not used yet", "هنوز استفاده نشده")
                  )}
                </small>
              </div>
              <div className="pk-actions">
                <Button
                  size="icon"
                  variant="ghost"
                  disabled={!!edit}
                  title={rename}
                  aria-label={rename + " " + key.name}
                  onClick={(e) =>
                    open({ mode: "rename", key }, e.currentTarget)
                  }
                >
                  <Pencil />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  disabled={!!edit}
                  title={remove}
                  aria-label={remove + " " + key.name}
                  onClick={(e) =>
                    open({ mode: "remove", key }, e.currentTarget)
                  }
                >
                  <Trash2 />
                </Button>
              </div>
            </div>
            {edit && edit.mode !== "add" && edit.key.id === key.id && editor()}
          </article>
        );
      })}
    </section>
  );
}
