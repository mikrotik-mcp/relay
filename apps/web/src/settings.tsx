import { Admin } from "./admin";
import { useState } from "react";
import {
  api,
  Button as B,
  Input,
  Pick,
  useLang,
  download,
  type State,
} from "./ui";
import { policy, reads } from "../../../packages/core/catalog";
export function Settings({
  section,
  state,
  reload,
  mcp,
  M,
  V,
}: {
  section: string;
  state: State;
  reload: () => Promise<void>;
  mcp: string;
  M: (k: string) => void;
  V: (d: string) => void;
}) {
  const t = useLang();
  const [instructions, I] = useState(state.instructions),
    [adapter, A] = useState("openai"),
    [tools, T] = useState(false),
    [vision, Y] = useState(false),
    [result, R] = useState(""),
    [editing, H] = useState("");
  const [from, From] = useState(""),
    [to, To] = useState(""),
    [group, Group] = useState("day");
  const usage = state.usage.filter(
    (r) =>
      (!from || r.created.slice(0, 10) >= from) &&
      (!to || r.created.slice(0, 10) <= to),
  );
  const totals = new Map<
    string,
    { n: number; cost: number; unknown: number }
  >();
  for (const a of usage) {
    const k =
      group === "model"
        ? a.model
        : a.created.slice(0, group === "day" ? 10 : 7);
    const row = totals.get(k) ?? { n: 0, cost: 0, unknown: 0 };
    row.n++;
    if (a.micros == null) row.unknown++;
    else row.cost += a.micros;
    totals.set(k, row);
  }
  const format = (micros: number) =>
    new Intl.NumberFormat(document.documentElement.lang, {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 6,
    }).format(micros / 1e6);
  const edit = state.profiles.find((p) => p.key === editing);
  const [operation, Op] = useState<string>("get_system_resources");
  const [observations, Obs] = useState<
    {
      device: string;
      at?: string;
      value?: string;
      ref?: string;
      tool: string;
    }[]
  >([]);
  const servers = state.profiles.filter((p) => p.adapter === "mcp");
  if (section === "devices")
    return (
      <div className="stack">
        {servers.length ? (
          <Pick
            label="MCP"
            options={servers.map((s) => [s.key, s.name])}
            value={mcp}
            set={(k) => {
              M(k);
              V("");
            }}
          />
        ) : (
          t(
            "Add an MCP connection in Settings.",
            "در تنظیمات یک اتصال MCP اضافه کنید.",
          )
        )}
        <Pick
          value={operation}
          set={Op}
          label={t("Read", "بررسی")}
          options={reads.map((k) => [k, k])}
        />
        {servers
          .find((s) => s.key === mcp)
          ?.devices.slice(0, 8)
          .map((d) => (
            <B
              variant="outline"
              key={d}
              onClick={async () =>
                Obs(
                  await api("devices/" + mcp + "/check", {
                    operation,
                    devices: [d],
                  }),
                )
              }
            >
              <bdi>{d}</bdi>
            </B>
          ))}
        {mcp && (
          <B
            onClick={async () =>
              Obs(
                await api("devices/" + mcp + "/check", {
                  operation,
                  devices: servers
                    .find((s) => s.key === mcp)
                    ?.devices.slice(0, 8),
                }),
              )
            }
          >
            {t("Compare first eight devices", "مقایسه هشت روتر اول")}
          </B>
        )}
        <div className="grid gap-3 md:grid-cols-2">
          {observations.map((o) => (
            <div key={o.device} className="line">
              <strong>{o.device}</strong>
              <p>{o.tool}</p>
              <pre>
                {o.value ??
                  t("Unavailable or denied", "در دسترس نیست یا مجاز نیست")}
              </pre>
              <small>
                {o.at &&
                  new Date(o.at).toLocaleString(
                    document.documentElement.lang,
                  )}{" "}
                {o.ref}
              </small>
            </div>
          ))}
        </div>
        {mcp && (
          <B
            onClick={async () =>
              R(JSON.stringify(await api("profiles/" + mcp + "/test", {})))
            }
          >
            {t("Check access", "بررسی دسترسی")}
          </B>
        )}
        <pre>{result}</pre>
      </div>
    );
  if (section === "usage")
    return (
      <div className="stack">
        <strong>
          {t("Requests this month", "درخواست‌های این ماه")} · {state.requests} /{" "}
          {state.policy.limit}
        </strong>
        {state.requests >= state.policy.limit * 0.8 && (
          <p role="status">
            {t(
              "Monthly request limit approaching or reached",
              "نزدیک سقف ماهانه یا در سقف مجاز",
            )}
          </p>
        )}
        <small>
          {t("Latest 150 attempts · UTC", "۱۵۰ درخواست اخیر به وقت UTC")}
        </small>
        <div className="row flex-wrap">
          <Input
            type="date"
            label={t("From", "از")}
            value={from}
            onChange={From}
          />
          <Input type="date" label={t("To", "تا")} value={to} onChange={To} />
        </div>
        <Pick
          label={t("Group by", "گروه‌بندی")}
          options={[
            ["day", t("Day", "روز")],
            ["month", t("Month", "ماه")],
            ["model", t("Model", "مدل")],
          ]}
          value={group}
          set={Group}
        />
        {[...totals].map(([key, row]) => (
          <div key={key}>
            <bdi>{key}</bdi> · {row.n} ·{" "}
            {row.unknown
              ? row.unknown + " " + t("unknown costs", "هزینه نامشخص")
              : format(row.cost)}
          </div>
        ))}
        <B
          onClick={() =>
            download(
              "usage.csv",
              "UTC,model,input,output,USD,milliseconds\n" +
                usage
                  .map((a) =>
                    [
                      a.created,
                      a.model.replace(/[^\w.]/g, "_"),
                      a.input,
                      a.output,
                      a.micros == null ? "" : a.micros / 1e6,
                      a.ms,
                    ].join(","),
                  )
                  .join("\n"),
            )
          }
        >
          CSV
        </B>
        {usage.length === 0 && t("No attempts yet", "هنوز درخواستی ثبت نشده")}
        {usage.map((a, i) => (
          <div className="line" key={i}>
            <strong>{a.model}</strong>
            <p>
              {new Date(a.created).toLocaleString(
                document.documentElement.lang,
              )}{" "}
              · {a.ms} ms
            </p>
            {t("Tokens in / out", "توکن ورودی و خروجی")} {a.input ?? "—"} /{" "}
            {a.output ?? "—"} ·{" "}
            {a.micros == null
              ? t("Cost unknown", "هزینه نامشخص")
              : format(a.micros)}
          </div>
        ))}
      </div>
    );
  if (section !== "settings") return null;
  return (
    <div className="stack">
      {state.profiles.map((p) => (
        <div className="line" key={p.key}>
          <bdi>
            {p.name} · {p.adapter} · {p.model}
          </bdi>
          <div className="row">
            {["openai", "responses", "mcp"].includes(p.adapter) &&
              p.key !== "demo" && (
                <B
                  variant="outline"
                  onClick={async () =>
                    R(
                      JSON.stringify(
                        await api("profiles/" + p.key + "/test", {}),
                      ),
                    )
                  }
                >
                  {t("Test", "آزمون")}
                </B>
              )}
            {state.role === "admin" && !["demo", "lab"].includes(p.key) && (
              <B
                variant="outline"
                onClick={() => {
                  H(p.key);
                  T(p.tools);
                  Y(p.vision);
                  A(p.adapter);
                }}
              >
                {t("Edit / rotate key", "ویرایش یا تغییر کلید")}
              </B>
            )}
            {state.role === "admin" && !["demo", "lab"].includes(p.key) && (
              <B
                variant="ghost"
                onClick={async () => {
                  if (confirm(t("Remove profile?", "حذف اتصال؟"))) {
                    await api("profiles/" + p.key, undefined, "DELETE");
                    await reload();
                  }
                }}
              >
                {t("Remove", "حذف")}
              </B>
            )}
          </div>
        </div>
      ))}
      <pre>{result}</pre>
      {state.role === "admin" && (
        <form
          key={editing}
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget,
              fields = Object.fromEntries(new FormData(form));
            if (
              editing &&
              !confirm(
                t(
                  "Replacing credentials revokes existing member grants. Continue?",
                  "با تعویض کلید، دسترسی اعضا به این اتصال لغو می‌شود. ادامه می‌دهید؟",
                ),
              )
            )
              return;
            await api("profiles", {
              ...fields,
              key: editing || undefined,
              inputPrice: fields.inputPrice ? Number(fields.inputPrice) : null,
              outputPrice: fields.outputPrice
                ? Number(fields.outputPrice)
                : null,
              adapter,
              tools,
              vision,
              model: fields.model ?? "",
              devices: String(fields.devices ?? "")
                .split(",")
                .map((d) => d.trim())
                .filter(Boolean),
            });
            form.reset();
            H("");
            await reload();
          }}
        >
          <h2>{t("Add connection", "افزودن اتصال")}</h2>
          <Pick
            value={adapter}
            set={A}
            label={t("Protocol", "پروتکل")}
            options={["openai", "responses", "anthropic", "google", "mcp"].map(
              (v) => [v, v],
            )}
          />
          <Input
            label={t("Display name", "نام نمایشی")}
            name="name"
            defaultValue={edit?.name}
            isRequired
          />
          <Input
            label={t("Approved endpoint URL", "نشانی مجاز")}
            name="url"
            defaultValue={edit?.url}
            isRequired
          />
          <Input
            name="secret"
            label={t("API key or MCP bearer", "کلید مدل یا توکن MCP")}
            type="password"
            autoComplete="new-password"
          />
          {adapter === "mcp" ? (
            <Input
              name="devices"
              defaultValue={edit?.devices.join(",")}
              label={t(
                "Allowed aliases, comma separated",
                "نام روترها با ویرگول انگلیسی",
              )}
            />
          ) : (
            <>
              <Input
                name="model"
                defaultValue={edit?.model}
                label={t("Model ID", "شناسه مدل")}
                isRequired
              />
              <B
                type="button"
                variant="outline"
                onClick={() => T(!tools)}
                aria-pressed={tools}
              >
                {t("Tool support", "پشتیبانی ابزار")} {tools ? "✓" : "—"}
              </B>
              <B
                type="button"
                variant="outline"
                aria-pressed={vision}
                onClick={() => Y(!vision)}
              >
                {t("Vision", "تصویر")} {vision ? "✓" : "—"}
              </B>
            </>
          )}
          <Input
            name="inputPrice"
            defaultValue={edit?.inputPrice?.toString()}
            label={t(
              "Input USD per million tokens · whole dollars",
              "قیمت ورودی به دلار صحیح برای یک میلیون توکن",
            )}
          />
          <Input
            name="outputPrice"
            defaultValue={edit?.outputPrice?.toString()}
            label={t(
              "Output USD per million tokens · whole dollars",
              "قیمت خروجی به دلار صحیح برای یک میلیون توکن",
            )}
          />
          <B type="submit">{t("Save connection", "ذخیره اتصال")}</B>
        </form>
      )}
      <h2>{t("Instructions", "دستورها")}</h2>
      <p>{policy}</p>
      <p>{state.policy.instructions}</p>
      <Input
        label={t("Personal defaults", "دستورهای شخصی")}
        value={instructions}
        onChange={I}
      />
      <B
        onClick={async () => {
          await api("instructions", { text: instructions });
          await reload();
        }}
      >
        {t("Save", "ذخیره")}
      </B>
      {state.files.map((file) => (
        <div className="row" key={file.key}>
          <a href={"/api/files/" + file.key} download>
            {file.name}
          </a>
          <B
            variant="outline"
            onClick={async () => {
              await api("files/" + file.key, undefined, "DELETE");
              await reload();
            }}
          >
            {t("Delete file", "حذف فایل")}
          </B>
        </div>
      ))}
      {state.role === "admin" && <Admin {...{ state, reload }} />}
      <p>
        {t("Shortcuts · New chat", "میان‌برها · چت جدید")} ⌘/Ctrl ⇧ O ·{" "}
        {t("Search", "جست‌وجو")} ⌘/Ctrl K · {t("Sidebar", "منو")} ⌘/Ctrl B ·{" "}
        {t("Focus", "تمرکز")} /
      </p>
    </div>
  );
}
