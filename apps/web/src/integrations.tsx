import { Cable,Send } from "lucide-react";
import { useEffect, useState } from "react";
import { Router } from "lucide-react";
import { FieldCheckbox } from "@/components/ui/field-checkbox";
import { FieldSelect as Select } from "@/components/ui/field-select";
import { api, download, Button as B, Input, type State, useLang } from "./ui";
import { Option } from "./preferences-panel";
const types = {
  api: "Relay API · MCP",
  prometheus: "Prometheus · Grafana",
  telegram: "Telegram Bot · Mini App",
  incoming: "Webhook → Relay",
  outgoing: "Relay → Webhook",
  slack: "Slack webhook",
  discord: "Discord webhook",
  email: "Email gateway (HTTPS)",
  netbox: "NetBox",
  kuma: "Uptime Kuma",
  ha: "Home Assistant",
  push: "Web Push",
};
type Kind = keyof typeof types;
type Data = {
  destinations: string[];
  pushReady: boolean;
  channels: {
    key: string;
    kind: Kind;
    requests?: number;
    name: string;
    enabled: boolean;
    assistant?: string;
    devices: string[];
    status: string;
    last?: number;
  }[];
  flows: { key: string; name: string; mcp: string; device: string }[];
};
function dashboard() {
  const panels = ["cpu", "memory", "rx", "tx", "ppp", "recent"].map((k, i) => ({
    id: i + 1,
    type: "timeseries",
    title: k.toUpperCase(),
    gridPos: { h: 8, w: 12, x: (i % 2) * 12, y: Math.floor(i / 2) * 8 },
    datasource: { type: "prometheus", uid: "${DS_PROMETHEUS}" },
    targets: [{ refId: "A", expr: "relay_" + k, legendFormat: "{{device}}" }],
    fieldConfig: {
      defaults: { unit: i < 2 ? "percent" : i < 4 ? "bps" : "short" },
    },
  }));
  download(
    "relay-grafana.json",
    JSON.stringify(
      {
        title: "Relay",
        schemaVersion: 39,
        __inputs: [
          {
            name: "DS_PROMETHEUS",
            label: "Prometheus",
            type: "datasource",
            pluginId: "prometheus",
            pluginName: "Prometheus",
          },
        ],
        panels,
      },
      null,
      2,
    ),
  );
}
export default function Integrations({ state, initial }: { state: State; initial: Kind }) {
  const t = useLang(),
    sources = state.profiles.filter((p) => p.adapter === "mcp");
  const [data, set] = useState<Data>(),
    [mcp, M] = useState(sources[0]?.key),
    [devices, pick] = useState<string[]>([]),
    [name, N] = useState(""),
    [kind, K] = useState<Kind>(initial),
    [target, T] = useState(""),
    [token, S] = useState(""),
    [user, U] = useState(""),
    [flow, F] = useState(""),
    [secret, reveal] = useState(""),
    [message, show] = useState(""),
    [busy, lock] = useState(false);
  const p = sources.find((p) => p.key === mcp),
    routers = p?.devices ?? [],
    remote = [
      "ha",
      "netbox",
      "kuma",
      "outgoing",
      "slack",
      "discord",
      "email",
    ].includes(kind);
  async function refresh() {
    set(await api("integrations"));
  }
  useEffect(() => {
    void refresh().catch(() => show("Unavailable"));
  }, []);
  async function act(fn: () => Promise<void>) {
    show("");
    lock(true);
    try {
      await fn();
      await refresh();
    } catch {
      show(
        t(
          "Check access, destination and credentials.",
          "دسترسی، مقصد و اعتبارنامه را بررسی کنید.",
        ),
      );
    } finally {
      lock(false);
    }
  }
  async function create() {
    let subscription;
    if (kind === "push") {
      if ((await Notification.requestPermission()) !== "granted") throw Error();
      await navigator.serviceWorker.register("/relay-sw.js");
      const reg = await navigator.serviceWorker.ready;
      const { publicKey } = await api("integrations/vapid", {});
      subscription =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: publicKey,
        }));
    }
    const r = await api("integrations", {
      name,
      kind,
      mcp,
      revision: p?.revision,
      devices,
      target,
      token,
      user,
      flow: flow || undefined,
      subscription,
    });
    reveal(r.secret ?? "");
    N("");
    S("");
    show(t("Connected", "متصل شد"));
  }
  return (
    <div className="stack">
      {data?.channels.map((c) => {
        const path = (
          {
            prometheus: "metrics",
            api: "v1/snapshot",
            incoming: "hook",
            telegram: "telegram",
          } as Partial<Record<Kind, string>>
        )[c.kind];
        return (
          <section className="sheet stack" key={c.key}>
            <Option
              title={c.name}
              hint={types[c.kind] + " · " + c.devices.join(", ")}
            >
              <B
                disabled={busy}
                onClick={() =>
                  act(async () => {
                    await api(
                      "integrations/" + c.key,
                      { enabled: !c.enabled },
                      "PUT",
                    );
                  })
                }
              >
                {c.enabled ? t("Pause", "مکث") : t("Resume", "ادامه")}
              </B>
            </Option>
            {path && (
              <code dir="ltr" style={{ overflowWrap: "anywhere" }}>
                {location.origin + "/bridge/" + c.key + "/" + path}
              </code>
            )}
            {c.kind === "telegram" && (
              <div className="op-stack">
                <small>
                  {t(
                    "Opt in to send private /ask, /incident and /skill requests and stored readings to a provider.",
                    "برای ارسال درخواست‌های خصوصی و نمونه‌های ذخیره‌شده، یک مدل انتخاب کنید.",
                  )}
                </small>
                <Select
                  label="Telegram AI"
                  value={c.assistant ?? "off"}
                  options={[
                    ["off", t("Off", "خاموش")],
                    ...state.profiles
                      .filter(
                        (p) => p.adapter !== "mcp" && p.key !== "local-codex",
                      )
                      .map((p) => [p.key, p.name] as [string, string]),
                  ]}
                  onChange={(v) =>
                    act(async () => {
                      await api(
                        "integrations/" + c.key + "/assistant",
                        { provider: v === "off" ? null : v },
                        "PUT",
                      );
                    })
                  }
                />
              </div>
            )}
            {c.kind === "telegram" && (
              <small>
                {t(
                  "Register this HTTPS URL with setWebhook using the displayed secret_token. Send /start, /status or /devices in private.",
                  "نشانی HTTPS را با setWebhook و secret_token ثبت کنید. در گفتگوی خصوصی /start یا /status یا /devices را بفرستید.",
                )}
                <B
                  disabled={
                    !c.enabled || busy || location.protocol !== "https:"
                  }
                  onClick={() =>
                    act(async () => {
                      if (
                        confirm(
                          t(
                            "Replace the current Telegram webhook?",
                            "وب‌هوک قبلی تلگرام جایگزین شود؟",
                          ),
                        )
                      ) {
                        await api("integrations/" + c.key + "/register", {});
                        show(t("Registered", "ثبت شد"));
                      }
                    })
                  }
                >
                  {t("Register webhook", "ثبت وب‌هوک")}
                </B>
              </small>
            )}
            {c.kind === "api" && (
              <small>
                GET · Bearer · {c.requests ?? 0} total · 60 rpm · WS /v1/stream
                · MCP /v1/mcp
              </small>
            )}
            {c.kind === "incoming" && (
              <small dir="ltr">
                POST · Authorization Bearer · {'{"event":"unique-id"}'}
              </small>
            )}
            <div className="row flex-wrap">
              {c.kind === "prometheus" ? (
                <B onClick={dashboard}>Grafana JSON</B>
              ) : (
                c.kind !== "incoming" &&
                c.kind !== "api" && (
                  <B
                    disabled={!c.enabled || busy}
                    onClick={() =>
                      act(async () => {
                        const r = await api(
                          "integrations/" + c.key + "/test",
                          {},
                        );
                        show(
                          r.rows
                            ? r.rows
                                .map(
                                  (v: {
                                    device: string;
                                    site: string;
                                    status: string;
                                    matched: boolean;
                                  }) =>
                                    v.device +
                                    " · " +
                                    (v.matched ? v.site + " " + v.status : "—"),
                                )
                                .join(" / ")
                            : t("Delivered", "تحویل شد"),
                        );
                      })
                    }
                  >
                    {c.kind === "netbox"
                      ? t("Compare inventory", "مقایسهٔ موجودی")
                      : t("Send test", "ارسال آزمایشی")}
                  </B>
                )
              )}
              <small>
                {c.status} {c.last && new Date(c.last).toLocaleString()}
              </small>
              <B
                disabled={busy}
                variant="ghost"
                onClick={() =>
                  act(async () => {
                    if (confirm(t("Remove connection?", "اتصال حذف شود؟")))
                      await api("integrations/" + c.key, undefined, "DELETE");
                  })
                }
              >
                {t("Remove", "حذف")}
              </B>
            </div>
          </section>
        );
      })}
      {secret && (
        <div className="sheet stack">
          <strong>
            {t(
              "Save this secret now. Shown once.",
              "این کلید یک بار نمایش داده می‌شود. آن را ذخیره کنید.",
            )}
          </strong>
          <code dir="ltr" style={{ overflowWrap: "anywhere" }}>
            {secret}
          </code>
          <B onClick={() => reveal("")}>{t("Hide", "پنهان کردن")}</B>
        </div>
      )}
      {message && <p role="status">{message}</p>}
      <div className="sheet stack">
        {(kind==="api"||kind==="telegram")&&<div className="op-strip" data-group="reports">
          <span className="op-symbol">{kind==="telegram"?<Send/>:<Cable/>}</span>
          <div><strong>{kind==="telegram"?t("Telegram assistant","دستیار تلگرام"):t("API & SDKs","رابط برنامه‌نویسی و SDK")}</strong>
          <p>{kind==="telegram"?t("Choose the routers, then enter your Telegram user ID and bot token.","روترها را انتخاب و شناسهٔ کاربری تلگرام و توکن ربات را وارد کنید."):t("Select which routers this connection can read from.","روترهای مجاز برای خواندن از این اتصال را انتخاب کنید.")}</p></div>
        </div>}
        <Select
          label={t("Integration", "یکپارچه‌سازی")}
          options={Object.entries(types)}
          value={kind}
          onChange={(v) => {
            K(v as Kind);
            F("");
            S("");
            U("");
            T("");
            reveal("");
          }}
        />
        <Input
          label={t("Connection name", "نام اتصال")}
          value={name}
          onChange={N}
        />
        <Select
          label="MCP"
          options={sources.map((p) => [p.key, p.name])}
          value={mcp ?? ""}
          onChange={(v) => {
            M(v);
            pick([]);
            F("");
          }}
        />
        <fieldset className="router-choices">
          <legend>{t("Routers", "روترها")}</legend>
          <div className="router-selection">
            <span aria-live="polite">
              <bdi>
                {devices.length} / {routers.length}
              </bdi>{" "}
              {t("selected", "انتخاب شده")}
            </span>
            {routers.length > 1 && routers.length <= 8 && (
              <FieldCheckbox
                label={t("Select all", "انتخاب همه")}
                disabled={busy}
                checked={devices.length === routers.length}
                indeterminate={
                  devices.length > 0 && devices.length < routers.length
                }
                onChange={(e) => {
                  pick(e.currentTarget.checked ? routers : []);
                  if (!e.currentTarget.checked) F("");
                }}
              />
            )}
            {routers.length > 8 && (
              <small>
                {t("Choose up to 8 routers", "حداکثر ۸ روتر انتخاب کنید")}
              </small>
            )}
          </div>
          <div className="router-grid">
            {routers.map((d) => (
              <FieldCheckbox
                key={d}
                label={d}
                variant="card"
                icon={Router}
                disabled={busy || (!devices.includes(d) && devices.length >= 8)}
                checked={devices.includes(d)}
                onChange={(e) => {
                  if (
                    !e.target.checked &&
                    data?.flows.find((r) => r.key === flow)?.device === d
                  )
                    F("");
                  pick(
                    e.target.checked
                      ? [...devices, d]
                      : devices.filter((v) => v !== d),
                  );
                }}
              />
            ))}
          </div>
          {!routers.length && (
            <small>{t("No routers available", "روتری در دسترس نیست")}</small>
          )}
        </fieldset>
        {((remote && !data?.destinations.length) ||
          (kind === "push" && !data?.pushReady)) && (
          <small>
            {t(
              "Ask the owner to set approved destinations or a Web Push contact in Server configuration.",
              "از مالک بخواهید مقصدهای مجاز یا نشانی تماس اعلان وب را در پیکربندی سرور ثبت کند.",
            )}
          </small>
        )}
        {remote && (
          <Select
            label={t("Approved destination", "مقصد مجاز")}
            placeholder={t("Choose a destination", "انتخاب مقصد")}
            value={target}
            onChange={T}
            options={(data?.destinations ?? []).map((d) => [d, d])}
          />
        )}
        {kind === "telegram" && (
          <Input label="Telegram user ID" value={user} onChange={U} />
        )}
        {(kind === "telegram" || remote) && (
          <Input
            type="password"
            autoComplete="new-password"
            label={kind === "kuma" ? "Push token" : "Token"}
            value={token}
            onChange={S}
          />
        )}
        {kind === "incoming" && (
          <Select
            value={flow}
            onChange={F}
            label={t("Webhook workflow", "گردش‌کار وب‌هوک")}
            placeholder={t(
              "Enable a webhook workflow first",
              "گردش‌کار وب‌هوک را فعال کنید",
            )}
            options={(data?.flows ?? [])
              .filter((r) => r.mcp === mcp && devices.includes(r.device))
              .map((r) => [r.key, r.name])}
          />
        )}
        <small>
          {["kuma", "ha"].includes(kind)
            ? t(
                "Sends device status every minute after connecting.",
                "پس از اتصال، وضعیت هر دقیقه ارسال می‌شود.",
              )
            : [
                  "push",
                  "telegram",
                  "outgoing",
                  "slack",
                  "discord",
                  "email",
                ].includes(kind)
              ? t(
                  "Sends selected router alerts and recoveries.",
                  "هشدارها و بازیابی روترهای منتخب ارسال می‌شود.",
                )
              : t(
                  "Reads stored observations only.",
                  "فقط مشاهدات ثبت‌شده را می‌خواند.",
                )}
        </small>
        <B
          disabled={
            busy ||
            !name ||
            !devices.length ||
            (remote && !target) ||
            (kind === "push" && !data?.pushReady) ||
            (kind === "incoming" && !flow)
          }
          onClick={() => act(create)}
        >
          {t("Connect integration", "اتصال سرویس")}
        </B>
      </div>
    </div>
  );
}
