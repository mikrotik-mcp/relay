import { Operations } from "./operations";
import { Admin } from "./admin";
import { useEffect, useState } from "react";
import { api, Button as B, Input, Pick, useLang, type State } from "./ui";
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
  const [usage, Ledger] = useState<State["usage"]>(state.usage);
  const [nextPage, NextPage] = useState("");
  const [totals, Totals] = useState<
    { _id: string; n: number; cost: number; unknown: number; audioMs: number }[]
  >([]);
  const period = new URLSearchParams({ from, to }).toString();
  useEffect(() => {
    let active = true;
    if (section === "usage") {
      Ledger([]);
      Totals([]);
      NextPage("");
      if (from && to && from > to) return;
      Promise.all([
        api("history?kind=usage&" + period),
        api("usage?group=" + group + "&" + period),
      ]).then(([page, summary]) => {
        if (active) {
          Ledger(page.items);
          NextPage(page.next);
          Totals(summary);
        }
      });
    }
    return () => {
      active = false;
    };
  }, [state, section, group, period]);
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
  const [watch, Watch] = useState(false),
    [live, Live] = useState<{
      at: string;
      subscribed: boolean;
      devices: { device: string; value: string | null }[];
    }>();
  useEffect(() => {
    Live(undefined);
    if (!mcp || !watch || section !== "devices") return;
    const source = new EventSource("/api/devices/" + mcp + "/live");
    source.onmessage = (e) => Live(JSON.parse(e.data));
    source.onerror = () => Live(undefined);
    return () => source.close();
  }, [watch, mcp, section]);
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
        {mcp && (
          <B
            variant="outline"
            aria-pressed={watch}
            onClick={() => Watch(!watch)}
          >
            {watch
              ? t("Stop monitoring", "توقف پایش")
              : t("Monitor Safe Mode", "پایش Safe Mode")}
          </B>
        )}
        {watch && (
          <div role="status">
            {live ? (
              <>
                <small>
                  {new Date(live.at).toLocaleString()} ·{" "}
                  {live.subscribed
                    ? t("Subscribed", "اشتراک فعال")
                    : t("Periodic checks", "بررسی دوره‌ای")}
                </small>
                {live.devices.map((d) => (
                  <p key={d.device}>
                    <bdi>{d.device}</bdi> ·{" "}
                    {d.value ?? t("Unavailable", "نامشخص")}
                  </p>
                ))}
              </>
            ) : (
              t("Connecting…", "در حال اتصال…")
            )}
          </div>
        )}
        {mcp && state.role !== "viewer" && (
          <Operations
            key={mcp}
            {...{ mcp, state, reload }}
            devices={servers.find((s) => s.key === mcp)?.devices ?? []}
          />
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
        <p role="status">
          {t("Monthly estimates and holds", "برآورد و رزرو ماهانه")} ·{" "}
          {state.unpriced ? t("Unknown", "نامشخص") : format(state.micros)}{" "}
          {state.policy.cap != null && (
            <>
              / {format(state.policy.cap)}{" "}
              {state.micros >= state.policy.cap * 0.8 &&
                t("Budget warning", "هشدار بودجه")}
            </>
          )}
        </p>
        {state.requests >= state.policy.limit * 0.8 && (
          <p role="status">
            {t(
              "Monthly request limit approaching or reached",
              "نزدیک سقف ماهانه یا در سقف مجاز",
            )}
          </p>
        )}
        <small>
          {usage.length} ·{" "}
          {t("Loaded attempts · UTC", "درخواست‌های بارگذاری‌شده · UTC")}
        </small>
        {nextPage && (
          <B
            variant="outline"
            onClick={async () => {
              const page = await api(
                "history?kind=usage&" + period + "&before=" + nextPage,
              );
              Ledger((v) => [...v, ...page.items]);
              NextPage(page.next);
            }}
          >
            {t("Load older usage", "سوابق قدیمی‌تر")}
          </B>
        )}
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
            ["provider", t("Provider", "سرویس")],
            ["agent", t("Agent version", "نسخه عامل")],
          ]}
          value={group}
          set={Group}
        />
        {totals.map((row) => (
          <div key={row._id}>
            <bdi>{row._id || "—"}</bdi> · {row.n} ·{" "}
            {row.unknown < row.n && format(row.cost)}{" "}
            {row.unknown > 0 &&
              row.unknown + " " + t("unknown costs", "هزینه نامشخص")}{" "}
            {row.audioMs > 0 && row.audioMs / 1000 + " s"}
          </div>
        ))}
        <B
          disabled={!totals.length}
          onClick={() => location.assign("/api/usage?csv=1&" + period)}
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
            {a.audioMs != null ? <span>{a.audioMs / 1000} s · </span> : null}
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
            {p.discovery && (
              <small>
                {p.discovery.listed
                  ? t("Model listed", "مدل در فهرست است")
                  : t("Model not listed", "مدل در فهرست نیست")}{" "}
                · {new Date(p.discovery.testedAt).toLocaleString()}
              </small>
            )}
            {p.adapter !== "mcp" && (
              <small>
                {t("Declared", "تعریف‌شده")} ·{" "}
                {p.tools ? t("tools", "ابزار") : t("text", "متن")}{" "}
                {p.vision ? t("and vision", "و تصویر") : ""}
              </small>
            )}
            {p.key !== "demo" && (
              <B
                variant="outline"
                onClick={async () => {
                  R(
                    JSON.stringify(
                      await api("profiles/" + p.key + "/test", {}),
                    ),
                  );
                  await reload();
                }}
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
              timeoutMs: Number(fields.timeoutMs || 30000),
              contextTokens: fields.contextTokens
                ? Number(fields.contextTokens)
                : null,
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
            label={t(
              "API key, MCP bearer or OAuth client secret",
              "کلید مدل، توکن MCP یا رمز کلاینت OAuth",
            )}
            type="password"
            autoComplete="new-password"
          />
          {adapter === "mcp" ? (
            <>
              <Input
                label="OAuth issuer"
                name="issuer"
                defaultValue={edit?.issuer}
              />
              <Input
                label="OAuth client ID"
                name="clientId"
                defaultValue={edit?.clientId}
              />
              <Input
                label="OAuth scopes"
                name="oauthScope"
                defaultValue={edit?.oauthScope}
              />
              <Input
                name="devices"
                defaultValue={edit?.devices.join(",")}
                label={t(
                  "Allowed aliases, comma separated",
                  "نام روترها با ویرگول انگلیسی",
                )}
              />
            </>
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
          {adapter !== "mcp" && (
            <Input
              name="timeoutMs"
              defaultValue={String(edit?.timeoutMs ?? 30000)}
              label={t("Model timeout (ms)", "مهلت پاسخ مدل (میلی‌ثانیه)")}
            />
          )}
          {adapter !== "mcp" && (
            <Input
              name="contextTokens"
              defaultValue={edit?.contextTokens?.toString()}
              label={t(
                "Provider context token ceiling for budgets",
                "سقف توکن مدل برای رزرو بودجه",
              )}
            />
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
