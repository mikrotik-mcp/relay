import { ScrollArea } from "@/components/ui/scroll-area";
import { useEffect, useRef, useState } from "react";
import type { Mention } from "../../../../packages/core/contracts";
import type { Series } from "../history";
import { api, useLang } from "../ui";

type Snapshot = { device: string; key: string; series?: Series };

export function CallMonitor({
  groups,
  report,
  fa,
}: {
  groups: Mention[];
  report?: (text: string) => boolean;
  fa: boolean;
}) {
  const t = useLang();
  const [cards, show] = useState<Snapshot[]>([]);
  const speak = useRef(report);
  speak.current = report;
  useEffect(() => {
    let closed = false,
      timer: ReturnType<typeof setTimeout>;
    const sent = new Map<string, string>();
    async function refresh() {
      const cards = await Promise.all(
        groups.flatMap(({ mcp, revision, devices }) =>
          devices.map(async (device) => {
            const key = mcp + "/" + device;
            const query = new URLSearchParams({
              device,
              revision,
              hours: "24",
              field: "cpu",
            });
            const series: Series | undefined = await api(
              "metrics/" + mcp + "/series?" + query,
            ).catch(() => undefined);
            return { device, key, series };
          }),
        ),
      );
      if (closed) return;
      show(cards);
      const lines: string[] = [];
      const next = new Map<string, string>();
      for (const { key, device, series } of cards) {
        const s = series?.latest;
        if (
          !s ||
          sent.get(key) === s.id ||
          Date.now() - s.at > 300000 ||
          s.values.cpu == null
        )
          continue;
        const memory = s.values.memory;
        const line = fa
          ? device +
            "، پردازنده " +
            s.values.cpu +
            " درصد" +
            (memory == null ? "" : "، حافظه " + Math.round(memory) + " درصد")
          : device +
            ", CPU " +
            s.values.cpu +
            " percent" +
            (memory == null
              ? ""
              : ", memory " + Math.round(memory) + " percent");
        if (lines.join(". ").length + line.length > 440) break;
        lines.push(line);
        next.set(key, s.id);
      }
      if (lines.length && speak.current?.(lines.join(". ")))
        next.forEach((v, k) => sent.set(k, v));
      timer = setTimeout(refresh, 30000);
    }
    void refresh();
    return () => {
      closed = true;
      clearTimeout(timer);
    };
  }, [groups, fa]);
  return (
    <ScrollArea className="call-monitor">
      {cards.map(({ device, key, series }) => {
        const s = series?.latest;
        const cpu = s?.values.cpu;
        const points = series?.points.slice(-24) ?? [];
        return (
          <div key={key} dir="ltr">
            <bdi>{device}</bdi>
            {s && cpu != null ? (
              <>
                <span>CPU {cpu}%</span>
                <svg
                  viewBox="0 0 96 24"
                  preserveAspectRatio="none"
                  role="img"
                  aria-label={t(
                    "Recent CPU samples · 24h",
                    "نمونه‌های اخیر پردازنده در ۲۴ ساعت",
                  )}
                >
                  {points.map((p, i) => {
                    const x = (96 * (i + 0.5)) / points.length;
                    return (
                      <path
                        key={i}
                        d={`M${x},24 V${23 - p.mean * 0.22}`}
                        stroke="currentColor"
                        strokeWidth={Math.min(7, 68 / points.length)}
                        opacity={0.45 + (0.55 * (i + 1)) / points.length}
                      >
                        <title>
                          {new Date(p.at).toLocaleString()} ·{" "}
                          {p.mean.toFixed(1)}%
                        </title>
                      </path>
                    );
                  })}
                </svg>
                <time title={new Date(s.at).toLocaleString()}>
                  {new Date(s.at).toLocaleTimeString()}
                </time>
              </>
            ) : (
              <span>
                {series
                  ? t("No CPU sample", "بدون نمونهٔ پردازنده")
                  : t("History unavailable", "سابقه در دسترس نیست")}
              </span>
            )}
          </div>
        );
      })}
    </ScrollArea>
  );
}
