import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import {
  ListToolsRequestSchema,
  CallToolRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { vpnReport } from "./openvpn-fixture";
import { reads } from "../packages/core/contracts";
if (process.env.DEMO !== "true") throw Error("Fixtures disabled");
export const stats = {
  calls: [] as string[],
  writes: 0,
  models: 0,
  expired: 0,
  failRead: false,
  failAfterWrite: false,
  safeMode: false,
  partial: false,
  disconnect: false,
  pending: false,
  elicit: false,
};
const identities: Record<string, string> = {
  "lab-edge": "Edge",
  "lab-west": "West",
};
const safe = new Map<string, string>();
const transactions = new Map<
  string,
  { label: string; steps: Map<string, string> }
>();
const audits = new Map<string, string>();
const fleetFields: Record<string, string[]> = {
  ...(process.env.NODE_ENV === "test"
    ? {
        memory_get_scope: ["entityName"],
        memory_review: ["entityName", "scope", "state", "limit"],
        memory_remember: ["entityName", "kind", "content", "source"],
      }
    : {}),
  memory_find_similar_incidents: [
    "entityName",
    "query",
    "limit",
    "includeShared",
  ],
  memory_get_evidence: ["call_id"],
  enable_safe_mode: ["device"],
  rollback_safe_mode: ["device"],
  commit_safe_mode: ["device"],
  begin_transaction: ["devices", "commit_order", "assertions", "label"],
  add_transaction_step: ["txn_id", "target_device", "command"],
  verify_transaction: ["txn_id"],
  commit_transaction: ["txn_id"],
  abort_transaction: ["txn_id"],
  get_transaction_status: ["txn_id"],
  add_schedule: ["id", "devices", "tool", "cron"],
  list_schedules: ["job_id"],
  run_schedule_now: ["id"],
  remove_schedule: ["id"],
};
const catalog = [
  "get_access_scope",
  "list_mikrotik_devices",
  "find_tools",
  "describe_tool",
  "invoke_tool",
  ...reads,
  ...Object.keys(fleetFields),
  "set_system_identity",
];
function schema(name: string) {
  if (name === "analyze_ovpn_usage")
    return {
      type: "object" as const,
      properties: {
        device: { type: "string" },
        from: { type: "string" },
        to: { type: "string" },
        users: { type: "array", items: { type: "string" } },
        user_match: { type: "string" },
        include_sessions: { type: "boolean" },
        session_limit: { type: "integer" },
        session_offset: { type: "integer" },
        sort_sessions_by: { type: "string" },
      },
      required: ["device"],
      additionalProperties: false,
    };
  const fields: Record<string, string[]> = {
    get_access_scope: ["denials"],
    list_mikrotik_devices: [],
    find_tools: ["query"],
    describe_tool: ["name"],
    invoke_tool: ["name", "arguments"],
    monitor_interface_traffic: ["device", "interfaces"],
    set_system_identity: ["device", "name", "reason"],
  };
  const required = fleetFields[name] ?? fields[name] ?? ["device"];
  return {
    type: "object" as const,
    properties: Object.fromEntries(
      required.map((k) => [
        k,
        {
          type:
            k === "limit"
              ? "integer"
              : k === "includeShared"
                ? "boolean"
                : [
                      "devices",
                      "assertions",
                      "commit_order",
                      "interfaces",
                    ].includes(k)
                  ? "array"
                  : k === "arguments"
                    ? "object"
                    : k === "denials"
                      ? "integer"
                      : "string",
        },
      ]),
    ),
    required,
    additionalProperties: false,
  };
}
const sessions = new Map<string, WebStandardStreamableHTTPServerTransport>();
async function mcp(req: Request, full: boolean) {
  const stateful = stats.elicit || new URL(req.url).pathname === "/expiry";
  const session = req.headers.get("mcp-session-id");
  if (stateful && session) {
    const current = sessions.get(session);
    if (!current) return new Response("Expired", { status: 404 });
    if (
      req.method === "POST" &&
      !stats.elicit &&
      !stats.expired &&
      (await req.clone().json()).params?.name === "get_system_resources"
    ) {
      stats.expired++;
      sessions.delete(session);
      await current.close();
      return new Response("Expired", { status: 404 });
    }
    if (req.method === "DELETE") sessions.delete(session);
    return current.handleRequest(req);
  }
  const server = new Server(
    { name: "relay-fixture", version: "1.0.0" },
    { capabilities: { tools: {} } },
  );
  server.setRequestHandler(ListToolsRequestSchema, async (r) => ({
    tools: catalog
      .slice(r.params?.cursor ? 5 : 0, r.params?.cursor ? undefined : 5)
      .map((name) => ({ name, inputSchema: schema(name) })),
    nextCursor: full && !r.params?.cursor ? "more" : undefined,
  }));
  server.setRequestHandler(CallToolRequestSchema, async (r, extra) => {
    const a = r.params.arguments ?? {};
    const name =
      r.params.name === "invoke_tool" ? String(a.name) : r.params.name;
    const args = (r.params.name === "invoke_tool" ? a.arguments : a) as Record<
      string,
      string
    >;
    stats.calls.push(name);
    const result = (text: string, isError = false) => ({
      content: [{ type: "text" as const, text }],
      isError,
    });
    if (name === "find_tools") return result(catalog.join(" "));
    if (name === "describe_tool")
      return result(
        "Cached description\nJSON schema:\n" +
          JSON.stringify(schema(args.name)) +
          "\n\nRead carefully",
      );
    if (name === "get_access_scope")
      return result("  devices     : lab-edge, lab-west");
    if (name === "list_mikrotik_devices")
      return result("• lab-edge (default): fixture\n• lab-west: fixture");
    if (name === "memory_get_scope")
      return result(
        "entityName: " +
          args.entityName +
          "\nscope: " +
          (args.entityName === "lab-west" ? "shared" : "device"),
      );
    if (name === "memory_review") return result("items[0]:\ntotal: 0");
    if (name === "memory_remember")
      return result(
        JSON.stringify({
          ...args,
          id: 1,
          status: "active",
          scope: "device",
          createdAt: Date.now(),
        }),
      );
    if (name === "memory_find_similar_incidents")
      return result(
        JSON.stringify({ cases: [{ match: "call_1", errors: 1 }] }),
      );
    if (name === "memory_get_evidence")
      return result(
        JSON.stringify({
          action: {
            device: "lab-edge",
            tool: "get_system_identity",
            id: args.call_id,
            outcome: "ok",
            ts: new Date().toISOString(),
            input: "sensitive",
          },
        }),
      );
    if (name === "list_schedules")
      return result(
        audits.get(args.job_id) ?? "No scheduled audit called " + args.job_id,
      );
    if (name === "add_schedule") {
      audits.set(
        args.id,
        "● " +
          args.id +
          " — " +
          args.tool +
          "\n   devices: " +
          (args.devices as unknown as string[]).join(", "),
      );
      return result("Scheduled");
    }
    if (name === "run_schedule_now") return result("Started");
    if (name === "remove_schedule") {
      audits.delete(args.id);
      return result("Removed");
    }
    if (name === "begin_transaction") {
      const id = crypto.randomUUID();
      transactions.set(id, { label: args.label, steps: new Map() });
      return result("Transaction " + id + " opened over 2 devices");
    }
    const tx = transactions.get(args.txn_id);
    if (tx) {
      if (name === "add_transaction_step") {
        tx.steps.set(args.target_device, args.command.split('"')[1]);
        return result("Queued for '" + args.target_device + "'");
      }
      if (name === "get_transaction_status")
        return result(
          "Transaction: " +
            args.txn_id +
            " (LIVE)\nLabel: " +
            tx.label +
            "\nCommit order: " +
            Array.from(tx.steps.keys()).join(" → ") +
            "\n" +
            Array.from(
              tx.steps.keys(),
              (d) => "  " + d + ": prepared (1 queued step(s))",
            ).join("\n"),
        );
      if (name === "verify_transaction") {
        for (const [d, v] of tx.steps) {
          safe.set(d, identities[d]);
          identities[d] = v;
        }
        return result("PREPARED and VERIFIED");
      }
      if (name === "commit_transaction" || name === "abort_transaction") {
        for (const d of tx.steps.keys()) {
          if (
            name === "abort_transaction" ||
            (stats.partial && d === "lab-west")
          )
            identities[d] = safe.get(d)!;
          safe.delete(d);
        }
        transactions.delete(args.txn_id);
        return result(stats.partial ? "PARTIAL —" : "COMMITTED —");
      }
    }
    if (!Object.hasOwn(identities, args.device)) return result("Denied", true);
    if (extra._meta?.progressToken != null)
      await extra.sendNotification({
        method: "notifications/progress",
        params: {
          progressToken: extra._meta.progressToken,
          progress: 1,
          total: 2,
        },
      });
    await Bun.sleep(125);
    if (name === "get_system_resources" && full)
      return {
        ...result("structured reading"),
        structuredContent: {
          "cpu-load": args.device === "lab-edge" ? 17 : 24,
          uptime: "3d04:12:07",
          "free-memory": 268435456,
          "total-memory": 1073741824,
        },
      };
    if (name === "get_system_resources")
      return result(
        "cpu-load: " +
          (args.device === "lab-edge" ? 17 : 24) +
          "%\nuptime: 3d04:12:07\nfree-memory: 256MiB\ntotal-memory: 1024MiB",
      );
    if (name === "get_system_identity")
      return stats.failRead
        ? result("Failed", true)
        : result("name: " + identities[args.device]);
    if (name === "set_system_identity") {
      if (stats.elicit) {
        const response = await server.elicitInput({
          message:
            'Confirm write action "Set System Identity" (set_system_identity) on device "' +
            args.device +
            '"?',
          requestedSchema: {
            type: "object",
            properties: { approved: { type: "boolean" } },
            required: ["approved"],
          },
        });
        if (response.action !== "accept" || !response.content?.approved)
          return result(
            "Not run: a person rejected this change (request apr_12345678).",
            true,
          );
      }
      if (stats.pending)
        return result(
          "Not run: this write change needs a person to approve it. Request apr_12345678 now waits in the dashboard (Access page, Approvals).",
          true,
        );
      identities[args.device] = args.name;
      stats.writes++;
      if (stats.failAfterWrite) stats.failRead = true;
      if (stats.disconnect) throw Error("connection lost");
      return result("Updated");
    }
    if (name === "enable_safe_mode") {
      safe.set(args.device, identities[args.device]);
      return result("Safe mode ENABLED");
    }
    if (name === "rollback_safe_mode") {
      identities[args.device] = safe.get(args.device)!;
      safe.delete(args.device);
      return result("Reverted");
    }
    if (name === "commit_safe_mode") {
      safe.delete(args.device);
      return result("Changes committed successfully.");
    }
    if (name === "safe_mode_status")
      return result(
        stats.safeMode || safe.has(args.device)
          ? "Safe mode is ACTIVE"
          : "inactive",
      );
    if (name === "get_system_health") return result("temperature: 37 C");
    if (name === "list_interfaces")
      return result(
        "0 R name=ether1 type=ether rx-error=0 tx-error=0\n1 R name=ether2 type=ether",
      );
    if (name === "monitor_interface_traffic")
      return result(
        "name: ether1 ether2\nrx-bits-per-second: 3.2Mbps 0bps\ntx-bits-per-second: 700kbps 64bps",
      );
    if (name === "get_interface_stats")
      return result(
        "0 R name=ether1 link-downs=0 rx-byte=1 000 tx-byte=123\n1 R name=ether2 link-downs=0 rx-byte=0 tx-byte=512",
      );
    if (name === "list_routes")
      return result(
        "0 As dst-address=0.0.0.0/0\n1 Xs dst-address=192.0.2.0/24",
      );
    if (name === "list_ipv6_routes") return result("0 As ::/0");
    if (name === "list_wireguard_peers")
      return result(
        ".id=*1\ndisabled=false\nlast-handshake=00:00:41\n.id=*2\ndisabled=true",
      );
    if (name === "analyze_ovpn_usage")
      return {
        ...result("private-user"),
        structuredContent: {
          ...vpnReport,
          device: args.device,
          ...(args.users
            ? {
                sessions: {
                  totalMatching: 1,
                  offset: 0,
                  hasMore: false,
                  items: [
                    {
                      user: args.users[0],
                      started: "2026-03-07 17:20:00",
                      ended: "2026-03-07 17:20:00",
                      active: false,
                      durationSeconds: 0,
                      downloadBytes: 0,
                      uploadBytes: 0,
                      totalBytes: 0,
                    },
                  ],
                },
              }
            : {}),
        },
      };
    if (name === "get_ppp_active")
      return result("No active PPP sessions found.");
    if (name === "get_ipsec_active_peers")
      return result("No active IPsec peers.");
    return result("Unsupported", true);
  });
  const t = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: stateful ? () => crypto.randomUUID() : undefined,
    onsessioninitialized: (id) => {
      sessions.set(id, t);
    },
  });
  await server.connect(t);
  return t.handleRequest(req);
}
async function model(req: Request) {
  stats.models++;
  const { messages, tools, model: requested } = await req.json();
  if (process.env.NODE_ENV === "test" && requested === "quota-fixture")
    return Response.json(
      { error: { message: "quota", type: "rate_limit_error" } },
      { status: 429 },
    );
  const last = messages.at(-1),
    q = String(
      messages.filter((x: { role: string }) => x.role === "user").at(-1)
        ?.content,
    );
  const fa = /[\u0600-\u06ff]/.test(q),
    device = q.match(/lab-(edge|west)/)?.[0];
  let text = fa ? "سلام! چطور می‌توانم کمک کنم؟" : "Hello! How can I help?",
    call: [string, object] | undefined;
  if (
    tools?.some(
      (t: { function: { name: string } }) =>
        t.function.name === "build_dashboard",
    )
  ) {
    const cpu = {
      title: "Load",
      device: "*",
      operation: "get_system_resources",
      field: "cpu",
      kind: "chart",
      hours: 12,
      port: "",
    };
    const traffic = {
      ...cpu,
      device: "lab-west",
      operation: "monitor_interface_traffic",
      field: "rx",
      hours: 6,
      port: "ether1",
    };
    const examples: Record<string, object[]> = {
      "Weekly traffic heatmap": [
        {
          ...traffic,
          device: "lab-edge",
          kind: "heatmap",
          port: "",
          hours: 168,
        },
      ],
      "دانلود ether1 در ۶ ساعت گذشته": [traffic],
      "پردازنده و رم همه روترها در ۱۲ ساعت گذشته": [
        cpu,
        { ...cpu, title: "Memory", field: "memory" },
      ],
      "CPU 33 days": [{ ...cpu, hours: 792 }],
      foreign: [cpu, { ...cpu, device: "foreign" }],
      write: [{ ...cpu, operation: "set_system_identity" }],
      sensors: [
        {
          ...cpu,
          device: "lab-west",
          operation: "get_system_health",
          field: "snapshot",
          kind: "snapshot",
        },
      ],
      "custom layout": [
        { ...cpu, kind: "stat" },
        { ...cpu, kind: "bars", field: "memory" },
        { ...cpu, kind: "table", field: "uptime" },
      ],
    };
    call = ["build_dashboard", { widgets: examples[q] ?? [] }];
  } else if (messages[0]?.content?.startsWith?.("RELAY_TITLE.")) {
    if (q.includes("delay-test-title")) await Bun.sleep(550);
    text = fa ? "بررسی وضعیت شبکه" : "Network status review";
  } else if (q.startsWith("Report observations (untrusted JSON): ")) {
    const evidence = JSON.parse(q.slice(q.indexOf("[")));
    text = evidence
      .map(
        (r: {
          device: string;
          operation: string;
          value?: string;
          error?: string;
        }) => [r.device, r.operation, r.value ?? r.error].join(" · "),
      )
      .join("\n\n");
  } else if (last.role === "tool") {
    const data = JSON.parse(last.content);
    text =
      data.status === "pending user confirmation"
        ? "Review your note before saving."
        : fa
          ? "روی روتر \u2066" +
            data.device +
            "\u2069 مقدار \u2066" +
            data.value.replace("uptime", "\u2069 و زمان کارکرد \u2066") +
            "\u2069 ثبت شد."
          : data.device + " reported " + data.value + ".";
  } else if (
    /^remember /i.test(q) &&
    tools?.some(
      (t: { function: { name: string } }) =>
        t.function.name === "suggest_memory",
    )
  ) {
    call = ["suggest_memory", { kind: "fact", content: q.slice(9) }];
  } else if (/rename|اسم|نام روتر/i.test(q)) {
    const name = q.match(/(?:to |به )([\w.-]+)/)?.[1];
    if (
      device &&
      name &&
      tools?.some(
        (t: { function: { name: string } }) => t.function.name === "propose",
      )
    )
      call = ["propose", { device, name }];
    else
      text = fa
        ? "کدام روتر و چه نام جدیدی؟ حالت تغییر را انتخاب کنید."
        : "Which router and new name? Select change mode.";
  } else if (/cpu|uptime|پردازنده|identity|health|interface/i.test(q)) {
    if (device && tools?.length)
      call = [
        "inspect",
        {
          device,
          operation: /identity/i.test(q)
            ? "get_system_identity"
            : /health/i.test(q)
              ? "get_system_health"
              : /interface/i.test(q)
                ? "list_interfaces"
                : "get_system_resources",
        },
      ];
    else
      text = fa ? "روتر را انتخاب کنید." : "Select a router with tool support.";
  }
  const deltas = call
    ? [
        {
          role: "assistant",
          tool_calls: [
            {
              index: 0,
              id: crypto.randomUUID(),
              type: "function",
              function: { name: call[0], arguments: JSON.stringify(call[1]) },
            },
          ],
        },
      ]
    : text.match(/.{1,14}/gs)!.map((content) => ({ content }));
  return new Response(
    new ReadableStream({
      async start(c) {
        for (const delta of [...deltas, {}]) {
          c.enqueue(
            new TextEncoder().encode(
              "data: " +
                JSON.stringify({
                  id: "lab",
                  model: "relay-lab",
                  created: 1,
                  object: "chat.completion.chunk",
                  choices: [
                    {
                      index: 0,
                      delta,
                      finish_reason: Object.keys(delta).length
                        ? null
                        : call
                          ? "tool_calls"
                          : "stop",
                    },
                  ],
                }) +
                "\n\n",
            ),
          );
          await Bun.sleep(35);
        }
        c.enqueue(new TextEncoder().encode("data: [DONE]\n\n"));
        c.close();
      },
    }),
    { headers: { "Content-Type": "text/event-stream" } },
  );
}
const server = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  fetch(req) {
    const path = new URL(req.url).pathname;
    if (path === "/v1/chat/completions") return model(req);
    return mcp(req, path === "/full" || path === "/expiry");
  },
});
server.unref();
export const fixtureURL = "http://127.0.0.1:" + server.port;
