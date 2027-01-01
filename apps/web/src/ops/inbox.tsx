import { ToolNotice } from "./visuals";
import { usePageVisible } from "../live-state";
import { Bell } from "lucide-react";
import { useEffect, useState } from "react";
import { api, Button as B, useLang, download } from "../ui";
import { FieldSelect } from "@/components/ui/field-select";
import type { DeskProps } from "./desk";
import type { AlertEvent } from "../../../../packages/core/health";
import { groups } from "../../../../packages/core/inbox";
export function Inbox({ state, mcp, go, target }: DeskProps) {
  const t = useLang(),
    servers = state.profiles.filter((s) => s.adapter === "mcp"),
    [key, pick] = useState(mcp);
  const s = servers.find((p) => p.key === key) ?? servers[0];
  const [items, set] = useState<{ events: AlertEvent[]; until: number }>(),
    [error, say] = useState(false),
    [version, refresh] = useState(0);
  const base = { key: s?.key, revision: s?.revision };
  const visible = usePageVisible();
  useEffect(() => {
    if (!visible) return;
    let valid = true;
    set(undefined);
    const load = () =>
      s &&
      api("ops/inbox", base)
        .then((r) => {
          if (valid) {
            set(r);
            say(false);
          }
        })
        .catch(() => {
          if (valid) say(true);
        });
    void load();
    const timer = setInterval(load, 30000);
    return () => {
      valid = false;
      clearInterval(timer);
    };
  }, [s?.key, s?.revision, version, visible]);
  if (!s) return <B onClick={() => go("apps")}>MCP</B>;
  const rows = groups(items?.events ?? [], Date.now());
  const act = (task: Promise<unknown>) =>
    task.then(() => refresh((v) => v + 1)).catch(() => say(true));
  return (
    <div className="op-stack">
      <FieldSelect
        label="MCP"
        value={s.key}
        options={servers.map((s) => [s.key, s.name])}
        onChange={pick}
      />
      <div className="row flex-wrap">
        {state.role === "admin" &&
          [15, 60, 1440, 0].map((minutes) => (
            <B
              key={minutes}
              variant="outline"
              onClick={() => act(api("ops/inbox", { ...base, minutes }))}
            >
              {minutes
                ? t("Mute", "سکوت") + " · " + minutes + "m"
                : t("Resume", "ادامه")}
            </B>
          ))}
        <B
          disabled={!rows.length}
          onClick={() =>
            download(
              "digest.txt",
              rows
                .map(({ last, items }) =>
                  [
                    last.device,
                    last.state,
                    items.length,
                    new Date(last.at).toISOString(),
                  ].join(" · "),
                )
                .join("\n"),
            )
          }
        >
          {t("Download digest", "دانلود خلاصه")}
        </B>
      </div>
      {items && items.until > Date.now() && (
        <output>
          {t("Muted until", "سکوت تا")} {new Date(items.until).toLocaleString()}
        </output>
      )}
      {error && (
        <output role="alert">{t("Refresh failed", "خطای دریافت")}</output>
      )}
      {items && !rows.length && (
        <ToolNotice icon={Bell} title={t("No alerts yet", "هنوز هشداری نیست")}>
          {t(
            "Alerts for this server will appear here.",
            "هشدارهای این سرور در اینجا نمایش داده می‌شوند.",
          )}
        </ToolNotice>
      )}
      {rows.map(({ items, last, urgent }) => (
        <section className="op-panel op-alert" key={last.key}>
          <h3>
            {urgent ? "⚠ " : ""}
            {last.device} · {last.state} ·{" "}
            {last.conditions.map((c) => c.field).join(", ")}
          </h3>
          <details>
            <summary>
              {t("Timeline", "روند")} · {items.length}
            </summary>
            {items.map((e) => (
              <p key={e.key}>
                {new Date(e.at).toLocaleString()} · {e.state}{" "}
                {e.seen ? "✓" : ""}
              </p>
            ))}
          </details>
          <div className="row flex-wrap">
            <B onClick={() => target(s.key, last.device)}>
              {t("Ask in chat", "پرسش در چت")}
            </B>
            {!last.seen && state.role !== "viewer" && (
              <B
                variant="outline"
                onClick={() =>
                  act(
                    api(
                      "metrics/" + s.key + "/rule",
                      {
                        revision: s.revision,
                        device: last.device,
                        key: last.key,
                        action: "seen",
                      },
                      "PUT",
                    ),
                  )
                }
              >
                {t("Mark seen", "خواندم")}
              </B>
            )}
          </div>
        </section>
      ))}
    </div>
  );
}
