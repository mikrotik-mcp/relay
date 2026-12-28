import type { Profile } from "./contracts";

export const liveModel = "gpt-live-1.2";
export const liveBackend = "gpt-6-luna";
export const directLive = "owner-live";

export function livePrefix(p: Profile & { discovery?: { models?: string[] } }) {
  if (!p.tools || !["openai", "responses"].includes(p.adapter)) return;
  if (p.url === "https://api.openai.com/v1") return "";
  if (p.url !== "https://api.intelligence.sotoon.ir/v1") return;
  const models = p.discovery?.models ?? [];
  if ([liveModel, liveBackend].every((m) => models.includes("openai/" + m)))
    return "openai/";
}
