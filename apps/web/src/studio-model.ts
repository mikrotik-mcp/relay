import type { Measure } from "../../../packages/core/history";
import type { Row } from "./ui";

// Constrain generated views to actual measurements, never executable model output.
const fields: [Measure, RegExp][] = [
  ["memory", /memory|\bram\b|حافظه|رم\b/i],
  ["cpu", /cpu|پردازنده/i],
  ["tx", /\btx\b|upload|ارسال|آپلود/i],
  ["rx", /\brx\b|traffic|download|ترافیک|دانلود|دریافت/i],
  ["uptime", /uptime|روشن بودن/i],
  ["routes6", /ipv6/i],
  ["routes4", /routes?|مسیر/i],
  ["ppp", /ppp/i],
  ["ipsec", /ipsec/i],
  ["recent", /handshake|دست‌دهی/i],
  ["peers", /wireguard|وایرگارد|vpn/i],
  ["portsUp", /interface|رابط/i],
];
export function chartIntent(prompt: string) {
  const key = fields.find(([, pattern]) => pattern.test(prompt))?.[0];
  return {
    field: key,
    hours: /month|ماه|30d/i.test(prompt)
      ? 720
      : /week|هفته|7d/i.test(prompt)
        ? 168
        : /1h\b|last hour|ساعت اخیر/i.test(prompt)
          ? 1
          : 24,
    kind: /heat\s?map|حرارتی/i.test(prompt)
      ? ("heatmap" as const)
      : ("chart" as const),
  };
}
export function suggestions(row: Row, fa: boolean) {
  const tools = row.evidence.map((e) => e.tool);
  return [
    tools.includes("get_system_resources")
      ? fa
        ? "مصرف پردازنده و حافظه را با نمونهٔ قبلی مقایسه کن"
        : "Compare CPU and memory with the previous sample"
      : fa
        ? "وضعیت پردازنده و حافظه را گزارش کن"
        : "Report CPU and memory use",
    tools.includes("monitor_interface_traffic")
      ? fa
        ? "پرترافیک‌ترین رابط‌ها را به تفکیک دریافت و ارسال نشان بده"
        : "Rank interfaces by RX and TX"
      : fa
        ? "ترافیک رابط‌ها را بخوان"
        : "Show interface traffic",
    tools.some((s) => s.includes("wireguard"))
      ? fa
        ? "وضعیت آخرین دست‌دهی همتاها را توضیح بده"
        : "Explain recent and unknown handshakes"
      : fa
        ? "وضعیت وایرگارد را بررسی کن"
        : "Check WireGuard activity",
  ];
}
export function tree(rows: Pick<Row, "key" | "parent">[]) {
  const next = new Map<string, number>(),
    depth = new Map<string, number>();
  return rows.map((row) => {
    const y = (depth.get(row.parent) ?? -1) + 1;
    depth.set(row.key, y);
    const x = next.get(String(y)) ?? 0;
    next.set(String(y), x + 1);
    return { x: x * 244, y: y * 128 };
  });
}
export function claims(row: Row) {
  const lines = row.output.split("\n").filter((s) => s.trim());
  const digits = (s: string) =>
    s.replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 1776));
  return row.evidence.map((e) => {
    const values =
      digits(e.value).match(
        /\d+(?:\.\d+)?%|\d+(?:\.\d+)? (?:[MGT]?bit\/s|[KMG]iB)/g,
      ) ?? [];
    return lines.find(
      (line) =>
        values.some((v) =>
          digits(line)
            .split(/(?<![\d.])(?=\d)/)
            .some((token) => token.startsWith(v)),
        ) &&
        (new Set(row.evidence.map((r) => (r.mcp ?? "") + "/" + r.device))
          .size === 1 ||
          line.includes(e.device)),
    );
  });
}
