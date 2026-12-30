import { useState } from "react";
import { Answer } from "../answer";
import { api, Button as B, useLang, Input } from "../ui";
import { FieldSelect } from "@/components/ui/field-select";
import type { DeskProps } from "./desk";
import { Fleet } from "./fleet";
import { permissions, scopedFacts } from "../../../../packages/core/team";
const roles = Object.keys(permissions) as (keyof typeof permissions)[];
export function Team(props: DeskProps) {
  const t = useLang(),
    models = props.state.profiles.filter(
      (s) => s.adapter !== "mcp" && s.key !== "local-codex",
    );
  const [selected, set] = useState(
      roles.map((_, i) => models[i % models.length]?.key ?? ""),
    ),
    [budget, limit] = useState("4"),
    [busy, lock] = useState(false),
    [question, type] = useState(t("What changed?", "چه چیزی تغییر کرده است؟"));
  const [answers, show] = useState<{
    scope: string;
    items: { text: string; model: string }[];
  }>();
  return (
    <Fleet {...props}>
      {(s, rows) => {
        const devices = rows.map((r) => r.device),
          scope = JSON.stringify([
            s.key,
            s.revision,
            devices,
            selected,
            budget,
            question,
          ]);
        const count = Math.min(3, +budget);
        async function run() {
          lock(true);
          show(undefined);
          const ask = async (
            purpose: string,
            i: number,
            records: { source: string; value: string }[],
          ): Promise<{ model: string; text: string }> => {
            const p = models.find((m) => m.key === selected[i])!;
            try {
              return await api("ops/investigate", {
                key: s.key,
                revision: s.revision,
                devices,
                lang: t("en", "fa"),
                question,
                provider: p.key,
                priceRevision: p.revision,
                purpose,
                records,
              });
            } catch {
              return { model: p.name, text: "" };
            }
          };
          try {
            const items = await Promise.all(
              roles
                .slice(0, count)
                .map((role, i) => ask(role, i, scopedFacts(rows, role))),
            );
            const valid = items.flatMap((r, i) =>
              r.text
                ? [
                    {
                      source: "S" + (i + 1),
                      value: roles[i] + " " + r.text.slice(0, 2300),
                    },
                  ]
                : [],
            );
            if (+budget === 4 && valid.length >= 2)
              items.push(await ask("lead", 0, valid));
            show({ scope, items });
          } finally {
            lock(false);
          }
        }
        return (
          <div className="op-stack">
            <section className="op-panel">
              <Input
                label={t("Question", "پرسش")}
                value={question}
                onChange={type}
                maxLength={800}
              />
              <FieldSelect
                label={t("Request cap", "سقف درخواست")}
                options={[
                  ["2", "2"],
                  ["3", "3"],
                  ["4", t("3 + synthesis", "۳ + جمع‌بندی")],
                ]}
                value={budget}
                onChange={limit}
              />
              <div className="op-specialists">
                {roles.slice(0, count).map((role, i) => (
                  <div key={role}>
                    <bdi>{role}</bdi>
                    <FieldSelect
                      label={role}
                      options={models.map((m) => [m.key, m.name])}
                      value={selected[i]}
                      onChange={(v) =>
                        set((old) => old.map((x, j) => (j === i ? v : x)))
                      }
                    />
                    <small>{permissions[role].join(" · ")}</small>
                  </div>
                ))}
              </div>
              <small>
                {devices.map((d, i) => "#" + (i + 1) + " " + d).join(" · ")}
                <br />
                {t(
                  "The lead provider receives all successful reviews for synthesis.",
                  "برای جمع‌بندی، تحلیل‌ها به مدل اول ارسال می‌شود.",
                )}
              </small>
              <B
                disabled={
                  busy ||
                  !question.trim() ||
                  props.state.role === "viewer" ||
                  !rows.some((r) => r.frames.length) ||
                  selected
                    .slice(0, count)
                    .some((id) => !models.some((m) => m.key === id))
                }
                onClick={run}
              >
                {busy ? "…" : t("Run team", "اجرای تیم")}
              </B>
            </section>
            {answers?.scope === scope &&
              answers.items.map((a, i) => (
                <section className="op-panel" key={i}>
                  <h3>
                    {roles[i] ?? "Lead"} · {a.model}
                  </h3>
                  <div className="answer">
                    <Answer>
                      {a.text || t("Review unavailable", "تحلیل در دسترس نیست")}
                    </Answer>
                  </div>
                </section>
              ))}
          </div>
        );
      }}
    </Fleet>
  );
}
