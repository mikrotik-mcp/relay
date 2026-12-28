import { IconBrandOpenai, IconBrandGithubCopilot } from "@tabler/icons-react";
import {
  SlidersHorizontal,
  Bot,
  Box,
  Square,
  Orbit,
  Cloud,
  Boxes,
  Sparkle,
  Sun,
  ArrowUpRight,
} from "lucide-react";
import type { Provider } from "./provider-choice";
export const catalog = [
  [
    "chatgpt",
    "ChatGPT",
    IconBrandOpenai,
    "https://api.openai.com/v1",
    "responses",
  ],
  ["claude", "Claude", Sun, "https://api.anthropic.com/v1", "anthropic"],
  ["opencode", "OpenCode", Square],
  ["custom", "Custom provider", SlidersHorizontal],
  ["grok", "Grok", Orbit, "https://api.x.ai/v1"],
  [
    "gemini",
    "Gemini",
    Sparkle,
    "https://generativelanguage.googleapis.com/v1beta",
    "google",
  ],
  ["cursor", "Cursor", Box],
  ["cline", "Cline", Bot],
  ["pi", "Pi", Boxes],
  ["muse", "Muse Code", Cloud],
  ["inception", "Inception", Boxes, "https://api.inceptionlabs.ai/v1"],
  ["deepseek", "DeepSeek", Cloud, "https://api.deepseek.com/v1"],
  ["openrouter", "OpenRouter", ArrowUpRight, "https://openrouter.ai/api/v1"],
  ["hermes", "Hermes", Bot],
  ["kimi", "Kimi", Sparkle, "https://api.moonshot.ai/v1"],
  ["devin", "Devin", Boxes],
  ["copilot", "GitHub Copilot", IconBrandGithubCopilot],
  ["mistral", "Mistral", Boxes, "https://api.mistral.ai/v1"],
] as const;
export type Entry = (typeof catalog)[number];
export function brand(p: Provider) {
  if (p.brand) return p.brand;
  if (p.key === "local-codex") return "chatgpt";
  return (
    catalog.find(
      (item) => item[3] && p.url.replace(/\/$/, "") === item[3],
    )?.[0] ?? "custom"
  );
}
