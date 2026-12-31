import { useUrlTab } from "../use-url-tab";
import { AlertTriangle, Terminal, Check, Play } from "lucide-react";
import { useEffect, useState } from "react";
import { api, Button as B, useLang } from "../ui";
import { Chart } from "../metrics";
import type { Reading } from "../../../../packages/core/telemetry";
import { health } from "../../../../packages/core/health";
import { Fleet, metric, stamp, type Frame } from "./fleet";
import type { DeskProps } from "./desk";
import { FieldSelect } from "@/components/ui/field-select";
export function Explorer(props: DeskProps) {
  return (
    <Fleet {...props} single>
      {(server, [row], refresh) => (
        <Device
          {...props}
          mcp={server.key}
          frame={row}
          refresh={refresh}
          revision={server.revision}
        />
      )}
    </Fleet>
  );
}
function Device({
  state,
  frame: { device, frames },
  mcp,
  revision,
  refresh,
  target,
}: DeskProps & { frame: Frame; revision: string; refresh: () => void }) {
  const t = useLang(),
    [observations, list] = useState<Reading[]>([]),
    [busy, lock] = useState(false),
    [error, say] = useState(""),
    [insight, show] = useState("");
  const models = state.profiles.filter(
    (p) => p.adapter !== "mcp" && p.key !== "local-codex",
  );
  const [model, choose] = useState(models[0]?.key ?? "");
  const tabs = [
    [
      "overview", t("Overview", "نمای کلی"),
      "get_system_resources",
      "get_system_identity",
      "get_system_health",
      "get_device_capabilities",
    ],
    [
      "interfaces", t("Interfaces", "رابط‌ها"),
      "list_interfaces",
      "monitor_interface_traffic",
      "get_interface_stats",
    ],
    ["routing", t("Routing", "مسیریابی"), "list_routes", "list_ipv6_routes"],
    ["vpn", "VPN", "list_wireguard_peers", "get_ipsec_active_peers", "get_ppp_active"],
    ["clients", t("Clients", "کاربران"), "list_dhcp_leases"],
    [
      "configuration", t("Configuration", "پیکربندی"),
      "config_check_drift",
      "list_config_snapshots",
      "diff_config_snapshots",
      "safe_mode_status",
    ],
    ["history", t("Read history", "سوابق خواندن")],
    ["insights", t("AI insights", "تحلیل هوشمند")],
    ["firewall", t("Firewall", "فایروال")],
  ];
  const [section, set] = useUrlTab("overview", tabs.map(([id]) => id));
  const [, title, ...tools] = tabs.find(([id]) => id === section)!;
  const latest = frames.at(-1),
    listed = latest?.ports?.length ?? 0,
    total = latest?.values.interfaces,
    partialInventory = total != null && listed < total,
    report = health(frames);
  useEffect(() => {
    let valid = true;
    api("devices/" + mcp + "/readings")
      .then((r: Reading[]) => {
        if (valid) list(r.filter((x) => x.device === device));
      })
      .catch(() => {
        if (valid) say(t("History unavailable", "تاریخچه در دسترس نیست"));
      });
    return () => {
      valid = false;
    };
  }, [mcp, device]);
  async function act(tool: string) {
    lock(true);
    say("");
    try {
      if (tool === "sample") {
        await api("metrics/" + mcp + "/sample", { device, revision });
        refresh();
        show("");
      } else if (tool === "diagnose") {
        const p = models.find((p) => p.key === model);
        show(
          (
            await api("metrics/" + mcp + "/diagnose", {
              device,
              revision,
              sample: latest?.id,
              provider: model,
              priceRevision: p?.revision,
              lang: t("en", "fa"),
            })
          ).text,
        );
      } else {
        const [r] = await api("devices/" + mcp + "/check", {
          operation: tool,
          devices: [device],
        });
        if (r.error) throw Error();
        list((old) => [r, ...old.filter((x) => x.tool !== tool)]);
      }
    } catch {
      say(
        t(
          "Unavailable. Check scope, model or sample age.",
          "دسترسی، مدل یا زمان نمونه را بررسی کنید.",
        ),
      );
    } finally {
      lock(false);
    }
  }
  return (
    <div className="op-stack">
      <div className="row flex-wrap">
        <h3 dir="auto">{device}</h3>
        <small dir="auto">
          {latest
            ? stamp(latest)
            : t("No samples in 24 hours", "بدون نمونه در ۲۴ ساعت")}
        </small>
        <B variant="outline" onClick={() => target(mcp, device)}>
          {t("Chat with device", "گفت‌وگو با دستگاه")}
        </B>
        {state.role !== "viewer" && (
          <B disabled={busy} onClick={() => act("sample")}>
            {t("Sample now", "نمونه‌گیری")}
          </B>
        )}
      </div>
      {latest &&
        (latest.errors.length > 0 || !!latest.omitted || partialInventory) && (
          <div role="status" className="op-partial">
            <AlertTriangle size={17} aria-hidden />
            <div>
              <strong>{t("Incomplete sample", "نمونهٔ ناقص")}</strong>
              {latest.errors.length > 0 && (
                <p>
                  {t("Unavailable reads", "خواندن ناموفق")} ·{" "}
                  <bdi dir="ltr">{latest.errors.join(", ")}</bdi>
                </p>
              )}
              {partialInventory && (
                <p>
                  {t(
                    `Details available for ${listed} of ${total} interfaces.`,
                    `جزئیات ${listed} رابط از مجموع ${total} رابط در دسترس است.`,
                  )}
                </p>
              )}
              {!!latest.omitted && (
                <p>
                  {t(
                    `Traffic missing for ${latest.omitted} active interfaces. Totals withheld.`,
                    `ترافیک ${latest.omitted} رابط فعال ثبت نشد. مجموع ترافیک نمایش داده نمی‌شود.`,
                  )}
                </p>
              )}
            </div>
          </div>
        )}
      <div className="op-kpis">
        {(["cpu", "memory", "portsUp", "recent", "routes4"] as const).map(
          (k, i) => (
            <div key={k}>
              <small>
                {
                  [
                    "CPU",
                    "RAM",
                    t("Ports up", "رابط فعال"),
                    t("Recent peers", "همتای اخیر"),
                    "IPv4",
                  ][i]
                }
              </small>
              <strong dir="ltr">{metric(latest, k)}</strong>
              {(k === "cpu" || k === "memory") && latest?.values[k] != null && (
                <progress aria-label={k} value={latest.values[k]} max={100} />
              )}
            </div>
          ),
        )}
      </div>
      <div className="op-split">
        <div className="op-list">
          {tabs.map(([id, name]) => (
            <B
              key={id}
              variant="ghost"
              aria-current={section === id ? "page" : undefined}
              onClick={() => set(id)}
            >
              {name}
            </B>
          ))}
        </div>
        <section className="op-panel">
          <h3>{title}</h3>
          <output>{busy ? t("Reading…", "در حال خواندن…") : error}</output>
          {section === "interfaces" && (
            <dl className="op-facts">
              {latest?.ports?.map((p) => {
                const f = latest.flows?.find((r) => r.name === p.name);
                return (
                  <div key={p.name}>
                    <dt>
                      <bdi>{p.name}</bdi> · {p.type}
                    </dt>
                    <dd>
                      {p.disabled
                        ? t("Disabled", "غیرفعال")
                        : p.running
                          ? t("Up", "فعال")
                          : t("Down", "قطع")}{" "}
                      ·{" "}
                      {f ? (
                        <bdi dir="ltr">
                          RX {f.rx.toLocaleString("en")} / TX{" "}
                          {f.tx.toLocaleString("en")} bit/s
                        </bdi>
                      ) : (
                        "—"
                      )}
                    </dd>
                  </div>
                );
              })}
            </dl>
          )}
          {section === "history" && (
            <>
              {!frames.length && (
                <p>{t("No samples in 24 hours", "بدون نمونه در ۲۴ ساعت")}</p>
              )}
              {frames
                .slice()
                .reverse()
                .map((f) => (
                  <details key={f.id}>
                    <summary>
                      {stamp(f)} · {Object.keys(f.times).length} ✓{" "}
                      {f.errors.length} ×
                    </summary>
                    {Object.entries(f.times).map(([k, v]) => (
                      <p key={k}>
                        {k} · {new Date(v).toLocaleTimeString()}
                      </p>
                    ))}
                    {f.errors.join(", ")}
                  </details>
                ))}
            </>
          )}
          {section === "insights" && (
            <>
              <p>
                {t("Health score", "امتیاز سلامت")} · {report.score ?? "—"}
              </p>
              {report.findings.map((f, i) => (
                <p key={i}>
                  {f.reason} {f.field}
                </p>
              ))}
              <FieldSelect
                label={t("Provider", "مدل")}
                options={models.map((p) => [p.key, p.name])}
                value={model}
                onChange={choose}
              />
              <B
                disabled={!latest || busy || !model || state.role === "viewer"}
                onClick={() => act("diagnose")}
              >
                {t("Analyze last 8 samples", "تحلیل ۸ نمونهٔ اخیر")}
              </B>
              <p dir="auto">{insight}</p>
            </>
          )}
          {section === "firewall" && (
            <p>
              {t(
                "This Relay tool catalog does not expose firewall rules.",
                "فهرست ابزارهای مجاز Relay قوانین فایروال را ارائه نمی‌کند.",
              )}
            </p>
          )}
          {tools.map((tool) => {
            const r = observations.find((x) => x.tool === tool);
            return (
              <div key={tool} className="op-stack">
                <B
                  className="op-read"
                  variant="outline"
                  disabled={busy}
                  onClick={() => act(tool)}
                >
                  <Terminal />
                  <bdi>{tool}</bdi>
                  {r ? <Check /> : <Play />}
                </B>
                {r && <Chart detail reading={r} />}
              </div>
            );
          })}
        </section>
      </div>
    </div>
  );
}
