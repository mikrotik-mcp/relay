import {
  GitCompareArrows,
  ArrowRight,
  Clock3,
  ScanSearch,
  Bookmark,
  MessageSquarePlus,
} from "lucide-react";
import { readableDurations } from "../duration";
import { Answer } from "../answer";
import { useState } from "react";
import { useLang, Button as B, Pick } from "../ui";
import { localTime, type Run } from "./index";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  RecordsTable,
  type RecordRow,
} from "@/components/beautiful-ui/records-table";
import {
  DiffTable,
  type DiffTableRow,
} from "@/components/beautiful-ui/diff-table";
import { FileDiff } from "@/components/beui/components/agents/file-diff";
import {
  Checkpoint,
  CheckpointIcon,
  CheckpointTrigger,
} from "@/components/ai-elements/checkpoint";
import {
  Commit,
  CommitHeader,
  CommitHash,
  CommitContent,
  CommitMessage,
  CommitTimestamp,
} from "@/components/ai-elements/commit";
import {
  ChatContainerRoot,
  ChatContainerContent,
  ChatContainerScrollAnchor,
} from "@/components/prompt-kit/chat-container";
import { ScrollButton } from "@/components/prompt-kit/scroll-button";
import {
  Message,
  MessageContent,
} from "@/components/voice-agents/elevenlabs/message";
import type { Row } from "../ui";
function fields(row?: Row) {
  const values = new Map<string, string>();
  if (row) {
    values.set("Model", row.config.model ?? row.config.provider);
    values.set("Skill", row.config.skill?.name ?? "—");
    for (const e of row.evidence)
      values.set(
        [e.source, e.mcp, e.device, e.tool].filter(Boolean).join(" / "),
        e.value,
      );
  }
  return values;
}
export default function History({
  row,
  visit,
  rows,
  select,
  draft,
  state,
  chat,
}: Run) {
  const t = useLang(),
    key = "relay:" + state.login + ":" + chat + ":checkpoint";
  const [pin, mark] = useState(localStorage.getItem(key));
  const others = rows.filter((r) => r.key !== row.key);
  const [base, set] = useState(
    others.find((r) => r.key === pin)?.key ??
      others.find((r) => r.key === row.parent)?.key ??
      others.at(-1)?.key ??
      "",
  );
  const [review, change] = useState<Record<string, DiffTableRow["status"]>>({});
  const [sort, order] = useState<keyof RecordRow>("name"),
    [asc, direction] = useState(true);
  const prev = others.find((r) => r.key === base);
  const a = fields(prev),
    b = fields(row);
  const diff = [...new Set([...a.keys(), ...b.keys()])]
    .filter((k) => prev && a.get(k) !== b.get(k))
    .map((id) => ({
      id,
      field: id,
      before: a.get(id) ?? "—",
      after: b.get(id) ?? "—",
      status: review[id],
    }));
  const accepted = diff.filter((d) => d.status === "accepted");
  const records = rows.map((r) => ({
    id: r.key,
    name: (pin === r.key ? "★ " : "") + r.input.slice(0, 60),
    categories: [r.config.model ?? r.config.provider],
    updated: localTime(r.created),
    strength: r.status,
    links: r.evidence.length,
  }));
  records.sort(
    (x, y) =>
      (asc ? 1 : -1) *
      String(
        sort === "updated"
          ? rows.find((r) => r.key === x.id)?.created
          : x[sort],
      ).localeCompare(
        String(
          sort === "updated"
            ? rows.find((r) => r.key === y.id)?.created
            : y[sort],
        ),
        undefined,
        { numeric: true },
      ),
  );
  return (
    <div className="kit-stack">
      <div className="kit-line rw-section">
        <GitCompareArrows />
        <h2>{t("Compare turns", "مقایسهٔ پیام‌ها")}</h2>
        <Checkpoint>
          <CheckpointIcon />
          <CheckpointTrigger
            onClick={() => {
              if (pin === row.key) {
                localStorage.removeItem(key);
                mark(null);
              } else {
                localStorage.setItem(key, row.key);
                mark(row.key);
              }
            }}
          >
            {pin === row.key
              ? t("Clear checkpoint", "حذف نشان")
              : t("Set checkpoint", "ثبت نشان")}
          </CheckpointTrigger>
        </Checkpoint>
      </div>
      <div className="rw-compare">
        <section className="rw-panel">
          <div className="rw-line">
            <Clock3 />
            {t("Baseline", "مبنای مقایسه")}
          </div>
          {prev ? (
            <>
              <Pick
                label={t("Baseline", "مبنای مقایسه")}
                value={base}
                set={(v) => {
                  set(v);
                  change({});
                }}
                options={others.map((r) => [
                  r.key,
                  localTime(r.created) + " · " + r.input.slice(0, 50),
                ])}
              />
              <div className="rw-line">
                <bdi>{prev.config.model ?? prev.config.provider}</bdi>
                <small>
                  {prev.evidence.length}{" "}
                  {t(
                    prev.evidence.length === 1 ? "observation" : "observations",
                    "مشاهده",
                  )}
                </small>
              </div>
            </>
          ) : (
            <>
              <h3>{t("First observation", "اولین مشاهده")}</h3>
              <p>
                {t(
                  "Pin this turn to compare it with the next response.",
                  "این پیام را نشان‌گذاری کنید تا مبنای مقایسه با پاسخ بعدی باشد.",
                )}
              </p>
            </>
          )}
        </section>
        <ArrowRight />
        <section className="rw-panel">
          <div className="rw-line">
            <Bookmark />
            {t("Current turn", "پیام فعلی")}
            <small>{localTime(row.created)}</small>
          </div>
          <p dir="auto">{row.input}</p>
          <div className="rw-line">
            <bdi>{row.config.model ?? row.config.provider}</bdi>
            <small>
              {row.evidence.length}{" "}
              {t(
                row.evidence.length === 1 ? "observation" : "observations",
                "مشاهده",
              )}
            </small>
          </div>
        </section>
      </div>
      {!prev ? (
        <section className="rw-panel rw-baseline">
          <div className="kit-line">
            <h2>{t("Recorded values", "مقادیر ثبت‌شده")}</h2>
            <B variant="outline" onClick={() => draft(row.input)}>
              <MessageSquarePlus />
              {t("Reuse question", "استفاده مجدد از سؤال")}
            </B>
          </div>
          {row.evidence.map((e, i) => (
            <button key={i} onClick={() => visit("evidence", i)}>
              <ScanSearch />
              <span>
                <bdi>{e.tool}</bdi>
                <small>{e.device}</small>
              </span>
              <bdi>{readableDurations(e.value, t("en", "fa") === "fa")}</bdi>
            </button>
          ))}
          {!row.evidence.length && (
            <div dir="auto">
              <Answer>{row.output}</Answer>
            </div>
          )}
        </section>
      ) : (
        <>
          <div className="kit-line">
            <h3>
              {diff.length} {t("changed fields", "فیلد تغییر یافته")}
            </h3>
            <small>
              {t(
                "Only accepted lines go to your draft.",
                "فقط سطرهای پذیرفته‌شده وارد پیش‌نویس می‌شوند.",
              )}
            </small>
          </div>
          {diff.length ? (
            <>
              <ScrollArea axis="horizontal">
                <div className="kit-table">
                  <DiffTable
                    rows={diff}
                    onAccept={(id) => change({ ...review, [id]: "accepted" })}
                    onReject={(id) => change({ ...review, [id]: "rejected" })}
                  />
                </div>
              </ScrollArea>
              <div>
                <B
                  disabled={!accepted.length}
                  onClick={() =>
                    draft(
                      accepted
                        .map(
                          (d) => d.field + " · " + d.before + " → " + d.after,
                        )
                        .join("\n"),
                    )
                  }
                >
                  {t("Append selected changes", "افزودن تغییرات انتخابی")} (
                  {accepted.length})
                </B>
              </div>
            </>
          ) : (
            <p>
              {t(
                "No differences in the recorded fields.",
                "مقادیر ثبت‌شده تفاوتی ندارند.",
              )}
            </p>
          )}
          <FileDiff
            file="request.txt"
            defaultOpen
            lines={[
              ...(prev?.input.split("\n").map((content, i) => ({
                id: "old" + i,
                content,
                oldLine: i + 1,
                type: "removed" as const,
              })) ?? []),
              ...row.input.split("\n").map((content, i) => ({
                id: "new" + i,
                content,
                newLine: i + 1,
                type: "added" as const,
              })),
            ]}
          />
        </>
      )}
      <Commit defaultOpen={false}>
        <CommitHeader>
          <CommitHash>{row.key.slice(0, 8)}</CommitHash>
          <CommitMessage>
            {t("Conversation up to this turn", "گفت‌وگو تا این پیام")}
          </CommitMessage>
          <CommitTimestamp date={new Date(row.created)} />
        </CommitHeader>
        <CommitContent>
          <ChatContainerRoot className="kit-thread">
            <ChatContainerContent>
              {rows.slice(0, rows.indexOf(row) + 1).map((r) => (
                <div key={r.key}>
                  <Message from="user">
                    <MessageContent>
                      <bdi>{r.input}</bdi>
                    </MessageContent>
                  </Message>
                  <Message from="assistant">
                    <MessageContent>
                      <Answer>{r.output}</Answer>
                    </MessageContent>
                  </Message>
                </div>
              ))}
              <ChatContainerScrollAnchor />
            </ChatContainerContent>
            <ScrollButton className="absolute bottom-1 left-1/2" />
          </ChatContainerRoot>
        </CommitContent>
      </Commit>
      {others.length > 0 && (
        <>
          <h3>{t("Choose a turn to inspect", "انتخاب پیام برای بررسی")}</h3>
          <ScrollArea axis="horizontal">
            <div className="kit-table">
              <RecordsTable
                records={records}
                sortKey={sort}
                sortDirection={asc ? "asc" : "desc"}
                onSelect={select}
                onSort={(k) => {
                  order(k);
                  direction(sort !== k || !asc);
                }}
              />
            </div>
          </ScrollArea>
        </>
      )}
    </div>
  );
}
