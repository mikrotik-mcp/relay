import { useUrlTab } from "../use-url-tab";
import { ids } from "../provider-choice";
import { Answer } from "../answer";
import { useState, useRef } from "react";
import { Dialog } from "radix-ui";
import { useReducedMotion } from "motion/react";
import {
  X,
  Paperclip,
  AudioLines,
  MessagesSquare,
  SlidersHorizontal,
  SquarePen,
  ClipboardList,
} from "lucide-react";
import { BlocksAi01 } from "@/components/blocks-so/ai/ai-01";
import { BlocksAi02 } from "@/components/blocks-so/ai/ai-02";
import { BlocksAi03 } from "@/components/blocks-so/ai/ai-03";
import { BlocksAi04 } from "@/components/blocks-so/ai/ai-04";
import { BlocksAi05 } from "@/components/blocks-so/ai/ai-05";
import { AgentComposer } from "@/components/boardui/application/agent-chat/agent-composer";
import { ChatComposer } from "@/components/beautiful-ui/chat-composer";
import { PromptBar } from "@/components/beautiful-ui/prompt-bar";
import { FileQueue } from "@/components/blocks-so/application/file-queue";
import {
  FileUpload,
  FileUploadContent,
} from "@/components/prompt-kit/file-upload";
import { PromptSuggestion } from "@/components/prompt-kit/prompt-suggestion";
import {
  Message,
  MessageContent,
} from "@/components/voice-agents/elevenlabs/message";
import { Suggestion } from "@/components/ai-elements/suggestion";
import { SpeechInput } from "@/components/ai-elements/speech-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { BorderBeam } from "@/components/effects/border-beam";
import { MetalFx } from "@/components/effects/metal-fx-v1";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button as B, useLang, Pick, type Row, type State } from "../ui";
import { Guide } from "./guide";
import "../../styles/workspace.css";
type Props = {
  value: string;
  update: (v: string) => void;
  send: (v: string) => void;
  close: () => void;
  rows: Row[];
  models: State["profiles"];
  provider: string;
  model: string;
  choose: (p: string, m: string) => void;
  skills: State["skills"];
  skill: string;
  activate: (s: string) => void;
  target: string;
  voice: (live: boolean) => void;
  files: { name: string; key: string }[];
  upload: (file: File) => Promise<void>;
  remove: (key: string) => void;
  busy: boolean;
  stop: () => void;
};
export default function Compose(p: Props) {
  const t = useLang(),
    [error, fail] = useState(""),
    [pending, uploading] = useState(false);
  const reduced = useReducedMotion(),
    guard = useRef(false);
  const placeholder = t("Ask about your network…", "دربارهٔ شبکه بپرسید…");
  const tabs = [
    ["compact", SquarePen, t("Quick", "سریع")],
    ["model", SlidersHorizontal, t("Model", "مدل")],
    ["voice", AudioLines, t("Voice", "گفتار")],
    ["files", Paperclip, t("Files", "فایل‌ها")],
    ["focus", MessagesSquare, t("Focus", "تمرکز")],
    ["guide", ClipboardList, t("Guide", "راهنما")],
  ] as const;
  const [tab, show] = useUrlTab<string>("compact", tabs.map(([id]) => id), "composeTab");
  const prompts = [
    t(
      "Summarize CPU, memory and uptime.",
      "مصرف پردازنده، حافظه و زمان روشن بودن را خلاصه کن.",
    ),
    t(
      "Compare RX and TX by interface.",
      "نرخ دریافت و ارسال رابط‌ها را مقایسه کن.",
    ),
    t(
      "Check WireGuard handshakes.",
      "آخرین تبادل همتاهای WireGuard را بررسی کن.",
    ),
  ];
  const messages = p.rows.flatMap((r) => [
    { id: r.key + "-u", role: "user" as const, content: r.input },
    {
      id: r.key,
      role: "assistant" as const,
      content: <Answer>{r.output}</Answer>,
    },
  ]);
  const models = p.models.flatMap((s) =>
    ids(s).map((m) => ({
      name: m || s.name,
      description: s.name,
      value: JSON.stringify([s.key, m]),
    })),
  );
  const send = (v: string) => {
    if (!guard.current && !p.busy && v.trim()) {
      p.close();
      p.send(v);
    }
  };
  const add = (v: string) =>
    p.update((p.value.trim() ? p.value + "\n" : "") + v);
  const upload = async (files: File[]) => {
    if (guard.current || !files.length) return;
    show("files");
    fail("");
    if (files.length + p.files.length > 3 || p.provider === "local-codex") {
      fail(
        t(
          "Choose an API provider and up to three files.",
          "یک سرویس API و حداکثر سه فایل انتخاب کنید.",
        ),
      );
      return;
    }
    guard.current = true;
    uploading(true);
    try {
      for (const file of files) await p.upload(file);
    } catch {
      fail(
        t(
          "Upload failed. Check file size and format.",
          "اندازه و نوع فایل را بررسی کنید.",
        ),
      );
    } finally {
      guard.current = false;
      uploading(false);
    }
  };
  const input = {
    message: p.value,
    setMessage: p.update,
    onSubmit: send,
    placeholder,
  };
  const common = { value: p.value, onValueChange: p.update, onSubmit: send };
  const attach = () => show("files");
  const tools = (
    <B
      type="button"
      aria-label={t("Files", "فایل‌ها")}
      variant="ghost"
      onClick={attach}
    >
      <Paperclip />
      {p.files.length || null}
    </B>
  );
  const questions = (
    <div className="kit-line">
      {prompts.map((q) => (
        <Suggestion key={q} suggestion={q} onClick={add} />
      ))}
    </div>
  );
  const start = () => {
    p.close();
    requestAnimationFrame(() => p.voice(false));
  };
  const mic = (
    <SpeechInput
      aria-label={t("Start dictation", "شروع گفتار")}
      onClick={start}
    />
  );
  const [focus, view] = useUrlTab<string>("conversation", ["conversation", "compact", "starter"], "focusTab");
  return (
    <Dialog.Root
      open
      onOpenChange={(v) => {
        if (!v && !pending) p.close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="kit-shade" />
        <Dialog.Content
          className="kit kit-compose"
          aria-describedby={undefined}
        >
          <div className="run-head">
            <div>
              <Dialog.Title>
                {t("Compose a message", "نوشتن پیام")}
              </Dialog.Title>
              <small>
                <bdi>{p.model}</bdi> · {p.target || t("No router", "بدون روتر")}{" "}
                · {p.files.length} {t("files", "فایل")}
              </small>
            </div>
            <Dialog.Close asChild>
              <B
                size="icon"
                aria-label={t("Close", "بستن")}
                variant="ghost"
                disabled={pending}
              >
                <X />
              </B>
            </Dialog.Close>
          </div>
          <nav className="run-tabs">
            {tabs.map(([id, Icon, label]) => (
              <button
                type="button"
                data-mode={id}
                disabled={pending}
                aria-pressed={tab === id}
                key={id}
                onClick={() => show(id)}
              >
                <Icon />
                {label}
              </button>
            ))}
          </nav>
          <ScrollArea className="run-scroll" key={tab}>
            <div className="run-view kit-stack" data-mode-content={tab}>
              {tab === "compact" && (
                <>
                  <h2>
                    {t(
                      "What would you like to check?",
                      "چه چیزی را بررسی کنیم؟",
                    )}
                  </h2>
                  <BlocksAi03 {...input}>
                    <div className="kit-line">
                      {tools}
                      <Pick
                        label={t("Skill", "مهارت")}
                        set={p.activate}
                        value={p.skill}
                        options={[
                          ["", t("None", "بدون مهارت")],
                          ...p.skills.map(
                            (s) => [s.id, t(s.name, s.fa)] as [string, string],
                          ),
                        ]}
                      />
                    </div>
                  </BlocksAi03>
                  {questions}
                  <Guide
                    message={p.value}
                    append={add}
                    target={p.target}
                    go={(v) => (v === "close" ? p.close() : show(v))}
                    short
                  />
                </>
              )}
              {tab === "model" && (
                <BlocksAi02
                  {...input}
                  models={models}
                  model={JSON.stringify([p.provider, p.model])}
                  setModel={(v) => {
                    const [key, m] = JSON.parse(v);
                    p.choose(key, m);
                  }}
                  onFilesSelected={upload}
                >
                  {prompts.map((s) => (
                    <PromptSuggestion key={s} onClick={() => add(s)}>
                      {s}
                    </PromptSuggestion>
                  ))}
                </BlocksAi02>
              )}
              {tab === "voice" && (
                <>
                  <BlocksAi01
                    {...input}
                    title={t(
                      "Dictate in the conversation",
                      "گفتار در همین گفت‌وگو",
                    )}
                    onFilesSelected={upload}
                    voice={
                      reduced ? (
                        mic
                      ) : (
                        <MetalFx variant="circle" preset="silver">
                          {mic}
                        </MetalFx>
                      )
                    }
                  />
                  <B
                    type="button"
                    disabled={p.busy}
                    onClick={() => {
                      p.close();
                      requestAnimationFrame(() => p.voice(true));
                    }}
                  >
                    <AudioLines />
                    Voice Agent
                  </B>
                  <p>
                    {t(
                      "The microphone returns you to chat and starts your saved speech mode after confirmation.",
                      "میکروفون پس از تأیید، حالت گفتار ذخیره‌شده را در همین چت شروع می‌کند.",
                    )}
                  </p>
                </>
              )}
              {tab === "files" && (
                <FileUpload onFilesAdded={upload} disabled={pending}>
                  <FileUploadContent>
                    {t("Drop files", "فایل‌ها را رها کنید")}
                  </FileUploadContent>
                  <BlocksAi04
                    prompt={p.value}
                    setPrompt={p.update}
                    onSubmit={send}
                    placeholder={placeholder}
                  >
                    <FileQueue
                      accept=".pdf,.txt,.png,.jpg,.jpeg,.rsc"
                      disabled={pending}
                      maxSizeLabel="3 × 4 MB"
                      files={p.files.map((f) => ({
                        id: f.key,
                        name: f.name,
                        size: "",
                        status: "complete",
                      }))}
                      onRemove={p.remove}
                      onFilesSelected={upload}
                    />
                    {error && <p role="alert">{error}</p>}
                  </BlocksAi04>
                </FileUpload>
              )}
              {tab === "focus" && (
                <>
                  <div className="kit-line">
                    {[
                      ["conversation", t("Conversation", "گفت‌وگو")],
                      ["compact", t("Last exchange", "آخرین پیام")],
                      ["starter", t("Single line", "تک‌خطی")],
                    ].map(([k, label]) => (
                      <B
                        key={k}
                        variant={focus === k ? "outline" : "ghost"}
                        onClick={() => view(k)}
                      >
                        {label}
                      </B>
                    ))}
                  </div>
                  {focus === "conversation" ? (
                    <BlocksAi05 {...input} submitting={p.busy} tools={tools}>
                      {messages.length
                        ? messages.map((m) => (
                            <Message from={m.role} key={m.id}>
                              <MessageContent>
                                {m.role === "user" ? (
                                  <bdi>{m.content}</bdi>
                                ) : (
                                  m.content
                                )}
                              </MessageContent>
                            </Message>
                          ))
                        : questions}
                    </BlocksAi05>
                  ) : focus === "compact" ? (
                    <ChatComposer messages={messages.slice(-2)} {...common} />
                  ) : (
                    <AgentComposer
                      {...common}
                      busy={p.busy}
                      onSubmit={() => send(p.value)}
                      onAttach={attach}
                      onStop={p.stop}
                      model={p.model}
                      messageCount={p.rows.length}
                    />
                  )}
                </>
              )}
              {tab === "guide" && (
                <>
                  <Guide
                    message={p.value}
                    append={add}
                    target={p.target}
                    go={show}
                  />
                  <PromptBar
                    {...common}
                    placeholder={placeholder}
                    onAttach={attach}
                    onDictationToggle={start}
                    commands={prompts.map((label, i) => ({
                      label,
                      id: String(i),
                    }))}
                  />
                </>
              )}
              {pending && (
                <BorderBeam>
                  <Shimmer>{t("Uploading…", "در حال بارگذاری…")}</Shimmer>
                </BorderBeam>
              )}
            </div>
          </ScrollArea>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
