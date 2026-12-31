import { ScrollArea } from "@/components/ui/scroll-area";
import {
  FileDown,
  RotateCcw,
  Waypoints,
  ScanSearch,
  ChevronRight,
  Coins,
  Router,
} from "lucide-react";
import { Answer } from "../answer";
import { readableDurations } from "../duration";
import { useState } from "react";
import { useReducedMotion } from "motion/react";
import {
  Agent,
  AgentHeader,
  AgentContent,
} from "@/components/ai-elements/agent";
import {
  Context,
  ContextTrigger,
  ContextContent,
  ContextContentHeader,
} from "@/components/ai-elements/context";
import { AgentContextMeter } from "@/components/agents-ui/application/context-meter/context-meter";
import { AgentActivity } from "@/components/beui/components/agents/agent-activity";
import { ThinkingOrb } from "@/components/agents-ui/application/thinking-indicator/thinking-indicator";
import { AgentThinking } from "@/components/boardui/application/agent-thinking/agent-thinking";
import { ThinkingState } from "@/components/beautiful-ui/thinking-state";
import { ThinkingBar } from "@/components/prompt-kit/thinking-bar";
import { FeedbackBar } from "@/components/prompt-kit/feedback-bar";
import { SystemMessage } from "@/components/prompt-kit/system-message";
import { ResponseStream } from "@/components/prompt-kit/response-stream";
import { Markdown } from "@/components/prompt-kit/markdown";
import { RecommendationCard } from "@/components/beautiful-ui/recommendation-card";
import { InsightCards } from "@/components/beautiful-ui/insight-cards";
import {
  Confirmation,
  ConfirmationTitle,
} from "@/components/ai-elements/confirmation";
import { useLang, Button as B } from "../ui";
import { callsFor, localTime, type Run } from "./index";
export default function Overview({ row, state, visit, draft }: Run) {
  const t = useLang(),
    reduced = useReducedMotion();
  const prefs = "relay:" + state.login + ":feedback:" + row.key;
  const [rating, setRating] = useState(localStorage.getItem(prefs) || "");
  const [replay, setReplay] = useState(false);
  const rate = (value: string) => {
    setRating(value);
    if (value) localStorage.setItem(prefs, value);
    else localStorage.removeItem(prefs);
  };
  const calls = callsFor(row),
    model = state.profiles.find((p) => p.key === row.config.provider);
  const samples = row.timeline.filter((e) => e.type === "usage");
  const usage = samples.at(-1);
  const total = (key: "input" | "output") =>
    samples.length && samples.every((u) => u[key] != null)
      ? samples.reduce((n, u) => n + (u[key] ?? 0), 0)
      : null;
  const input = total("input"),
    output = total("output");
  const locale = document.documentElement.lang;
  const devices = [
    ...new Set([...row.config.devices, ...row.evidence.map((e) => e.device)]),
  ];
  const limit =
    model && model.model === row.config.model ? model.contextTokens : null;
  const live = row.status === "running",
    skill = row.config.skill;
  const next = calls.length
    ? t(
        "Summarize uncertainties and recommend the next read-only check.",
        "ابهام‌ها را خلاصه کن و بررسی فقط خواندنی بعدی را پیشنهاد بده.",
      )
    : t(
        "Which details would make this answer more precise?",
        "چه اطلاعاتی برای دقیق‌تر شدن این پاسخ لازم است؟",
      );
  return (
    <div className="kit-split rw-overview">
      <div className="kit-stack">
        <div className="kit-line rw-response-title">
          <ThinkingOrb
            state={live ? "working" : "breathing"}
            size={32}
            paused={!live || !!reduced}
          />
          <h2>{t("Response", "پاسخ")}</h2>
          <small>{localTime(row.created)}</small>
        </div>
        {live && (
          <ThinkingBar
            text={t("Processing this request…", "در حال پردازش درخواست…")}
            onClick={() => visit("diagnostics")}
          />
        )}
        {row.status === "review" && (
          <Confirmation approval={{ id: row.key }} state="approval-requested">
            <ConfirmationTitle>
              {t(
                "Pending a separate decision in Approvals.",
                "در انتظار تصمیم جداگانه در بخش تأییدها.",
              )}
            </ConfirmationTitle>
          </Confirmation>
        )}
        {!live && row.status !== "done" && (
          <SystemMessage>
            {row.status} ·{" "}
            {t(
              "See diagnostics for the recorded events.",
              "برای مشاهدهٔ رویدادها عیب‌یابی را باز کنید.",
            )}
          </SystemMessage>
        )}
        {row.output ? (
          <div className="kit-answer" dir="auto"><ScrollArea axis="horizontal">
            {replay && !reduced ? (
              <ResponseStream
                textStream={row.output}
                renderText={(text) => <Answer breaks>{text}</Answer>}
                speed={95}
                characterChunkSize={6}
                onComplete={() => setReplay(false)}
              />
            ) : (
              <Markdown renderBlock={(text) => <Answer breaks>{text}</Answer>}>
                {row.output}
              </Markdown>
            )}
          </ScrollArea></div>
        ) : live ? (
          <AgentThinking label={t("Preparing a response", "آماده‌سازی پاسخ")} />
        ) : (
          <p>{t("No text returned.", "متنی دریافت نشد.")}</p>
        )}
        {row.output && !live && (
          <>
            <div className="kit-line">
              <B className="rw-primary" onClick={() => visit("report")}>
                <FileDown />
                {t("Create report", "ساخت گزارش")}
              </B>
              {!reduced && (
                <B variant="outline" onClick={() => setReplay(!replay)}>
                  <RotateCcw />
                  {replay
                    ? t("Show all", "نمایش کامل")
                    : t("Replay text", "بازپخش متن")}
                </B>
              )}
            </div>
            {rating ? (
              <B variant="ghost" onClick={() => rate("")}>
                {rating === "skip"
                  ? t("Rate answer", "ارزیابی پاسخ")
                  : t(
                      "Saved on this device · Undo",
                      "روی دستگاه ذخیره شد · بازگردانی",
                    )}
              </B>
            ) : (
              <FeedbackBar
                title={t("Was this useful?", "پاسخ مفید بود؟")}
                onHelpful={() => rate("yes")}
                onNotHelpful={() => rate("no")}
                onClose={() => rate("skip")}
              />
            )}
          </>
        )}
        {row.evidence.length > 0 && (
          <InsightCards
            className="rw-insights"
            insights={row.evidence.slice(0, 4).map((e, i) => ({
              id: String(i),
              title: e.device,
              label: e.source ?? "MCP",
              description: readableDurations(
                e.value,
                t("en", "fa") === "fa",
              ).slice(0, 160),
              kind: e.metric?.kind === "memory" ? "allocation" : "compare",
              series:
                e.metric?.kind === "memory"
                  ? [e.metric.used, e.metric.total - e.metric.used]
                  : undefined,
              value:
                e.metric?.kind === "memory" && e.metric.total
                  ? ((100 * e.metric.used) / e.metric.total).toFixed(1) +
                    "% RAM"
                  : e.tool,
            }))}
            onSelect={(id) => visit("evidence", Number(id))}
          />
        )}
      </div>
      <div className="kit-stack">
        <div className="rw-jumps">
          <button onClick={() => visit("evidence")}>
            <ScanSearch />
            <strong>{row.evidence.length}</strong>
            <span>{t("Observations", "مشاهدات")}</span>
            <ChevronRight />
          </button>
          <button onClick={() => visit("map")}>
            <Waypoints />
            <strong>{calls.length}</strong>
            <span>{t("Tool calls", "فراخوانی ابزار")}</span>
            <ChevronRight />
          </button>
        </div>
        <div className="rw-panel rw-engine">
          <Agent>
            <AgentHeader
              name={skill ? t(skill.name, skill.fa) : (model?.name ?? "Relay")}
              model={row.config.model}
            />
            <AgentContent>
              <div className="rw-line">
                <Router />
                <bdi>
                  {devices.join(" · ") || t("No router selected", "بدون روتر")}
                </bdi>
              </div>
              {skill && <p>{t(skill.instruction, skill.descriptionFa)}</p>}
              {usage &&
                (input != null ||
                  output != null ||
                  (limit && usage.input != null)) && (
                  <div className="rw-usage">
                    <div className="rw-line">
                      <Coins />
                      {t("Token usage", "مصرف توکن")}
                      <strong>
                        {input != null && output != null
                          ? (input + output).toLocaleString(locale)
                          : "—"}
                      </strong>
                      {limit && usage.input != null && (
                        <Context usedTokens={usage.input} maxTokens={limit}>
                          <ContextTrigger />
                          <ContextContent>
                            <ContextContentHeader />
                          </ContextContent>
                        </Context>
                      )}
                    </div>
                    {input != null && output != null && input + output > 0 && (
                      <div className="rw-balance" aria-hidden>
                        <i
                          style={{
                            width: (100 * input) / (input + output) + "%",
                          }}
                        />
                      </div>
                    )}
                    <div className="rw-legend">
                      <span>
                        {t("Input", "ورودی")}{" "}
                        <bdi>{input?.toLocaleString(locale) ?? "—"}</bdi>
                      </span>
                      <span>
                        {t("Output", "خروجی")}{" "}
                        <bdi>{output?.toLocaleString(locale) ?? "—"}</bdi>
                      </span>
                    </div>
                  </div>
                )}
            </AgentContent>
          </Agent>
        </div>
        {limit && usage?.input != null ? (
          <AgentContextMeter
            usedTokens={usage.input}
            totalTokens={limit}
            label={t(
              "Latest input · configured window",
              "آخرین ورودی · ظرفیت تنظیم‌شده",
            )}
            showBreakdown={false}
          />
        ) : null}
        {calls.length > 0 && (
          <ThinkingState
            title={t("Operation steps", "مراحل عملیات")}
            status={live ? "running" : "complete"}
            rows={calls.map((c) => ({
              id: c.modelCall,
              label: c.operation,
              detail: c.device + " · " + c.statusLabel,
              status: c.result ? "complete" : live ? "running" : "pending",
            }))}
          />
        )}
        <div className="rw-panel rw-events">
          <AgentActivity
            items={row.timeline.map((e, i) => ({
              type: "text",
              id: String(i),
              content: (
                <bdi>
                  {e.type === "call"
                    ? e.device + " · " + e.operation
                    : e.type === "phase"
                      ? e.phase
                      : e.type}
                </bdi>
              ),
            }))}
            status={live ? "working" : "complete"}
            defaultOpen={live}
            summary={t("Recorded activity", "فعالیت ثبت‌شده")}
            maxHeight={220}
          />
        </div>
        {!live && (
          <RecommendationCard
            title={t("Suggested follow-up", "پرسش پیشنهادی")}
            description={next}
            onAccept={() => draft(next)}
          />
        )}
      </div>
    </div>
  );
}
