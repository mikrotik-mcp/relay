import { ToolNotice } from "./visuals";
import { Router } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { FieldSelect } from "@/components/ui/field-select";
import { api, Button as B, useLang, type State } from "../ui";
import type { DeskProps } from "./desk";
import {
  units,
  frameTime,
  type Sample,
  type Measure,
} from "../../../../packages/core/history";
export type Frame = { device: string; frames: Sample[]; older: boolean };
type Server = State["profiles"][number];
export function metric(s: Sample | undefined, k: Measure) {
  const v = s?.values[k];
  return v === undefined
    ? "—"
    : v.toLocaleString("en", { maximumFractionDigits: 1 }) + " " + units[k];
}
export function stamp(s?: Sample) {
  return s ? new Date(frameTime(s)).toLocaleString() : "—";
}
export function Fleet({
  state,
  mcp,
  device,
  children,
  single = false,
  interval = 0,
  hours = 24,
}: {
  children: (server: Server, data: Frame[], reload: () => void) => ReactNode;
  single?: boolean;
  interval?: number;
  hours?: number;
} & Pick<DeskProps, "state" | "mcp" | "device">) {
  const servers = state.profiles.filter((p) => p.adapter === "mcp");
  const [key, set] = useState(mcp),
    [start, page] = useState(
      single && device
        ? Math.max(
            0,
            servers.find((p) => p.key === mcp)?.devices.indexOf(device) ?? 0,
          )
        : 0,
    );
  const server = servers.find((p) => p.key === key) ?? servers[0];
  const t = useLang();
  if (!server)
    return (
      <ToolNotice
        icon={Router}
        title={t(
          "Connect a router in Apps first.",
          "ابتدا در برنامه‌ها یک روتر وصل کنید.",
        )}
      >
        <a href="/apps">{t("Open Apps", "باز کردن برنامه‌ها")}</a>
      </ToolNotice>
    );
  const limit = single ? 1 : 8,
    devices = server.devices.slice(start, start + limit);
  return (
    <>
      <div className="op-controls">
        <div className="op-scope">
          <small>MCP</small>
          <FieldSelect
            label="MCP"
            options={servers.map((s) => [s.key, s.name])}
            value={server.key}
            onChange={(v) => {
              page(0);
              set(v);
            }}
          />
        </div>
        <div className="op-scope">
          <small>{t("Routers", "روترها")}</small>
          <FieldSelect
            label={t("Routers", "روترها")}
            value={String(start)}
            options={server.devices.flatMap((d, i) =>
              i % limit
                ? []
                : [
                    [
                      String(i),
                      single
                        ? d
                        : server.devices.slice(i, i + limit).join(" · "),
                    ] as [string, string],
                  ],
            )}
            onChange={(v) => page(Number(v))}
          />
        </div>
      </div>
      <Load
        key={JSON.stringify([server.key, server.revision, devices, hours])}
        {...{ server, devices, interval, hours, children }}
      />
    </>
  );
}
function Load({
  server,
  devices,
  interval,
  hours,
  children,
}: {
  server: Server;
  devices: string[];
  interval: number;
  hours: number;
  children: (s: Server, d: Frame[], reload: () => void) => ReactNode;
}) {
  const t = useLang(),
    [rows, show] = useState<Frame[]>(),
    [failed, error] = useState(false),
    [count, retry] = useState(0);
  useEffect(() => {
    let stale = false,
      timer: ReturnType<typeof setTimeout>;
    async function read() {
      try {
        const result = await api("ops/frames", {
          key: server.key,
          revision: server.revision,
          devices,
          hours,
        });
        if (!stale) {
          show(result);
          error(false);
        }
      } catch {
        if (!stale) error(true);
      } finally {
        if (interval && !stale) timer = setTimeout(read, interval);
      }
    }
    void read();
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [count, interval]);
  const reload = () => retry((i) => i + 1);
  return (
    <>
      {failed && (
        <B variant="outline" onClick={reload}>
          {t("Refresh failed · retry", "خطا در دریافت · تلاش دوباره")}
        </B>
      )}
      {rows
        ? children(server, rows, reload)
        : !failed && <p>{t("Loading…", "در حال دریافت…")}</p>}
    </>
  );
}
