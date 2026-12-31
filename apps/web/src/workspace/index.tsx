import { useUrlTab } from "../use-url-tab";
import { lazy, Suspense, useState } from "react";
import { Dialog, Tabs } from "radix-ui";
import {
  X,
  AudioLines,
  MessageSquareText,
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
import "../../styles/run.css";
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
  visit: (page: Page, observation?: number) => void;
  observation: number;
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
  initial: key,
  setKey,
  close,
  append,
}: Pick<Run, "rows" | "state" | "chat"> & {
  initial: string;
  setKey: (id: string) => void;
  close: () => void;
  append: (s: string) => void;
}) {
  const t = useLang();
  const dir = t("en", "fa") === "fa" ? "rtl" : "ltr";
  const [page, setPage] = useUrlTab<Page>("overview", Object.keys(pages) as Page[], "runTab");
  const [observation, inspect] = useState(0);
  const visit = (target: Page, index = 0) => {
    inspect(index);
    setPage(target);
  };
  const select = (id: string) => {
    inspect(0);
    setKey(id);
  };
  const pos = rows.findIndex((x) => x.key === key);
  const row = rows[pos];
  if (!row) return null;
  const View = pages[page];
  const status =
    row.status === "done"
      ? t("Completed", "تکمیل شد")
      : row.status === "running"
        ? t("Running", "در حال اجرا")
        : row.status === "review"
          ? t("In review", "در انتظار تأیید")
          : row.status === "failed"
            ? t("Failed", "ناموفق")
            : row.status;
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
        <Dialog.Content asChild aria-describedby={undefined}>
          <Tabs.Root
            dir={dir}
            value={page}
            onValueChange={(id) => visit(id as Page)}
            className="run-workspace kit"
          >
            <div className="run-head">
              <div className="rw-heading">
                <span className="rw-mark">
                  <AudioLines />
                </span>
                <div>
                  <div className="rw-title">
                    <Dialog.Title>
                      {t("Run workspace", "بررسی اجرا")}
                    </Dialog.Title>
                    <span
                      className="rw-state"
                      data-state={row.status}
                      role="status"
                    >
                      {status}
                    </span>
                  </div>
                  <small dir="auto" title={row.input}>
                    {row.input}
                  </small>
                </div>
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
                  <B
                    variant="outline"
                    className="rw-continue"
                    aria-label={t("Continue in chat", "ادامه در چت")}
                  >
                    <MessageSquareText />
                    <span>{t("Continue in chat", "ادامه در چت")}</span>
                  </B>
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
            <Tabs.List
              className="run-tabs"
              aria-label={t("Run views", "نماهای اجرا")}
            >
              {tabs.map(([id, Icon, label]) => (
                <Tabs.Trigger key={id} value={id} data-view={id}>
                  <Icon /> {label}
                  {id === "evidence" && !!row.evidence.length && (
                    <span aria-hidden>{row.evidence.length}</span>
                  )}
                </Tabs.Trigger>
              ))}
            </Tabs.List>
            <Tabs.Content value={page} key={page + key} asChild>
              <ScrollArea dir={dir} className="run-scroll">
                <div className="run-view" data-page={page}>
                  <Suspense
                    fallback={
                      <LoadingState label={t("Loading…", "در حال بارگیری…")} />
                    }
                  >
                    <View
                      {...{
                        row,
                        rows,
                        state,
                        chat,
                        select,
                        visit,
                        observation,
                        draft,
                      }}
                    />
                  </Suspense>
                </div>
              </ScrollArea>
            </Tabs.Content>
          </Tabs.Root>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
