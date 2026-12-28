import { test, expect } from "bun:test";
import { profile } from "../../packages/core/contracts";
import { selectModel } from "../../packages/core/runner";
import { endpoint, pinned } from "../../packages/core/security";

test("explicit models retain their limits and do not inherit another model's price", () => {
  const p = {
    ...profile.parse({
      name: "Sample",
      url: "https://example.org/v1",
      adapter: "openai",
      model: "first",
      inputPrice: 40,
      tools: true,
      models: [
        { id: "first", images: false },
        {
          id: "second",
          context: 16000,
          output: 800,
          images: true,
          effort: "medium",
        },
      ],
    }),
    key: "sample",
    revision: "one",
  };
  expect(selectModel(p).inputPrice).toBe(40);
  expect(selectModel(p, "second")).toMatchObject({
    model: "second",
    vision: true,
    contextTokens: 16000,
    inputPrice: null,
  });
  expect(
    profile.safeParse({
      ...profile.parse({
        name: "x",
        url: p.url,
        adapter: p.adapter,
        model: p.model,
        tools: p.tools,
      }),
      models: [p.models![1], p.models![1]],
    }).success,
  ).toBe(false);
});
test("local detection honors the allowlist and custom headers cannot replace routing headers", async () => {
  const before = process.env.PROVIDER_URLS;
  const url = "http://127.0.0.1:1234/v1";
  try {
    process.env.PROVIDER_URLS = "";
    expect(() => endpoint(url, "openai")).toThrow();
    process.env.PROVIDER_URLS = url;
    expect(endpoint(url, "openai").href).toBe(url);
    for (const name of [
      "Host",
      "X-Forwarded-Host",
      "Content-Length",
      "Cookie",
      "X-Relay",
    ]) {
      expect(
        profile.safeParse({
          name: "x",
          url,
          adapter: "openai",
          model: "m",
          tools: true,
          headers: { [name]: "example" },
        }).success,
      ).toBe(false);
    }
    const server = Bun.serve({
      port: 0,
      hostname: "127.0.0.1",
      fetch: (req) =>
        Response.json([
          req.headers.get("x-project"),
          req.headers.get("accept"),
        ]),
    });
    try {
      const base = server.url.origin + "/v1";
      const call = pinned(base, false, { "X-Project": "sample" });
      expect(
        await (
          await call(base + "/models", {
            headers: { accept: "application/json" },
          })
        ).json(),
      ).toEqual(["sample", "application/json"]);
      await expect(call(server.url.origin + "/other")).rejects.toThrow(
        "endpoint",
      );
    } finally {
      server.stop(true);
    }
  } finally {
    if (before === undefined) delete process.env.PROVIDER_URLS;
    else process.env.PROVIDER_URLS = before;
  }
});
