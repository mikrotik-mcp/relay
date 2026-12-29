import { hostReport, type HostReport } from "./local-providers";
import {
  planCatalog,
  resolvePlan,
  type PlanModel,
  type PlanOptions,
} from "./plan-models";
import { z } from "zod";
import { read, profile, noteDraft } from "./contracts";

export const planKey = "local-codex";
const fallback = "ChatGPT · Codex";
let catalog: PlanModel[] = [];
export const planUrl = "https://codex.invalid/v1";
const windowLimit = z.object({
  usedPercent: z.number().min(0).max(100),
  windowDurationMins: z.number().int().positive().nullish(),
  resetsAt: z.number().int().nonnegative().max(253402300799).nullish(),
});
// Only these fields may cross the host link. Never forward a raw Codex response.
export const planAccount = z.object({
  email: z.string().trim().min(1).max(320),
  planType: z.string().max(64).nullish(),
  windows: z.array(windowLimit).max(2),
  models: planCatalog.optional(),
});
export type PlanAccount = z.infer<typeof planAccount>;
const accountReply = z.object({
  request: z.uuid(),
  account: planAccount.nullable(),
});
let reading:
  | {
      id: string;
      promise: Promise<PlanAccount>;
      finish: (data?: PlanAccount | null) => void;
    }
  | undefined;

export function readPlan(scope: string) {
  if (!link || !online(scope)) throw Error("offline");
  if (reading) return reading.promise;
  const id = crypto.randomUUID();
  const { promise, resolve, reject } = Promise.withResolvers<PlanAccount>();
  const timer = setTimeout(() => finish(), 15000);
  function finish(data?: PlanAccount | null) {
    clearTimeout(timer);
    reading = undefined;
    if (data) resolve(data);
    else reject(Error("account unavailable"));
  }
  reading = { id, promise, finish };
  try {
    link.send(JSON.stringify({ account: id }));
  } catch {
    finish();
  }
  return promise;
}

const result = z.object({
  id: z.uuid(),
  answer: z.string().max(80000),
  calls: z.array(read).max(8),
  memory: noteDraft.nullish(),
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
let report: HostReport | undefined;
let scanning: { promise: Promise<void>; finish: () => void } | undefined;

export function linked(scope: string) {
  return !!link && owner === scope && scope.endsWith("/owner");
}
export function localStatus(scope: string) {
  if (!linked(scope) || !report) return undefined;
  return { ...report, models: catalog.length };
}
export function detectLocal(scope: string) {
  if (!link || !linked(scope) || (!report && catalog.length)) return;
  if (scanning) return scanning.promise;
  const { promise, resolve } = Promise.withResolvers<void>();
  const timer = setTimeout(finish, 16000);
  function finish() {
    clearTimeout(timer);
    scanning = undefined;
    resolve();
  }
  scanning = { promise, finish };
  try {
    link.send(JSON.stringify({ detect: true }));
  } catch {
    finish();
  }
  return promise;
}

export function online(scope: string) {
  return linked(scope) && catalog.length > 0;
}
export function attach(scope: string, client: Link) {
  if (!scope.endsWith("/owner") || link) throw Error("unavailable");
  owner = scope;
  link = client;
  return {
    accept(raw: string) {
      if (link !== client) return;
      const data = JSON.parse(raw);
      if (data?.detected) {
        const next = hostReport.parse(data.detected);
        catalog = next.codex === "ready" ? planCatalog.parse(data.catalog) : [];
        report = next;
        scanning?.finish();
        return;
      }
      if (data?.catalog) {
        catalog = planCatalog.parse(data.catalog);
        scanning?.finish();
        return;
      }
      if (data?.request) {
        const r = accountReply.parse(data);
        if (reading?.id === r.request) {
          if (r.account?.models && online(scope)) catalog = r.account.models;
          reading.finish(r.account);
        }
        return;
      }
      const r = result.parse(data);
      pending.get(r.id)?.(r);
    },
    detach() {
      if (link !== client) return;
      link = undefined;
      owner = "";
      report = undefined;
      scanning?.finish();
      catalog = [];
      reading?.finish();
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
      model: catalog[0]?.id ?? fallback,
      tools: true,
      timeoutMs: 60000,
    }),
    models: catalog,
    key: planKey,
    revision: "codex-local-1",
  };
}

// This adapter only exchanges structured messages with the local CLI. It cannot
// forward HTTP requests, files, shell commands or a portal bearer token.
export function planSettings(id: string, options?: PlanOptions) {
  if (!catalog.length && id === fallback && !options) return undefined;
  return resolvePlan(catalog, id, options);
}
export const planRequest = (options?: PlanOptions): typeof fetch =>
  Object.assign(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const route = String(input);
      if (
        !link ||
        !catalog.length ||
        route !== planUrl + "/chat/completions" ||
        typeof init?.body !== "string" ||
        init.body.length > 120000 ||
        pending.size >= 3
      )
        throw Error("local provider unavailable");
      const body = JSON.parse(init.body);
      const model = body.model;
      const plan = planSettings(model, options);
      if (!body.stream || !Array.isArray(body.messages))
        throw Error("invalid local completion");
      const offered = (name: string) =>
        body.tools?.some(
          (t: { function?: { name: string } }) => t.function?.name === name,
        ) === true;
      const inspect = offered("inspect"),
        suggest = offered("suggest_memory");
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
        const timer = setTimeout(stop, 180000);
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
          session.send(
            JSON.stringify({
              id,
              inspect,
              suggest,
              ...(plan && { model, plan }),
              messages: body.messages,
            }),
          );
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
      if (reply.memory) {
        if (!suggest) throw Error("memory not allowed");
        calls.push({
          index: calls.length,
          id: "call_" + crypto.randomUUID(),
          type: "function",
          function: {
            name: "suggest_memory",
            arguments: JSON.stringify(reply.memory),
          },
        });
      }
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
                finish_reason: i
                  ? calls.length
                    ? "tool_calls"
                    : "stop"
                  : null,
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

export const localRequest = planRequest();
