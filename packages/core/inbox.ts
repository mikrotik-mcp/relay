import type { AlertEvent } from "./health";
export function groups(events: AlertEvent[], now: number) {
  const map = new Map<string, AlertEvent[]>();
  for (const e of events.toSorted((a, b) => b.at - a.at)) {
    const key = JSON.stringify([e.device, e.rule]);
    const items = map.get(key) ?? [];
    items.push(e);
    map.set(key, items);
  }
  return Array.from(map.values(), (items) => {
    const last = items[0],
      urgent = last.state === "open" && !last.seen && now - last.at >= 900000;
    return { last, items, urgent };
  }).sort((a, b) => Number(b.urgent) - Number(a.urgent));
}
export function suppressed(
  window: { start: number; end: number } | undefined,
  at: number,
) {
  return !!window && at >= window.start && at < window.end;
}
