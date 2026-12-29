import { useState, useEffect, type ReactNode } from "react";
import {
  Database,
  Globe,
  Plus,
  Mic,
  Terminal,
  ShieldCheck,
  Trash2,
  HardDrive,
  Check,
  type LucideIcon,
} from "lucide-react";
import { FieldCheckbox } from "@/components/ui/field-checkbox";
import { api, Button, Input, useLang } from "./ui";
import type {
  ServerSettings,
  settingsView,
} from "../../../packages/core/server-settings";
import "../styles/server-configuration.css";

type View = ReturnType<typeof settingsView>;
function Section({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="cfg-section">
      <div className="cfg-heading">
        <Icon aria-hidden />
        <div>
          <h3>{title}</h3>
          <p>{description}</p>
        </div>
      </div>
      {children}
    </section>
  );
}
function Rows<T>({
  values,
  add,
  blank,
  children,
}: {
  values: T[];
  add: string;
  blank: T;
  children: (row: T) => ReactNode;
}) {
  const t = useLang();
  const [rows, set] = useState(() =>
    values.map((row, i) => ({ row, id: String(i) })),
  );
  return (
    <div className="cfg-rows">
      {rows.map(({ row, id }, i) => (
        <div className="cfg-row" key={id}>
          <div className="cfg-fields">{children(row)}</div>
          <Button
            type="button"
            variant="ghost"
            aria-label={t("Remove row ", "حذف ردیف ") + (i + 1)}
            onClick={() => set(rows.filter((r) => r.id !== id))}
          >
            <Trash2 />
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        onClick={() => set([...rows, { row: blank, id: crypto.randomUUID() }])}
      >
        <Plus />
        {add}
      </Button>
    </div>
  );
}
export function ServerConfiguration({
  reload,
}: {
  reload: () => Promise<void>;
}) {
  const t = useLang();
  const [view, set] = useState<View>();
  const [busy, working] = useState(false);
  const [message, say] = useState("");
  const [saved, done] = useState(false);
  const [clear, remove] = useState(false);
  const [launchEdit, confirmLaunch] = useState(false);
  async function load() {
    try {
      set(await api("server-settings"));
      say("");
      done(false);
      remove(false);
      confirmLaunch(false);
    } catch {
      say(
        t(
          "Could not load server configuration.",
          "بارگذاری تنظیمات سرور ناموفق بود.",
        ),
      );
    }
  }
  useEffect(() => {
    void load();
  }, []);
  if (!view)
    return message ? (
      <div role="alert">
        {message} <Button onClick={load}>{t("Retry", "تلاش دوباره")}</Button>
      </div>
    ) : (
      <p>{t("Loading…", "در حال دریافت…")}</p>
    );
  const { settings: s, revision, hasLiveKey } = view;
  function lines(
    label: string,
    name: string,
    values: string[],
    placeholder: string,
  ) {
    return (
      <label className="cfg-lines">
        {label}
        <textarea
          dir="ltr"
          name={name}
          rows={Math.min(6, Math.max(2, values.length))}
          placeholder={placeholder}
          defaultValue={values.join("\n")}
          spellCheck={false}
        />
      </label>
    );
  }
  async function save(form: HTMLFormElement) {
    const data = new FormData(form);
    const value = (key: string) => String(data.get(key) ?? "").trim();
    const values = (key: string) =>
      data.getAll(key).map((v) => String(v).trim());
    const split = (v: string) =>
      v
        .split(/\r?\n/)
        .map((x) => x.trim())
        .filter(Boolean);
    const settings: ServerSettings = {
      providerUrls: split(value("providerUrls")),
      mcpUrls: split(value("mcpUrls")),
      destinations: split(value("destinations")),
      sotoonUrl: value("sotoonUrl"),
      pushSubject: value("pushSubject"),
      voskEn: value("voskEn"),
      voskFa: value("voskFa"),
      retentionDays: Number(value("retentionDays")),
      issuers: values("resource").map((server, i) => ({
        server,
        issuer: values("issuer")[i],
      })),
      devices: values("server").map((server, i) => ({
        server,
        alias: values("alias")[i],
        physical: values("physical")[i],
      })),
      launches: values("command").map((command, i) => ({
        command,
        args: String(data.getAll("args")[i]).split(/\r?\n/).filter(Boolean),
        cwd: values("cwd")[i],
        variables: split(values("variables")[i]),
        passthrough: split(values("passthrough")[i]),
      })),
    };
    if (
      JSON.stringify(settings.launches) !== JSON.stringify(s.launches) &&
      !data.get("password")
    ) {
      done(false);
      confirmLaunch(true);
      say(
        t(
          "Confirm the launch permissions with your owner password.",
          "برای تأیید مجوزهای اجرا رمز عبور مالک را وارد کنید.",
        ),
      );
      return;
    }
    if (
      settings.retentionDays > 0 &&
      (!s.retentionDays || settings.retentionDays < s.retentionDays) &&
      !confirm(
        t(
          "Files older than the new limit will be permanently deleted during cleanup. Continue?",
          "فایل‌های قدیمی‌تر از بازهٔ جدید در پاک‌سازی بعدی برای همیشه حذف می‌شوند. ادامه می‌دهید؟",
        ),
      )
    )
      return;
    working(true);
    say("");
    done(false);
    try {
      const next = await api(
        "server-settings",
        {
          revision,
          settings,
          password: data.get("password") ?? undefined,
          liveKey: clear ? null : value("liveKey") || undefined,
        },
        "PUT",
      );
      set(next);
      remove(false);
      confirmLaunch(false);
      try {
        await reload();
        done(true);
      } catch {
        say(
          t(
            "Saved. Refresh the page to update suggestions.",
            "ذخیره شد. برای به‌روزرسانی پیشنهادها صفحه را بازخوانی کنید.",
          ),
        );
      }
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      say(
        code === "409"
          ? t(
              "Settings changed elsewhere. Reload before editing.",
              "تنظیمات جای دیگری تغییر کرده است. دوباره بارگذاری کنید.",
            )
          : code === "423"
            ? t(
                "Finish active device operations before changing isolation.",
                "پیش از تغییر نگاشت، عملیات فعال دستگاه‌ها را به پایان برسانید.",
              )
            : code === "403"
              ? t(
                  "Check your owner password and permissions.",
                  "رمز عبور مالک و دسترسی‌ها را بررسی کنید.",
                )
              : t(
                  "Could not save. Check the addresses, duplicate rows and launch settings.",
                  "ذخیره نشد. آدرس‌ها، ردیف‌های تکراری و تنظیمات اجرا را بررسی کنید.",
                ),
      );
    } finally {
      working(false);
    }
  }
  return (
    <form
      className="cfg"
      key={revision}
      autoComplete="off"
      onSubmit={(e) => {
        e.preventDefault();
        void save(e.currentTarget);
      }}
      onChange={() => {
        done(false);
        say("");
      }}
    >
      <fieldset disabled={busy}>
        <div className="cfg-summary">
          <Database aria-hidden />
          <span>
            {t(
              "Applies to this Relay server and its workers. Changes take effect without restarting Docker.",
              "تنظیمات سرور و پردازشگرهای Relay بدون راه‌اندازی دوبارهٔ داکر اعمال می‌شوند.",
            )}
          </span>
        </div>
        <Section
          icon={Globe}
          title={t("Connection suggestions", "پیشنهادهای اتصال")}
          description={t(
            "One address per line. You can still enter other addresses when connecting.",
            "هر آدرس را در یک خط بنویسید. هنگام اتصال می‌توانید آدرس‌های دیگری هم وارد کنید.",
          )}
        >
          <div className="cfg-fields">
            {lines(
              t("Provider base URLs", "نشانی‌های پایهٔ سرویس مدل"),
              "providerUrls",
              s.providerUrls,
              "https://models.example.com/v1",
            )}
            {lines(
              t("MCP server URLs", "نشانی‌های سرور MCP"),
              "mcpUrls",
              s.mcpUrls,
              "http://127.0.0.1:8000/mcp",
            )}
          </div>
          <Input
            dir="ltr"
            label={t("Sotoon API base URL", "نشانی پایهٔ API ستون")}
            type="url"
            name="sotoonUrl"
            defaultValue={s.sotoonUrl}
            placeholder="https://…/v1"
          />
          <p>
            {t(
              "Match the HTTPS address of your saved Sotoon provider for voice and token usage.",
              "برای صدا و آمار توکن، آدرس HTTPS باید با سرویس ذخیره‌شدهٔ ستون یکسان باشد.",
            )}
          </p>
        </Section>
        <Section
          icon={Mic}
          title={t("Voice services", "سرویس‌های صوتی")}
          description={t(
            "Use a WebSocket address for each Vosk language. Direct GPT Live is available only to the owner.",
            "برای هر زبان Vosk نشانی وب‌سوکت وارد کنید. اتصال مستقیم GPT Live فقط برای مالک فعال است.",
          )}
        >
          <div className="cfg-fields">
            <Input
              dir="ltr"
              type="url"
              label={t("Vosk · Persian", "فارسی · Vosk")}
              name="voskFa"
              defaultValue={s.voskFa}
              placeholder="wss://…"
            />
            <Input
              dir="ltr"
              type="url"
              label={t("Vosk · English", "انگلیسی · Vosk")}
              name="voskEn"
              defaultValue={s.voskEn}
              placeholder="wss://…"
            />
          </div>
          <Input
            type="password"
            dir="ltr"
            label={t("GPT Live API key", "کلید API برای GPT Live")}
            name="liveKey"
            isDisabled={clear}
            autoComplete="new-password"
            placeholder={
              hasLiveKey
                ? t(
                    "Stored · leave blank to keep",
                    "ذخیره شده · برای حفظ آن خالی بگذارید",
                  )
                : t("Not configured", "تنظیم نشده")
            }
          />
          {hasLiveKey && (
            <FieldCheckbox
              label={t("Remove saved key", "حذف کلید ذخیره‌شده")}
              checked={clear}
              onChange={(e) => remove(e.target.checked)}
            />
          )}
        </Section>
        <Section
          icon={ShieldCheck}
          title={t("Integrations & push", "یکپارچه‌سازی و اعلان‌ها")}
          description={t(
            "Allow one HTTPS destination per line. Removing a destination stops future deliveries to it.",
            "هر مقصد مجاز HTTPS را در یک خط بنویسید. حذف مقصد، ارسال‌های بعدی به آن را متوقف می‌کند.",
          )}
        >
          {lines(
            t("Approved destinations", "مقصدهای مجاز"),
            "destinations",
            s.destinations,
            "https://hooks.example.com/relay",
          )}
          <Input
            dir="ltr"
            label={t("Web Push contact", "نشانی تماس اعلان وب")}
            name="pushSubject"
            defaultValue={s.pushSubject}
            placeholder="mailto:admin@example.com"
          />
        </Section>
        <Section
          icon={HardDrive}
          title={t("Upload retention", "نگهداری فایل‌ها")}
          description={t(
            "Enter 1–3650 days or 0 to keep uploads indefinitely. Cleanup runs hourly.",
            "بین ۱ تا ۳۶۵۰ روز یا برای نگهداری نامحدود ۰ وارد کنید. پاک‌سازی هر ساعت اجرا می‌شود.",
          )}
        >
          <Input
            inputMode="numeric"
            dir="ltr"
            name="retentionDays"
            pattern="[0-9]+"
            isRequired
            label={t("Days to keep uploads", "تعداد روزهای نگهداری")}
            defaultValue={String(s.retentionDays)}
          />
        </Section>
        <Section
          icon={ShieldCheck}
          title={t("OAuth issuers", "صادرکننده‌های OAuth")}
          description={t(
            "Bind each HTTPS MCP resource to its exact HTTPS issuer.",
            "نشانی دقیق منبع MCP و صادرکنندهٔ آن را با HTTPS وارد کنید.",
          )}
        >
          <Rows
            values={s.issuers}
            add={t("Add issuer", "افزودن صادرکننده")}
            blank={{ server: "", issuer: "" }}
          >
            {(r) => (
              <>
                <Input
                  dir="ltr"
                  isRequired
                  type="url"
                  name="resource"
                  label={t("Resource URL", "نشانی منبع")}
                  defaultValue={r.server}
                />
                <Input
                  dir="ltr"
                  isRequired
                  type="url"
                  name="issuer"
                  label={t("Issuer URL", "نشانی صادرکننده")}
                  defaultValue={r.issuer}
                />
              </>
            )}
          </Rows>
        </Section>
        <Section
          icon={ShieldCheck}
          title={t("Device isolation", "جداسازی دستگاه‌ها")}
          description={t(
            "Only map exclusively managed routers. Reuse the physical ID for the same router across servers.",
            "فقط روترهایی را ثبت کنید که مدیریتشان انحصاری است. شناسهٔ یک روتر در همهٔ سرورها باید یکسان باشد.",
          )}
        >
          <Rows
            values={s.devices}
            add={t("Map device", "افزودن نگاشت دستگاه")}
            blank={{ server: "", alias: "", physical: "" }}
          >
            {(r) => (
              <>
                <Input
                  dir="ltr"
                  type="url"
                  name="server"
                  isRequired
                  label={t("MCP URL", "نشانی MCP")}
                  defaultValue={r.server}
                />
                <Input
                  dir="ltr"
                  name="alias"
                  isRequired
                  label={t("Router alias", "نام روتر")}
                  defaultValue={r.alias}
                />
                <Input
                  dir="ltr"
                  name="physical"
                  isRequired
                  label={t("Physical ID", "شناسهٔ فیزیکی")}
                  defaultValue={r.physical}
                />
              </>
            )}
          </Rows>
        </Section>
        <Section
          icon={Terminal}
          title={t("STDIO permissions", "مجوزهای اجرای STDIO")}
          description={t(
            "Only approve trusted programs installed on the Relay host. Enter one argument or variable name per line. Keep secrets in the app’s credential fields.",
            "فقط برنامه‌های مورد اعتماد نصب‌شده روی سرور را مجاز کنید. هر آرگومان یا نام متغیر را در خط جداگانه وارد کنید. اطلاعات محرمانه را در فرم اتصال برنامه بنویسید.",
          )}
        >
          <Rows
            values={s.launches}
            add={t("Approve a program", "افزودن برنامهٔ مجاز")}
            blank={{
              command: "",
              args: [],
              cwd: "",
              variables: [],
              passthrough: [],
            }}
          >
            {(r) => (
              <>
                <Input
                  dir="ltr"
                  name="command"
                  isRequired
                  label={t("Command", "فرمان")}
                  defaultValue={r.command}
                />
                <Input
                  dir="ltr"
                  name="cwd"
                  label={t("Working directory", "پوشهٔ اجرا")}
                  defaultValue={r.cwd}
                />
                {lines(t("Arguments", "آرگومان‌ها"), "args", r.args, "--stdio")}
                {lines(
                  t("Variable names", "نام متغیرها"),
                  "variables",
                  r.variables,
                  "API_TOKEN",
                )}
                {lines(
                  t("Pass through from host", "انتقال از میزبان"),
                  "passthrough",
                  r.passthrough,
                  "LANG",
                )}
              </>
            )}
          </Rows>
          {launchEdit && (
            <Input
              type="password"
              autoFocus
              autoComplete="current-password"
              name="password"
              isRequired
              label={t("Owner password", "رمز عبور مالک")}
            />
          )}
        </Section>
      </fieldset>
      <div className="cfg-actions">
        <span role="status">
          {message ||
            (saved ? (
              <>
                <Check />
                {t("Saved", "ذخیره شد")}
              </>
            ) : null)}
        </span>
        <Button
          type="button"
          variant="ghost"
          disabled={busy}
          onClick={() => {
            set(undefined);
            void load();
          }}
        >
          {t("Reload", "بارگذاری دوباره")}
        </Button>
        <Button type="submit" disabled={busy}>
          {busy
            ? t("Saving…", "در حال ذخیره…")
            : t("Save settings", "ذخیرهٔ تنظیمات")}
        </Button>
      </div>
    </form>
  );
}
