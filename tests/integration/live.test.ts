import { test, expect } from "bun:test";
import { Hono } from "hono";
import { websocket } from "@hono/bun";
import { live } from "../../apps/api/live";
import { accounts, entries, save, uid } from "../../packages/db";
import { encrypt } from "../../packages/core/security";
import { stats } from "../fixture";

test("Live returns only scoped MikroTik function results, once per call, before continuing speech", async () => {
  const workspace = uid(),
    login = uid(),
    scope = workspace + "/" + login,
    writes = stats.writes;
  const original = process.env.PROVIDER_URLS;
  process.env.PROVIDER_URLS = "https://api.openai.com/v1";
  const commands: string[] = [],
    results: string[] = [];
  let url = "",
    key = "",
    model = "",
    tool = "",
    sample = 0;
  let denial = 0;
  const provider = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(req, s) {
      if (denial)
        return new Response("private gateway error", { status: denial });
      if (!s.upgrade(req)) return new Response(null, { status: 400 });
    },
    websocket: {
      message(ws, data) {
        const send = (v: object) => ws.send(JSON.stringify(v));
        const nested = (event: object) =>
          send({ type: "response.event", delegation_id: "delegated", event });
        const v = JSON.parse(String(data));
        commands.push(v.type);
        if (v.type === "session.close")
          send({ type: "session.closed", usage: { seconds: 4 } });
        if (v.type === "session.start") {
          model = v.session.model;
          tool = v.session.delegation.responses.tools
            .map((x: { name: string }) => x.name)
            .join(",");
          send({ type: "session.started" });
        }
        if (v.type === "session.input_audio.append") {
          sample = Buffer.from(v.audio, "base64").length;
          send({ type: "session.input_transcript.delta", delta: "سلام" });
          for (const [id, device, operation] of [
            ["a", "lab-edge", "get_system_resources"],
            ["a", "lab-edge", "get_system_resources"],
            ["b", "lab-west", "get_system_resources"],
            ["c", "lab-edge", "list_routes"],
            ["d", "lab-edge", "set_system_identity"],
          ]) {
            nested({
              type: "response.output_item.done",
              item: {
                type: "function_call",
                call_id: id,
                name: "inspect_router",
                arguments: JSON.stringify({ device, operation }),
              },
            });
          }
          nested({ type: "response.completed", response: { output: [] } });
        }
        if (v.type === "response.item.create") results.push(v.item.output);
        if (v.type === "response.create") {
          send({ type: "session.output_transcript.delta", delta: "پاسخ" });
          send({ type: "session.output_audio.delta", delta: "AQIDBA==" });
        }
      },
    },
  });
  const app = new Hono<{ Variables: { scope: string } }>();
  app.get(
    "/",
    async (c, next) => {
      c.set("scope", scope);
      await next();
    },
    live((u, k) => {
      url = u;
      key = k;
      return new WebSocket("ws://127.0.0.1:" + provider.port);
    }),
  );
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: app.fetch,
    websocket,
  });
  try {
    await accounts.insertOne({
      workspace,
      login,
      role: "operator",
      active: true,
      hash: "!",
      epoch: 0,
    });
    await save(scope, "profile", "direct", {
      name: "OpenAI",
      adapter: "openai",
      model: "gpt-live-1.2",
      url: "https://api.openai.com/v1",
      tools: true,
      revision: "rev1",
      secret: await encrypt("test-key", scope + "direct"),
    });
    const config = JSON.stringify({
      provider: "direct",
      revision: "rev1",
      lang: "fa",
      change: false,
      groups: [
        {
          mcp: "lab",
          revision: "demo1",
          devices: ["lab-edge"],
          tools: ["get_system_resources"],
        },
      ],
    });
    for (const [status, error] of [
      [401, "unauthorized"],
      [403, "forbidden"],
      [502, "provider"],
    ] as const) {
      denial = status;
      const reply = await new Promise((resolve, reject) => {
        const ws = new WebSocket("ws://127.0.0.1:" + server.port);
        ws.onopen = () => ws.send(config);
        ws.onmessage = (e) => resolve(JSON.parse(String(e.data)));
        ws.onclose = () => reject(Error("Missing gateway error"));
      });
      expect(reply).toEqual({ error });
    }
    expect(await entries.countDocuments({ scope, kind: "usage" })).toBe(0);
    expect(commands).toHaveLength(0);
    denial = 0;
    const received: string[] = [];
    const pcm = await new Promise<number[]>((resolve, reject) => {
      const ws = new WebSocket("ws://127.0.0.1:" + server.port);
      ws.binaryType = "arraybuffer";
      ws.onopen = () => ws.send(config);
      ws.onmessage = (e) => {
        if (typeof e.data !== "string") {
          resolve(Array.from(new Uint8Array(e.data)));
          ws.close();
          return;
        }
        received.push(e.data);
        if (JSON.parse(e.data).ready) ws.send(new Uint8Array(1600));
      };
      ws.onclose = () => reject(Error("Early close " + received.join(" ")));
    });
    expect(url).toBe("wss://api.openai.com/v1/live/sessions");
    expect(key).toBe("test-key");
    expect(model).toBe("gpt-live-1.2");
    expect(tool).toBe("inspect_router");
    expect(sample).toBe(1600);
    expect(pcm).toEqual([1, 2, 3, 4]);
    expect(received.join(" ")).toContain("سلام");
    expect(received.join(" ")).toContain("پاسخ");
    expect(received.join(" ")).not.toContain(key);
    expect(results).toHaveLength(4);
    expect(results[0]).toContain("17%");
    expect(results.slice(1).every((x) => JSON.parse(x).error)).toBe(true);
    expect(
      commands.filter((t) => t === "session.commentary.append"),
    ).toHaveLength(1);
    expect(commands.indexOf("response.create")).toBeGreaterThan(
      commands.lastIndexOf("response.item.create"),
    );
    expect(stats.writes).toBe(writes);
    for (let i = 0; i < 60; i++) {
      if (await entries.findOne({ scope, kind: "usage", "data.state": "done" }))
        break;
      await Bun.sleep(20);
    }
    expect(
      (await entries.findOne({ scope, kind: "usage" }))?.data.audioMs,
    ).toBe(4000);
  } finally {
    if (original === undefined) delete process.env.PROVIDER_URLS;
    else process.env.PROVIDER_URLS = original;
    await server.stop(true);
    await provider.stop(true);
    await accounts.deleteMany({ workspace });
    await entries.deleteMany({ scope });
  }
});
