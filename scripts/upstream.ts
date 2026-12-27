import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import assert from "node:assert/strict";
import { resolve } from "node:path";
const path = resolve(process.argv[2]);
const client = new Client({ name: "relay-check", version: "1.0" });
const t = new StdioClientTransport({
  command: "docker",
  args: [
    "run",
    "--rm",
    "-i",
    "--network",
    "none",
    "--read-only",
    "--tmpfs",
    "/tmp",
    "-e",
    "HOME=/tmp",
    "-e",
    "MIKROTIK_HOST=192.0.2.1",
    "-e",
    "MIKROTIK_USER=fixture",
    "-e",
    "MIKROTIK_PASSWORD=synthetic",
    "-v",
    path + ":/check:ro",
    "oven/bun:1.5.0",
    "bun",
    "/check/node_modules/@usex/mikrotik-mcp/dist/cli.js",
  ],
});
try {
  await client.connect(t, { timeout: 15000 });
  const version = client.getServerVersion();
  const tools = await client.listTools();
  console.log(version, tools.tools.length);
  assert.equal(version?.version, "7.21.2");
  assert(
    tools.tools.some(
      (x) => x.name === "get_system_resources" || x.name === "describe_tool",
    ),
  );
} finally {
  await client.close();
}
