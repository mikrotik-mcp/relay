import { ToolNotice } from "./visuals";
import { GraduationCap } from "lucide-react";
import { useEffect, useState } from "react";
import { api, Button as B, useLang, Input, download } from "../ui";
import { FieldSelect } from "@/components/ui/field-select";
import { evaluateReply } from "../../../../packages/core/learning";
import {
  skillFile,
  type Definition,
} from "../../../../packages/core/skill-file";
export function Rating({ run }: { run: string }) {
  const t = useLang(),
    [value, set] = useState("fix"),
    [note, type] = useState(""),
    [expected, check] = useState(""),
    [message, say] = useState("");
  return (
    <details className="op-rating">
      <summary>{t("Review answer", "ارزیابی پاسخ")}</summary>
      <div className="op-stack">
        <FieldSelect
          label={t("Rating", "ارزیابی")}
          value={value}
          onChange={set}
          options={[
            ["ok", t("Helpful", "مفید")],
            ["fix", t("Needs correction", "نیاز به اصلاح")],
          ]}
        />
        <Input
          label={t("Lesson for future replies", "نکته برای پاسخ‌های بعدی")}
          value={note}
          onChange={type}
          maxLength={900}
        />
        <Input
          label={t(
            "Required phrases separated by |",
            "عبارت‌های ضروری با جداکنندهٔ |",
          )}
          value={expected}
          onChange={check}
          maxLength={300}
        />
        <B
          disabled={!note.trim()}
          onClick={() =>
            api("ops/feedback", {
              run,
              helpful: value === "ok",
              note,
              expected,
            })
              .then(() => say(t("Saved to Reviews", "ذخیره شد")))
              .catch(() => say(t("Could not save", "خطای ذخیره")))
          }
        >
          {t("Save review", "ذخیرهٔ بازبینی")}
        </B>
        <output>{message}</output>
      </div>
    </details>
  );
}
type Review = {
  key: string;
  model: string;
  helpful: boolean;
  note: string;
  expected: string;
  tools: Definition["tools"];
};
export function Learning() {
  const [items, set] = useState<Review[]>([]),
    [text, type] = useState(""),
    [error, fail] = useState(false),
    t = useLang();
  useEffect(() => {
    api("ops/feedback")
      .then(set)
      .catch(() => fail(true));
  }, []);
  return (
    <div className="op-stack">
      <ToolNotice
        icon={GraduationCap}
        title={t("Answer reviews", "ارزیابی پاسخ‌ها") + " · " + items.length}
      >
        {t(
          "Review a completed chat answer first. Checks run locally. Draft skills require manual import.",
          "ابتدا یک پاسخ چت را ارزیابی کنید. بررسی محلی است. پیش‌نویس مهارت را دستی وارد کنید.",
        )}
      </ToolNotice>
      <Input
        label={t("Check another answer", "آزمون پاسخ دیگر")}
        value={text}
        onChange={type}
      />
      {error && <output role="alert">{t("Unavailable", "خطا")}</output>}
      {items.map((r) => {
        const check = evaluateReply(text, r.expected);
        return (
          <section key={r.key} className="op-panel">
            <b>
              {r.model} · {r.helpful ? "✓" : "△"}
            </b>
            <p dir="auto">{r.note}</p>
            <small>{r.tools.join(" · ")}</small>
            {check.count > 0 && (
              <p>
                {check.count - check.missing.length}/{check.count} ·{" "}
                {check.missing.join(" · ")}
              </p>
            )}
            <div className="row flex-wrap">
              <B
                disabled={!r.tools.length}
                onClick={() =>
                  download(
                    "SKILL.md",
                    skillFile(
                      {
                        name: r.note.slice(0, 72),
                        instruction: r.note,
                        tools: r.tools,
                      },
                      1,
                    ),
                  )
                }
              >
                {t("Draft skill", "پیش‌نویس مهارت")}
              </B>
              <B
                variant="outline"
                onClick={() =>
                  api("ops/feedback/" + r.key, {}, "DELETE")
                    .then(() =>
                      set((old) => old.filter((x) => x.key !== r.key)),
                    )
                    .catch(() => fail(true))
                }
              >
                {t("Delete review", "حذف ارزیابی")}
              </B>
            </div>
          </section>
        );
      })}
    </div>
  );
}
