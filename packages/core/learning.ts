import { normalized } from "./search";
import { reads } from "./catalog";
export function evaluateReply(answer: string, expected: string) {
  const phrases = expected
    .split("|")
    .map((p) => normalized(p.trim()))
    .filter(Boolean);
  const body = normalized(answer);
  return {
    count: phrases.length,
    missing: phrases.filter((p) => !body.includes(p)),
  };
}
export function supportedTools(tools: string[]) {
  return reads.filter((t) => tools.includes(t)).slice(0, 8);
}
