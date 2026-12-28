import { lazy, Suspense, useState } from "react";
import { Dialog } from "radix-ui";
import {
  X,
  FileText,
  GitFork,
  Activity,
  History,
  Braces,
  ScanSearch,
  ArrowLeft,
  ArrowRight,
} from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { LoadingState } from "@/components/beautiful-ui/loading-state";
import {
  OpenIn,
  OpenInTrigger,
  OpenInContent,
  OpenInItem,
} from "@/components/ai-elements/open-in-chat";
import { Button as B, useLang, type Row, type State } from "../ui";
import "../../styles/workspace.css";
const pages = {
  overview: lazy(() => import("./overview")),
  evidence: lazy(() => import("./evidence")),
  map: lazy(() => import("./map")),
  history: lazy(() => import("./history")),
  report: lazy(() => import("./report")),
  diagnostics: lazy(() => import("./diagnostics")),
};
export type Page = keyof typeof pages;
export type Run = {
  row: Row;
  rows: Row[];
  state: State;
  chat: string;
  select: (key: string) => void;
  visit: (page: Page) => void;
  draft: (value: string) => void;
};
export function localTime(iso: string) {
  return new Date(iso).toLocaleString(document.documentElement.lang, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}
export function callsFor(row: Row) {
  return row.timeline
    .filter((e) => e.type === "call")
    .map((e) => {
      const result = row.evidence.find((r) => r.modelCall === e.modelCall);
      const failed = row.timeline.some(
        (x) =>
          x.type === "unavailable" &&
          x.device === e.device &&
          x.operation === e.operation &&
          x.mcp === e.mcp,
      );
      const status = result
        ? "returned"
        : failed
          ? "unavailable"
          : row.status === "running"
            ? "running"
            : "unknown";
      const statusLabel =
        document.documentElement.lang === "fa"
          ? {
              returned: "دریافت شد",
              unavailable: "در دسترس نیست",
              running: "در حال اجرا",
              unknown: "نامشخص",
            }[status]
          : status;
      return { ...e, result, status, statusLabel };
    });
}
export default function Workspace({
  rows,
  state,
  chat,
  initial,
  close,
  append,
}: Pick<Run, "rows" | "state" | "chat"> & {
  initial: string;
  close: () => void;
  append: (s: string) => void;
}) {
  const t = useLang();
  const [page, visit] = useState<Page>("overview");
  const [key, select] = useState(initial);
  const pos = rows.findIndex((x) => x.key === key);
  const row = rows[pos];
  if (!row) return null;
  const View = pages[page];
  const tabs = [
    ["overview", Activity, t("Overview", "نمای کلی")],
    ["evidence", ScanSearch, t("Evidence", "شواهد")],
    ["map", GitFork, t("Flow", "جریان")],
    ["history", History, t("Compare", "مقایسه")],
    ["report", FileText, t("Report", "گزارش")],
    ["diagnostics", Braces, t("Diagnostics", "عیب‌یابی")],
  ] as const;
  const draft = (s: string) => {
    append(s);
    close();
  };
  return (
    <Dialog.Root
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="kit-shade" />
        <Dialog.Content
          className="run-workspace kit"
          aria-describedby={undefined}
        >
          <div className="run-head">
            <div>
              <Dialog.Title>{t("Run workspace", "بررسی اجرا")}</Dialog.Title>
              <small dir="auto">{row.input}</small>
            </div>
            <div className="run-nav">
              <B
                variant="ghost"
                size="icon"
                aria-label={t("Previous turn", "پیام قبلی")}
                disabled={!pos}
                onClick={() => select(rows[pos - 1].key)}
              >
                <ArrowLeft />
              </B>
              <span dir="ltr">
                {pos + 1} / {rows.length}
              </span>
              <B
                variant="ghost"
                size="icon"
                aria-label={t("Next turn", "پیام بعدی")}
                disabled={pos === rows.length - 1}
                onClick={() => select(rows[pos + 1].key)}
              >
                <ArrowRight />
              </B>
            </div>
            <OpenIn query={row.input}>
              <OpenInTrigger>
                <B variant="outline">{t("Continue in chat", "ادامه در چت")}</B>
              </OpenInTrigger>
              <OpenInContent className="kit-menu">
                <OpenInItem onSelect={close}>
                  {t("Return to chat", "بازگشت به چت")}
                </OpenInItem>
                <OpenInItem onSelect={() => draft(row.input)}>
                  {t("Append question to draft", "افزودن سؤال به پیش‌نویس")}
                </OpenInItem>
              </OpenInContent>
            </OpenIn>
            <Dialog.Close asChild>
              <B
                variant="ghost"
                size="icon"
                aria-label={t("Close workspace", "بستن فضای اجرا")}
              >
                <X />
              </B>
            </Dialog.Close>
          </div>
          <nav className="run-tabs" aria-label={t("Run views", "نماهای اجرا")}>
            {tabs.map(([id, Icon, label]) => (
              <button
                type="button"
                key={id}
                data-view={id}
                aria-pressed={page === id}
                onClick={() => visit(id)}
              >
                <Icon />
                {label}
              </button>
            ))}
          </nav>
          <ScrollArea className="run-scroll" key={page + key}>
            <div className="run-view" data-page={page}>
              <Suspense
                fallback={
                  <LoadingState label={t("Loading…", "در حال بارگیری…")} />
                }
              >
                <View {...{ row, rows, state, chat, select, visit, draft }} />
              </Suspense>
            </div>
          </ScrollArea>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
