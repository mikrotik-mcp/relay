import { openVpnUsage, vpnSnapshot, vpnSessions, type VpnSnapshot } from "./openvpn";
import { sampleTools } from "./history";
import { confirmedInventory, inspectLinks } from "./interface-status";
import { resourceWatch } from "./resource-watch";
import { proxySnapshot } from "./live-resources";
import { decode } from "@toon-format/toon";
import {
  describeMetric,
  interfaces,
  memory,
  parseMetric,
  readTraffic,
  TrafficUnavailable,
  type Metric,
} from "./telemetry";
import { mcpChannel, toolCatalog } from "./mcp-client";
import {
  ErrorCode,
  McpError,
  ResourceUpdatedNotificationSchema,
  ToolListChangedNotificationSchema,
  ElicitRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { checkNotRun } from "./review";
import { createHash } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import {
  StreamableHTTPClientTransport,
  StreamableHTTPError,
} from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import Ajv from "ajv";
import { type Profile, reads, identityName } from "./contracts";
import { clean } from "./security";
import { uid } from "../db";
import { z } from "zod";
const ajv = new Ajv({
  strict: false,
  validateFormats: false,
  addUsedSchema: false,
});
const shape = z
  .object({
    type: z.literal("object"),
    properties: z.record(z.string(), z.unknown()).default({}),
  })
  .loose();
export function extract(s: string) {
  const sections = s.split("JSON schema:\n");
  if (sections.length !== 2 || s.length > 64000) throw Error("schema");
  return shape.parse(JSON.parse(sections[1].split("\n\n")[0]));
}
const write = "set_system_identity";

// Existing RouterOS names are display data. New names still require identityName.
export function readIdentity(raw: string, structured?: unknown) {
  const name =
    structured ?? raw.match(/^[ \t]*name:[ \t]*([^\r\n]+?)[ \t]*$/m)?.[1];
  return z
    .string()
    .min(1)
    .max(63)
    .regex(/^[\p{L}\p{M}\p{N}_. '’()-]+$/u)
    .refine((v) => v.trim().length > 0 && clean(v) === v)
    .parse(name);
}
export const controlled = [
  "enable_safe_mode",
  "commit_safe_mode",
  "rollback_safe_mode",
  "begin_transaction",
  "add_transaction_step",
  "verify_transaction",
  "commit_transaction",
  "abort_transaction",
  "get_transaction_status",
  "add_schedule",
  "list_schedules",
  "run_schedule_now",
  "remove_schedule",
  "memory_find_similar_incidents",
  "memory_get_evidence",
] as const;
const memoryTools = [
  "memory_get_scope",
  "memory_review",
  "memory_remember",
] as const;
export type Controlled = (typeof controlled)[number];
type Args = Record<string, unknown>;
function validate(schema: Args, args: Args) {
  const { properties } = shape.parse(schema);
  if (
    !Object.keys(args).every((k) => Object.hasOwn(properties, k)) ||
    !ajv.validate(schema, args)
  )
    throw Error("schema");
}
export function temporaryReadError(e: unknown) {
  return (
    (e instanceof McpError && e.code === ErrorCode.RequestTimeout) ||
    (e instanceof StreamableHTTPError &&
      [408, 502, 503, 504].includes(e.code ?? 0)) ||
    (e instanceof Error &&
      "code" in e &&
      ["ETIMEDOUT", "ECONNRESET"].includes(String(e.code)))
  );
}

// Retry only a failed HTTP handshake or inventory read, before any device call.
export async function connectForRead(p: Profile, signal: AbortSignal, progress?: (value: number) => void) {
  try {
    return await connect(p, signal, progress);
  } catch (e) {
    if (p.launch || signal.aborted) throw e;
    if (temporaryReadError(e))
      return connect(p, signal, progress);
    throw e;
  }
}
export async function connect(
  p: Profile,
  signal: AbortSignal,
  progress?: (value: number) => void,
) {
  const current = await openSession(p, signal, progress);
  return {
    ...current,
    observe: async (...args: Parameters<typeof current.observe>) => {
      try {
        return await current.observe(...args);
      } catch (e) {
        if (!(
          e instanceof StreamableHTTPError &&
          e.code === 404 &&
          current.sessionId()
        ))
          throw e;
        const refreshed = await openSession(p, signal, progress);
        try {
          return await refreshed.observe(...args);
        } finally {
          await refreshed.close();
        }
      }
    },
  };
}
export async function openSession(
  p: Profile,
  signal: AbortSignal,
  progress?: (value: number) => void,
  confirmation?: { device: string; ask: () => Promise<boolean> },
) {
  if (p.adapter !== "mcp") throw Error("mcp");
  const client = new Client(
    { name: "relay", version: "1.0" },
    { capabilities: confirmation ? { elicitation: { form: {} } } : {} },
  );
  let dispatching = false,
    asked = false;
  if (confirmation)
    client.setRequestHandler(ElicitRequestSchema, async ({ params }) => {
      if (
        !dispatching ||
        asked ||
        params.mode === "url" ||
        !params.message.includes("(set_system_identity)") ||
        !params.message.endsWith('on device "' + confirmation.device + '"?') ||
        Object.keys(params.requestedSchema.properties).join() !== "approved" ||
        params.requestedSchema.properties.approved?.type !== "boolean"
      )
        return { action: "decline" as const };
      asked = true;
      return (await confirmation.ask())
        ? { action: "accept" as const, content: { approved: true } }
        : { action: "decline" as const };
    });
  let invalid = false;
  client.setNotificationHandler(ToolListChangedNotificationSchema, () => {
    invalid = true;
  });
  const remote = await mcpChannel(p, signal);
  const http =
    remote instanceof StreamableHTTPClientTransport ? remote : undefined;
  const close = async () => {
    if (http?.sessionId) await http.terminateSession().catch(() => {});
    await client.close();
  };
  try {
    await client.connect(remote, { timeout: 30000, signal });
    const catalog = await toolCatalog(client, signal, 30000);
    const listed = new Set(catalog.keys());
    async function call(name: string, args: Args) {
      if (invalid) throw Error("stale");
      validate(catalog.get(name)!, args);
      const operation = name === "invoke_tool" ? args.name : name;
      const r = await client.callTool({ name, arguments: args }, undefined, {
        signal,
        timeout:
          dispatching ||
          operation === "analyze_ovpn_usage" ||
          ["config_check_drift", "diff_config_snapshots"].includes(
            String(operation),
          )
            ? 70000
            : sampleTools.some((tool) => tool === operation)
              ? 45000
              : [
                    "get_access_scope",
                    "list_mikrotik_devices",
                    "describe_tool",
                  ].includes(String(operation))
                ? 30000
                : 15000,
        onprogress: (x) => progress?.(x.progress),
      });
      const text = z
        .array(z.object({ type: z.string(), text: z.string().optional() }))
        .parse(r.content)
        .map((x) => x.text ?? "")
        .join("\n");
      checkNotRun(text);
      if (
        operation === "monitor_interface_traffic" &&
        /^(?:Error: )?Failed to connect to MikroTik device [^\r\n]*(?:timed? ?out|ECONNRESET|ETIMEDOUT|connection reset|socket hang up)/i.test(
          text,
        )
      )
        throw new TrafficUnavailable();
      if (
        r.isError ||
        /^(?:denied|access denied|error|failed|unsupported|permission denied)/im.test(
          text,
        )
      )
        throw Error("denied");
      return {
        text,
        structured: r.structuredContent,
        call: text.match(/Tool call ID: ([\w-]+)/)?.[1],
      };
    }
    async function resolve(name: string) {
      if (
        ![
          ...reads,
          ...controlled,
          "list_firewall_connections",
          "list_ipv6_firewall_connections",
          "get_web_proxy",
          "monitor_ethernet_interface",
          "list_containers",
          ...memoryTools,
          write,
          "get_access_scope",
          "list_mikrotik_devices",
        ].includes(name)
      )
        throw Error("denied");
      if (!catalog.has(name)) {
        // The gateway accepts exact read names directly. Discovery is still
        // required for the separate controlled-operation path.
        if (
          !reads.some((read) => read === name) &&
          name !== "list_mikrotik_devices" &&
          name !== "get_access_scope"
        )
          await call("find_tools", { query: name });
        const result = await call("describe_tool", { name });
        catalog.set(
          name,
          z.object({ inputSchema: shape }).safeParse(result.structured).data
            ?.inputSchema ?? extract(result.text),
        );
      }
      return shape.parse(catalog.get(name));
    }
    async function invoke(name: string, args: Args) {
      validate(await resolve(name), args);
      return listed.has(name)
        ? call(name, args)
        : call("invoke_tool", { name, arguments: args });
    }
    const access = (await invoke("get_access_scope", { denials: 0 })).text;
    const allowed = access.match(/^\s*devices\s*:\s*(.+)$/m)?.[1];
    const denied =
      access.match(/^\s*denied devs\s*:\s*(.+)$/m)?.[1].split(/, */) ?? [];
    const inventory = await invoke("list_mikrotik_devices", {});
    const names = Array.from(
      inventory.text.matchAll(/^• ([\w. -]{1,63})(?: \(default\))?:/gm),
      (x) => x[1],
    );
    const devices = p.devices.filter(
      (d) =>
        names.includes(d) &&
        !denied.includes(d) &&
        (access.includes("ACCESS SCOPE: not enforced.") ||
          allowed === "(all configured)" ||
          allowed?.split(/, */).includes(d)),
    );
    const version = client.getServerVersion()?.version;
    async function plan(
      name: string,
      device: string,
      identity?: string,
      ports?: string[],
    ) {
      if (!devices.includes(device)) throw Error("scope");
      const schema = await resolve(name);
      const args: Args = {};
      if ("device" in schema.properties) args.device = device;
      else if (names.length !== 1 || names[0] !== device) throw Error("scope");
      if (name === "analyze_ovpn_usage") {
        for (const [field, enabled] of Object.entries({
          include_sessions: false,
          enrich_ip_geo: false,
          include_daily_breakdown: true,
        }))
          if (field in schema.properties) args[field] = enabled;
      }
      if (name === "monitor_interface_traffic") {
        args.interfaces = ports;
        if ("once" in schema.properties) args.once = true;
      }
      if (name === "monitor_ethernet_interface") args.name = identity;
      if (
        (name === "list_routes" || name === "list_interfaces" || name === "list_containers") &&
        "terse" in schema.properties
      )
        args.terse = true;
      if (name === "list_interfaces" && "show_ids" in schema.properties)
        args.show_ids = true;
      if (name === "list_wireguard_peers" && "key_free" in schema.properties)
        args.key_free = true;
      if (name === "config_check_drift") {
        args.include_logs = false;
        args.max_output_lines = 50;
      }
      if (name === "diff_config_snapshots") {
        args.from = "latest";
        args.to = "live";
        args.max_output_lines = 50;
      }
      if (name === "list_config_snapshots" && "limit" in schema.properties)
        args.limit = 5;
      if (name === write) args.name = identityName.parse(identity);
      if ("reason" in schema.properties)
        args.reason = "Relay reviewed " + name + " for " + device;
      validate(schema, args);
      return {
        device,
        tool: name,
        args,
        schema: createHash("sha256")
          .update(
            JSON.stringify([
              version,
              schema,
              p.revision,
              access.split("Tool call ID:")[0].trim(),
            ]),
          )
          .digest("hex"),
      };
    }
    async function observe(
      name: string,
      device: string,
      inventory = false,
      capture?: (snapshot: VpnSnapshot) => void,
    ) {
      if (!reads.some((x) => x === name)) throw Error("denied");
      const started = Date.now();
      const fetchReading = async (tool: string, ports?: string[]) => {
        const { args } = await plan(tool, device, undefined, ports);
        if (
          capture &&
          tool === "analyze_ovpn_usage" &&
          "include_sessions" in args
        )
          args.include_sessions = true;
        const result = await invoke(tool, args);
        // OpenVPN Markdown can exceed the text cap and includes private account details.
        if (tool === "analyze_ovpn_usage") return { ...result, text: "" };
        const text = result.text.split("Tool call ID:")[0].trim();
        if (
          text.length > 64000 &&
          !["config_check_drift", "diff_config_snapshots"].includes(tool)
        )
          throw Error("limit");
        // Some MCP versions append a full configuration even with max_output_lines.
        return { ...result, text: text.slice(0, 64000) };
      };
      let metric: Metric | undefined;
      const traffic = name === "monitor_interface_traffic";
      const r = await fetchReading(traffic ? "list_interfaces" : name);
      const raw = r.text;
      const structured = z
        .record(z.string(), z.unknown())
        .optional()
        .parse(r.structured);
      const calls = r.call ? [r.call] : [];
      if (traffic) {
        metric = await readTraffic(
          raw,
          async (group) => {
            const sample = await fetchReading(name, group);
            if (sample.call) calls.push(sample.call);
            return sample.text;
          },
          signal,
        );
      } else if (name === "analyze_ovpn_usage") {
        metric = openVpnUsage(structured, device);
        if (capture) {
          // A server without account details can still render the public totals.
          try {
            capture(vpnSnapshot(structured, device));
          } catch {}
        }
      } else metric = parseMetric(name, raw);
      let value = metric ? describeMetric(metric) : clean(raw).slice(0, 2000);
      if (name === "get_system_resources") {
        const cpu =
            structured?.["cpu-load"] != null
              ? String(
                  z.coerce
                    .number()
                    .int()
                    .min(0)
                    .max(100)
                    .parse(structured["cpu-load"]),
                )
              : raw.match(/cpu-load:\s*(\d+)%/i)?.[1],
          uptime =
            structured?.uptime != null
              ? z
                  .string()
                  .regex(/^[\w:.-]{1,60}$/)
                  .parse(structured.uptime)
              : raw.match(/uptime:\s*([\w:.-]+)/i)?.[1];
        if (!cpu || Number(cpu) > 100 || !uptime) throw Error("parser");
        value = "CPU " + cpu + "% · uptime " + uptime;
        metric = memory(raw, structured);
        if (metric) value += " · " + describeMetric(metric);
      } else if (name === "get_system_identity")
        value = readIdentity(raw, structured?.name);
      else if (name === "get_device_capabilities")
        value = clean(
          raw
            .split(/Probed at|↳/)[0]
            .split("\n")
            .filter((l) => !l.startsWith("DEVICE CAPABILITIES"))
            .join("\n")
            .trim(),
        ).slice(0, 1500);
      if (!value) throw Error("parser");
      return {
        tool: name,
        device,
        value,
        at: new Date().toISOString(),
        metric,
        ...(inventory && name === "list_interfaces"
          ? { ports: interfaces(raw).ports }
          : {}),
        call: calls.at(-1),
        ...(calls.length > 1 ? { calls } : {}),
        ref: uid(),
        ms: Date.now() - started,
      };
    }
    async function operation(
      tool: Controlled,
      device: string,
      fields: Args,
      reason: string,
    ) {
      if (
        !controlled.includes(tool) ||
        !devices.includes(device) ||
        "device" in fields ||
        "reason" in fields
      )
        throw Error("scope");
      const schema = await resolve(tool);
      const args: Args = { ...fields };
      if ("device" in schema.properties) args.device = device;
      else if (tool.endsWith("safe_mode") && names.length !== 1)
        throw Error("scope");
      if ("reason" in schema.properties) args.reason = reason;
      validate(schema, args);
      const r = await invoke(tool, args);
      const text = r.text.split("Tool call ID:")[0].trim();
      if (
        !text ||
        /^(?:not run|cannot |refused|invalid |no open transaction)/im.test(text)
      )
        throw Error("unsupported");
      return {
        text: clean(text).slice(0, 8000),
        structured: r.structured,
        call: r.call,
      };
    }
    const fingerprint = async (tools: readonly Controlled[]) =>
      createHash("sha256")
        .update(
          JSON.stringify([
            p.revision,
            version,
            devices,
            access.split("Tool call ID:")[0].trim(),
            await Promise.all(tools.map(resolve)),
          ]),
        )
        .digest("hex");
    async function watch(notify: () => void) {
      const features = client.getServerCapabilities()?.resources;
      if (!features?.subscribe) return false;
      const { resources } = await client.listResources(
        {},
        { signal, timeout: 5000 },
      );
      const uris = resources
        .map((r) => r.uri)
        .filter((x) =>
          [
            "mikrotik://live/devices",
            "mikrotik://live/status",
            "mikrotik://live/safe-mode",
          ].includes(x),
        );
      if (!uris.length) return false;
      // Only a refresh signal crosses the resource boundary. Never relay raw fleet data.
      client.setNotificationHandler(ResourceUpdatedNotificationSchema, (n) => {
        if (uris.includes(n.params.uri)) notify();
      });
      for (const uri of new Set(uris))
        await client.subscribeResource({ uri }, { signal, timeout: 5000 });
      return true;
    }
    async function live() {
      if (
        (await invoke("get_access_scope", { denials: 0 })).text
          .split("Tool call ID:")[0]
          .trim() !== access.split("Tool call ID:")[0].trim()
      )
        throw Error("scope");
      const rows = [];
      for (const d of devices.slice(0, 8)) {
        try {
          rows.push(await observe("safe_mode_status", d));
        } catch {
          rows.push({ device: d, value: null });
        }
      }
      return rows;
    }
    return {
      devices,
      async interfaceStatus(device: string) {
        async function read(tool: string, port?: string, ports?: string[]) {
          const { args } = await plan(tool, device, port, ports);
          const { text } = await invoke(tool, args);
          if (text.length > 256000) throw Error("limit");
          return text;
        }
        return inspectLinks(
          await confirmedInventory(() => read("list_interfaces")),
          {
            traffic: (ports) =>
              read("monitor_interface_traffic", undefined, ports),
            containers: () => read("list_containers"),
            ethernet: (port) => read("monitor_ethernet_interface", port),
          },
          signal,
        );
      },
      resources: (admin: boolean) =>
        resourceWatch(
          client,
          devices,
          admin && names.every((d) => devices.includes(d)),
          signal,
        ),
      async proxyCounters(device: string) {
        const name = "get_web_proxy";
        const { args } = await plan(name, device);
        if (!("upload_counters" in (await resolve(name)).properties))
          throw Error("unsupported");
        const result = await invoke(name, { ...args, upload_counters: true });
        return proxySnapshot.parse(result.structured);
      },
      async connectionCount(device: string, ipv6: boolean) {
        const name = ipv6
          ? "list_ipv6_firewall_connections"
          : "list_firewall_connections";
        const { args } = await plan(name, device);
        const result = await invoke(name, { ...args, count_only: true });
        const match = /^FIREWALL CONNECTIONS COUNT: (\d+)\s*$/m.exec(
          result.text,
        );
        if (!match) throw Error("count");
        return Number(match[1]);
      },
      async vpnDetails(
        device: string,
        from: string | null,
        to: string,
        filter?: { user: string; offset: number; day?: string },
      ) {
        const name = "analyze_ovpn_usage";
        const { args } = await plan(name, device);
        const result = await invoke(name, {
          ...args,
          ...(from ? { from } : {}),
          to,
          include_sessions: true,
          ...(filter
            ? {
                users: [filter.user],
                user_match: "exact",
                session_limit: 50,
                session_offset: filter.offset,
                sort_sessions_by: "started_desc",
              }
            : {}),
        });
        return filter
          ? vpnSessions(
              result.structured,
              device,
              filter.user,
              filter.offset,
              filter.day,
            )
          : vpnSnapshot(result.structured, device);
      },
      async memory(
        name: (typeof memoryTools)[number],
        device: string,
        fields: Args = {},
      ) {
        if (!devices.includes(device) || !memoryTools.includes(name))
          throw Error("scope");
        const schema = await resolve(name);
        const result = await invoke(name, {
          ...fields,
          entityName: device,
          ...("device" in schema.properties ? { device } : {}),
        });
        if (result.structured) return result.structured;
        // Parse before redaction so TOON fields and quoted multiline strings survive.
        const raw = result.text.replace(/\n+Tool call ID:[^]*$/, "").trim();
        if (raw.length > 500000) throw Error("size");
        return raw.startsWith("{") ? JSON.parse(raw) : decode(raw);
      },
      async availableReads() {
        const available: string[] = [];
        for (let i = 0; i < reads.length; i += 4) {
          signal.throwIfAborted();
          const group = reads.slice(i, i + 4);
          const schemas = await Promise.allSettled(group.map(resolve));
          signal.throwIfAborted();
          available.push(
            ...group.filter((_, j) => schemas[j].status === "fulfilled"),
          );
        }
        return available;
      },
      operation,
      fingerprint,
      watch,
      live,
      version,
      sessionId: () => http?.sessionId,
      close,
      observe,
      plan: (device: string, name: string) => plan(write, device, name),
      apply: async (device: string, name: string) => {
        const payload = (await plan(write, device, name)).args;
        dispatching = true;
        try {
          return await invoke(write, payload);
        } finally {
          dispatching = false;
        }
      },
    };
  } catch (e) {
    await close();
    throw e;
  }
}
