import { expect, test } from "bun:test";
import { listedModels, resolvePlan } from "../../packages/core/plan-models";
import {
  attach,
  detectLocal,
  localStatus,
  online,
  readPlan,
  localProfile,
  localRequest,
  planRequest,
  planUrl,
} from "../../packages/core/subscription";

const ready = {
  catalog: [
    {
      id: "basic",
      name: "Basic",
      images: false,
      plan: { efforts: [], speeds: ["standard"] },
    },
  ],
};

test("local subscription binds one owner, permits only offered reads and rejects interrupted turns", async () => {
  const scope = "lab/owner";
  let id = "";
  const client = {
    send: (raw: string) => {
      id = JSON.parse(raw).id;
    },
  };
  expect(() => attach("lab/viewer", client)).toThrow();
  const session = attach(scope, client);
  session.accept(JSON.stringify(ready));
  const read = { device: "lab-edge", operation: "get_system_resources" };
  const run = (inspect = false) =>
    localRequest(planUrl + "/chat/completions", {
      body: JSON.stringify({
        model: localProfile(scope).model,
        messages: [],
        stream: true,
        tools: inspect ? [{ function: { name: "inspect" } }] : [],
      }),
    });
  try {
    expect(() => attach("other/owner", client)).toThrow();
    expect(() => localProfile("other/owner")).toThrow();
    const title = run();
    session.accept(JSON.stringify({ id, answer: "", calls: [read] }));
    await expect(title).rejects.toThrow("no tools");
    const chat = run(true);
    expect(() =>
      session.accept(
        JSON.stringify({
          id,
          answer: "",
          calls: [{ ...read, operation: "rename" }],
        }),
      ),
    ).toThrow();
    session.accept(JSON.stringify({ id, answer: "", calls: [read] }));
    const stream = await (await chat).text();
    expect(stream).toContain('"name":"inspect"');
    expect(stream).toContain(read.operation);
    const other = run();
    session.detach();
    await expect(other).rejects.toThrow("unavailable");
    expect(online(scope)).toBe(false);
  } finally {
    session.detach();
  }
});

test("owner plan refresh is shared and drops unrelated account fields", async () => {
  const scope = "lab/owner";
  const requests: string[] = [];
  const session = attach(scope, {
    send: (raw) => requests.push(JSON.parse(raw).account),
  });
  try {
    session.accept(JSON.stringify(ready));
    expect(() => readPlan("another/owner")).toThrow();
    const account = readPlan(scope);
    expect(readPlan(scope)).toBe(account);
    expect(requests).toHaveLength(1);
    const windows = [
      { usedPercent: 48, windowDurationMins: 10080, resetsAt: 1810000000 },
    ];
    const sample = { email: "user@example.org", planType: "pro", windows };
    const reply = (data: unknown) =>
      session.accept(JSON.stringify({ request: requests[0], account: data }));
    expect(() =>
      reply({ ...sample, windows: [{ usedPercent: -1 }] }),
    ).toThrow();
    reply({ ...sample, privateField: "omit" });
    expect(await account).toEqual(sample);
    const next = readPlan(scope);
    session.detach();
    await expect(next).rejects.toThrow("unavailable");
  } finally {
    session.detach();
  }
});

test("the owner catalog controls the model, effort and service tier sent to Codex", async () => {
  const base = {
    displayName: "Example",
    defaultReasoningEffort: "medium",
    supportedReasoningEfforts: [
      { reasoningEffort: "low" },
      { reasoningEffort: "medium" },
    ],
    privateField: "omit",
  };
  const catalog = listedModels([
    { ...base, model: "basic" },
    { ...base, model: "hidden", hidden: true },
    { ...base, model: "--help" },
    {
      ...base,
      model: "pro",
      isDefault: true,
      serviceTiers: [{ id: "priority" }, { id: "ultrafast" }],
    },
    { ...base, model: "pro" },
  ]);
  expect(catalog.map((m) => m.id)).toEqual(["pro", "basic"]);
  expect(JSON.stringify(catalog)).not.toContain("omit");
  expect(resolvePlan(catalog, "basic")).toEqual({
    effort: "medium",
    speed: "standard",
  });
  expect(() =>
    resolvePlan(catalog, "pro", { speed: "fast", effort: 'low"' }),
  ).toThrow();
  const scope = "lab/owner";
  const sent: string[] = [];
  const session = attach(scope, { send: (v) => sent.push(v) });
  try {
    session.accept(JSON.stringify({ catalog }));
    expect(localProfile(scope).model).toBe("pro");
    const run = (model: string, plan: Parameters<typeof planRequest>[0]) =>
      planRequest(plan)(planUrl + "/chat/completions", {
        body: JSON.stringify({ model, stream: true, messages: [] }),
      });
    await expect(run("hidden", { speed: "standard" })).rejects.toThrow();
    await expect(run("basic", { speed: "fast" })).rejects.toThrow();
    await expect(
      run("pro", { effort: "high", speed: "standard" }),
    ).rejects.toThrow();
    expect(sent).toHaveLength(0);
    const plan = { effort: "low", speed: "ultrafast" } as const;
    const completion = run("pro", plan);
    const msg = JSON.parse(sent[0]);
    expect(msg).toMatchObject({ model: "pro", plan });
    session.accept(JSON.stringify({ id: msg.id, answer: "ok", calls: [] }));
    expect(await (await completion).text()).toContain('"model":"pro"');
    session.accept(JSON.stringify({ catalog: catalog.slice(1) }));
    await expect(run("pro", plan)).rejects.toThrow();
  } finally {
    session.detach();
  }
});

test("host discovery isolates the owner and expires models when Codex signs out", async () => {
  const scope = "local/owner";
  const sent: string[] = [];
  const session = attach(scope, { send: (s) => sent.push(s) });
  try {
    expect(online(scope)).toBe(false);
    expect(() => localProfile(scope)).toThrow();
    const detected: import("../../packages/core/local-providers").HostReport = {
      codex: "ready",
      programs: ["claude", "gemini"],
      plan: "plus",
      name: "sample",
    };
    session.accept(
      JSON.stringify({
        ...ready,
        detected: { ...detected, secret: "ignored" },
      }),
    );
    expect(online(scope)).toBe(true);
    expect(localStatus(scope)).toEqual({ ...detected, models: 1 });
    expect(localStatus("local/viewer")).toBeUndefined();
    expect(detectLocal("different/owner")).toBeUndefined();
    const pending = detectLocal(scope);
    expect(detectLocal(scope)).toBe(pending);
    expect(sent).toEqual(['{"detect":true}']);
    session.accept(
      JSON.stringify({
        detected: { programs: ["claude"], codex: "signed-out" },
      }),
    );
    await pending;
    expect(online(scope)).toBe(false);
    expect(localStatus(scope)?.models).toBe(0);
    expect(() => readPlan(scope)).toThrow();
    expect(() =>
      session.accept(
        JSON.stringify({
          detected: { codex: "missing", programs: ["/tmp/bad"] },
        }),
      ),
    ).toThrow();
    const next = detectLocal(scope);
    session.detach();
    await next;
    expect(localStatus(scope)).toBeUndefined();
  } finally {
    session.detach();
  }
});
