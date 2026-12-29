export function query(text: string) {
  const m = /^\/(ask|incident|skill)(?:\s+([\s\S]{1,800}))?$/u.exec(
    text.trim(),
  );
  if (!m) return;
  let question = m[2]?.trim() ?? "";
  const skill = m[1] === "skill" ? question.split(/\s/)[0] : undefined;
  if (m[1] === "skill" && !/^[\w-]{1,80}$/.test(skill ?? "")) return;
  if (skill) question = question.slice(skill.length).trim();
  if (m[1] === "ask" && !question) return;
  return {
    skill,
    question: question || "Summarize incidents and possible next checks",
    language: /[\u0600-\u06ff]/.test(question) ? "Persian" : "English",
  };
}
