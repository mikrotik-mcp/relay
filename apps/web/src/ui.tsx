import { Button } from "@/components/beui/components/motion/button/base";
import { Input } from "@/components/boardui/base/input/input";
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
} from "@/components/beui/components/motion/select";
import { createContext, useContext } from "react";
export { Input, Button };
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
        {options.map(([k, v]) => (
          <SelectItem key={k} value={k}>
            {v}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
export async function api(
  path: string,
  body?: object,
  method = body ? "POST" : "GET",
) {
  const r = await fetch("/api/" + path, {
    method,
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
  key: string;
  title: string;
  pinned?: boolean;
  archived?: boolean;
  updated: number;
  folder?: string;
  head?: string;
  instructions?: string;
};
export type Row = {
  cursor: string;
  timeline: unknown[];
  config: { mcp: string; files: string[]; voice: boolean };
  key: string;
  parent: string;
  created: string;
  status: string;
  input: string;
  output: string;
  evidence: {
    tool: string;
    ref: string;
    device: string;
    at: string;
    value: string;
    call?: string;
  }[];
};
export type Plan = {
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
  profiles: (import("../../../packages/core/contracts").Profile & {
    discovery?: { testedAt: string; listed: boolean };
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
