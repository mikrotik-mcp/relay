import { useState } from "react";
import { Answer } from "../answer";
import { api, Button as B, useLang, Input, download, type State } from "../ui";
import { FieldSelect } from "@/components/ui/field-select";
import type { DeskProps } from "./desk";
import { Fleet, type Frame } from "./fleet";
import { evidence, references } from "../../../../packages/core/incident";

export type Server = State["profiles"][number];
export function Ask({
  state,
  server,
  devices,
  records,
  initial,
  purpose = "incident",
}: {
  state: State;
  server: Server;
  devices: string[];
  records: { source: string; value: string }[];
  initial: string;
  purpose?: string;
}) {
  const t = useLang(),
    models = state.profiles.filter(
      (s) => s.adapter !== "mcp" && s.key !== "local-codex",
    );
  const [key, set] = useState(models[0]?.key ?? ""),
    [question, type] = useState(initial),
    [busy, lock] = useState(false),
    [error, fail] = useState(false),
    [answer, show] = useState<{
      text: string;
      model: string;
      request: string;
    }>();
  const p = models.find((m) => m.key === key);
  const request = JSON.stringify({
    key: server.key,
    revision: server.revision,
    devices,
    provider: key,
    priceRevision: p?.revision,
    question,
    lang: t("en", "fa"),
    purpose,
    records,
  });
  async function run() {
    lock(true);
    fail(false);
    show(undefined);
    try {
      show({ ...(await api("ops/investigate", JSON.parse(request))), request });
    } catch {
      fail(true);
    } finally {
      lock(false);
    }
  }
  const result = answer?.request === request ? answer : undefined;
  return (
    <section className="op-panel">
      <details className="op-evidence">
        <summary>
          {t("Review model input", "بررسی ورودی مدل")} · {records.length}
        </summary>
        {records.map((r) => (
          <p dir="auto" key={r.source}>
            <b>{r.source}</b> <bdi>{r.value}</bdi>
          </p>
        ))}
      </details>
      <FieldSelect
        label={t("Provider", "ارائه‌دهنده")}
        value={key}
        options={models.map((p) => [p.key, p.name])}
        onChange={set}
      />
      <Input
        label={t("Question", "پرسش")}
        value={question}
        onChange={type}
        maxLength={800}
      />
      <B
        disabled={
          !question.trim() ||
          !records.length ||
          !p ||
          busy ||
          state.role === "viewer"
        }
        onClick={run}
      >
        {busy
          ? t("Investigating…", "در حال بررسی…")
          : t("Send evidence to model", "ارسال شواهد به مدل")}
      </B>
      {!p && (
        <small>
          {t(
            "Connect an API provider to analyze.",
            "یک ارائه‌دهندهٔ API متصل کنید.",
          )}
        </small>
      )}
      {error && (
        <output role="alert">
          {t(
            "Analysis unavailable. Check model, limits and evidence size.",
            "مدل، سهمیه و حجم داده را بررسی کنید.",
          )}
        </output>
      )}
      {result && (
        <>
          <bdi>{result.model}</bdi>
          {!references(
            result.text,
            records.map((r) => r.source),
          ).valid && (
            <strong role="alert">
              {t(
                "Missing or unknown source IDs. Verify every claim.",
                "ارجاع ناقص یا ناشناخته است. هر ادعا را بررسی کنید.",
              )}
            </strong>
          )}
          <div className="answer">
            <Answer>{result.text}</Answer>
          </div>
          <B
            variant="outline"
            onClick={() =>
              download(
                purpose + ".md",
                [
                  question,
                  result.model,
                  result.text,
                  ...records.map((r) => r.source + " · " + r.value),
                ].join("\n\n"),
              )
            }
          >
            {t("Export report", "دریافت گزارش")}
          </B>
        </>
      )}
    </section>
  );
}
export function facts(rows: Frame[]) {
  return evidence(rows).map(({ source, ...rest }) => ({
    source,
    value: JSON.stringify(rest),
  }));
}
export function Incident(props: DeskProps) {
  const t = useLang();
  return (
    <Fleet {...props}>
      {(s, rows, refresh) => (
        <div className="op-stack">
          <B variant="outline" onClick={refresh}>
            {t("Reload stored evidence", "بازخوانی شواهد ذخیره‌شده")}
          </B>
          <div className="op-kpis">
            {rows.map((r, i) => (
              <div key={r.device}>
                <small>
                  #{i + 1} · {r.device}
                </small>
                <strong>{r.frames.length ? "S" + (i * 8 + 1) : "—"}</strong>
                <small>
                  {r.frames.length} {t("samples", "نمونه")}
                </small>
                {r.frames.at(-1)?.errors.join(", ")}
              </div>
            ))}
          </div>
          <Ask
            state={props.state}
            server={s}
            devices={rows.map((r) => r.device)}
            records={facts(rows)}
            initial={t(
              "What changed, when, and which routers share symptoms?",
              "چه چیزی، چه زمانی تغییر کرد و کدام روترها نشانه‌های مشترک دارند؟",
            )}
          />
        </div>
      )}
    </Fleet>
  );
}
