import { Reading } from "./elapsed";
import { ToolCallCard } from "@/components/affect/tool-call-card";
import { ThinkingState } from "@/components/beautiful-ui/thinking-state";
import { NumberTicker } from "@/components/affect/number-ticker";
import {
  Cpu,
  BookOpen,
  Database,
  Network,
  ShieldCheck,
  Sparkles,
  Wrench,
  CircleAlert,
} from "lucide-react";
import {
  ChainOfThought,
  ChainOfThoughtContent,
  ChainOfThoughtHeader,
  ChainOfThoughtStep,
} from "@/components/ai-elements/chain-of-thought";
import { ToolResult } from "@/components/beui/components/agents/tool-result";

import { useLang, type Row } from "./ui";

export function Trace({
  row,
  progress,
  expanded,
}: {
  row: Row;
  progress: string;
  expanded?: boolean;
}) {
  const t = useLang();
  const running = row.status === "running";
  const steps = row.timeline;
  const calls = steps.filter((s) => s.type === "call");
  const references = steps.filter(
    (s) => s.type === "phase" && s.phase === "knowledge",
  );
  const latest = steps.at(-1);
  const prompt = row.output.trim()
    ? t("Writing response", "نوشتن پاسخ")
    : steps.some((e) => e.type === "approval")
      ? t("Waiting for review", "در انتظار تأیید")
      : latest?.type === "phase" && latest.phase === "reasoning-start"
        ? t("Analyzing the request", "تحلیل درخواست")
        : latest?.type === "call" &&
            !row.evidence.some((e) => e.modelCall === latest.modelCall)
          ? t("Reading router data", "دریافت اطلاعات روتر")
          : t("Thinking", "در حال بررسی درخواست");
  const summary = t("Run details", "روند پاسخ");
  const usage = steps.filter((s) => s.type === "usage");
  const number = (n: number) => n.toLocaleString(document.documentElement.lang);
  const priced = usage.length && usage.every((u) => u.micros != null);
  const tokens =
    usage.length && usage.every((u) => u.input != null && u.output != null)
      ? usage.reduce((n, u) => n + (u.input ?? 0) + (u.output ?? 0), 0)
      : null;
  if (!running && !steps.length && !row.evidence.length) return null;
  const details = (
    <>
      {(row.config.model || running) && (
        <ChainOfThoughtStep
          icon={Cpu}
          label={
            <bdi>
              {[
                row.config.model || t("Default model", "مدل پیش‌فرض"),
                row.config.plan?.effort,
                row.config.plan?.speed,
              ]
                .filter(Boolean)
                .join(" · ")}
            </bdi>
          }
        />
      )}
      {steps.map((event, i) => {
        switch (event.type) {
          case "phase":
            if (event.phase === "knowledge") {
              const label =
                event.title ??
                (event.count === 0
                  ? t("No matching reference", "مرجعی پیدا نشد")
                  : t("Reference unavailable", "مرجع در دسترس نیست"));
              return (
                <ChainOfThoughtStep
                  key={i}
                  icon={BookOpen}
                  status="complete"
                  label={
                    <span>
                      memory_knowledge · <bdi>{event.model}</bdi> ·{" "}
                      {event.url ? (
                        <a
                          href={event.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline"
                        >
                          <bdi>{label}</bdi>
                        </a>
                      ) : (
                        <bdi>{label}</bdi>
                      )}
                    </span>
                  }
                />
              );
            }
            if (event.phase === "routing")
              return (
                <ChainOfThoughtStep
                  key={i}
                  icon={Sparkles}
                  label={event.model ?? ""}
                  status="complete"
                />
              );
            return event.phase === "reasoning-start" ? (
              <ChainOfThoughtStep
                key={i}
                icon={Sparkles}
                label={t("Analyzing the request", "تحلیل درخواست")}
                status={latest === event && running ? "active" : "complete"}
              />
            ) : null;
          case "call": {
            const evidence = row.evidence.find(
              (x) =>
                (x.modelCall === event.modelCall || !x.modelCall) &&
                x.device === event.device &&
                x.mcp === event.mcp &&
                (x.tool === event.operation ||
                  event.operation === "set_system_identity"),
            );
            if (event.source) {
              const unavailable = steps.some(
                (e) =>
                  e.type === "unavailable" &&
                  e.mcp === event.mcp &&
                  e.operation === event.operation &&
                  e.device === event.device,
              );
              return (
                <ToolCallCard
                  key={event.modelCall}
                  name={event.operation}
                  summary={event.source + " / " + event.device}
                  icon={<Wrench />}
                  status={
                    evidence
                      ? "success"
                      : running && !unavailable
                        ? "running"
                        : "error"
                  }
                  args={{ device: event.device }}
                  result={
                    evidence
                      ? {
                          value: evidence.value,
                          at: evidence.at,
                          ref: evidence.ref,
                        }
                      : undefined
                  }
                  error={
                    evidence || (running && !unavailable)
                      ? undefined
                      : t("No result received", "نتیجه‌ای دریافت نشد")
                  }
                />
              );
            }
            const title =
              event.operation === "set_system_identity"
                ? t(
                    "Read identity before proposing",
                    "خواندن نام پیش از پیشنهاد",
                  )
                : t("Read router", "خواندن روتر");
            return (
              <ChainOfThoughtStep
                key={i}
                icon={Wrench}
                label={
                  <span>
                    {title} ·{" "}
                    <bdi>
                      {event.source && event.source + " / "}
                      {event.device}
                    </bdi>
                  </span>
                }
                status={running && !evidence ? "active" : "complete"}
              >
                <ToolResult
                  className="result"
                  kind="request"
                  tool="MCP"
                  title={
                    event.operation === "set_system_identity"
                      ? "get_system_identity"
                      : event.operation
                  }
                  status={
                    evidence
                      ? "success"
                      : running
                        ? "running"
                        : row.status === "cancelled"
                          ? "cancelled"
                          : "error"
                  }
                  defaultOpen={running}
                  copyText={evidence?.value}
                >
                  {evidence ? (
                    <Observation entry={evidence} />
                  ) : (
                    <span>
                      {running
                        ? progress || t("Waiting for MCP…", "منتظر پاسخ MCP…")
                        : t("No result received", "نتیجه‌ای دریافت نشد")}
                    </span>
                  )}
                </ToolResult>
              </ChainOfThoughtStep>
            );
          }
          case "approval":
            return (
              <ChainOfThoughtStep
                key={i}
                icon={ShieldCheck}
                label={
                  <span>
                    {t("Sent for approval", "ارسال برای تأیید")} ·{" "}
                    <bdi>set_system_identity</bdi>
                  </span>
                }
              />
            );
          case "unavailable":
            return (
              <ChainOfThoughtStep
                key={i}
                icon={CircleAlert}
                label={
                  <bdi>
                    {event.source && event.source + " / "}
                    {event.device} · {event.operation}
                  </bdi>
                }
                description={t("Unavailable", "در دسترس نیست")}
              />
            );
          case "comparison":
            return (
              <ChainOfThoughtStep
                key={i}
                icon={Network}
                label={t("Comparison", "مقایسه")}
              >
                <pre>{JSON.stringify(event.observations, null, 2)}</pre>
              </ChainOfThoughtStep>
            );
          case "usage":
            return null;
        }
      })}
      {!running && usage.length > 0 && (
        <ChainOfThoughtStep
          icon={Database}
          label={
            tokens == null
              ? t("Token count unavailable", "تعداد توکن اعلام نشده")
              : t("Tokens in / out", "توکن ورودی و خروجی") +
                " · " +
                number(usage.reduce((n, u) => n + u.input!, 0)) +
                " / " +
                number(usage.reduce((n, u) => n + u.output!, 0))
          }
          description={
            !priced
              ? t("Cost unknown", "هزینه نامشخص")
              : "USD " + usage.reduce((n, u) => n + u.micros!, 0) / 1e6
          }
        />
      )}
      {!calls.length &&
        row.evidence.map((e) => (
          <ToolResult
            key={e.ref}
            title={e.tool}
            tool={e.device}
            status="success"
          >
            <Observation entry={e} />
          </ToolResult>
        ))}
    </>
  );
  if (running)
    return (
      <ThinkingState className="trace live-thinking" title={prompt}>
        <div className="space-y-3">{details}</div>
      </ThinkingState>
    );
  return (
    <ChainOfThought
      defaultOpen={expanded || row.status !== "done"}
      className="trace"
    >
      <ChainOfThoughtHeader>
        <span>
          {summary}
          {!!references.length && (
            <small>
              {" "}
              · {t("RouterOS reference", "مرجع RouterOS")} ×{" "}
              {number(references.length)}
            </small>
          )}
          {calls.length > 0 && (
            <small>
              {" "}
              · {number(calls.length)}{" "}
              {calls.length === 1
                ? t("tool call", "فراخوانی ابزار")
                : t("tool calls", "فراخوانی ابزار")}
            </small>
          )}
          {tokens != null && (
            <small>
              {" "}
              ·{" "}
              <NumberTicker
                value={tokens}
                locale={document.documentElement.lang}
                duration={350}
              />{" "}
              {t("tokens", "توکن")}
            </small>
          )}
        </span>
      </ChainOfThoughtHeader>
      <ChainOfThoughtContent>{details}</ChainOfThoughtContent>
    </ChainOfThought>
  );
}
function Observation({ entry }: { entry: Row["evidence"][number] }) {
  return (
    <>
      <pre dir="ltr">
        {entry.tool} · {entry.device}
        {"\n"}
        <Reading text={entry.value} />
      </pre>
      <small>
        {new Date(entry.at).toLocaleString(document.documentElement.lang)} ·{" "}
        <bdi>{entry.call || entry.ref}</bdi>
      </small>
    </>
  );
}
