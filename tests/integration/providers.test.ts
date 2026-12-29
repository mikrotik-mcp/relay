import { discover } from "../../packages/core/discovery";
import { test, expect } from "bun:test";
import { streamText } from "ai";
import { model } from "../../packages/core/runner";
import { profile } from "../../packages/core/contracts";

test("discovery reaches custom provider paths and refuses redirects", async () => {
  const bridge = process.env.MCP_HOST_BRIDGE;
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(request) {
      if (new URL(request.url).pathname !== "/team/v1/models")
        return Response.redirect(new URL("/team/v1/models", request.url));
      return Response.json({ data: [{ id: "local-model" }] });
    },
  });
  try {
    process.env.MCP_HOST_BRIDGE = "false";
    const url = server.url.origin.replace("127.0.0.1", "localhost");
    const p = {
      ...profile.parse({
        name: "Local",
        adapter: "openai",
        url: url + "/team/v1",
        model: "local-model",
        tools: false,
      }),
      key: "local",
      revision: "test",
    };
    expect(await discover(p)).toEqual(["local-model"]);
    await expect(discover({ ...p, url: url + "/redirect" })).rejects.toThrow();
  } finally {
    server.stop(true);
    if (bridge === undefined) delete process.env.MCP_HOST_BRIDGE;
    else process.env.MCP_HOST_BRIDGE = bridge;
  }
});

const events = {
  google: [
    {
      candidates: [
        {
          index: 0,
          content: { role: "model", parts: [{ text: "ok" }] },
          finishReason: "STOP",
        },
      ],
      usageMetadata: {
        promptTokenCount: 3,
        candidatesTokenCount: 1,
        totalTokenCount: 4,
      },
    },
  ],
  anthropic: [
    {
      type: "message_start",
      message: {
        id: "msg_1",
        type: "message",
        role: "assistant",
        model: "fixture",
        content: [],
        usage: { input_tokens: 3, output_tokens: 0 },
      },
    },
    {
      type: "content_block_start",
      index: 0,
      content_block: { type: "text", text: "" },
    },
    {
      type: "content_block_delta",
      index: 0,
      delta: { type: "text_delta", text: "ok" },
    },
    { type: "content_block_stop", index: 0 },
    {
      type: "message_delta",
      delta: { stop_reason: "end_turn" },
      usage: { output_tokens: 1 },
    },
    { type: "message_stop" },
  ],
  responses: [
    {
      type: "response.created",
      response: {
        id: "resp_1",
        created_at: 1,
        model: "fixture",
        service_tier: "default",
      },
    },
    {
      type: "response.output_item.added",
      output_index: 0,
      item: { id: "msg_1", type: "message", role: "assistant", content: [] },
    },
    {
      type: "response.output_text.delta",
      item_id: "msg_1",
      output_index: 0,
      content_index: 0,
      delta: "ok",
    },
    {
      type: "response.output_item.done",
      output_index: 0,
      item: {
        id: "msg_1",
        type: "message",
        role: "assistant",
        content: [{ type: "output_text", text: "ok", annotations: [] }],
      },
    },
    {
      type: "response.completed",
      response: {
        id: "resp_1",
        created_at: 1,
        model: "fixture",
        usage: { input_tokens: 3, output_tokens: 1, total_tokens: 4 },
      },
    },
  ],
};
for (const adapter of ["google", "anthropic", "responses"] as const)
  test(adapter + " parses native streaming protocol and usage", async () => {
    const p = {
      ...profile.parse({
        name: "synthetic",
        adapter,
        url: "https://fixture.invalid/custom",
        secret: "synthetic",
        model: "fixture",
        tools: false,
      }),
      revision: "fixture",
      key: "test",
    };
    const request = Object.assign(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const u = new URL(String(input));
        expect(u.pathname).toBe(
          "/custom/" +
            {
              google: "models/fixture:streamGenerateContent",
              anthropic: "messages",
              responses: "responses",
            }[adapter],
        );
        expect(init?.method).toBe("POST");
        const data = events[adapter]
          .map((e) => "data: " + JSON.stringify(e) + "\n\n")
          .join("");
        return new Response(data, {
          headers: { "Content-Type": "text/event-stream" },
        });
      },
      { preconnect: fetch.preconnect },
    );
    const result = streamText({
      model: model(p, request),
      prompt: "Hello",
      maxRetries: 0,
      onError: () => {},
    });
    let output = "";
    for await (const part of result.fullStream) {
      if (part.type === "error") throw part.error;
      if (part.type === "text-delta") output += part.text;
    }
    expect(output).toBe("ok");
    expect((await result.usage).inputTokens).toBe(3);
    expect((await result.usage).outputTokens).toBe(1);
  });

test("model discovery sends only the selected protocol credential", async () => {
  for (const adapter of [
    "google",
    "anthropic",
    "responses",
    "openai",
  ] as const) {
    const p = {
      ...profile.parse({
        name: "local",
        adapter,
        url: "https://fixture.invalid/v1",
        secret: "synthetic",
        model: "fixture",
        tools: false,
      }),
      revision: "fixture",
      key: "test",
    };
    const request = Object.assign(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        expect(String(input)).toBe(p.url + "/models");
        const h = new Headers(init?.headers);
        expect(
          h.get(
            adapter === "google"
              ? "x-goog-api-key"
              : adapter === "anthropic"
                ? "x-api-key"
                : "authorization",
          ),
        ).toContain("synthetic");
        expect(
          Array.from(h.values()).filter((v) => v.includes("synthetic")),
        ).toHaveLength(1);
        return Response.json(
          adapter === "google"
            ? { models: [{ name: "models/fixture" }] }
            : { data: [{ id: "fixture" }] },
        );
      },
      { preconnect: fetch.preconnect },
    );
    expect(await discover(p, request)).toEqual(["fixture"]);
  }
});

test("Sotoon-sized catalogs retain models beyond the first page", async () => {
  const p = {
    ...profile.parse({
      name: "fixture",
      url: "https://fixture.invalid/v1",
      adapter: "openai",
      model: "model-217",
      tools: true,
    }),
    revision: "fixture",
    key: "test",
  };
  const request = Object.assign(
    async () =>
      Response.json({
        data: Array.from({ length: 469 }, (_, i) => ({ id: "model-" + i })),
      }),
    { preconnect: fetch.preconnect },
  );
  const models = await discover(p, request);
  expect(models).toHaveLength(469);
  expect(models).toContain(p.model);
});

test("Sotoon streaming requests opt into usage and retain token counts", async () => {
  const p = {
    ...profile.parse({
      name: "Sotoon",
      url: "https://gateway.example.com/v1",
      adapter: "openai",
      model: "fixture",
      tools: true,
    }),
    revision: "fixture",
    key: "test",
    sotoon: true,
  };
  const request = Object.assign(
    async (_url: RequestInfo | URL, init?: RequestInit) => {
      expect(JSON.parse(String(init?.body)).stream_options.include_usage).toBe(
        true,
      );
      const chunks = [
        {
          choices: [
            { index: 0, delta: { content: "Ready" }, finish_reason: "stop" },
          ],
        },
        {
          choices: [],
          usage: { prompt_tokens: 12, completion_tokens: 3, total_tokens: 15 },
        },
      ];
      return new Response(
        chunks.map((x) => "data: " + JSON.stringify(x) + "\n\n").join("") +
          "data: [DONE]\n\n",
        { headers: { "Content-Type": "text/event-stream" } },
      );
    },
    { preconnect: fetch.preconnect },
  );
  const result = streamText({
    model: model(p, request),
    prompt: "Hello",
    maxRetries: 0,
  });
  await result.consumeStream();
  expect((await result.usage).inputTokens).toBe(12);
  expect((await result.usage).outputTokens).toBe(3);
});
