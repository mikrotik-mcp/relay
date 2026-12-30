import type { Reading } from "../../../packages/core/telemetry";
import { parseDuration } from "./duration";

// Only fold columns whose meaning and displayed value we can verify.
export const systemResources = /^CPU (\d{1,3}%) · uptime ([\w:.-]+)/;

function matches(r: Reading, column: string, raw: string) {
  const value = raw
    .trim()
    .replace(/[۰-۹]/g, (n) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(n)))
    .replace("٪", "%")
    .replace("٫", ".");
  const m = r.metric;
  if (r.tool === "get_system_resources") {
    const data = systemResources.exec(r.value);
    if (/^(cpu( load| usage)?|مصرف (cpu|پردازنده))$/i.test(column))
      return data?.[1] === value;
    if (
      /^(uptime|زمان کارکرد|آپ‌تایم|(?:زمان|مدت) روشن[ ‌]بودن( \(uptime\))?)$/i.test(
        column,
      )
    ) {
      const actual = data && parseDuration(data[2], true);
      const shown = parseDuration(value, true);
      return (
        !!actual && actual.days === shown?.days && actual.time === shown.time
      );
    }
    if (
      m?.kind === "memory" &&
      /^(ram|memory|مصرف حافظه)( used| usage)?$/i.test(column)
    )
      return (
        /^\d+(?:\.\d+)?%$/.test(value) &&
        Number(value.slice(0, -1)) ===
          Number(((m.used / m.total) * 100).toFixed(1))
      );
  }
  if (m?.kind === "sessions") {
    const label =
      r.tool === "get_ppp_active"
        ? "ppp"
        : r.tool === "get_ipsec_active_peers"
          ? "ipsec"
          : null;
    return column.toLowerCase() === label && value === String(m.count);
  }
  if (m?.kind === "routes") {
    const version =
      r.tool === "list_routes"
        ? "ipv4"
        : r.tool === "list_ipv6_routes"
          ? "ipv6"
          : null;
    return (
      !!version &&
      ["active " + version, version + " فعال"].includes(column.toLowerCase()) &&
      value === String(m.active)
    );
  }
  return false;
}

export function mirrorsCharts(
  headers: string[],
  rows: string[][],
  charts: (Reading & { source?: string })[],
) {
  if (
    headers.length < 2 ||
    !rows.length ||
    !/^(router|device|روتر|دستگاه)$/i.test(headers[0].trim())
  )
    return false;
  return rows.every(([device, ...cells]) => {
    if (!device || cells.length !== headers.length - 1) return false;
    const readings = charts.filter((r) => r.device === device.trim());
    if (
      new Set(readings.map((r) => r.source)).size !== 1 ||
      new Set(readings.map((r) => r.tool)).size !== readings.length
    )
      return false;
    return cells.every((value, i) =>
      readings.some((r) => matches(r, headers[i + 1].trim(), value)),
    );
  });
}
