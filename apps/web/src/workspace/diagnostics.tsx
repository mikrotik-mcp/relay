import {
  Fingerprint,
  Activity,
  CircleCheck,
  CircleX,
  Timer,
  ListChecks,
  Wrench,
  Settings2,
  Braces,
} from "lucide-react";
import { useUrlTab } from "../use-url-tab";
import { Terminal } from "@/components/ai-elements/terminal";
import {
  StackTrace,
  StackTraceHeader,
  StackTraceContent,
  StackTraceFrames,
  StackTraceError,
  StackTraceExpandButton,
} from "@/components/ai-elements/stack-trace";
import { SchemaDisplay } from "@/components/ai-elements/schema-display";
import { TestResults } from "@/components/ai-elements/test-results";
import {
  Snippet,
  SnippetInput,
  SnippetCopyButton,
} from "@/components/ai-elements/snippet";
import {
  PackageInfo,
  PackageInfoHeader,
  PackageInfoName,
  PackageInfoVersion,
} from "@/components/ai-elements/package-info";
import {
  Sandbox,
  SandboxHeader,
  SandboxContent,
} from "@/components/ai-elements/sandbox";
import {
  EnvironmentVariables,
  EnvironmentVariablesHeader,
  EnvironmentVariablesTitle,
  EnvironmentVariablesToggle,
  EnvironmentVariable,
} from "@/components/ai-elements/environment-variables";
import {
  Task,
  TaskTrigger,
  TaskItem,
  TaskContent,
} from "@/components/ai-elements/task";
import {
  Queue,
  QueueItem,
  QueueItemContent,
  QueueItemIndicator,
} from "@/components/ai-elements/queue";
import {
  FilterTable,
  type FilterStatus,
} from "@/components/beautiful-ui/filter-table";
import { Tool } from "@/components/prompt-kit/tool";
import { CodeBlock, CodeBlockCode } from "@/components/prompt-kit/code-block";
import { useLang } from "../ui";
import { callsFor, type Run } from "./index";
export default function Diagnostics({ row }: Run) {
  const t = useLang(),
    [filter, set] = useUrlTab<FilterStatus | "all">("all", ["all", "todo", "progress", "done"], "callStatus");
  const calls = callsFor(row),
    live = row.status === "running",
    cfg = row.config;
  const lines = row.timeline.map(
    (e, i) =>
      i +
      1 +
      "  " +
      e.type +
      "  " +
      (e.type === "phase"
        ? e.phase
        : e.type === "call" || e.type === "unavailable"
          ? e.operation + " · " + e.device
          : e.type === "usage"
            ? [e.input ?? "—", e.output ?? "—"].join(" / ")
            : ""),
  );
  const tests = [
    [t("Text response", "متن پاسخ"), row.output.trim().length > 0],
    [
      t("Unique call IDs", "شناسه یکتای ابزار"),
      new Set(calls.map((c) => c.modelCall)).size === calls.length,
    ],
    ...calls.map((c) => [c.operation + " · " + c.device, !!c.result] as const),
  ] as const;
  const passed = tests.filter((x) => x[1]).length;
  const state = live
    ? "input-available"
    : row.status === "done"
      ? "output-available"
      : "output-error";
  const env = {
    MODEL: cfg.model ?? "—",
    PROVIDER: cfg.provider,
    INPUT: cfg.voice ? "voice" : "text",
    SKILL: cfg.skill?.id ?? "—",
  };
  const failed = row.timeline.filter((e) => e.type === "unavailable");
  const trace = failed.length
    ? "MCP: " + failed.map((e) => e.operation + " · " + e.device).join(", ")
    : "Relay: " + row.status;
  return (
    <div className="kit-split rw-diagnostics">
      <div className="kit-stack">
        <div
          className="rw-panel rw-checks"
          data-warning={!live && passed < tests.length}
        >
          <div
            className="rw-ring"
            style={{
              background:
                "conic-gradient(var(--rw-indicator) " +
                (passed / tests.length) * 360 +
                "deg, var(--rw-rule) 0)",
            }}
          >
            <span dir="ltr">
              {passed}
              <small>/ {tests.length}</small>
            </span>
          </div>
          <div>
            <h2>{t("Event checks", "اعتبارسنجی رویدادها")}</h2>
            <div className="rw-line">
              <CircleCheck />
              {passed} {t("passed", "موفق")}
              {live ? <Timer /> : <CircleX />}
              {tests.length - passed}{" "}
              {live ? t("pending", "در انتظار") : t("not passed", "ناموفق")}
            </div>
            <div className="rw-segments" aria-hidden>
              {tests.map(([label, ok], i) => (
                <i key={i} data-ok={ok} title={label} />
              ))}
            </div>
          </div>
        </div>
        <h2 className="rw-line">
          <Activity />
          {t("Recorded events", "رویدادهای ثبت‌شده")}
          <strong>{lines.length}</strong>
        </h2>
        <div dir="ltr">
          <Terminal isStreaming={live} output={lines.join("\n") || "—"} />
        </div>
        {(failed.length > 0 || row.status === "failed") && (
          <StackTrace trace={trace} defaultOpen>
            <StackTraceHeader>
              <StackTraceError />
              <StackTraceExpandButton />
            </StackTraceHeader>
            <StackTraceContent>
              <StackTraceFrames />
              <pre>{lines.join("\n")}</pre>
            </StackTraceContent>
          </StackTrace>
        )}
        <details className="rw-fold">
          <summary>
            <ListChecks />
            {t("Check details", "جزئیات بررسی‌ها")}
          </summary>
          <TestResults
            summary={{
              total: tests.length,
              passed,
              skipped: live ? tests.length - passed : 0,
              failed: live ? 0 : tests.length - passed,
            }}
          />
          <Task defaultOpen>
            <TaskTrigger title={t("Result coverage", "پوشش نتایج")} />
            <TaskContent>
              {tests.map(([label, ok], i) => (
                <TaskItem key={i}>
                  {ok ? "✓ " : live ? "… " : "× "}
                  {label}
                </TaskItem>
              ))}
            </TaskContent>
          </Task>
        </details>
        {calls.length > 0 && (
          <>
            <h2 className="rw-line">
              <Wrench />
              {t("Tool calls", "فراخوانی ابزارها")}
              <strong>{calls.length}</strong>
            </h2>
            <FilterTable
              className="rw-filters"
              labels={{
                all: t("All", "همه"),
                todo: t("No result", "بدون نتیجه"),
                progress: t("Running", "در حال اجرا"),
                done: t("Returned", "دریافت شد"),
              }}
              emptyText={t(
                "No calls match this filter.",
                "فراخوانی با این وضعیت پیدا نشد.",
              )}
              filter={filter}
              onFilterChange={set}
              rows={calls.map((c) => ({
                id: c.modelCall,
                task: c.operation,
                owner: c.source ?? "MCP",
                date: c.device,
                status: c.result
                  ? "done"
                  : c.status === "running"
                    ? "progress"
                    : "todo",
              }))}
            />
            <details className="rw-fold">
              <summary>
                <Braces />
                {t("Request and result data", "داده‌های درخواست و نتیجه")}
              </summary>
              <Queue>
                {calls.map((c) => (
                  <QueueItem key={c.modelCall}>
                    <QueueItemIndicator completed={!!c.result} />
                    <QueueItemContent>
                      {c.device} · {c.operation} · {c.statusLabel}
                    </QueueItemContent>
                  </QueueItem>
                ))}
              </Queue>
              {calls.map((c) => (
                <Tool
                  key={c.modelCall}
                  toolPart={{
                    type: "tool-" + c.operation,
                    toolCallId: c.modelCall,
                    input: { device: c.device },
                    output: c.result
                      ? { observation: c.result.value }
                      : undefined,
                    errorText: c.result ? undefined : c.statusLabel,
                    state: c.result
                      ? "output-available"
                      : c.status === "running"
                        ? "input-available"
                        : "output-error",
                  }}
                />
              ))}
            </details>
          </>
        )}
      </div>
      <div className="kit-stack">
        <h2 className="rw-line">
          <Fingerprint />
          {t("Run reference", "شناسهٔ اجرا")}
        </h2>
        <Snippet code={row.key}>
          <SnippetInput />
          <SnippetCopyButton />
        </Snippet>
        <div className="rw-env">
          <EnvironmentVariables>
            <EnvironmentVariablesHeader>
              <EnvironmentVariablesTitle>
                {t("Run parameters", "پارامترهای اجرا")}
              </EnvironmentVariablesTitle>
              <EnvironmentVariablesToggle />
            </EnvironmentVariablesHeader>
            {Object.entries(env).map(([name, value]) => (
              <EnvironmentVariable key={name} name={name} value={value} />
            ))}
          </EnvironmentVariables>
        </div>
        {cfg.skill && (
          <PackageInfo
            name={cfg.skill.id}
            currentVersion={"v" + cfg.skill.version}
          >
            <PackageInfoHeader>
              <PackageInfoName />
              <PackageInfoVersion />
            </PackageInfoHeader>
          </PackageInfo>
        )}
        <details className="rw-fold">
          <summary>
            <Settings2 />
            {t("API schema", "ساختار API")}
          </summary>
          <div dir="ltr">
            <SchemaDisplay
              method="POST"
              path="/api/chats/:id/runs"
              description={t(
                "Required request fields",
                "فیلدهای الزامی درخواست",
              )}
              requestBody={["key", "input", "provider"].map((name) => ({
                name,
                type: "string",
                required: true,
              }))}
              responseBody={[{ name: "key", type: "string" }]}
            />
          </div>
        </details>
        <Sandbox defaultOpen>
          <SandboxHeader
            state={state}
            title={t("Read-only JSON snapshot", "نسخهٔ فقط خواندنی JSON")}
          />
          <SandboxContent>
            <div dir="ltr">
              <CodeBlock>
                <CodeBlockCode
                  language="json"
                  code={JSON.stringify(
                    {
                      key: row.key,
                      status: row.status,
                      ...env,
                      tools: calls.map((c) => c.operation),
                    },
                    null,
                    2,
                  )}
                />
              </CodeBlock>
            </div>
          </SandboxContent>
        </Sandbox>
      </div>
    </div>
  );
}
