import { ScrollArea } from "@/components/ui/scroll-area";
import { ToolNotice } from "./visuals";
import { Braces } from "lucide-react";
import { useState } from "react";
import { api, Button as B, useLang, Input } from "../ui";
import { FieldSelect } from "@/components/ui/field-select";
import type { DeskProps } from "./desk";
import type { catalogDiff } from "../../../../packages/core/inspect";
type Detail = {
  name: string;
  version: string;
  ms: number;
  resources: string[];
  prompts: string[];
  schemas: { name: string; fields: unknown[][] }[];
  diff?: ReturnType<typeof catalogDiff>;
};
export function Inspector({ state, mcp, go }: DeskProps) {
  const t = useLang(),
    [id, pick] = useState(mcp),
    [data, set] = useState<Detail>(),
    [error, say] = useState(false),
    [busy, lock] = useState(false),
    [query, type] = useState("");
  const servers = state.profiles.filter((s) => s.adapter === "mcp"),
    s = servers.find((p) => p.key === id) ?? servers[0];
  if (state.role !== "admin")
    return <p>{t("Administrator access required", "فقط مدیر")}</p>;
  if (!s) return <B onClick={() => go("apps")}>MCP</B>;
  return (
    <div className="op-stack">
      <div className="op-controls">
        <FieldSelect
          label="MCP"
          options={servers.map((s) => [s.key, s.name])}
          value={s.key}
          onChange={(v) => {
            if (!busy) {
              pick(v);
              set(undefined);
              say(false);
              type("");
            }
          }}
        />
        <B
          disabled={busy}
          onClick={async () => {
            lock(true);
            say(false);
            try {
              const info = await api("ops/inspect", {
                key: s.key,
                revision: s.revision,
              });
              set(info);
            } catch {
              say(true);
            } finally {
              lock(false);
            }
          }}
        >
          {t("Inspect catalog", "بررسی فهرست")}
        </B>
        <B variant="outline" onClick={() => go("operations", "explorer")}>
          {t("Test approved reads", "آزمون خواندن مجاز")}
        </B>
      </div>
      {error && (
        <output role="alert">{t("Inspection failed", "خطای بررسی")}</output>
      )}
      {!data && !error && (
        <ToolNotice
          icon={Braces}
          title={
            busy
              ? t("Inspecting…", "در حال بررسی…")
              : t(
                  "Select Inspect catalog to load the server’s tools.",
                  "برای دیدن ابزارهای سرور، «بررسی فهرست» را انتخاب کنید.",
                )
          }
        />
      )}
      {data && (
        <section className="op-panel">
          <h3 dir="ltr">
            {data.name} · {data.version} · {data.ms} ms
          </h3>
          <div className="op-kpis">
            {[
              [t("Tools", "ابزارها"), data.schemas.length],
              [t("Resources", "منابع"), data.resources.length],
              [t("Prompts", "پرامپت‌ها"), data.prompts.length],
            ].map(([label, count]) => (
              <div key={label}>
                <small>{label}</small>
                <strong>{count}</strong>
              </div>
            ))}
          </div>
          {data.diff && (
            <dl className="op-facts">
              {(["added", "removed", "changed"] as const).map((key, i) => (
                <div key={key}>
                  <dt>
                    {
                      [
                        t("Added", "افزوده‌شده"),
                        t("Removed", "حذف‌شده"),
                        t("Changed", "تغییریافته"),
                      ][i]
                    }
                  </dt>
                  <dd dir="ltr">{data.diff![key].join(", ") || "—"}</dd>
                </div>
              ))}
            </dl>
          )}
          <Input
            label={t("Filter tools", "فیلتر ابزارها")}
            value={query}
            onChange={type}
          />
          {data.schemas
            .filter((x) =>
              x.name.toLowerCase().includes(query.trim().toLowerCase()),
            )
            .map((x) => (
              <details key={x.name}>
                <summary>
                  <bdi>{x.name}</bdi> · {x.fields.length}
                </summary>
                <ScrollArea axis="both" className="max-h-[300px]" dir="ltr"><pre dir="ltr" style={{ whiteSpace: "pre-wrap" }}>
                  {JSON.stringify(x.fields, null, 2)}
                </pre></ScrollArea>
              </details>
            ))}
          <p>
            {t("Resources", "منابع")} ·{" "}
            <bdi dir="ltr">{data.resources.join(", ") || "—"}</bdi>
          </p>
          <p>
            {t("Prompts", "پرامپت‌ها")} ·{" "}
            <bdi dir="ltr">{data.prompts.join(", ") || "—"}</bdi>
          </p>
        </section>
      )}
    </div>
  );
}
