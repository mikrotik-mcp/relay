import { expect, test } from "bun:test";
import { accounts, entries, events, save, turns, uid } from "../../packages/db";
import { turn } from "../../packages/core/contracts";
import { encrypt } from "../../packages/core/security";
import { cancel, staleRunMs, start } from "../../packages/core/runner";
import { launch, publish, tick } from "../../packages/core/automation";

test("local chats survive long streams, stop stalled output and respect cancellation", async () => {
  const workspace = uid(),
    login = uid(),
    scope = workspace + "/" + login,
    provider = uid();
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(req) {
      const request = await req.text();
      return new Response(
        new ReadableStream({
          async start(c) {
            if (request.includes("no-output")) {
              c.enqueue(new TextEncoder().encode(": connected\n\n"));
              return;
            }
            for (let i = 0; i < 6; i++) {
              if (req.signal.aborted) return;
              const delta = { content: i === 5 ? "ok\n[[next]] Which interface peaked?" : "ok" };
              c.enqueue(
                new TextEncoder().encode(
                  "data: " +
                    JSON.stringify({
                      id: "test",
                      model: "fixture",
                      object: "chat.completion.chunk",
                      created: 1,
                      choices: [
                        {
                          index: 0,
                          delta,
                          finish_reason: i === 5 ? "stop" : null,
                        },
                      ],
                    }) +
                    "\n\n",
                ),
              );
              if (request.includes("stall-stream")) return;
              await Bun.sleep(450);
            }
            c.enqueue(new TextEncoder().encode("data: [DONE]\n\n"));
            c.close();
          },
        }),
        { headers: { "Content-Type": "text/event-stream" } },
      );
    },
  });
  async function send(input: string) {
    const chat = uid();
    await save(scope, "chat", chat, {
      title: "stream test",
      titleMode: "manual",
    });
    return start(scope, chat, turn.parse({ key: uid(), provider, input }));
  }
  try {
    await accounts.insertOne({
      workspace,
      login,
      role: "operator",
      active: true,
      hash: "!",
      epoch: 0,
    });
    await save(scope, "profile", provider, {
      name: "Local",
      adapter: "openai",
      url: server.url.origin + "/custom-api",
      runtime: "lmstudio",
      model: "fixture",
      revision: uid(),
      secret: await encrypt("fixture", scope + provider),
      tools: false,
      timeoutMs: 1000,
    });
    const report = await publish(scope, {
      name: "Local report", provider, input: "normal", mcp: "", devices: [],
    });
    const scheduled = await launch(scope, report, uid());
    const lease = await entries.findOne({ scope, kind: "agent", "data.running": scheduled });
    expect(lease?.data.lease.getTime()).toBeGreaterThan(Date.now() + 300_000);
    expect((await turns.findOne({ scope, key: scheduled }))?.config.timeout).toBe(300);
    const [normal, stall, stop, silent] = await Promise.all([
      send("normal"),
      send("stall-stream"),
      send("stall-stream cancel"),
      send("no-output"),
    ]);
    for (
      let i = 0;
      i < 60 &&
      !(await events.findOne({ scope, run: stop, "data.type": "text" }));
      i++
    )
      await Bun.sleep(50);
    await cancel(scope, stop);
    for (
      let i = 0;
      i < 150 && (await turns.countDocuments({ scope, status: "running" }));
      i++
    )
      await Bun.sleep(50);
    const complete = await turns.findOne({ scope, key: normal });
    expect(complete?.config.timeout).toBeNull();
    expect(complete?.status).toBe("done");
    expect(complete?.output).toBe("ok".repeat(6));
    expect(complete?.config.suggestion).toBe("Which interface peaked?");
    expect(await events.countDocuments({
      scope, run: normal, "data.type": "text", "data.output": /\[\[next\]\]/,
    })).toBe(0);
    expect((await turns.findOne({ scope, key: silent }))?.status).toBe(
      "failed",
    );
    expect((await turns.findOne({ scope, key: stall }))?.status).toBe("failed");
    expect((await turns.findOne({ scope, key: stop }))?.status).toBe(
      "cancelled",
    );
    const now = new Date(),
      old = new Date(+now - 2 * staleRunMs);
    await turns.updateMany(
      { scope },
      { $set: { status: "running", created: old } },
    );
    await turns.updateOne(
      { scope, key: normal },
      { $set: { "config.heartbeat": now } },
    );
    await turns.updateOne(
      { scope, key: stall },
      { $set: { "config.heartbeat": old } },
    );
    await tick(now);
    expect(
      (await turns.find({ scope, status: "running" }).toArray()).map(
        (t) => t.key,
      ),
    ).toEqual([normal]);
    expect(await turns.countDocuments({ scope, status: "unknown" })).toBe(4);
  } finally {
    server.stop(true);
    await accounts.deleteMany({ workspace });
    for (const c of [entries, events, turns]) await c.deleteMany({ scope });
  }
}, 15000);
