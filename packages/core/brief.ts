import type { Sample } from "./history";
export function brief(
  rows: { device: string; frames: Sample[] }[],
  fa = false,
) {
  return rows
    .map(({ device, frames }) => {
      const last = frames.at(-1),
        cpu = frames.flatMap((s) => s.values.cpu ?? []);
      if (!last) return device + " · " + (fa ? "بدون نمونه" : "No samples");
      return [
        device,
        new Date(last.at).toISOString(),
        frames.length + (fa ? " نمونه" : " samples"),
        (fa ? "اوج پردازنده " : "Peak CPU ") +
          (cpu.length ? Math.max(...cpu) + "%" : "—"),
        "RAM " + (last.values.memory?.toFixed(1) ?? "—") + "%",
        "PPP " + (last.values.ppp ?? "—"),
        "IPsec " + (last.values.ipsec ?? "—"),
        frames.reduce((a, f) => a + f.errors.length, 0) +
          (fa ? " خطای خواندن" : " read errors"),
      ].join(" · ");
    })
    .join("\n\n");
}
export function daily(at: number, hour: number) {
  const day = new Date(at);
  day.setUTCHours(hour, 0, 0, 0);
  return day.getTime() + (day.getTime() <= at ? 86400000 : 0);
}
