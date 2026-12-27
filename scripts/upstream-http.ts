import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import assert from "node:assert/strict";
import { resolve } from "node:path";
if (process.argv[2] !== "--probe") {
  const pkg = resolve(process.argv[2]);
  const test = Bun.spawn(
    [
      "docker",
      "run",
      "--rm",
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
      "-e",
      "MIKROTIK_MCP__TRANSPORT=streamable-http",
      "-e",
      "MIKROTIK_MCP__HOST=127.0.0.1",
      "-v",
      pkg + ":/check:ro",
      "-v",
      resolve("node_modules") + ":/deps/node_modules:ro",
      "-v",
      import.meta.path + ":/deps/test.ts:ro",
      "oven/bun:1.5.0",
      "bun",
      "/deps/test.ts",
      "--probe",
    ],
    { stdout: "inherit", stderr: "inherit" },
  );
  process.exit(await test.exited);
}
const server = Bun.spawn(
  ["bun", "/check/node_modules/@usex/mikrotik-mcp/dist/cli.js", "serve"],
  { stderr: "inherit", stdout: "ignore" },
);
const client = new Client({ name: "relay-check", version: "1" });
const url = "http://127.0.0.1:8000";
try {
  for (let i = 0; i < 60; i++) {
    if (
      await fetch(url + "/health")
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
    await Bun.sleep(200);
  }
  const transport = new StreamableHTTPClientTransport(new URL(url + "/mcp"));
  await client.connect(transport, { timeout: 10000 });
  assert.equal(client.getServerVersion()?.version, "7.21.2");
  const { tools } = await client.listTools();
  assert(tools.some((t) => t.name === "describe_tool"));
  if (client.getServerCapabilities()?.resources?.subscribe) {
    const { resources } = await client.listResources();
    for (const uri of [
      "mikrotik://live/devices",
      "mikrotik://live/status",
      "mikrotik://live/safe-mode",
    ]) {
      assert(resources.some((r) => r.uri === uri));
      await client.subscribeResource({ uri });
      await client.unsubscribeResource({ uri });
    }
    console.log("Three resource subscriptions passed");
  }
  const targets = [
    "get_system_resources",
    "set_system_identity",
    "safe_mode_status",
    "begin_transaction",
    "list_schedules",
    "enable_safe_mode",
    "commit_safe_mode",
    "rollback_safe_mode",
    "add_transaction_step",
    "verify_transaction",
    "commit_transaction",
    "abort_transaction",
    "get_transaction_status",
    "add_schedule",
    "run_schedule_now",
    "remove_schedule",
    "memory_find_similar_incidents",
    "memory_get_evidence",
  ];
  for (const name of targets) {
    const result = await client.callTool({
      name: "describe_tool",
      arguments: { name },
    });
    assert(!result.isError);
    const content = result.content as { text: string }[];
    const section = content
      .find((x) => x.text.includes("JSON schema:"))
      ?.text.split("JSON schema:\n")[1]
      ?.split("\n\n")[0];
    assert(section, name);
    const schema = JSON.parse(section);
    assert.equal(schema.type, "object");
    console.log(
      name,
      Object.keys(schema.properties).join(","),
      schema.required?.join(","),
    );
  }
  console.log(
    "HTTP initialization, catalog and",
    targets.length,
    "schema checks passed",
  );
  await transport.terminateSession();
} finally {
  await client.close();
  server.kill();
}
