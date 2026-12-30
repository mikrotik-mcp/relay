import { expect, test } from "bun:test";
import { localStream } from "../../packages/core/local-stream";

const server = {
  runtime: "lmstudio" as const,
  url: "https://models.example/team/api",
  timeoutMs: 50,
};

test("concurrent streams share startup capacity by origin, not model name or path", () => {
  expect(localStream({ ...server, runtime: undefined })).toBeUndefined();
  const first = localStream(server)!;
  const second = localStream({ ...server, url: server.url + "/v1" })!;
  const other = localStream({
    ...server,
    runtime: "ollama",
    url: "https://other.example",
  })!;
  expect(first.timeout.firstChunkMs).toBe(other.timeout.firstChunkMs);
  expect(second.timeout.firstChunkMs).toBe(
    first.timeout.firstChunkMs + server.timeoutMs,
  );
  expect(second.timeout.chunkMs).toBe(server.timeoutMs);
  second.close();
  first.close();
  other.close();
  const next = localStream(server)!;
  expect(next.timeout).toEqual(first.timeout);
  next.close();
});

test("cancel and missing response headers abort, but the opening timer never cuts off an open stream", async () => {
  const request = localStream(server)!;
  try {
    let open: AbortSignal | undefined;
    const mock = Object.assign(
      async (_input: RequestInfo | URL, init?: RequestInit) => {
        const signal = init!.signal!;
        if (init?.method === "GET") {
          open = signal;
          return new Response("ok");
        }
        return new Promise<Response>((_, reject) =>
          signal.addEventListener("abort", () => reject(signal.reason), {
            once: true,
          }),
        );
      },
      { preconnect: fetch.preconnect },
    );
    const send = request.wrap(mock);
    await send(server.url, { method: "GET" });
    const abort = new AbortController();
    const waiting = send(server.url, { signal: abort.signal });
    abort.abort();
    await expect(waiting).rejects.toHaveProperty("name", "AbortError");
    await expect(send(server.url)).rejects.toHaveProperty(
      "name",
      "TimeoutError",
    );
    expect(open?.aborted).toBe(false);
  } finally {
    request.close();
  }
});
