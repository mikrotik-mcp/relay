import { serverSettings } from "./server-settings";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { z } from "zod";
import { launchSpec, type Profile } from "./contracts";
import { bearer } from "./oauth";
import { transport } from "./security";

// A web admin can select an approved launch, never run arbitrary commands in Relay.
export function launchOptions(
  launch: NonNullable<Profile["launch"]>,
  secret: string,
  launches: z.infer<typeof launchSpec>[],
) {
  const match = launches.find(
    (x) =>
      x.command === launch.command &&
      x.cwd === launch.cwd &&
      JSON.stringify(x.args) === JSON.stringify(launch.args) &&
      launch.variables.every((k) => x.variables.includes(k)) &&
      launch.passthrough.every((k) => x.passthrough.includes(k)),
  );
  if (!match) throw Error("unapproved launch");
  const values = z
    .record(z.string(), z.string())
    .parse(JSON.parse(secret || "{}"));
  if (
    Object.keys(values).length !== launch.variables.length ||
    launch.variables.some((k) => !Object.hasOwn(values, k))
  )
    throw Error("environment");
  const env = { ...values };
  for (const name of launch.passthrough) {
    const value = process.env[name];
    if (value === undefined || Object.hasOwn(env, name))
      throw Error("passthrough");
    env[name] = value;
  }
  return {
    command: launch.command,
    args: launch.args,
    cwd: launch.cwd || undefined,
    env,
    stderr: "ignore" as const,
  };
}

export async function mcpChannel(p: Profile, signal: AbortSignal) {
  if (p.adapter !== "mcp") throw Error("mcp");
  if (p.launch)
    return new StdioClientTransport(
      launchOptions(
        p.launch,
        p.secret,
        (await serverSettings()).settings.launches,
      ),
    );
  const secret = await bearer(p, signal);
  return new StreamableHTTPClientTransport(new URL(p.url), {
    fetch: transport(p),
    requestInit: {
      headers: secret ? { Authorization: "Bearer " + secret } : {},
    },
  });
}

export async function toolCatalog(client: Client, signal: AbortSignal) {
  const catalog = new Map<string, Record<string, unknown>>(),
    cursors = new Set<string>();
  if (!client.getServerCapabilities()?.tools) return catalog;
  let cursor: string | undefined;
  do {
    const page = await client.listTools({ cursor }, { signal, timeout: 10000 });
    for (const t of page.tools) catalog.set(t.name, t.inputSchema);
    cursor = page.nextCursor;
    if (cursor && (cursors.has(cursor) || cursors.size > 64))
      throw Error("pagination");
    if (cursor) cursors.add(cursor);
  } while (cursor);
  return catalog;
}

export async function inspectApp(p: Profile, metadataOnly = false) {
  const start = Date.now(),
    signal = AbortSignal.timeout(15000);
  const client = new Client({ name: "relay", version: "1.0" });
  const channel = await mcpChannel(p, signal);
  try {
    await client.connect(channel, { signal, timeout: 10000 });
    const info = client.getServerVersion();
    const tools = metadataOnly
      ? []
      : [...(await toolCatalog(client, signal)).keys()];
    return {
      name: info?.name,
      version: info?.version,
      icons: info?.icons,
      tools,
      ms: Date.now() - start,
    };
  } finally {
    if (channel instanceof StreamableHTTPClientTransport && channel.sessionId)
      await channel.terminateSession().catch(() => {});
    await client.close();
  }
}
