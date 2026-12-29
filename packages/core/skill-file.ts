import { reads } from "./catalog";
export type Definition = {
  name: string;
  instruction: string;
  tools: (typeof reads)[number][];
};
export function skillFile(s: Definition, version: number) {
  return [
    "---",
    "name: " + JSON.stringify(s.name),
    "version: " + version,
    "allowed-tools: " + s.tools.join(" "),
    "---",
    "",
    s.instruction,
  ].join("\n");
}
export function parseSkill(text: string) {
  const match = /^---\n([\s\S]+?)\n---\n([\s\S]+)$/.exec(
    text.replace(/\r\n/g, "\n"),
  );
  if (!match || text.length > 16000) throw Error();
  const read = (key: string) =>
    match[1]
      .split("\n")
      .find((x) => x.startsWith(key + ":"))
      ?.slice(key.length + 1)
      .trim() ?? "";
  const raw = read("name"),
    name = raw.startsWith('"') ? JSON.parse(raw) : raw;
  const tools = read("allowed-tools")
    .split(/[\s,]+/)
    .filter(Boolean);
  const instruction = match[2].trim();
  if (
    typeof name !== "string" ||
    !name.trim() ||
    name.length > 100 ||
    tools.length > 8 ||
    new Set(tools).size !== tools.length ||
    tools.some((x) => !reads.some((t) => t === x)) ||
    !instruction ||
    instruction.length > 4000
  )
    throw Error();
  return {
    name,
    instruction,
    tools: tools as Definition["tools"],
    version: read("version").slice(0, 40),
  };
}
