import { useUrlTab } from "./use-url-tab";
import { FieldCheckbox } from "@/components/ui/field-checkbox";
import { FieldSelect } from "@/components/ui/field-select";
import { useState, useRef, useEffect } from "react";
import { Plus, Trash2, Plug, LoaderCircle } from "lucide-react";
import { TagInput } from "@/components/affect/tag-input";
import { api, useLang, type State } from "./ui";
import { TestResult, type Probe, type Server } from "./apps";

function Fields({
  name,
  label,
  add,
  names = [],
  pair = false,
  keep = false,
}: {
  name: string;
  label: string;
  add: string;
  names?: string[];
  pair?: boolean;
  keep?: boolean;
}) {
  const t = useLang();
  const [rows, set] = useState(() =>
    (names.length ? names : [""]).map((value) => ({
      value,
      id: crypto.randomUUID(),
    })),
  );
  return (
    <div className="app-fields">
      <span>{label}</span>
      {rows.map(({ value, id }, i) => (
        <div className="app-field-row" key={id}>
          <input
            name={name}
            dir="ltr"
            aria-label={label + " " + (i + 1)}
            defaultValue={value}
            placeholder={pair ? t("Key", "کلید") : ""}
          />
          {pair && (
            <input
              name={name + "Value"}
              dir="ltr"
              aria-label={label + " " + (i + 1) + " " + t("value", "مقدار")}
              placeholder={
                keep && value
                  ? t("Unchanged", "بدون تغییر")
                  : t("Value", "مقدار")
              }
              type="password"
              autoComplete="new-password"
            />
          )}
          <button
            type="button"
            aria-label={t("Remove ", "حذف ") + label + " " + (i + 1)}
            onClick={() => set(rows.filter((r) => r.id !== id))}
          >
            <Trash2 />
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => set([...rows, { value: "", id: crypto.randomUUID() }])}
      >
        <Plus />
        {add}
      </button>
    </div>
  );
}

export function AppEditor({
  app,
  state,
  reload,
  open,
  branch,
}: {
  app?: Server;
  state: State;
  reload: () => Promise<void>;
  open: (id?: string) => void;
  branch: string;
}) {
  const t = useLang(),
    launch = app?.launch;
  const [transport, mode] = useUrlTab(
    (app ? !!launch : branch !== "http") ? "stdio" : "http",
    ["stdio", "http"],
  );
  const stdio = transport === "stdio";
  const [url, setUrl] = useState(app && !launch ? app.url : "");
  const [probe, test] = useState<Probe>(),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const [preset, pick] = useState(-1);
  const spec = state.launches?.[preset] ?? launch;
  const oauth = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (branch === "oauth") oauth.current?.scrollIntoView({ block: "center" });
  }, [branch]);
  const same = !!app && !launch && url === app.url;
  const clear = () => {
    test(undefined);
    fail("");
  };
  async function submit(form: HTMLFormElement, save: boolean) {
    if (busy || !form.reportValidity()) return;
    clear();
    const data = new FormData(form);
    const get = (k: string) => String(data.get(k) ?? "");
    const values = (k: string) => data.getAll(k).map(String);
    const pairs = (k: string) =>
      values(k)
        .map((name, i) => [name.trim(), values(k + "Value")[i]])
        .filter(([a, b]) => a || b);
    const http = pairs("headers").map(([k, v]) => [k.toLowerCase(), v]);
    const keepHeaders = http
      .filter(([k, v]) => same && !v && app.headerNames?.includes(k))
      .map(([k]) => k);
    const headers = Object.fromEntries(
      http.filter(([k]) => !keepHeaders.includes(k)),
    );
    const env = pairs("env"),
      variables = env.map(([k]) => k);
    const launchData = stdio
      ? {
          command: get("command").trim(),
          args: values("args").filter(Boolean),
          cwd: get("cwd").trim(),
          variables,
          passthrough: values("pass")
            .map((x) => x.trim())
            .filter(Boolean),
        }
      : undefined;
    const keepEnv =
      stdio &&
      launch &&
      JSON.stringify(launchData) === JSON.stringify(launch) &&
      env.every(([, v]) => !v);
    if (
      stdio &&
      !state.launches?.some(
        (x) =>
          x.command === launchData!.command &&
          x.cwd === launchData!.cwd &&
          JSON.stringify(x.args) === JSON.stringify(launchData!.args) &&
          variables.every((k) => x.variables.includes(k)) &&
          launchData!.passthrough.every((k) => x.passthrough.includes(k)),
      )
    ) {
      fail(
        t(
          "Ask the owner to approve this launch in Settings → Server configuration.",
          "از مالک بخواهید این فرمان را در تنظیمات ← پیکربندی سرور مجاز کند.",
        ),
      );
      return;
    }
    if (!stdio && !/^https?:\/\//i.test(url)) {
      fail(
        t(
          "Enter an HTTP or HTTPS server URL.",
          "آدرس سرور را با http:// یا https:// وارد کنید.",
        ),
      );
      return;
    }
    if (
      new Set(http.map(([k]) => k)).size !== http.length ||
      new Set(variables).size !== env.length ||
      Object.values(headers).some((v) => !v) ||
      (!keepEnv && env.some(([, v]) => !v))
    ) {
      fail(
        t(
          "Use unique keys and provide missing values.",
          "کلیدها نباید تکراری باشند. مقادیر خالی را وارد کنید.",
        ),
      );
      return;
    }
    const payload = {
      name: get("name"),
      key: app?.key,
      adapter: "mcp",
      tools: true,
      model: "",
      devices: values("devices"),
      url: stdio ? "stdio://relay" : url,
      launch: launchData,
      secret: stdio
        ? keepEnv
          ? ""
          : JSON.stringify(Object.fromEntries(env))
        : get("secret"),
      keepKey:
        !!keepEnv ||
        (!stdio &&
          same &&
          !get("secret") &&
          !data.has("clearKey") &&
          !http.some(([k]) => k === "authorization")),
      keepHeaders,
      headers: Object.keys(headers).length ? headers : undefined,
      issuer: get("issuer").trim(),
      clientId: get("clientId").trim(),
      oauthScope: get("oauthScope").trim(),
    };
    if (
      save &&
      app &&
      !confirm(
        t(
          "Saving edits revokes existing member grants. Continue?",
          "با ذخیرهٔ تغییرات دسترسی اعضای دیگر لغو می‌شود. ادامه می‌دهید؟",
        ),
      )
    )
      return;
    wait(true);
    try {
      if (save) {
        const { key } = await api("profiles", payload);
        await reload();
        open(key);
      } else test(await api("apps/test", payload));
    } catch {
      fail(
        save
          ? t(
              "Could not save. Check the URL, aliases and credentials.",
              "ذخیره نشد. آدرس، نام روترها و اطلاعات ورود را بررسی کنید.",
            )
          : t(
              "Connection failed. Check the server address, credentials and network access.",
              "اتصال برقرار نشد. آدرس سرور، اطلاعات ورود و دسترسی شبکه را بررسی کنید.",
            ),
      );
    } finally {
      wait(false);
    }
  }
  return (
    <form
      className="app-form profile-form"
      onChange={clear}
      onClick={(e) => {
        if ((e.target as Element).closest(".app-fields button")) clear();
      }}
      onSubmit={(e) => {
        e.preventDefault();
        void submit(e.currentTarget, true);
      }}
    >
      <fieldset disabled={busy}>
        <div className="app-form-head">
          <div>
            <h3>{t("Details", "جزئیات")}</h3>
            <p>
              {t(
                "Name this server and choose how Relay reaches it.",
                "نام سرور و روش اتصال Relay را انتخاب کنید.",
              )}
            </p>
          </div>
          <div role="group" aria-label={t("Transport", "روش اتصال")}>
            {[true, false].map((flag) => (
              <button
                type="button"
                key={String(flag)}
                aria-pressed={stdio === flag}
                onClick={() => {
                  mode(flag ? "stdio" : "http");
                  clear();
                }}
              >
                {flag ? "STDIO" : "Streamable HTTP"}
              </button>
            ))}
          </div>
        </div>
        <label>
          {t("Name", "نام")}
          <input
            name="name"
            required
            maxLength={100}
            defaultValue={app?.name}
            placeholder={t("MCP server name", "نام سرور MCP")}
          />
        </label>
        <section hidden={!stdio}>
          <h3>{t("Launch", "اجرا")}</h3>
          {!!state.launches?.length && (
            <label>
              {t("Approved launches", "فرمان‌های مجاز")}
              <FieldSelect
                value={String(preset)}
                onChange={(v) => pick(Number(v))}
                options={[
                  ["-1", t("Custom", "سفارشی")],
                  ...state.launches.map((l, i): [string, string] => [
                    String(i),
                    [l.command, ...l.args].join(" "),
                  ]),
                ]}
              />
            </label>
          )}
          <fieldset key={preset} disabled={!stdio}>
            <label>
              {t("Command to launch", "فرمان اجرا")}
              <input
                dir="ltr"
                name="command"
                required
                placeholder="openai-dev-mcp"
                defaultValue={spec?.command}
              />
            </label>
            <p>
              {t(
                "The program only. Put each argument in a separate row. Paths are on the Relay server.",
                "فقط نام برنامه را وارد کنید. هر آرگومان در یک ردیف جداگانه قرار می‌گیرد. مسیرها مربوط به سرور Relay هستند.",
              )}
            </p>
            <Fields
              name="args"
              label={t("Arguments", "آرگومان‌ها")}
              names={spec?.args}
              add={t("Add argument", "افزودن آرگومان")}
            />
            <Fields
              pair
              name="env"
              label={t("Environment variables", "متغیرهای محیطی")}
              names={spec?.variables}
              keep={!!launch}
              add={t("Add environment variable", "افزودن متغیر محیطی")}
            />
            <Fields
              name="pass"
              label={t(
                "Environment variable passthrough",
                "انتقال متغیرهای محیطی",
              )}
              names={spec?.passthrough}
              add={t("Add variable", "افزودن متغیر")}
            />
            <label>
              {t("Working directory", "مسیر کاری")}
              <input
                dir="ltr"
                name="cwd"
                placeholder="~/code"
                defaultValue={spec?.cwd}
              />
            </label>
            <p>
              {t(
                "Agents and the connection test start the server here. The command and arguments must be approved in Server configuration.",
                "عامل‌ها و تست اتصال سرور را اینجا اجرا می‌کنند. فرمان و آرگومان‌ها باید در پیکربندی سرور مجاز باشند.",
              )}
            </p>
          </fieldset>
        </section>
        <section hidden={stdio}>
          <fieldset disabled={stdio}>
            <h3>{t("Endpoint", "نشانی اتصال")}</h3>
            <label>
              {t("Server URL", "آدرس سرور")}
              <input
                type="url"
                required
                name="url"
                dir="ltr"
                list="mcp-urls"
                placeholder="https://mcp.example.com/mcp"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
              />
            </label>
            <datalist id="mcp-urls">
              {state.mcpUrls?.map((x) => (
                <option key={x} value={x} />
              ))}
            </datalist>
            <p>
              {t(
                "Enter a URL reachable from Relay. Use HTTPS for remote servers. Keep credentials in the token or header fields.",
                "آدرسی وارد کنید که از سرور Relay در دسترس باشد. برای اتصال از راه دور از HTTPS استفاده کنید و اطلاعات ورود را در بخش توکن یا هدر بنویسید.",
              )}
            </p>
            <Fields
              pair
              keep={same}
              name="headers"
              names={app?.headerNames}
              label={t("Headers", "هدرها")}
              add={t("Add header", "افزودن هدر")}
            />
            <h3>{t("Sign-in app", "ورود به سرور")}</h3>
            <label>
              {t(
                "MCP bearer or OAuth client secret",
                "توکن یا رمز کلاینت OAuth",
              )}
              <input
                name="secret"
                type="password"
                autoComplete="new-password"
                placeholder={same ? t("Unchanged", "بدون تغییر") : ""}
              />
            </label>
            {same && (
              <FieldCheckbox
                className="app-clear"
                label={t("Clear stored secret", "حذف رمز ذخیره‌شده")}
                name="clearKey"
              />
            )}
            <details ref={oauth} open={branch === "oauth" || !!app?.clientId}>
              <summary>
                {t("OAuth client credentials", "مشخصات کلاینت OAuth")}
              </summary>
              <label>
                {t("OAuth issuer", "صادرکننده")}
                <input
                  type="url"
                  dir="ltr"
                  name="issuer"
                  defaultValue={app?.issuer}
                />
              </label>
              <label>
                {t("OAuth client ID", "شناسهٔ کلاینت")}
                <input dir="ltr" name="clientId" defaultValue={app?.clientId} />
              </label>
              <label>
                {t("OAuth scopes", "دامنهٔ دسترسی")}
                <input
                  dir="ltr"
                  name="oauthScope"
                  defaultValue={app?.oauthScope}
                />
              </label>
            </details>
          </fieldset>
        </section>
        <details open={!!app?.devices.length || !stdio}>
          <summary>{t("MikroTik devices", "دستگاه‌های میکروتیک")}</summary>
          <TagInput
            name="devices"
            defaultValue={app?.devices}
            max={64}
            splitOnSpace={false}
            label={t("Allowed aliases", "نام روترهای مجاز")}
            hint={t(
              "Press Enter or comma after each router to make it available in chat.",
              "برای نمایش در چت پس از نام هر روتر Enter یا ویرگول انگلیسی بزنید.",
            )}
          />
        </details>
        <div className="app-test">
          <div>
            <h3>{t("Test", "آزمایش")}</h3>
            <p>
              {t(
                "Connects once and lists the tools offered without saving settings.",
                "بدون ذخیرهٔ تنظیمات، یک‌بار متصل می‌شود و ابزارها را نمایش می‌دهد.",
              )}
            </p>
            {!probe && !error && (
              <p>{t("Not tested yet.", "هنوز تست نشده است.")}</p>
            )}
          </div>
          <button
            type="button"
            onClick={(e) => void submit(e.currentTarget.form!, false)}
          >
            {busy ? <LoaderCircle /> : <Plug />}
            {t("Test connection", "تست اتصال")}
          </button>
        </div>
        <TestResult probe={probe} />
        {error && <p role="alert">{error}</p>}
        <div className="app-buttons">
          <button type="button" onClick={() => open(app?.key)}>
            {t("Cancel", "لغو")}
          </button>
          <button type="submit" className="app-primary">
            {t("Save", "ذخیره")}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
