import { decode } from "@toon-format/toon";
import {
  describeMetric,
  interfaces,
  memory,
  parseMetric,
  rates,
  type Metric,
  type Flow,
} from "./telemetry";
import { bearer } from "./oauth";
import {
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
import { clean, transport } from "./security";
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
export async function connect(
  p: Profile,
  signal: AbortSignal,
  progress?: (value: number) => void,
) {
  const current = await openSession(p, signal, progress);
  return {
    ...current,
    observe: async (name: string, device: string) => {
      try {
        return await current.observe(name, device);
      } catch (e) {
        if (!(
          e instanceof StreamableHTTPError &&
          e.code === 404 &&
          current.sessionId()
        ))
          throw e;
        const refreshed = await openSession(p, signal, progress);
        try {
          return await refreshed.observe(name, device);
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
  const secret = await bearer(p, signal);
  const remote = new StreamableHTTPClientTransport(new URL(p.url), {
    fetch: transport(p),
    requestInit: {
      headers: secret ? { Authorization: "Bearer " + secret } : {},
    },
  });
  const close = async () => {
    if (remote.sessionId) await remote.terminateSession().catch(() => {});
    await client.close();
  };
  try {
    await client.connect(remote, { timeout: 10000, signal });
    const catalog = new Map<string, Args>(),
      cursors = new Set<string>();
    let cursor: string | undefined;
    do {
      const page = await client.listTools(
        { cursor },
        { signal, timeout: 10000 },
      );
      for (const tool of page.tools) catalog.set(tool.name, tool.inputSchema);
      cursor = page.nextCursor;
      if (cursor && (cursors.has(cursor) || cursors.size > 64))
        throw Error("pagination");
      if (cursor) cursors.add(cursor);
    } while (cursor);
    const listed = new Set(catalog.keys());
    async function call(name: string, args: Args) {
      if (invalid) throw Error("stale");
      validate(catalog.get(name)!, args);
      const r = await client.callTool({ name, arguments: args }, undefined, {
        signal,
        timeout:
          dispatching ||
          ["config_check_drift", "diff_config_snapshots"].includes(
            String(name === "invoke_tool" ? args.name : name),
          )
            ? 70000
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
          ...memoryTools,
          write,
          "get_access_scope",
          "list_mikrotik_devices",
        ].includes(name)
      )
        throw Error("denied");
      if (!catalog.has(name)) {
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
      if (name === "monitor_interface_traffic") args.interfaces = ports;
      if (
        (name === "list_routes" || name === "list_interfaces") &&
        "terse" in schema.properties
      )
        args.terse = true;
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
    async function observe(name: string, device: string) {
      if (!reads.some((x) => x === name)) throw Error("denied");
      const started = Date.now();
      const fetchReading = async (tool: string, ports?: string[]) => {
        const { args } = await plan(tool, device, undefined, ports);
        const result = await invoke(tool, args);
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
        const { flags, names } = interfaces(raw);
        const running = flags.filter((f) => f.includes("R")).length;
        if (names.length > 80) throw Error("limit");
        const rows: Flow[] = [];
        for (let i = 0; i < names.length; i += 10) {
          const group = names.slice(i, i + 10);
          const sample = await fetchReading(name, group);
          rows.push(...rates(sample.text, group));
          if (sample.call) calls.push(sample.call);
        }
        metric = { kind: "traffic", rows, omitted: running - rows.length };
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
        const available = [];
        for (const name of reads) {
          signal.throwIfAborted();
          try {
            await resolve(name);
            available.push(name);
          } catch {
            signal.throwIfAborted();
          }
        }
        return available;
      },
      operation,
      fingerprint,
      watch,
      live,
      version,
      sessionId: () => remote.sessionId,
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
