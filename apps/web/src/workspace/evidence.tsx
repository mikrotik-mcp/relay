import { ScrollArea } from "@/components/ui/scroll-area";
import { readableDurations } from "../duration";
import { useState } from "react";
import { useLang } from "../ui";
import { callsFor, localTime, type Run } from "./index";
import { ScanSearch, Router, Clock3, Wrench } from "lucide-react";

import { SearchList } from "@/components/beautiful-ui/search-list";
import { ContextCards } from "@/components/beautiful-ui/context-cards";
import { ToolChips } from "@/components/beautiful-ui/tool-chips";
import { Citations } from "@/components/beui/components/agents/citations";
import {
  Tool,
  ToolHeader,
  ToolContent,
  ToolInput,
  ToolOutput,
} from "@/components/ai-elements/tool";
import {
  Sources,
  SourcesTrigger,
  SourcesContent,
  Source as SourceLink,
} from "@/components/ai-elements/sources";
import {
  Source,
  SourceTrigger,
  SourceContent,
} from "@/components/prompt-kit/source";
import {
  InlineCitation,
  InlineCitationCard,
  InlineCitationCardTrigger,
  InlineCitationCardBody,
  InlineCitationQuote,
} from "@/components/ai-elements/inline-citation";
import { EvidenceCharts } from "../metrics";
import { SystemMessage } from "@/components/prompt-kit/system-message";
export default function Evidence({ row, chat, observation }: Run) {
  const t = useLang(),
    [q, search] = useState(""),
    [index, show] = useState(String(observation));
  const humanize = (text: string) =>
    readableDurations(text, t("en", "fa") === "fa");
  const calls = callsFor(row),
    href = location.origin + "/chat/" + chat + "#" + row.key;
  const [expanded, toggle] = useState("");
  const items = row.evidence
    .map((e, i) => ({
      id: String(i),
      label: e.device,
      description: e.tool + " · " + (e.source ?? "MCP"),
    }))
    .filter((x) =>
      (x.label + " " + x.description)
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
    );
  const active = items.find((i) => i.id === index) ?? items[0];
  const e = row.evidence[Number(active?.id)];
  return (
    <div className="rw-evidence">
      <div className="rw-results rw-panel">
        <h2 className="rw-line">
          <ScanSearch />
          {t("Observed results", "نتایج ثبت‌شده")}
          <strong>{items.length}</strong>
        </h2>
        {!!row.evidence.length && (
          <SearchList
            className="rw-search"
            items={items}
            selectedId={active?.id}
            value={q}
            onValueChange={search}
            onSelect={show}
            placeholder={t("Filter routers and tools", "فیلتر روتر و ابزار")}
          >
            <ScrollArea className="rw-match-area"><ContextCards
              className="rw-matches"
              selectedId={active?.id}
              onSelect={show}
              chunks={items.map((i) => {
                const result = row.evidence[+i.id];
                return {
                  id: i.id,
                  title: result.tool,
                  source: result.device + " · " + (result.source ?? "MCP"),
                  content: humanize(result.value),
                };
              })}
            /></ScrollArea>
          </SearchList>
        )}
      </div>
      <div className="kit-stack rw-reading">
        {e ? (
          <div className="rw-panel" key={active.id}>
            <div className="rw-line">
              <Router />
              <h2>
                <bdi>{e.device}</bdi>
              </h2>
              <small>
                <Clock3 />
                {localTime(e.at)}
              </small>
              <Source href={href}>
                <SourceTrigger
                  label={Number(active.id) + 1}
                  showFavicon={false}
                />
                <SourceContent title={e.tool} description={humanize(e.value)} />
              </Source>
            </div>
            <EvidenceCharts items={[e]} />
            <Tool defaultOpen>
              <ToolHeader
                type="dynamic-tool"
                state="output-available"
                toolName={e.tool}
              />
              <ToolContent>
                <ToolInput input={{ device: e.device }} />
                <ToolOutput errorText={undefined} output={humanize(e.value)} />
              </ToolContent>
            </Tool>
            <InlineCitation>
              <bdi>
                {e.source ?? "MCP"} · {e.ref}
              </bdi>
              <InlineCitationCard>
                <InlineCitationCardTrigger sources={[href]} />
                <InlineCitationCardBody>
                  <InlineCitationQuote>{humanize(e.value)}</InlineCitationQuote>
                </InlineCitationCardBody>
              </InlineCitationCard>
            </InlineCitation>
          </div>
        ) : (
          <SystemMessage>
            {q
              ? t("No matches", "موردی پیدا نشد")
              : t(
                  "No observations recorded for this answer.",
                  "برای این پاسخ مشاهده‌ای ثبت نشده است.",
                )}
          </SystemMessage>
        )}
      </div>
      <div className="kit-stack rw-related">
        <h2 className="rw-line">
          <Wrench />
          {t("Tool calls", "فراخوانی ابزارها")}
          <strong>{calls.length}</strong>
        </h2>
        {calls.length ? (
          <ToolChips
            expandedId={expanded}
            onToggle={(id) => toggle(id === expanded ? "" : id)}
            steps={calls.map((c) => ({
              id: c.modelCall,
              label: c.operation,
              chip: c.device,
              status: c.result
                ? "complete"
                : c.status === "running"
                  ? "running"
                  : "error",
              detail: c.result ? humanize(c.result.value) : c.statusLabel,
            }))}
          />
        ) : (
          <p>{t("No tool calls", "بدون فراخوانی ابزار")}</p>
        )}
        {items.length > 0 && (
          <>
            <Citations
              idPrefix="run-proof"
              title={t("Citations", "ارجاع‌ها")}
              citations={items.map((i) => ({
                id: i.id,
                title: i.label,
                domain: i.description,
                url: href,
              }))}
            />
            <Sources>
              <SourcesTrigger count={items.length}>
                {t("Open original sources", "باز کردن منابع اصلی")} ·{" "}
                {items.length}
              </SourcesTrigger>
              <SourcesContent>
                {items.map((i) => (
                  <SourceLink
                    key={i.id}
                    title={i.label + " · " + i.description}
                    href={href}
                  />
                ))}
              </SourcesContent>
            </Sources>
          </>
        )}
      </div>
    </div>
  );
}
