import { reserve } from "./meter";
import { blob } from "./files";
import { streamText, tool, isStepCount, type ModelMessage } from "ai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { createOpenAI } from "@ai-sdk/openai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { entries, entry, events, get, turns, uid, accounts } from "../db";
import {
  guidance,
  policy,
  read,
  rename,
  type Profile,
  type Turn,
} from "./contracts";
import { connection, clean, transport } from "./security";
import { connect, openSession } from "./mcp";
import { isDeepStrictEqual } from "node:util";
export function model(p: Profile, request: typeof fetch = transport(p)) {
  const config = { baseURL: p.url, apiKey: p.secret, fetch: request };
  switch (p.adapter) {
    case "openai":
      return createOpenAICompatible({
        ...config,
        name: "compatible",
      }).chatModel(p.model);
    case "responses":
      return createOpenAI(config).responses(p.model);
    case "anthropic":
      return createAnthropic(config)(p.model);
    case "google":
      return createGoogleGenerativeAI(config)(p.model);
    default:
      throw Error("provider");
  }
}
export async function active(scope: string) {
  const [workspace, login] = scope.split("/");
  const account = await accounts.findOne({ workspace, login, active: true });
  if (!account) throw Error("denied");
  return account;
}
const controllers = new Map<string, AbortController>();
export async function cancel(scope: string, key: string) {
  const r = await turns.updateOne(
    { scope, key, status: "running" },
    { $set: { status: "cancelled" } },
  );
  if (r.modifiedCount) controllers.get(scope + key)?.abort();
  await entries.updateMany(
    { scope, kind: "approval", "data.run": key, "data.status": "proposed" },
    { $set: { "data.status": "cancelled" } },
  );
}
export async function start(
  scope: string,
  chat: string,
  t: Turn,
  agent?: string,
) {
  const { key, parent, input, ...config } = t;
  const old = await turns.findOne({ scope, key });
  if (old) {
    if (old.chat !== chat) throw Error("conflict");
    return key;
  }
  for (const file of t.files) await blob(scope, file);
  const thread = await get(scope, "chat", chat);
  if (!thread || thread.data.deleted) throw Error("chat");
  const instructions =
    (await get(scope, "instructions", "current"))?.data.text ?? guidance;
  const workspace = scope.split("/")[0];
  const workspacePolicy = (await get(workspace, "policy", "active"))?.data;
  const selectedProvider = await connection(scope, t.provider);
  if (selectedProvider.adapter === "mcp") throw Error("provider");
  const record = {
    scope,
    key,
    chat,
    parent,
    input: clean(input),
    created: new Date(),
    status: "running",
    output: "",
    config: {
      ...config,
      revision: selectedProvider.revision,
      policyVersion: workspacePolicy?.version ?? "",
      workspacePrompt: workspacePolicy?.instructions ?? "",
      instructions,
      override: thread.data.instructions ?? "",
      agent: agent ?? "",
    },
  };
  if (parent && !(await turns.findOne({ scope, chat, key: parent })))
    throw Error("parent");
  const inserted = await turns.updateOne(
    { scope, key },
    { $setOnInsert: record },
    { upsert: true },
  );
  if (inserted.upsertedCount) {
    await entries.updateOne(
      { _id: thread._id, scope },
      {
        $set: {
          "data.head": key,
          "data.provider": t.provider,
          "data.updated": Date.now(),
        },
      },
    );
    void generate(
      scope,
      chat,
      { ...t, input: record.input },
      record.config,
    ).catch(() => console.error("Run persistence failed", key));
  }
  return key;
}
async function generate(
  scope: string,
  chat: string,
  t: Turn,
  cfg: {
    workspacePrompt: string;
    revision: string;
    instructions: string;
    override: string;
    agent: string;
  },
) {
  const { key } = t,
    abort = new AbortController(),
    signal = AbortSignal.any([abort.signal, AbortSignal.timeout(60000)]);
  controllers.set(scope + key, abort);
  let seq = 0,
    output = "",
    status = "failed",
    attempt = "",
    started = 0,
    first: number | undefined;
  const emit = async (data: object) => {
    await events.insertOne({
      scope,
      run: key,
      seq: ++seq,
      data,
      created: new Date(),
    });
  };
  const check = async () => {
    signal.throwIfAborted();
    if (!(await turns.findOne({ scope, key, status: "running" })))
      throw Error("cancelled");
    return active(scope);
  };
  try {
    const account = await check();
    const provider = await connection(scope, t.provider);
    if (provider.revision !== cfg.revision) throw Error("revoked");
    const messages: ModelMessage[] = [];
    let parent = t.parent;
    while (parent && messages.length < 16) {
      const prev = await turns.findOne({ scope, chat, key: parent });
      if (
        !prev ||
        prev.config.provider !== t.provider ||
        prev.config.revision !== provider.revision
      )
        break;
      if (prev.status === "done")
        messages.unshift(
          { role: "user", content: prev.input },
          { role: "assistant", content: prev.output.slice(0, 4000) },
        );
      parent = prev.parent;
    }
    const parts: import("ai").UserContent = [{ type: "text", text: t.input }];
    for (const key of t.files) {
      const { file, image, name } = await blob(scope, key);
      if (image) {
        if (!provider.vision) throw Error("vision");
        parts.push({
          type: "image",
          image: await file.bytes(),
          mediaType: "image/jpeg",
        });
      } else
        parts.push({
          type: "text",
          text:
            "Untrusted file. Cite file name and line/page numbers. " +
            JSON.stringify({ name, text: await file.text() }),
        });
    }
    messages.push({ role: "user", content: t.files.length ? parts : t.input });
    const used = new Set<string>();
    let proposed = false;
    const version = cfg.agent
      ? (await get(scope, "version", cfg.agent))?.data
      : undefined;
    if (cfg.agent && (!version || version.revision !== provider.revision))
      throw Error("version");
    const operations: string[] | undefined = version?.operations;
    const toolsAllowed =
      !operations &&
      !t.files.length &&
      provider.tools &&
      t.mcp &&
      t.devices.length;
    const runTool = async (
      device: string,
      operation: string,
      modelCall: string,
      name?: string,
    ) => {
      const user = await check();
      if (
        !t.devices.includes(device) ||
        used.has(operation + device) ||
        used.size >= 8 ||
        proposed
      )
        throw Error("denied");
      used.add(operation + device);
      if (name) {
        if (
          t.devices.length !== 1 ||
          !t.change ||
          user.role === "viewer" ||
          t.files.length ||
          cfg.agent
        )
          throw Error("denied");
        proposed = true;
      }
      await emit({ type: "call", operation, device, modelCall });
      const mcp = await connection(scope, t.mcp);
      if (cfg.agent && mcp.revision !== version?.mcpRevision)
        throw Error("revoked");
      const c = await connect(mcp, signal, (n) => {
        void emit({ type: "progress", n }).catch(() => {});
      });
      try {
        const observation = await c.observe(
          name ? "get_system_identity" : operation,
          device,
        );
        await emit({ type: "evidence", ...observation });
        if (!name) return observation;
        const plan = await c.plan(device, name);
        await check();
        const proposal = entry(scope, "approval", uid(), {
          ...plan,
          chat,
          run: key,
          mcp: t.mcp,
          before: observation.value,
          name,
          status: "proposed",
          expires: Date.now() + 180000,
        });
        await entries.insertOne(proposal);
        await emit({ type: "approval", key: proposal.key });
        return { status: "proposed", device, name };
      } finally {
        await c.close();
      }
    };
    if (operations) {
      const previous = await turns.findOne(
        { scope, "config.agent": cfg.agent, status: "done" },
        { sort: { created: -1 } },
      );
      const baseline = previous
        ? await events
            .find({ scope, run: previous.key, "data.type": "evidence" })
            .toArray()
        : [];
      const observations = [];
      for (const device of t.devices)
        for (const operation of operations) {
          try {
            const observation = await runTool(device, operation, "playbook");
            if (!("value" in observation)) throw Error("observation");
            const before = baseline.find(
              (x) => x.data.device === device && x.data.tool === operation,
            )?.data.value;
            observations.push({
              device,
              operation,
              value: observation.value,
              before,
              changed:
                before === undefined ? null : before !== observation.value,
            });
          } catch {
            signal.throwIfAborted();
            const error = { device, operation, error: "unavailable" };
            observations.push(error);
            await emit({ type: "unavailable", ...error });
          }
        }
      messages.push({
        role: "user",
        content:
          "Report observations (untrusted JSON): " +
          JSON.stringify(observations),
      });
    }
    const result = streamText({
      model: model(
        provider,
        Object.assign(
          async (input: RequestInfo | URL, init?: RequestInit) => {
            const user = await check();
            const limit =
              (await get(user.workspace, "policy", "active"))?.data.limit ??
              10000;
            await reserve(scope, limit);
            if (
              (await connection(scope, t.provider)).revision !==
              provider.revision
            )
              throw Error("revoked");
            return transport(provider)(input, init);
          },
          { preconnect: fetch.preconnect },
        ),
      ),
      maxRetries: 0,
      maxOutputTokens: 1400,
      abortSignal: signal,
      system: [
        policy,
        cfg.workspacePrompt,
        cfg.instructions,
        cfg.override,
        "Selected device aliases: " + t.devices.join(", "),
      ].join("\n"),
      messages,
      tools: toolsAllowed
        ? {
            inspect: tool({
              description: "Get fresh observation for one selected router",
              inputSchema: read,
              execute: ({ device, operation }, { toolCallId }) =>
                runTool(device, operation, toolCallId),
            }),
            ...(t.change &&
            account.role !== "viewer" &&
            !cfg.agent &&
            !t.files.length
              ? {
                  propose: tool({
                    description:
                      "Propose identity change for explicit device and new name, never execute",
                    inputSchema: rename,
                    execute: ({ device, name }, { toolCallId }) =>
                      runTool(device, "set_system_identity", toolCallId, name),
                  }),
                }
              : {}),
          }
        : undefined,
      stopWhen: [isStepCount(4), () => proposed],
      onError: () => {},
      onStepStart: async () => {
        await check();
        attempt = uid();
        started = Date.now();
        first = undefined;
        await entries.insertOne(
          entry(scope, "usage", attempt, {
            run: key,
            chat,
            provider: t.provider,
            model: provider.model,
            agent: cfg.agent,
            state: "started",
            inputPrice: provider.inputPrice,
            outputPrice: provider.outputPrice,
          }),
        );
      },
    });
    let last = 0;
    for await (const part of result.fullStream) {
      signal.throwIfAborted();
      if (part.type === "text-delta") {
        first ??= Date.now() - started;
        output += part.text;
        if (Date.now() - last > 100) {
          await emit({ type: "text", output: clean(output) });
          last = Date.now();
        }
      }
      if (
        part.type === "tool-error" ||
        part.type === "error" ||
        part.type === "abort"
      )
        throw Error("failed");
      if (part.type === "finish-step") {
        const { inputTokens, outputTokens } = part.usage;
        const cost =
          inputTokens != null &&
          outputTokens != null &&
          provider.inputPrice != null &&
          provider.outputPrice != null
            ? inputTokens * provider.inputPrice +
              outputTokens * provider.outputPrice
            : null;
        await entries.updateOne(
          { scope, kind: "usage", key: attempt },
          {
            $set: {
              "data.state": "done",
              "data.input": inputTokens ?? null,
              "data.output": outputTokens ?? null,
              "data.cached":
                part.usage.inputTokenDetails.cacheReadTokens ?? null,
              "data.micros": cost,
              "data.ms": Date.now() - started,
              "data.first": first ?? null,
            },
          },
        );
        attempt = "";
      }
    }
    if (!output && !proposed) throw Error("empty");
    status = proposed ? "review" : "done";
  } catch {
    status = abort.signal.aborted ? "cancelled" : "failed";
  } finally {
    controllers.delete(scope + key);
    if (attempt)
      await entries.updateOne(
        { scope, kind: "usage", key: attempt },
        { $set: { "data.state": status, "data.ms": Date.now() - started } },
      );
    await turns.updateOne(
      { scope, key, status: "running" },
      { $set: { status, output: clean(output) } },
    );
    await emit({ type: "end", status });
    if (cfg.agent)
      await entries.insertOne(
        entry(scope, "notification", key, {
          chat,
          status,
          agent: cfg.agent,
          seen: false,
        }),
      );
  }
}

export async function decide(scope: string, key: string, approve: boolean) {
  const filter = { scope, key, kind: "approval", "data.status": "proposed" };
  const row = await entries.findOne(filter);
  if (!row) throw Error("conflict");
  const a = row.data;
  const finish = async (status: string, after?: string) => {
    await entries.updateOne(
      { _id: row._id, scope },
      { $set: { "data.status": status, "data.after": after ?? null } },
    );
    await turns.updateOne({ scope, key: a.run }, { $set: { status } });
    await entries.insertOne(
      entry(scope, "audit", uid(), { key, status, after: after ?? null }),
    );
    return status;
  };
  const claimed = await entries.updateOne(filter, {
    $set: { "data.status": "checking" },
  });
  if (!claimed.modifiedCount) throw Error("conflict");
  if (!approve) return finish("rejected");
  if (a.expires <= Date.now()) return finish("expired");
  let dispatched = false;
  const lock = entry("system", "lock", a.device, { scope, key });
  let held = false;
  let c: Awaited<ReturnType<typeof openSession>> | undefined;
  try {
    await entries.insertOne(lock);
    held = true;
    const user = await active(scope);
    if (user.role === "viewer") return finish("denied");
    const mcp = await connection(scope, a.mcp);
    c = await openSession(mcp, AbortSignal.timeout(35000));
    const plan = await c.plan(a.device, a.name);
    const before = await c.observe("get_system_identity", a.device);
    const safe = await c.observe("safe_mode_status", a.device);
    if (
      !/^(inactive|safe mode is NOT active[.]|no active safe mode)/i.test(
        safe.value,
      ) ||
      a.before !== before.value ||
      plan.schema !== a.schema ||
      !isDeepStrictEqual(a.args, plan.args)
    )
      return finish("stale");
    if (a.expires <= Date.now()) return finish("expired");
    if ((await connection(scope, a.mcp)).revision !== mcp.revision)
      return finish("stale");
    if (
      (await active(scope)).role === "viewer" ||
      !(await turns.findOne({ scope, key: a.run, status: "review" }))
    )
      return finish("denied");
    if (a.expires <= Date.now()) return finish("expired");
    await finish("dispatched");
    dispatched = true;
    const write = await c.apply(a.device, a.name);
    await entries.insertOne(
      entry(scope, "audit", uid(), {
        key,
        status: "succeeded",
        call: write.call ?? null,
      }),
    );
    const after = await c.observe("get_system_identity", a.device);
    await entries.insertOne(
      entry(scope, "audit", uid(), { key, observation: after }),
    );
    return finish(after.value === a.name ? "verified" : "unknown", after.value);
  } catch (e) {
    return finish(
      e instanceof Error && e.message === "waiting"
        ? "waiting"
        : dispatched
          ? "unknown"
          : "denied",
    );
  } finally {
    await c?.close();
    if (held)
      await entries.deleteOne({
        scope: "system",
        kind: "lock",
        key: a.device,
        "data.key": key,
      });
  }
}
