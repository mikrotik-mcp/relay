import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { origin, signIn } from "./local-account";

const server = new McpServer({ name: "relay-portal", version: "1.0.0" });
let cookie = "";
async function read(path: string) {
  const request = () =>
    fetch(origin + "/api/" + path, { headers: { cookie }, redirect: "error" });
  if (!cookie) cookie = await signIn();
  let response = await request();
  if (response.status === 401) {
    cookie = await signIn();
    response = await request();
  }
  if (!response.ok) throw Error("Portal unavailable");
  return response.json();
}

server.registerTool(
  "relay_resources",
  {
    description:
      "Return the latest saved CPU and memory observations in the local Relay portal. Router numbers are per response. Never polls routers.",
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  async () => {
    const { profiles } = await read("state");
    const snapshots = [];
    for (const profile of profiles) {
      if (profile.adapter !== "mcp" || profile.key === "lab") continue;
      const readings = await read(
        "devices/" + encodeURIComponent(profile.key) + "/readings",
      );
      for (const device of profile.devices) {
        const row = readings.find(
          (r: { device: string; tool: string }) =>
            r.device === device && r.tool === "get_system_resources",
        );
        const memory = row?.metric;
        const cpu = Number(row?.value?.match(/CPU (\d+)%/)?.[1]);
        snapshots.push({
          router: snapshots.length + 1,
          observedAt:
            row && Number.isFinite(Date.parse(row.at))
              ? new Date(row.at).toISOString()
              : null,
          cpuPercent: cpu >= 0 && cpu <= 100 ? cpu : null,
          memoryPercent:
            memory?.kind === "memory" &&
            memory.total > 0 &&
            memory.used >= 0 &&
            memory.used <= memory.total
              ? Math.round((memory.used * 1000) / memory.total) / 10
              : null,
        });
      }
    }
    return { content: [{ type: "text", text: JSON.stringify(snapshots) }] };
  },
);
await server.connect(new StdioServerTransport());
