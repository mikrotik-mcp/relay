import type { Skill } from "../../../packages/core/skills";
import type { Mention } from "../../../packages/core/contracts";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/beui/components/motion/button/base";
import {
  Input as BoardInput,
  type InputProps,
} from "@/components/boardui/base/input/input";
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
} from "@/components/beui/components/motion/select";
import { createContext, useContext, useState, type ReactNode } from "react";
import {
  LockKeyhole,
  Link2,
  Mail,
  UserRound,
  CalendarDays,
  Clock,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ai-elements/_ui/dialog";
export { Button };
export function Input({ className, label, type, ...props }: InputProps) {
  const icons: Record<string, InputProps["leadingIcon"]> = {
    password: LockKeyhole,
    url: Link2,
    email: Mail,
    date: CalendarDays,
    time: Clock,
    username: UserRound,
  };
  const icon = icons[String(props.autoComplete)] ?? icons[type ?? ""];
  return (
    <BoardInput
      leadingIcon={icon}
      {...props}
      type={type}
      className={["relay-field", className].filter(Boolean).join(" ")}
      label={label && <span className="field-name">{label}</span>}
    />
  );
}
type PromptRequest = {
  label: string;
  initial: string;
  resolve: (value: string | null) => void;
};
const FieldContext = createContext<
  (label: string, initial?: string) => Promise<string | null>
>(() => Promise.resolve(null));
export const useFieldPrompt = () => useContext(FieldContext);
export function FieldPrompts({ children }: { children: ReactNode }) {
  const [request, set] = useState<PromptRequest>();
  const t = (en: string, fa: string) =>
    document.documentElement.lang === "fa" ? fa : en;
  const finish = (answer: string | null) => {
    request?.resolve(answer);
    set(undefined);
  };
  return (
    <FieldContext.Provider
      value={(label, initial = "") =>
        new Promise((resolve) => set({ label, initial, resolve }))
      }
    >
      {children}
      <Dialog
        open={!!request}
        onOpenChange={(open) => {
          if (!open) finish(null);
        }}
      >
        {request && (
          <DialogContent className="field-dialog" aria-describedby={undefined}>
            <DialogTitle>{request.label}</DialogTitle>
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                finish(
                  String(new FormData(e.currentTarget).get("value") ?? ""),
                );
              }}
            >
              <Input
                autoFocus
                name="value"
                aria-label={request.label}
                defaultValue={request.initial}
              />
              <div className="row">
                <Button type="submit">{t("Save", "ذخیره")}</Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => finish(null)}
                >
                  {t("Cancel", "لغو")}
                </Button>
              </div>
            </form>
          </DialogContent>
        )}
      </Dialog>
    </FieldContext.Provider>
  );
}
export const Lang = createContext((en: string, _fa: string) => en);
export const useLang = () => useContext(Lang);
export function Pick({
  value,
  set,
  options,
  label,
}: {
  value: string;
  set: (v: string) => void;
  options: [string, string][];
  label: string;
}) {
  return (
    <Select value={value} onValueChange={set}>
      <SelectTrigger className="compact">
        <span>
          {label} · <bdi>{options.find(([k]) => k === value)?.[1] ?? "—"}</bdi>
        </span>
      </SelectTrigger>
      <SelectContent>
        <ScrollArea className="choice-area">
          {options.map(([k, v]) => (
            <SelectItem key={k} value={k}>
              {v}
            </SelectItem>
          ))}
        </ScrollArea>
      </SelectContent>
    </Select>
  );
}
export async function api(
  path: string,
  body?: object,
  method = body ? "POST" : "GET",
  signal?: AbortSignal,
) {
  const r = await fetch("/api/" + path, {
    method,
    signal,
    headers: { "X-Relay": "1", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw Error(String(r.status));
  return r.json();
}
export function download(name: string, data: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data], { type: "text/plain" }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export type Chat = {
  preview?: string;
  titleMode?: "auto" | "generating" | "failed" | "generated" | "manual";
  titleStarted?: number;
  key: string;
  title: string;
  pinned?: boolean;
  archived?: boolean;
  updated: number;
  folder?: string;
  head?: string;
  instructions?: string;
};
export type RunEvent =
  | { type: "phase"; phase: string; model?: string; title?: string; url?: string; count?: number }
  | {
      type: "call";
      source?: string;
      mcp?: string;
      operation: string;
      device: string;
      modelCall: string;
    }
  | { type: "approval"; key: string; modelCall: string }
  | {
      type: "usage";
      input: number | null;
      output: number | null;
      micros: number | null;
    }
  | {
      type: "unavailable";
      source?: string;
      mcp?: string;
      device: string;
      operation: string;
    }
  | { type: "comparison"; observations: unknown[] };
export type MemoryReceipt = {
  mcp: string;
  revision: string;
  device: string;
  id: number;
  suggestion: boolean;
  retired: number;
  conflicts: number;
};
export type Row = {
  suggestion?: string;
  interrupted?: boolean;
  suggestedQueries?: string[];
  cursor: string;
  timeline: RunEvent[];
  config: {
    replyTo?: import("../../../packages/core/contracts").Turn["replyTo"];
    quotePreview?: string;
    memoryDraft?: import("../../../packages/core/contracts").NoteDraft;
    memoryReceipts?: MemoryReceipt[];
    mcpRevision?: string;
    model?: string;
    plan?: import("../../../packages/core/plan-models").PlanOptions;
    provider: string;
    devices: string[];
    skill?: Skill;
    mentions?: Mention[];
    mcp: string;
    files: string[];
    voice: boolean;
  };
  key: string;
  parent: string;
  created: string;
  status: string;
  input: string;
  output: string;
  evidence: {
    mcp?: string;
    source?: string;
    metric?: import("../../../packages/core/telemetry").Metric;
    tool: string;
    ref: string;
    device: string;
    at: string;
    value: string;
    call?: string;
    modelCall?: string;
  }[];
};
export type Plan = {
  localReview?: boolean;
  challenge?: string;
  request?: string;
  continued?: boolean;
  owner?: string;
  key: string;
  run: string;
  device: string;
  status: string;
  tool: string;
  before: string;
  name: string;
  args: object;
  observation?: { at: string; value: string };
  after: string;
  expires: number;
};
export type State = {
  liveCacheKey?: string;
  organization?: { name: string; color: string; domain: string; limit: number };
  setup?: { step: number; dismissed: boolean };
  directLive: boolean;
  skills: (Skill & { enabled: boolean | null })[];
  subscription?: {
    online: boolean;
    enabled: boolean;
    host?: import("../../../packages/core/local-providers").HostReport & {
      models: number;
    };
  };
  notifications: { key: string; chat: string; seen: boolean; status: string }[];
  policy: {
    instructions: string;
    limit: number;
    memory?: boolean;
    cap?: number | null;
  };
  micros: number;
  unpriced: number;
  requests: number;
  files: { key: string; name: string }[];
  login: string;
  demo: boolean;
  role: string;
  chats: Chat[];
  folders: { name: string; key: string }[];
  apps: (State["profiles"][number] & { disabled: boolean })[];
  labRemoved?: boolean;
  mcpUrls?: string[];
  launches?: NonNullable<
    import("../../../packages/core/contracts").Profile["launch"]
  >[];
  providerUrls?: string[];
  profiles: (import("../../../packages/core/contracts").Profile & {
    headerNames?: string[];
    discovery?: { testedAt: string; listed: boolean; models: string[] };
  })[];
  instructions: string;
  operations: {
    key: string;
    s: {
      kind: string;
      mcp: string;
      reason: string;
      targets: { device: string; name?: string }[];
      auditor?: string;
      cron?: string;
    };
    token: string;
    status: string;
    steps: string[];
    before: unknown[];
    plans: unknown[];
    results?: unknown[];
    report?: string;
    expires: number;
  }[];
  approvals: Plan[];
  reviews: Plan[];
  usage: {
    created: string;
    model: string;
    input: number | null;
    output: number | null;
    micros: number | null;
    audioMs?: number;
    ms: number;
    state: string;
  }[];
};
