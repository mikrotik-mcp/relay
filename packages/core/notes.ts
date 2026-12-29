export const categories = {
  role: "fact",
  dependency: "constraint",
  fix: "lesson",
  runbook: "procedure",
  preference: "preference",
} as const;
export function networkNote(
  category: keyof typeof categories,
  text: string,
  peer: string,
) {
  const key = category === "dependency" ? "depends on " + peer : category;
  return {
    content: "[" + key + "] " + text.trim(),
    kind: categories[category],
  };
}
