import { z } from "zod";
import { read, profile } from "./contracts";

export const planKey = "local-codex";
const model = "ChatGPT · Codex";
export const planUrl = "https://codex.invalid/v1";
const result = z.object({
  id: z.uuid(),
  answer: z.string().max(80000),
  calls: z.array(read).max(8),
  error: z.boolean().optional(),
  usage: z
    .object({
      input_tokens: z.number().int().nonnegative(),
      output_tokens: z.number().int().nonnegative(),
    })
    .optional(),
});
type Reply = z.infer<typeof result>;
type Link = { send: (message: string) => void };
const pending = new Map<string, (r?: Reply) => void>();
let link: Link | undefined;
let owner = "";

export function online(scope: string) {
  return !!link && owner === scope && scope.endsWith("/owner");
}
export function attach(scope: string, client: Link) {
  if (!scope.endsWith("/owner") || link) throw Error("unavailable");
  owner = scope;
  link = client;
  return {
    accept(raw: string) {
      if (link !== client) return;
      const r = result.parse(JSON.parse(raw));
      pending.get(r.id)?.(r);
    },
    detach() {
      if (link !== client) return;
      link = undefined;
      owner = "";
      for (const cancel of pending.values()) cancel();
    },
  };
}
export function localProfile(scope: string) {
  if (!online(scope)) throw Error("offline");
  return {
    ...profile.parse({
      name: "ChatGPT Plan",
      adapter: "openai",
      url: planUrl,
      model,
      tools: true,
      timeoutMs: 60000,
    }),
    key: planKey,
    revision: "codex-local-1",
  };
}

// This adapter only exchanges structured messages with the local CLI. It cannot
// forward HTTP requests, files, shell commands or a portal bearer token.
export const localRequest: typeof fetch = Object.assign(
  async (input: RequestInfo | URL, init?: RequestInit) => {
    const route = String(input);
    if (
      !link ||
      route !== planUrl + "/chat/completions" ||
      typeof init?.body !== "string" ||
      init.body.length > 120000 ||
      pending.size >= 3
    )
      throw Error("local provider unavailable");
    const body = JSON.parse(init.body);
    if (body.model !== model || !body.stream || !Array.isArray(body.messages))
      throw Error("invalid local completion");
    const inspect =
      body.tools?.some(
        (t: { function?: { name: string } }) => t.function?.name === "inspect",
      ) === true;
    const id = crypto.randomUUID();
    const session = link,
      signal = init.signal;
    signal?.throwIfAborted();
    const reply = await new Promise<Reply>((resolve, reject) => {
      const stop = () => {
        finish();
        try {
          session.send(JSON.stringify({ cancel: id }));
        } catch {}
      };
      const timer = setTimeout(stop, 60000);
      function finish(r?: Reply) {
        clearTimeout(timer);
        pending.delete(id);
        signal?.removeEventListener("abort", stop);
        if (!r || r.error) reject(Error("local generation unavailable"));
        else resolve(r);
      }
      signal?.addEventListener("abort", stop, { once: true });
      pending.set(id, finish);
      try {
        session.send(JSON.stringify({ id, inspect, messages: body.messages }));
      } catch {
        finish();
      }
    });
    if (reply.calls.length && !inspect) throw Error("no tools allowed");
    const calls = reply.calls.map((args, index) => ({
      index,
      id: "call_" + crypto.randomUUID(),
      type: "function",
      function: { name: "inspect", arguments: JSON.stringify(args) },
    }));
    const delta = calls.length
      ? { role: "assistant", tool_calls: calls }
      : { role: "assistant", content: reply.answer };
    const usage = reply.usage && {
      prompt_tokens: reply.usage.input_tokens,
      completion_tokens: reply.usage.output_tokens,
      total_tokens: reply.usage.input_tokens + reply.usage.output_tokens,
    };
    const frames = [delta, {}].map(
      (d, i) =>
        "data: " +
        JSON.stringify({
          id,
          created: Math.floor(Date.now() / 1000),
          model,
          object: "chat.completion.chunk",
          choices: [
            {
              index: 0,
              delta: d,
              finish_reason: i ? (calls.length ? "tool_calls" : "stop") : null,
            },
          ],
          ...(i && usage ? { usage } : {}),
        }) +
        "\n\n",
    );
    return new Response(frames.join("") + "data: [DONE]\n\n", {
      headers: { "content-type": "text/event-stream" },
    });
  },
  { preconnect: fetch.preconnect },
);
