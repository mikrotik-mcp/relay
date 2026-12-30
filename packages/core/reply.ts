// Some templates serialize tool requests as prose. Never execute these frames.
const frame = /<\|start\|>assistant\s+to=|<atem:(?:function_calls|invoke)\b/i;

export function pendingFrame(output: string) {
  if (frame.test(output)) return true;
  const start = output.lastIndexOf("<");
  if (start < 0) return false;
  const tail = output.slice(start).toLowerCase();
  return [
    "<|start|>assistant to=",
    "<atem:function_calls",
    "<atem:invoke",
  ].some((tag) => tag.startsWith(tail));
}

export function presentReply(output: string) {
  if (!frame.test(output)) return { output };
  const queries = new Set<string>();
  let interrupted = false;
  let removed = false;
  let fence = "";
  let close: RegExp | undefined;
  const lines: string[] = [];
  for (let line of output.split("\n")) {
    if (!close) {
      const delimiter = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
      if (fence || delimiter) {
        if (!fence) fence = delimiter!;
        else if (delimiter?.startsWith(fence) && line.trim() === delimiter)
          fence = "";
        lines.push(line);
        interrupted = false;
        continue;
      }
    }
    let text = "";
    while (line) {
      if (!close) {
        const match = frame.exec(line);
        if (!match) {
          if (line.trim()) interrupted = false;
          text += line;
          break;
        }
        const prefix = line.slice(0, match.index);
        const ticks = prefix.match(/`+/g);
        if (ticks && ticks.length % 2) {
          const tick = ticks[ticks.length - 1];
          const end = line.indexOf(tick, match.index);
          if (end >= 0) {
            text += line.slice(0, end + tick.length);
            line = line.slice(end + tick.length);
            interrupted = false;
            continue;
          }
        }
        text += prefix;
        line = line.slice(match.index);
        close = /^<atem:invoke/i.test(line)
          ? /<\/atem:invoke>/i
          : /<\/atem:function_calls>|<\|end\|>/i;
        removed = true;
        interrupted = true;
      }
      const end = close.exec(line);
      const block = end ? line.slice(0, end.index) : line;
      for (const match of block.matchAll(
        /<atem:parameter\s+name=["']query["']>([^<>]{2,160})<\/atem:parameter>/gi,
      )) {
        const term = match[1].trim();
        if (queries.size >= 8) break;
        if (term && /^[\p{L}\p{M}\d /_.,-]+$/u.test(term)) queries.add(term);
      }
      if (!end) break;
      line = line.slice(end.index + end[0].length).replace(/^<\|end\|>/i, "");
      close = undefined;
    }
    if (!close || text) lines.push(text);
  }
  if (!removed) return { output };
  const visible = lines.join("\n").trim();
  return interrupted
    ? { output: visible, interrupted: true, suggestedQueries: [...queries] }
    : { output: visible };
}
