import type { Measure } from "../../../packages/core/history";
import type { Row } from "./ui";

// Constrain generated views to actual measurements, never executable model output.
const fields: [Measure, RegExp][] = [
  ["memory", /\b(?:memory|ram)\b|حافظه|(?<!\p{L})رم(?!\p{L})/iu],
  ["cpu", /\bcpu\b|پردازنده|سی پی یو/i],
  ["tx", /\btx\b|transmit|upload|ارسال|آپلود/i],
  ["rx", /\brx\b|receive|download|دانلود|دریافت/i],
  ["uptime", /uptime|روشن بودن|آپ\s?تایم/i],
  ["routes6", /ipv6|routes6/i],
  ["routes4", /ipv4|routes4/i],
  ["ppp", /\bppp(?:oe)?\b/i],
  ["ipsec", /ip[\s-]?sec/i],
  ["recent", /(?<!unknown )handshake|دست[‌ ]?دهی|اتصال‌های اخیر/i],
  ["unknown", /unknown (?:wireguard|peers?|handshake)|اتصال‌های نامشخص/i],
  ["disabled", /disabled (?:wireguard|peers?)|همتاهای غیرفعال/i],
  ["portsUp", /portsup|running interfaces|active interfaces|رابط‌های فعال/i],
];

function normalize(value: string) {
  return value
    .toLowerCase()
    .replace(/[۰-۹٠-٩]/g, (d) => String(d.charCodeAt(0) % 16))
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک");
}

export function chartIntent(prompt: string) {
  const text = normalize(prompt);
  const hits = fields
    .filter(([, pattern]) => pattern.test(text))
    .sort((a, b) => text.search(a[1]) - text.search(b[1]))
    .map(([k]) => k);
  if (
    !hits.includes("rx") &&
    !hits.includes("tx") &&
    /traffic|ترافیک/.test(text)
  )
    hits.push("rx");
  if (
    !hits.includes("routes6") &&
    !hits.includes("routes4") &&
    /\broutes?\b|مسیر/.test(text)
  )
    hits.push("routes4");
  if (
    !hits.some((f) => ["recent", "disabled", "unknown"].includes(f)) &&
    /wireguard|وایرگارد|\bvpn\b|\bpeers?\b/.test(text)
  )
    hits.push("peers");
  if (
    !hits.includes("portsUp") &&
    !hits.includes("tx") &&
    !hits.includes("rx") &&
    /\binterfaces?\b|رابط|اینترفیس/.test(text)
  )
    hits.push("interfaces");
  const period = text.match(
    /(?<![.\d-])(\d+)\s*-?\s*(hours?\b|hrs?\b|h\b|ساعت|days?\b|d\b|روز|weeks?\b|w\b|هفته|months?\b|ماه)/,
  );
  let hours = 24;
  if (period) {
    const unit = period[2];
    hours =
      Number(period[1]) *
      (/^(h|ساعت)/.test(unit)
        ? 1
        : /^(d|روز)/.test(unit)
          ? 24
          : /^(w|هفته)/.test(unit)
            ? 168
            : 720);
  } else if (/month|ماه/.test(text)) hours = 720;
  else if (/week|هفته/.test(text)) hours = 168;
  else if (/last hour|past hour|ساعت (اخیر|گذشته)|یک ساعت/.test(text))
    hours = 1;
  if (
    /\d+\s*(minutes?\b|mins?\b|دقیقه|seconds?\b|ثانیه)|\d+[.,]\d+\s*(?:h|d|ساعت|روز)|-\d+\s*(?:h\b|d\b|ساعت|روز)/.test(
      text,
    )
  )
    hours = 0;
  const port =
    prompt.match(
      /(?:\binterface\b|رابط|اینترفیس)\s*[:=]?\s*["«]([^"»]+)["»]/i,
    )?.[1] ??
    prompt.match(
      /(?:^|[\s:=(])((?:ether|sfp|wlan|bridge|vlan|wg|pppoe|gre|wifi|lte)[-.\d][\w.-]*)(?=$|[\s،,)?؟])/i,
    )?.[1];
  return {
    field: hits[0],
    ...(hits.length > 1 ? { more: hits.slice(1) } : {}),
    ...(port && hits.some((k) => k === "rx" || k === "tx") ? { port } : {}),
    hours,
    kind: /heat[\s-]?map|حرارتی/i.test(text)
      ? ("heatmap" as const)
      : ("chart" as const),
  };
}

// A short alias must not also match the prefix of a longer router name.
export function chartTargets<T extends { key: string; devices: string[] }>(
  prompt: string,
  servers: T[],
  fallback?: T,
) {
  const text = normalize(prompt);
  if (
    /\ball (?:routers|devices)\b|همه(?:ٔ|‌ی)?\s*(?:روتر|دستگاه)|هر سه روتر/.test(
      text,
    )
  )
    return (fallback?.devices ?? []).map((device) => ({
      device,
      server: fallback!,
    }));
  const taken: [number, number][] = [];
  const preferred = new Set(fallback?.devices.map(normalize));
  return servers
    .flatMap((server) => server.devices.map((device) => ({ server, device })))
    .sort((a, b) => b.device.length - a.device.length)
    .filter(({ device, server }) => {
      const name = normalize(device);
      if (!name || (server.key !== fallback?.key && preferred.has(name)))
        return false;
      let i = text.indexOf(name);
      while (i >= 0) {
        const end = i + name.length;
        if (
          !/[\w.-]/.test(text[i - 1] ?? "") &&
          !/^(?:[\w-]|\.\w)/.test(text.slice(end)) &&
          !taken.some(([a, b]) => i >= a && end <= b && end - i < b - a)
        ) {
          taken.push([i, end]);
          return true;
        }
        i = text.indexOf(name, i + 1);
      }
      return false;
    });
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
