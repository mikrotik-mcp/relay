import { expect, test } from "bun:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import {
  ListResourcesRequestSchema,
  ListResourceTemplatesRequestSchema,
  ReadResourceRequestSchema,
  SubscribeRequestSchema,
  UnsubscribeRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import {
  projectResource,
  proxySnapshot,
  recording,
  topics,
  templates,
} from "../../packages/core/live-resources";
import { resourceWatch } from "../../packages/core/resource-watch";

const base = {
  timestamp: "2026-01-01T10:00:00Z",
  revision: 2,
  dropped: 1,
  subscribed: true,
  events: [],
};
test("MCP subscriptions discover resources, hold the timeline, coalesce notifications and release samplers", async () => {
  const client = new Client({ name: "relay", version: "1" });
  const server = new Server(
    { name: "fixture", version: "1" },
    { capabilities: { resources: { subscribe: true } } },
  );
  const [a, b] = InMemoryTransport.createLinkedPair();
  const prefix = "mikrotik://live/",
    timeline = prefix + "timeline",
    interfaces = prefix + "interfaces/west%202";
  const active = new Set<string>();
  const resources = topics
    .filter((k) => !Object.hasOwn(templates, k))
    .map((name) => ({ name, uri: prefix + name }));
  server.setRequestHandler(ListResourcesRequestSchema, async (r) =>
    r.params?.cursor
      ? { resources: resources.slice(1) }
      : {
          resources: [resources[0], { name: "other", uri: "file:///other" }],
          nextCursor: "next",
        },
  );
  server.setRequestHandler(ListResourceTemplatesRequestSchema, async () => ({
    resourceTemplates: Object.entries(templates).map(([name, key]) => ({
      name,
      uriTemplate: prefix + name + "/{" + key + "}",
    })),
  }));
  server.setRequestHandler(SubscribeRequestSchema, async ({ params }) => {
    active.add(params.uri);
    return {};
  });
  server.setRequestHandler(UnsubscribeRequestSchema, async ({ params }) => {
    active.delete(params.uri);
    return {};
  });
  server.setRequestHandler(
    ReadResourceRequestSchema,
    async ({ params: { uri } }) => {
      if (!active.has(uri)) throw Error();
      return {
        contents: [
          {
            uri,
            text: JSON.stringify(
              uri === prefix + "devices"
                ? { timestamp: base.timestamp, devices: [{ name: "west 2" }] }
                : uri === interfaces
                  ? { ...base, device: "west 2", state: "waiting" }
                  : base,
            ),
          },
        ],
      };
    },
  );
  await server.connect(b);
  try {
    await client.connect(a);
    const watch = await resourceWatch(
      client,
      ["west 2"],
      false,
      new AbortController().signal,
    );
    expect(watch.supported).toEqual(topics.slice());
    await watch.select("timeline");
    expect((await watch.next())?.topic).toBe("timeline");
    expect(await watch.next()).toBeUndefined();
    await expect(watch.select("device", "east")).rejects.toThrow("scope");
    await expect(watch.select("module", "../other")).rejects.toThrow("key");
    await expect(watch.select("logs", "unexpected")).rejects.toThrow("key");
    await watch.select("interfaces", "west 2");
    expect([...active]).toEqual([timeline, interfaces]);
    expect((await watch.next())?.data.state).toBe("waiting");
    for (const uri of [timeline, timeline, prefix + "logs"])
      await server.sendResourceUpdated({ uri });
    expect((await watch.next())?.topic).toBe("timeline");
    expect(await watch.next()).toBeUndefined();
    await watch.select("tool", "list_interfaces");
    expect([...active]).toEqual([timeline, prefix + "tool/list_interfaces"]);
    await watch.select("timeline");
    expect((await watch.next())?.topic).toBe("timeline");
    await watch.select("devices");
    expect((await watch.next())?.data.devices?.[0].device).toBe("west 2");
    await watch.close();
    expect(active.size).toBe(0);
  } finally {
    await client.close();
    await server.close();
  }
});

test("restricted snapshots strip endpoint details, other devices and hidden incident references", () => {
  const data = projectResource(
    {
      ...base,
      devices: [
        { name: "west", transport: "rest+ssh", host: "secret" },
        { name: "east" },
      ],
      sessions: [{ device: "east", active: true }],
      events: [
        {
          sequence: 1,
          at: 1,
          kind: "tool",
          tool: "write",
          device: "east",
          ok: true,
          risk: "WRITE",
        },
        {
          sequence: 2,
          at: 2,
          device: "west",
          kind: "link",
          name: "<ovpn-secret>",
          state: "down",
          args: "secret",
        },
        { sequence: 3, at: 3, kind: "config" },
      ],
      incidents: [
        {
          signal: "link",
          name: "<ovpn-secret>",
          device: "west",
          openedBy: 2,
          closedBy: 3,
          durationMs: 1,
          precedingChange: { sequence: 1, elapsedMs: 1, tool: "write" },
        },
      ],
    },
    ["west"],
    false,
  );
  expect(data.events).toHaveLength(1);
  expect(data.sessions).toEqual([]);
  expect(data.devices?.[0]?.device).toBe("west");
  expect(data.incidents).toEqual([
    { signal: "link", openedBy: 2, device: "west", name: "—" },
  ]);
  expect(JSON.stringify(data)).not.toMatch(/secret|east/);
  expect(recording.parse(data)).not.toHaveProperty("devices");
  expect(() =>
    projectResource({ ...base, device: "west" }, ["east"], false, "east"),
  ).toThrow("device");
  expect(() =>
    recording.parse({ ...base, events: Array(41).fill(data.events[0]) }),
  ).toThrow();
});

test("a missing first rate, zero and large decimal proxy counters remain distinct", () => {
  const data = projectResource(
    {
      ...base,
      device: "west",
      interfaces: [
        {
          name: "ether1",
          running: true,
          disabled: false,
          txBps: null,
          rxBps: 0,
        },
      ],
    },
    ["west"],
    true,
    "west",
  );
  expect(data.interfaces?.[0]).toMatchObject({ rxBps: 0, txBps: null });
  const rule = {
    id: "*A",
    matched: false,
    bytes: "18446744073709551615",
    protocol: "tcp",
    disabled: false,
    invalid: false,
    passthrough: false,
  };
  const result = proxySnapshot.parse({
    routerUptimeSeconds: 1,
    srcAddress: "private",
    rules: [
      { ...rule, srcAddress: "private" },
      { ...rule, matched: true, bytes: "0" },
    ],
  });
  expect(result.rules[0]).toEqual(rule);
  expect(result.rules[1].bytes).toBe("0");
  expect(JSON.stringify(result)).not.toContain("private");
});
