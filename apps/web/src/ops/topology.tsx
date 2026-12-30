import { MessagesSquare, Network } from "lucide-react";
import { useState } from "react";
import { FieldSelect } from "@/components/ui/field-select";
import type { DeskProps } from "./desk";
import MapPanel from "../twin";
import { Button as B, useLang } from "../ui";

export function Topology({ state, mcp, target, go }: DeskProps) {
  const t = useLang(),
    servers = state.profiles.filter(
      (p) => p.adapter === "mcp" && p.devices.length,
    );
  const [id, set] = useState(mcp),
    [picked, pick] = useState("");
  const s = servers.find((p) => p.key === id) ?? servers[0];
  if (!s)
    return <B onClick={() => go("apps")}>{t("Connect MCP", "اتصال به MCP")}</B>;
  const device = s.devices.includes(picked) ? picked : s.devices[0];
  return (
    <div className="nt op-stack">
      <div className="op-controls">
        <FieldSelect
          label="MCP"
          value={s.key}
          options={servers.map((s) => [s.key, s.name])}
          onChange={(v) => {
            pick("");
            set(v);
          }}
        />
        <B onClick={() => target(s.key, device)}>
          <MessagesSquare />
          {t("Chat", "گفت‌وگو")} · {device}
        </B>
      </div>
      <div className="op-map-label">
        <Network size={17} />
        <bdi>{s.name}</bdi>
        <span>
          {t("Routers", "روترها")} · {s.devices.length}
        </span>
      </div>
      <MapPanel
        key={s.key + s.revision}
        base={"metrics/" + s.key}
        revision={s.revision}
        version={0}
        device={device}
        pick={pick}
        readonly={state.role === "viewer"}
        inspect={() => go("network")}
        fleet
      />
    </div>
  );
}
