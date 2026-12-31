import { ScrollArea } from "@/components/ui/scroll-area";
import { FieldCheckbox } from "@/components/ui/field-checkbox";
import { useEffect, useState } from "react";
import { Controls } from "@xyflow/react";
import { Canvas } from "@/components/ai-elements/canvas";
import { Answer } from "./answer";
import { api, Button, useLang, type Row } from "./ui";
import { ids, type Provider } from "./provider-choice";
import { claims, tree, suggestions } from "./studio-model";
import type { Tile } from "./studio-board";

export function Branches({
  rows,
  current,
  jump,
}: {
  rows: Row[];
  current: string;
  jump: (row: Row) => void;
}) {
  const t = useLang(),
    positions = tree(rows);
  const nodes = rows.map((r, i) => ({
    id: r.key,
    position: positions[i],
    data: {
      label: (
        <button
          dir="auto"
          onClick={() => jump(r)}
          aria-current={current === r.key}
        >
          <b>{r.input.slice(0, 68)}</b>
          <small>
            {r.config.model} · {r.status}
          </small>
        </button>
      ),
    },
  }));
  const edges = rows
    .filter((r) => rows.some((p) => p.key === r.parent))
    .map((r) => ({ id: r.key, source: r.parent, target: r.key }));
  return (
    <>
      <small>
        {t(
          "Choose a message to continue from that point.",
          "برای ادامه از یک پیام، آن را انتخاب کنید.",
        )}
      </small>
      <div className="st-plane st-tree" dir="ltr">
        <Canvas
          nodes={nodes}
          edges={edges}
          fitViewOptions={{ maxZoom: 1 }}
          minZoom={0.08}
          nodesConnectable={false}
          nodesDraggable={false}
          panOnDrag
          selectionOnDrag={false}
          deleteKeyCode={null}
        >
          <Controls showInteractive={false} />
        </Canvas>
      </div>
    </>
  );
}

type Call = {
  model: string;
  state: string;
  input?: number;
  output?: number;
  cached?: number;
  context?: {
    included: string[];
    files: string[];
    skill?: string;
    aliases: string[];
    bytes?: number;
  };
};
export function Inspector({
  row,
  rows,
  pin,
  draft,
  jump,
}: {
  row: Row;
  rows: Row[];
  pin: (v: Partial<Tile>) => void;
  draft: (v: string) => void;
  jump: (r: Row) => void;
}) {
  const t = useLang(),
    [calls, set] = useState<Call[]>(),
    [failed, fail] = useState(false);
  const matches = claims(row);
  useEffect(() => {
    let active = true;
    api("studio/run/" + row.key)
      .then((data) => {
        if (active) set(data.calls);
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [row.key, row.status]);
  return (
    <>
      <div className="st-box">
        <b>{t("Follow up", "ادامهٔ بررسی")}</b>
        {suggestions(row, t("en", "fa") === "fa").map((q) => (
          <button className="st-suggest" key={q} onClick={() => draft(q)}>
            {q} ↗
          </button>
        ))}
        <Button onClick={() => jump(row)}>
          {t("Branch here", "انشعاب از اینجا")}
        </Button>
      </div>
      {(["input", "output"] as const).map(
        (side) =>
          row[side] && (
            <details key={side} className="st-box">
              <summary>
                {side === "input" ? t("Question", "پرسش") : t("Answer", "پاسخ")}{" "}
                · {row[side].length}
              </summary>
              <div className="answer" dir="auto">
                <Answer>{row[side]}</Answer>
              </div>
              <Button
                onClick={() =>
                  pin({
                    kind: "message",
                    run: row.key,
                    side,
                    title: row.input.trim().slice(0, 80) || side,
                  })
                }
              >
                {t("Pin message", "سنجاق پیام")}
              </Button>
            </details>
          ),
      )}
      <div className="st-box">
        <b>{t("Model context", "زمینهٔ مدل")}</b>
        {failed && <p>{t("Context unavailable", "زمینه ناموجود است")}</p>}
        {calls?.map((call, i) => (
          <div key={i}>
            <strong>
              {i + 1} · {call.model} · {call.state}
            </strong>
            <p dir="ltr">
              In {call.input ?? "—"} · Out {call.output ?? "—"} · Cache{" "}
              {call.cached ?? "—"}
            </p>
            {call.context ? (
              <>
                <small>
                  {call.context.bytes ?? "—"} B · {call.context.files.length}{" "}
                  {t("attachments", "پیوست")} ·{" "}
                  {call.context.aliases.join(", ")} {call.context.skill}
                </small>
                {call.context.included.map((key) => {
                  const prior = rows.find((r) => r.key === key);
                  return (
                    <details key={key}>
                      <summary dir="auto">
                        {prior?.input.slice(0, 60) ?? key}
                      </summary>
                      <p dir="auto">{prior?.input}</p>
                      <p dir="auto">{prior?.output.slice(0, 4000)}</p>
                    </details>
                  );
                })}
              </>
            ) : (
              <small>
                {t(
                  "Context manifest unavailable for this request.",
                  "ریز زمینه برای این درخواست ثبت نشده است.",
                )}
              </small>
            )}
          </div>
        ))}
        {!!row.config.files.length && (
          <p>
            {t("File references", "شناسهٔ فایل‌ها")} ·{" "}
            {row.config.files.join(" · ")}
          </p>
        )}
      </div>
      <div className="st-box">
        <b>
          {t("Evidence", "شواهد")} · {row.evidence.length}
        </b>
        {row.evidence.map((r, i) => (
          <details key={r.ref} id={"source-" + r.ref}>
            <summary>
              <bdi>
                [{i + 1}] {r.device} · {r.tool}
              </bdi>
            </summary>
            {matches[i] && (
              <>
                <small>
                  {t("Matching value in the answer", "مقدار مشترک در پاسخ")}
                </small>
                <div dir="auto" className="answer">
                  <Answer>{matches[i]!}</Answer>
                </div>
              </>
            )}
            <p dir="auto">{r.value}</p>
            <small>
              {new Date(r.at).toLocaleString()} · {r.call ?? r.ref}
            </small>
            <Button
              onClick={() =>
                pin({
                  kind: "evidence",
                  run: row.key,
                  ref: r.ref,
                  title: r.tool,
                })
              }
            >
              {t("Pin evidence", "سنجاق شاهد")}
            </Button>
          </details>
        ))}
      </div>
    </>
  );
}
type CouncilResult = {
  answers: { model: string; text: string }[];
  summary?: { model: string; text: string };
};
export function Council({
  providers,
  row,
  pin,
}: {
  providers: Provider[];
  row: Row;
  pin: (v: Partial<Tile>) => void;
}) {
  const t = useLang();
  const [question, write] = useState(row.input),
    [selected, choose] = useState<string[]>([]),
    [busy, lock] = useState(false),
    [error, fail] = useState(false),
    [result, set] = useState<CouncilResult>();
  const models = providers
    .filter((p) => p.key !== "local-codex")
    .flatMap((p) =>
      ids(p).map((model) => ({
        provider: p.key,
        revision: p.revision,
        model,
        name: p.name,
        id: p.key + "/" + model,
      })),
    );
  const members = selected
    .flatMap((k) => models.filter((m) => m.id === k))
    .map(({ provider, model, revision }) => ({ provider, model, revision }));
  async function ask() {
    lock(true);
    fail(false);
    set(undefined);
    try {
      set(
        await api("studio/council", { members, question, lang: t("en", "fa") }),
      );
    } catch {
      fail(true);
    } finally {
      lock(false);
    }
  }
  return (
    <div className="st-box">
      <b>{t("Model council", "شورای مدل‌ها")}</b>
      <textarea
        dir="auto"
        aria-label={t("Question for models", "پرسش از مدل‌ها")}
        rows={5}
        value={question}
        maxLength={8000}
        onChange={(e) => write(e.target.value)}
      />
      <Button
        onClick={() =>
          write(
            (
              question +
              "\n" +
              row.evidence.map((e) => e.tool + " · " + e.value).join("\n")
            ).slice(0, 8000),
          )
        }
        disabled={!row.evidence.length}
      >
        {t("Append evidence", "افزودن شواهد")}
      </Button>
      <small>
        {t(
          "Send this text to 2–3 models. The first successful model receives their replies for synthesis. No router tools.",
          "این متن به دو یا سه مدل ارسال می‌شود. اولین مدل موفق پاسخ‌ها را برای جمع‌بندی دریافت می‌کند. ابزار روتر غیرفعال است.",
        )}
      </small>
      <ScrollArea className="st-options">
        {models.map((m) => (
          <FieldCheckbox
            key={m.id}
            variant="card"
            label={
              <>
                {m.name} · {m.model}
              </>
            }
            checked={selected.includes(m.id)}
            disabled={
              busy || (!selected.includes(m.id) && selected.length === 3)
            }
            onChange={(e) =>
              choose(
                e.target.checked
                  ? [...selected, m.id]
                  : selected.filter((v) => v !== m.id),
              )
            }
          />
        ))}
      </ScrollArea>
      {models.length < 2 && (
        <small>
          {t(
            "Connect two API models in Providers.",
            "دو مدل API را در ارائه‌دهنده‌ها متصل کنید.",
          )}
        </small>
      )}
      <Button
        disabled={busy || members.length < 2 || !question.trim()}
        onClick={ask}
      >
        {busy
          ? t("Reviewing…", "در حال بررسی…")
          : t("Ask council", "پرسش از شورا")}
      </Button>
      {error && (
        <p role="alert">
          {t(
            "Review provider access and quota.",
            "دسترسی مدل و سهمیه را بررسی کنید.",
          )}
        </p>
      )}
      {result && (
        <>
          {result.answers.map((a, i) => (
            <details key={i}>
              <summary>{a.model}</summary>
              <div className="answer">
                <Answer>{a.text || t("Unavailable", "ناموجود")}</Answer>
              </div>
            </details>
          ))}
          <b>{t("Synthesis", "جمع‌بندی")}</b>
          {result.summary ? (
            <>
              <div className="answer">
                <Answer>{result.summary.text}</Answer>
              </div>
              <Button
                onClick={() =>
                  pin({
                    kind: "note",
                    title: t("Council", "شورا"),
                    text: result.summary!.text,
                  })
                }
              >
                {t("Save synthesis", "ذخیرهٔ جمع‌بندی")}
              </Button>
            </>
          ) : (
            <small>
              {t("No synthesis available", "جمع‌بندی در دسترس نیست")}
            </small>
          )}
        </>
      )}
    </div>
  );
}
