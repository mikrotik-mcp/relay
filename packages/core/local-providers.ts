import { z } from "zod";

// The host reports only known program names. It never accepts commands from Relay.
export const localPrograms = {
  claude: ["Claude Code", "claude"],
  gemini: ["Gemini CLI", "gemini"],
  opencode: ["OpenCode", "opencode"],
  cursor: ["Cursor Agent", "cursor-agent"],
  cline: ["Cline", "cline"],
  pi: ["Pi", "pi"],
  grok: ["Grok", "grok"],
  hermes: ["Hermes", "hermes"],
  kimi: ["Kimi", "kimi"],
  copilot: ["GitHub Copilot", "copilot"],
  mistral: ["Mistral Vibe", "vibe"],
  goose: ["Goose", "goose"],
  qwen: ["Qwen Code", "qwen"],
  omp: ["Oh My Pi", "omp"],
  kiro: ["Kiro CLI", "kiro-cli"],
  ollama: ["Ollama", "ollama"],
  lmstudio: ["LM Studio", "lms"],
} as const;
export type Program = keyof typeof localPrograms;
export function validProviderBase(value: string) {
  if (
    !/^https?:\/\//i.test(value) ||
    /[?#]/.test(value) ||
    !URL.canParse(value)
  )
    return false;
  const url = new URL(value);
  return !!url.hostname && !url.username && !url.password;
}
export const modelRuntime = z.enum(["ollama", "lmstudio"]);
export type ModelRuntime = z.infer<typeof modelRuntime>;

// This restriction protects document contents, independently of the model runtime.
export const localHosts = new Set(["127.0.0.1", "localhost", "[::1]"]);
export function localEmbeddings(p: { adapter: string; url: string }) {
  return (
    (p.adapter === "openai" || p.adapter === "responses") &&
    validProviderBase(p.url) &&
    localHosts.has(new URL(p.url).hostname)
  );
}

export const hostReport = z.object({
  lmStudioPort: z.number().int().min(1).max(65535).optional(),
  programs: z.array(z.enum(Object.keys(localPrograms) as Program[])).max(32),
  codex: z.enum(["missing", "signed-out", "unavailable", "ready"]),
  name: z.string().trim().min(1).max(320).optional(),
  plan: z.string().max(64).optional(),
});
export type HostReport = z.infer<typeof hostReport>;
