import { expect, test } from "bun:test";
import {
  attach,
  online,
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
