import {
  ArrowUpRight,
  ChevronDown,
  CirclePause,
  FileText,
  RotateCcw,
  Search,
} from "lucide-react";
import { Answer } from "./answer";
import { useLang, type Row } from "./ui";
import "../styles/interrupted-reply.css";

export function InterruptedReply({
  row,
  retry,
}: {
  row: Row;
  retry?: () => void;
}) {
  const t = useLang();
  const sources = new Map<string, string>();
  for (const event of row.timeline) {
    if (
      event.type === "phase" &&
      event.phase === "knowledge" &&
      (event.count ?? 0) > 0 &&
      event.title &&
      event.url &&
      /^https:\/\/(?:manual|help|wiki)\.mikrotik\.com\/[\w./%-]*$/.test(
        event.url,
      )
    )
      sources.set(event.url, event.title);
  }
  const queries = row.suggestedQueries ?? [];
  return (
    <section className="reply-recovery" dir={t("ltr", "rtl")}>
      {row.output && (
        <div className="rr-text" dir="auto">
          <Answer>{row.output}</Answer>
        </div>
      )}
      {sources.size > 0 && (
        <div className="rr-sources">
          <div className="rr-heading">
            <span className="rr-stack" aria-hidden="true">
              <FileText size={17} />
            </span>
            <strong>{t("RouterOS references", "مستندات RouterOS")}</strong>
            <span className="rr-count">
              {sources.size.toLocaleString(t("en", "fa"))}
            </span>
          </div>
          {[...sources].map(([url, title], i) => (
            <a key={url} href={url} target="_blank" rel="noopener noreferrer">
              <span aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
              <bdi dir="ltr">{title}</bdi>
              <ArrowUpRight size={16} />
            </a>
          ))}
        </div>
      )}
      {queries.length > 0 && (
        <details>
          <summary>
            <Search size={15} />
            {t("Draft searches", "جست‌وجوهای پیشنهادی مدل")}
            <span>{queries.length.toLocaleString(t("en", "fa"))}</span>
            <ChevronDown size={16} />
          </summary>
          {queries.map((q) => (
            <bdi key={q} dir="auto">
              {q}
            </bdi>
          ))}
        </details>
      )}
      <div className="rr-status">
        <CirclePause size={17} />
        <span>
          {t(
            "The model stopped before answering.",
            "مدل پیش از ارائهٔ پاسخ نهایی متوقف شد.",
          )}
        </span>
        {retry && (
          <button type="button" onClick={retry}>
            <RotateCcw size={14} />
            {t("Try again", "تلاش دوباره")}
          </button>
        )}
      </div>
    </section>
  );
}
