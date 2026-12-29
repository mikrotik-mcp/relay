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
      {data && (
        <section className="op-panel">
          <h3>
            {data.name} · {data.version} · {data.ms} ms
          </h3>
          {data.diff &&
            Object.entries(data.diff).map(([k, v]) => (
              <p key={k}>
                {k} · {v.join(", ") || "—"}
              </p>
            ))}
          <Input
            label={t("Filter tools", "فیلتر ابزارها")}
            value={query}
            onChange={type}
          />
          {data.schemas
            .filter((x) => x.name.toLowerCase().includes(query.toLowerCase()))
            .map((x) => (
              <details key={x.name}>
                <summary>
                  {x.name} · {x.fields.length}
                </summary>
                <pre dir="ltr" style={{ whiteSpace: "pre-wrap" }}>
                  {JSON.stringify(x.fields, null, 2)}
                </pre>
              </details>
            ))}
          <p>Resources · {data.resources.join(", ") || "—"}</p>
          <p>Prompts · {data.prompts.join(", ") || "—"}</p>
        </section>
      )}
    </div>
  );
}
