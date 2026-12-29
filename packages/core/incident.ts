import { frameTime, type Sample } from "./history";
import { health } from "./health";

export function evidence(rows: { frames: Sample[] }[]) {
  return rows.flatMap(({ frames }, i) => {
    const { findings, anomalies, forecasts } = health(frames);
    return frames
      .slice(-8)
      .reverse()
      .map((s, j) => ({
        source: "S" + (i * 8 + j + 1),
        router: i + 1,
        at: frameTime(s),
        values: s.values,
        errors: s.errors,
        ...(j === 0 && { findings, anomalies, forecasts }),
      }));
  });
}
export function references(text: string, sources: string[]) {
  const refs = [...new Set(text.match(/\bS\d+\b/g) ?? [])];
  return {
    refs,
    valid: !!refs.length && refs.every((x) => sources.includes(x)),
  };
}
