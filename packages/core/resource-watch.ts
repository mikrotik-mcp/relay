import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { ResourceUpdatedNotificationSchema } from "@modelcontextprotocol/sdk/types.js";
import {
  projectResource,
  templates,
  topics,
  type Topic,
} from "./live-resources";

const prefix = "mikrotik://live/";
export async function resourceWatch(
  client: Client,
  devices: string[],
  global: boolean,
  signal: AbortSignal,
) {
  if (!client.getServerCapabilities()?.resources?.subscribe)
    throw Error("unsupported");
  const opts = { signal, timeout: 15000 };
  const advertised = new Set<string>();
  for (const template of [false, true]) {
    let cursor: string | undefined;
    const seen = new Set<string>();
    do {
      if (template) {
        const result = await client
          .listResourceTemplates({ cursor }, opts)
          .catch(() => null);
        if (!result) break;
        result.resourceTemplates.forEach((t) => advertised.add(t.uriTemplate));
        cursor = result.nextCursor;
      } else {
        const result = await client.listResources({ cursor }, opts);
        result.resources.forEach((r) => advertised.add(r.uri));
        cursor = result.nextCursor;
      }
      if (cursor) {
        if (seen.has(cursor) || seen.size >= 32) throw Error("pagination");
        seen.add(cursor);
      }
    } while (cursor);
  }
  const supported = topics.filter((topic) =>
    advertised.has(
      prefix +
        topic +
        (Object.hasOwn(templates, topic)
          ? "/{" + templates[topic as keyof typeof templates] + "}"
          : ""),
    ),
  );
  if (!supported.length) throw Error("unsupported");
  const active = new Map<string, { topic: Topic; target?: string }>();
  const dirty = new Set<string>();
  client.setNotificationHandler(ResourceUpdatedNotificationSchema, (n) => {
    if (active.has(n.params.uri)) dirty.add(n.params.uri);
  });
  async function remove(uri: string) {
    await client.unsubscribeResource({ uri }, { timeout: 5000 });
    active.delete(uri);
    dirty.delete(uri);
  }
  async function select(topic: Topic, key?: string) {
    if (!supported.includes(topic)) throw Error("topic");
    const scoped = topic === "device" || topic === "interfaces";
    if (
      scoped &&
      (!key || key === "." || key === ".." || !devices.includes(key))
    )
      throw Error("scope");
    if (topic === "tool" || topic === "module") {
      if (!key || !/^[\w-]{1,128}$/.test(key)) throw Error("key");
    } else if (!scoped && key !== undefined) throw Error("key");
    const uri = prefix + topic + (key ? "/" + encodeURIComponent(key) : "");
    // Preserve the timeline's sequence and incident history as the detail view changes.
    for (const old of active.keys())
      if (old !== prefix + "timeline" && old !== uri) await remove(old);
    if (!active.has(uri)) {
      await client.subscribeResource({ uri }, opts);
      active.set(uri, { topic, target: scoped ? key : undefined });
    }
    dirty.add(uri);
  }
  return {
    supported,
    select,
    async next() {
      const uri = dirty.values().next().value;
      if (!uri) return;
      dirty.delete(uri);
      const item = active.get(uri)!;
      const { contents } = await client.readResource({ uri }, opts);
      const part = contents.find((r) => r.uri === uri);
      if (
        !part ||
        !("text" in part) ||
        typeof part.text !== "string" ||
        part.text.length > 1_000_000
      )
        throw Error("snapshot");
      const raw = JSON.parse(part.text);
      if (!raw || typeof raw !== "object" || Array.isArray(raw))
        throw Error("snapshot");
      // Older MCP versions expose snapshots without a revision or a history window.
      const legacy =
        ["devices", "safe-mode", "status"].includes(item.topic) &&
        !("revision" in raw);
      const data = projectResource(
        legacy
          ? { revision: 0, dropped: 0, events: [], subscribed: true, ...raw }
          : raw,
        devices,
        global,
        item.target,
      );
      return { topic: item.topic, data };
    },
    refresh() {
      for (const uri of active.keys()) dirty.add(uri);
    },
    async close() {
      await Promise.allSettled([...active.keys()].map(remove));
      client.removeNotificationHandler("notifications/resources/updated");
    },
  };
}
