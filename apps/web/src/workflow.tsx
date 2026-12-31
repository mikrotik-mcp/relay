import { FieldCheckbox } from "@/components/ui/field-checkbox";
import { useState } from "react";
import { Controls, MarkerType, Position } from "@xyflow/react";
import { Canvas } from "@/components/ai-elements/canvas";
import { FieldSelect as Select } from "@/components/ui/field-select";
import { Workflow as Icon, Play, Trash2 } from "lucide-react";
import { api, Button as B, Input, useLang, type State } from "./ui";
import { units, type Measure } from "../../../packages/core/history";
import type { Workflow, Step, Action } from "../../../packages/core/workflow";
import "../styles/workflow.css";

// React Flow 13 batches changes, while 12 supplies the array directly.
function nodeChanges<T>(changes: T[] | { toArray(): T[] }) {
  return Array.isArray(changes) ? changes : changes.toArray();
}

type Saved = {
  spec: Workflow;
  key: string;
  version: string;
  due?: string;
  error?: string;
};
type Result = { status: string; actions: Action[]; at?: number };
export type FlowData = {
  flows: Saved[];
  runs: (Result & {
    key: string;
    flow: string;
    name: string;
    created: string;
    source: string;
  })[];
};
type Props = {
  expanded?: boolean;
  state: State;
  mcp: string;
  device: string;
  data: FlowData & {
    versions: {
      key: string;
      mcp: string;
      devices: string[];
      name: string;
      paused: boolean;
      archived: boolean;
    }[];
  };
  refresh: () => Promise<void>;
  open: (key: string) => void;
};
export default function WorkflowEditor({
  expanded,
  state,
  mcp,
  device,
  data,
  refresh,
  open,
}: Props) {
  const t = useLang(),
    profiles = state.profiles.filter(
      (p) => p.adapter === "mcp" && p.devices.length,
    );
  const profile = profiles.find((p) => p.key === mcp) ?? profiles[0];
  const kinds = {
    if: t("Condition", "شرط"),
    team: t("Agent team", "تیم عامل‌ها"),
    notice: t("Notify", "اعلان"),
    review: t("Propose repair", "پیشنهاد اصلاح"),
  };
  function template(field: Measure = "cpu", value = 80): Workflow {
    const title = field.toUpperCase() + " > " + value;
    return {
      name: title,
      trigger: "manual",
      when: "0 8 * * *",
      tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
      missed: "skip",
      enabled: false,
      mcp: profile?.key ?? "",
      revision: profile?.revision ?? "",
      device: profile?.devices.includes(device)
        ? device
        : (profile?.devices[0] ?? ""),
      start: "check",
      nodes: [
        {
          key: "check",
          kind: "if",
          x: 0,
          y: 95,
          field,
          value,
          op: ">",
          next: "alert",
          otherwise: "ok",
        },
        { key: "alert", x: 250, y: 20, kind: "notice", text: title },
        {
          key: "ok",
          x: 250,
          y: 175,
          kind: "notice",
          text: field.toUpperCase() + " ≤ " + value,
        },
      ],
    };
  }
  const [hours, replay] = useState("0");
  const [f, set] = useState(() => template()),
    [saved, edit] = useState<Saved>(),
    [focus, select] = useState(f.start),
    [message, show] = useState(""),
    [test, result] = useState<Result>(),
    [busy, lock] = useState(false),
    [dirty, mark] = useState(true);
  if (!profile) return null;
  const n = f.nodes.find((n) => n.key === focus) ?? f.nodes[0],
    source = profiles.find((p) => p.key === f.mcp);
  const title = (s: Step) =>
    s.kind === "if"
      ? s.field + " " + s.op + " " + s.value
      : s.kind === "notice"
        ? s.text
        : s.kind === "team"
          ? s.versions.length + " " + t("agents", "عامل")
          : s.identity;
  function reset(spec: Workflow, row?: Saved) {
    set(spec);
    edit(row);
    mark(!row);
    select(spec.start);
    result(undefined);
    show("");
  }
  function change(p: Partial<Workflow>) {
    set({ ...f, ...p });
    mark(true);
    result(undefined);
    show("");
  }
  function patch(k: string, p: Partial<Step>) {
    change({
      nodes: f.nodes.map((s) => (s.key === k ? ({ ...s, ...p } as Step) : s)),
    });
  }
  async function send(action: "preview" | "save" | "run" | "remove") {
    lock(true);
    show("");
    try {
      const base = "reports/flows";
      if (action === "preview")
        result(
          await api(
            base +
              "/preview" +
              (+hours ? "?at=" + (Date.now() - Number(hours) * 3600000) : ""),
            f,
          ),
        );
      if (action === "save") {
        const r = await api(base, {
          key: saved?.key,
          version: saved?.version,
          spec: f,
        });
        reset(f, r);
        show(t("Saved", "ذخیره شد"));
      }
      if (action === "run" && saved) {
        await api(base + "/" + saved.key + "/run", { version: saved.version });
        show(t("Queued", "در صف اجرا"));
      }
      if (
        action === "remove" &&
        saved &&
        confirm(t("Remove workflow?", "گردش‌کار حذف شود؟"))
      ) {
        await api(
          base + "/" + saved.key + "?version=" + saved.version,
          undefined,
          "DELETE",
        );
        reset(template());
      }
      if (action !== "preview") await refresh();
    } catch {
      show(
        t(
          "Check connected steps, cycles, permissions, versions and schedule.",
          "اتصالات، چرخه‌ها، مجوز، نسخه و زمان‌بندی را بررسی کنید.",
        ),
      );
    } finally {
      lock(false);
    }
  }
  const edges = f.nodes.flatMap((s) =>
    [s.next, s.kind === "if" ? s.otherwise : undefined].flatMap((target, i) =>
      target
        ? [
            {
              id: s.key + i,
              source: s.key,
              target,
              label:
                s.kind === "if" ? (i ? t("No", "خیر") : t("Yes", "بله")) : "",
              animated: test?.actions.some((a) => a.key === target),
              labelBgStyle: { fill: "var(--surface)" },
              labelStyle: { fill: "var(--ink)" },
              markerEnd: { type: MarkerType.ArrowClosed },
              style: {
                stroke: i ? "var(--sub)" : "var(--accent)",
                strokeWidth: 1.6,
              },
            },
          ]
        : [],
    ),
  );
  const options = f.nodes.map((s, i): [string, string] => [
    s.key,
    i + 1 + " · " + title(s),
  ]);
  const paths: [string, string][] = [
    ["", t("End", "پایان")],
    ...options.filter(([key]) => key !== n.key),
  ];
  function add(kind: Step["kind"]) {
    const key = crypto.randomUUID(),
      base = { key, x: n.x + 220, y: n.y + 80 };
    const s: Step =
      kind === "team"
        ? { ...base, kind, versions: [] }
        : kind === "notice"
          ? { ...base, kind, text: f.name }
          : kind === "review"
            ? { ...base, kind, identity: "" }
            : { ...base, kind, field: "cpu", op: ">", value: 80 };
    const attach = n.kind !== "review";
    const nodes = f.nodes.map((a) =>
      a.key === n.key && attach ? { ...a, next: key } : a,
    );
    if (attach && kind !== "review") s.next = n.next;
    change({ nodes: [...nodes, s] });
    select(key);
  }
  const schedule = ["once", "interval", "cron"].includes(f.trigger);
  function summary(r: Result) {
    return (
      <div className="wf-result">
        <b>{r.status === "missing" ? t("No measurement", "داده‌ای ثبت نشده") : r.status}</b>
        {r.at && <time>{new Date(r.at).toLocaleString()}</time>}
        {r.actions.map((a) => (
          <span key={a.key}>
            {kinds[a.kind]}{" "}
            {a.missing && (
              <span>
                <bdi>{a.missing.toUpperCase()}</bdi>{" · "}
                {a.omitted
                  ? t(
                      `Missing interfaces: ${a.omitted}. No total calculated.`,
                      `دادهٔ ${a.omitted} رابط موجود نیست. مجموع محاسبه نشد.`,
                    )
                  : t(
                      "No reading in the previous hour. Check Network history.",
                      "در ساعت گذشته مقداری ثبت نشده است. تاریخچهٔ شبکه را بررسی کنید.",
                    )}
              </span>
            )}
            {a.value != null && (
              <bdi>
                {a.value} · {a.matches ? "✓" : "×"}
              </bdi>
            )}
            {a.text}
            {a.retried?.flat().map((k) => (
              <B key={k} onClick={() => open(k)}>
                {t("Failed attempt", "تلاش ناموفق")}
              </B>
            ))}
            {a.chats?.map((k, i) => (
              <B key={k} onClick={() => open(k)}>
                {t("Report", "گزارش")} {i + 1}
              </B>
            ))}
            {a.operation && (
              <a href="/approvals">{t("Open approvals", "مشاهدهٔ تأییدها")}</a>
            )}
          </span>
        ))}
      </div>
    );
  }
  return (
    <details className="wf sheet" data-group="workspace" open={expanded}>
      <summary className="op-strip">
        <span className="op-symbol"><Icon/></span>
        {t("Visual workflows", "گردش‌کارهای بصری")} <small>{data.flows.length}</small>
      </summary>
      <div className="stack">
        <div className="wf-row">
          {data.flows.map((r) => (
            <B
              key={r.key}
              aria-pressed={r.key === saved?.key}
              onClick={() => reset(r.spec, r)}
            >
              {r.spec.name} · {r.error ?? (r.spec.enabled ? "●" : "○")}
            </B>
          ))}
        </div>
        <div className="wf-row">
          <small>{t("New from template", "ساخت از الگو")}</small>
          {(
            [
              ["cpu", 80],
              ["memory", 85],
              ["ppp", 0],
              ["rx", 100000000],
            ] as const
          ).map(([m, v]) => (
            <B key={m} onClick={() => reset({
              ...template(m, v), mcp: f.mcp, revision: f.revision, device: f.device,
            })}>
              {m.toUpperCase()}
            </B>
          ))}
        </div>
        <div className="wf-row">
          <Input
            label={t("Workflow name", "نام گردش‌کار")}
            value={f.name}
            onChange={(e) => change({ name: e })}
          />
          <Select
            label="MCP"
            value={f.mcp}
            options={profiles.map((p) => [p.key, p.name])}
            onChange={(k) => {
              const p = profiles.find((p) => p.key === k)!;
              change({ mcp: k, revision: p.revision, device: p.devices[0] });
            }}
          />
          <Select
            label={t("Workflow router", "روتر گردش‌کار")}
            value={f.device}
            options={(source?.devices ?? []).map((d) => [d, d])}
            onChange={(device) => change({ device })}
          />
          <Select
            label={t("Trigger", "محرک")}
            value={f.trigger}
            options={[
              ["manual", t("Manual", "دستی")],
              ["open", t("Alert opens", "شروع هشدار")],
              ["recovered", t("Recovered", "بازیابی")],
              ["cron", "Cron"],
              ["interval", t("Interval", "دوره‌ای")],
              ["once", t("Once", "یک‌بار")],
              ["webhook", "Webhook"],
            ]}
            onChange={(v) =>
              change({
                trigger: v as Workflow["trigger"],
                enabled: false,
                when:
                  v === "interval"
                    ? "3600"
                    : v === "once"
                      ? new Date(Date.now() + 3600000).toISOString()
                      : "0 8 * * *",
              })
            }
          />
        </div>
        {schedule && (
          <div className="wf-row">
            <Input
              label={
                f.trigger === "once"
                  ? "ISO UTC"
                  : f.trigger === "cron"
                    ? "Cron"
                    : t("Seconds", "ثانیه")
              }
              value={f.when}
              onChange={(e) => change({ when: e })}
            />
            <Input
              label={t("Time zone", "منطقه زمانی")}
              value={f.tz}
              onChange={(e) => change({ tz: e })}
            />
            <Select
              label={t("Missed run", "اجرای ازدست‌رفته")}
              value={f.missed}
              options={[
                ["skip", t("Skip after 1 minute", "رد بعد از ۱ دقیقه")],
                [
                  "latest",
                  t("Catch up once within 1h", "یک بار جبران تا یک ساعت"),
                ],
              ]}
              onChange={(v) => change({ missed: v as Workflow["missed"] })}
            />
            {saved?.due && <time>{new Date(saved.due).toLocaleString()}</time>}
          </div>
        )}
        {f.trigger !== "manual" && (
          <FieldCheckbox
            label={t(
              "Enable automatic runs on save · agent usage may be billed",
              "فعال‌سازی اجرای خودکار با ذخیره · عامل‌ها ممکن است هزینه داشته باشند",
            )}
            checked={f.enabled}
            onChange={(e) => change({ enabled: e.target.checked })}
          />
        )}
        <div className="wf-row">
          {(Object.keys(kinds) as Step["kind"][]).map((k) => (
            <B
              key={k}
              disabled={f.nodes.length >= 16 || n.kind === "review"}
              onClick={() => add(k)}
            >
              + {kinds[k]}
            </B>
          ))}
        </div>
        <div className="wf-grid">
          <div dir="ltr" className="wf-canvas">
            <Canvas
              key={saved?.key ?? "new"}
              nodes={f.nodes.map((s, i) => ({
                id: s.key,
                position: { x: s.x, y: s.y },
                sourcePosition: Position.Right,
                targetPosition: Position.Left,
                selected: s.key === n.key,
                className: test?.actions.some((a) => a.key === s.key)
                  ? "visited"
                  : "",
                data: {
                  label: (
                    <>
                      <small>
                        {s.key === f.start ? "▶ " : null}
                        {i + 1} · {kinds[s.kind]}
                      </small>
                      <b dir="auto">{title(s)}</b>
                    </>
                  ),
                },
              }))}
              edges={edges}
              minZoom={0.25}
              maxZoom={1.3}
              deleteKeyCode={null}
              onNodeClick={(_, v) => select(v.id)}
              onNodesChange={(changes) => {
                const pos = nodeChanges(changes).find(
                  (c) => c.type === "position" && c.position,
                );
                if (pos?.type === "position" && pos.position)
                  patch(pos.id, pos.position);
              }}
              onConnect={(e) => {
                if (
                  e.source !== e.target &&
                  f.nodes.find((s) => s.key === e.source)?.kind !== "review"
                )
                  patch(e.source, { next: e.target });
              }}
            >
              <Controls showInteractive={false} />
            </Canvas>
          </div>
          <div className="stack">
            <Select
              label={t("Edit step", "ویرایش مرحله")}
              value={n.key}
              options={options}
              onChange={select}
            />
            {n.kind === "if" && (
              <>
                <Select
                  label={t("Measure", "شاخص")}
                  value={n.field}
                  options={Object.keys(units).map((k) => [k, k])}
                  onChange={(field) =>
                    patch(n.key, { field: field as Measure })
                  }
                />
                <Select
                  label={t("Operator", "عملگر")}
                  value={n.op}
                  options={[">", "<", "="].map((k) => [k, k])}
                  onChange={(op) => patch(n.key, { op: op as typeof n.op })}
                />
                <Input
                  type="number"
                  label={t("Threshold", "آستانه") + " " + units[n.field]}
                  value={String(n.value)}
                  onChange={(e) => patch(n.key, { value: Number(e) })}
                />
              </>
            )}
            {n.kind === "notice" && (
              <Input
                label={t("Notification", "اعلان")}
                value={n.text}
                onChange={(e) => patch(n.key, { text: e })}
              />
            )}
            {n.kind === "review" && (
              <>
                <Input
                  label={t("Desired identity", "نام مورد انتظار")}
                  value={n.identity}
                  onChange={(e) => patch(n.key, { identity: e })}
                />
                <small>
                  {t(
                    "Creates a Safe Mode proposal. Review, commit or roll back in Approvals.",
                    "پیشنهاد Safe Mode می‌سازد. بررسی، ثبت یا بازگشت در تأییدها انجام می‌شود.",
                  )}
                </small>
              </>
            )}
            {n.kind === "team" && (
              <>
                <small>
                  {t(
                    "Choose 1–4 published agents for this router. Each uses its published device list.",
                    "۱ تا ۴ عامل منتشرشده انتخاب کنید. هر عامل روی فهرست دستگاه‌های خودش اجرا می‌شود.",
                  )}
                </small>
                <Select
                  label={t("Retry failed reports", "تلاش مجدد گزارش ناموفق")}
                  value={String(n.retries ?? 0)}
                  options={["0", "1", "2"].map((k) => [k, k])}
                  onChange={(v) => patch(n.key, { retries: Number(v) })}
                />
                {data.versions
                  .filter(
                    (v) =>
                      !v.paused &&
                      !v.archived &&
                      v.mcp === f.mcp &&
                      v.devices.includes(f.device),
                  )
                  .map((v) => (
                    <FieldCheckbox
                      key={v.key}
                      variant="card"
                      label={
                        <>
                          {v.name} · {v.key.slice(0, 6)} ·{" "}
                          {v.devices.join(", ")}
                        </>
                      }
                      checked={n.versions.includes(v.key)}
                      onChange={(e) =>
                        patch(n.key, {
                          versions: e.target.checked
                            ? [...n.versions, v.key]
                            : n.versions.filter((k) => k !== v.key),
                        })
                      }
                    />
                  ))}
              </>
            )}
            {n.kind !== "review" && (
              <Select
                label={
                  n.kind === "if" ? t("Yes", "بله") : t("Next step", "بعدی")
                }
                value={n.next ?? ""}
                options={paths}
                onChange={(v) => patch(n.key, { next: v || undefined })}
              />
            )}
            {n.kind === "if" && (
              <Select
                label={t("No", "خیر")}
                value={n.otherwise ?? ""}
                options={paths}
                onChange={(v) => patch(n.key, { otherwise: v || undefined })}
              />
            )}
            <B
              disabled={n.key === f.start}
              onClick={() => change({ start: n.key })}
            >
              {t("Make first", "شروع از اینجا")}
            </B>
            <B
              disabled={f.nodes.length === 1}
              onClick={() => {
                const nodes = f.nodes
                  .filter((s) => s.key !== n.key)
                  .map((s) => ({
                    ...s,
                    ...(s.next === n.key ? { next: undefined } : {}),
                    ...(s.kind === "if" && s.otherwise === n.key
                      ? { otherwise: undefined }
                      : {}),
                  }));
                change({
                  nodes,
                  start: f.start === n.key ? nodes[0].key : f.start,
                });
                select(nodes[0].key);
              }}
            >
              {t("Remove step", "حذف مرحله")}
            </B>
          </div>
        </div>
        <div className="wf-row">
          <Select
            label={t("Workflow timeout (s)", "مهلت گردش‌کار (ثانیه)")}
            value={String(f.timeoutSeconds ?? 300)}
            options={["30", "60", "120", "300"].map((k) => [k, k])}
            onChange={(v) => change({ timeoutSeconds: Number(v) })}
          />
          <Select
            label={t("Replay preview", "بازپخش آزمایشی")}
            value={hours}
            options={["0", "1", "6", "24", "168"].map((k) => [
              k,
              k === "0" ? t("Latest", "آخرین") : "−" + k + "h",
            ])}
            onChange={(v) => {
              replay(v);
              result(undefined);
            }}
          />
          <B disabled={busy} onClick={() => send("preview")}>
            {t("Preview path", "پیش‌نمایش مسیر")}
          </B>
          <B disabled={busy || !dirty} onClick={() => send("save")}>
            {t("Save workflow", "ذخیرهٔ گردش‌کار")}
          </B>
          {saved && (
            <>
              <B disabled={busy || dirty} onClick={() => send("run")}>
                <Play />
                {t("Run workflow", "اجرای گردش‌کار")}
              </B>
              <B
                aria-label={t("Delete workflow", "حذف گردش‌کار")}
                disabled={busy}
                onClick={() => send("remove")}
              >
                <Trash2 />
              </B>
            </>
          )}
        </div>
        {message && <p role="status">{message}</p>}
        {test && summary(test)}
        {data.runs
          .filter((r) => !saved || saved.key === r.flow)
          .map((r) => (
            <details key={r.key}>
              <summary>
                {r.name} · {r.source} · {new Date(r.created).toLocaleString()} ·{" "}
                {r.status}
              </summary>
              {summary(r)}
            </details>
          ))}
      </div>
    </details>
  );
}
