import type { Profile } from "./contracts";

export const neonModel = "google/gemini-4-neon";
export const speechModel = "google/gemini-3.8-flash-tts";
export function neonVoice(p: Profile & { discovery?: { models?: string[] } }) {
  return (
    p.adapter === "openai" &&
    p.tools &&
    p.sotoon === true &&
    !!p.discovery?.models?.includes(neonModel) &&
    p.discovery.models.includes(speechModel)
  );
}

export const liveModel = "gpt-live-1.2";
export const liveBackend = "gpt-6-luna";
export const directLive = "owner-live";

export function livePrefix(p: Profile & { discovery?: { models?: string[] } }) {
  if (!p.tools || !["openai", "responses"].includes(p.adapter)) return;
  if (p.url === "https://api.openai.com/v1") return "";
  if (!p.sotoon) return;
  const models = p.discovery?.models ?? [];
  if ([liveModel, liveBackend].every((m) => models.includes("openai/" + m)))
    return "openai/";
}
