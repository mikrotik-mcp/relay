import { expect, test } from "bun:test";
import {
  attach,
  online,
  readPlan,
  localProfile,
  localRequest,
  planUrl,
} from "../../packages/core/subscription";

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
