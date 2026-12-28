import { useState } from "react";
import { SetupChecklist } from "@/components/blocks-so/application/setup-checklist";
import {
  Plan,
  PlanContent,
  PlanHeader,
  PlanTitle,
  PlanTrigger,
} from "@/components/ai-elements/plan";
import {
  Question,
  QuestionPrompt,
  QuestionOption,
  QuestionOptions,
  QuestionSubmit,
} from "@/components/ai-elements/question";
import { TaskRows } from "@/components/beautiful-ui/task-rows";
import { useLang } from "../ui";

export function Guide({
  message,
  target,
  go,
  append,
  short = false,
}: {
  message: string;
  target: string;
  go: (view: string) => void;
  append: (s: string) => void;
  short?: boolean;
}) {
  const t = useLang(),
    [expanded, toggle] = useState("");
  const steps = [
    {
      id: "scope",
      title: t("Review router scope", "بررسی محدودهٔ روترها"),
      description:
        target ||
        t(
          "Return to chat and select a router for live readings.",
          "برای خواندن زنده به چت برگردید و روتر را انتخاب کنید.",
        ),
      completed: !!target,
    },
    {
      id: "question",
      title: t("Write the question", "نوشتن پرسش"),
      description:
        message.slice(0, 100) ||
        t("Start with a suggested prompt.", "یک پرسش پیشنهادی را انتخاب کنید."),
      completed: !!message.trim(),
    },
  ];
  if (short)
    return (
      <SetupChecklist
        title={t("Before a live check", "پیش از بررسی زنده")}
        steps={steps}
        onSelectStep={(id) => go(id === "scope" ? "close" : "guide")}
        onContinue={(id) => go(id === "scope" ? "close" : "guide")}
      />
    );
  const tasks = [
    t("Read current router vitals.", "وضعیت فعلی روتر را بخوان."),
    t(
      "Compare active links and traffic rates.",
      "رابط‌های فعال و نرخ ترافیک را مقایسه کن.",
    ),
    t(
      "Flag gaps in the evidence and suggest safe next steps.",
      "کمبود داده‌ها را مشخص کن و گام‌های امن بعدی را پیشنهاد بده.",
    ),
  ];
  return (
    <>
      <Plan defaultOpen>
        <PlanHeader>
          <PlanTitle>
            {t("Build a read-only check", "ساخت بررسی فقط خواندنی")}
          </PlanTitle>
          <PlanTrigger />
        </PlanHeader>
        <PlanContent>
          <TaskRows
            expandedId={expanded}
            onToggle={(id, open) => toggle(open ? id : "")}
            onSelect={(id) => {
              if (!message.includes(id)) append(id);
            }}
            tasks={tasks.map((id) => ({
              id,
              title: id,
              meta: message.includes(id)
                ? t("In draft", "در پیش‌نویس")
                : t("Add", "افزودن"),
              status: message.includes(id) ? "complete" : "pending",
            }))}
          />
        </PlanContent>
      </Plan>
      <Question
        onSubmit={(r) => {
          if (r.selectedValues.length) append(r.selectedValues.join(" "));
        }}
      >
        <QuestionPrompt>
          {t("How should Relay present the results?", "نتیجه چگونه ارائه شود؟")}
        </QuestionPrompt>
        <QuestionOptions>
          {[
            t("Use a short table.", "در یک جدول کوتاه بنویس."),
            t(
              "Write a concise incident report.",
              "یک گزارش کوتاه رخداد بنویس.",
            ),
          ].map((v) => (
            <QuestionOption key={v} value={v}>
              {v}
            </QuestionOption>
          ))}
        </QuestionOptions>
        <QuestionSubmit>
          {t("Add to draft", "افزودن به پیش‌نویس")}
        </QuestionSubmit>
      </Question>
    </>
  );
}
